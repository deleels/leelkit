// Compiled core of the PDF compressor: JPEG with a quality search, pixel scaling and
// zlib. image.c has the sample and palette work. Built to WebAssembly by build.mjs.
// The caller passes pointers into this module's memory. Functions that return a new buffer
// store its size in *out_len and the caller frees it. 0 means failure.
#include <stdio.h>
#include "kernel.h"
#include "jpeglib.h"
#include "libdeflate.h"

EXPORT(alloc) void *k_alloc(size_t n) { return malloc(n ? n : 1); }
EXPORT(release) void k_release(void *p) { free(p); }

// ---------------------------------------------------------------------------
// Pixels
// ---------------------------------------------------------------------------

// For each output index: its first source index, its number of sources, and their weights.
typedef struct { int32_t start, count; float *w; } Span;

static Span *box_spans(int src, int dst, float **pool) {
  Span *s = malloc(sizeof(Span) * dst);
  float *w = *pool = malloc(sizeof(float) * (src + 2 * dst + 4));
  double r = (double)src / dst;
  for (int i = 0; i < dst; i++) {
    double lo = i * r, hi = (i + 1) * r;
    if (hi > src) hi = src;
    int first = (int)lo, end = (int)ceil(hi - 1e-9);
    if (end > src) end = src;
    s[i].start = first;
    s[i].count = end - first;
    s[i].w = w;
    for (int k = first; k < end; k++) *w++ = (float)(((hi < k + 1 ? hi : k + 1) - (lo > k ? lo : k)) / r);
  }
  return s;
}

// Area-average downscale: each output pixel is the mean of the source area it covers. Source rows
// arrive one at a time. Columns are summed first (the part that vectorizes best), then each
// finished row is reduced.
typedef struct {
  int n, c, dw, dh, y;
  Span *xs, *ys;
  float *xp, *yp, *acc;
  uint8_t *dst;
} Shrink;

static Shrink shrink_start(int sw, int sh, int c, uint8_t *dst, int dw, int dh) {
  Shrink s = { sw * c, c, dw, dh, 0 };
  s.xs = box_spans(sw, dw, &s.xp);
  s.ys = box_spans(sh, dh, &s.yp);
  s.acc = calloc(s.n + 16, sizeof(float));
  s.dst = dst;
  return s;
}

static void shrink_add(Shrink *s, const uint8_t *row, float weight) {
  float *acc = s->acc;
  int i = 0, n = s->n;
  v128_t w = wasm_f32x4_splat(weight);
  for (; i + 16 <= n; i += 16) {
    v128_t b = wasm_v128_load(row + i);
    v128_t lo = wasm_u16x8_extend_low_u8x16(b), hi = wasm_u16x8_extend_high_u8x16(b);
#define ADD(off, v) wasm_v128_store(acc + i + off, wasm_f32x4_add(wasm_v128_load(acc + i + off), wasm_f32x4_mul(wasm_f32x4_convert_i32x4(v), w)))
    ADD(0, wasm_u32x4_extend_low_u16x8(lo));
    ADD(4, wasm_u32x4_extend_high_u16x8(lo));
    ADD(8, wasm_u32x4_extend_low_u16x8(hi));
    ADD(12, wasm_u32x4_extend_high_u16x8(hi));
#undef ADD
  }
  for (; i < n; i++) acc[i] += row[i] * weight;
}

static void shrink_emit(Shrink *s) {
  int c = s->c, dw = s->dw;
  const float *acc = s->acc;
  uint8_t *out = s->dst + (size_t)s->y * dw * c;
  if (c == 1) {
    for (int x = 0; x < dw; x++) {
      const Span *p = &s->xs[x];
      float t = 0.5f;
      for (int j = 0; j < p->count; j++) t += acc[p->start + j] * p->w[j];
      out[x] = t > 255 ? 255 : (uint8_t)t;
    }
    return;
  }
  // Three channels read one float past the pixel; acc has room for it.
  for (int x = 0; x < dw; x++) {
    const Span *q = &s->xs[x];
    v128_t t = wasm_f32x4_splat(0.5f);
    const float *p = acc + (size_t)q->start * c;
    for (int j = 0; j < q->count; j++, p += c) t = wasm_f32x4_add(t, wasm_f32x4_mul(wasm_v128_load(p), wasm_f32x4_splat(q->w[j])));
    v128_t v = wasm_i32x4_trunc_sat_f32x4(t);
    v = wasm_u8x16_narrow_i16x8(wasm_i16x8_narrow_i32x4(v, v), v);
    uint32_t px = wasm_i32x4_extract_lane(v, 0);
    for (int k = 0; k < c; k++, px >>= 8) out[x * c + k] = (uint8_t)px;
  }
}

// Feeds source row r. Rows come in order. One row can end an output row and start the next.
static void shrink_row(Shrink *s, const uint8_t *row, int r) {
  while (s->y < s->dh) {
    const Span *sy = &s->ys[s->y];
    if (r < sy->start) return;
    shrink_add(s, row, sy->w[r - sy->start]);
    if (r < sy->start + sy->count - 1) return;
    shrink_emit(s);
    memset(s->acc, 0, sizeof(float) * (s->n + 16));
    s->y++;
  }
}

static void shrink_end(Shrink *s) { free(s->acc); free(s->xs); free(s->ys); free(s->xp); free(s->yp); }

EXPORT(downscale) void k_downscale(const uint8_t *src, int sw, int sh, int c, uint8_t *dst, int dw, int dh) {
  Shrink s = shrink_start(sw, sh, c, dst, dw, dh);
  for (int r = 0; r < sh; r++) shrink_row(&s, src + (size_t)r * s.n, r);
  shrink_end(&s);
}

// ---------------------------------------------------------------------------
// JPEG
// ---------------------------------------------------------------------------

// An error stops the module. The caller then drops this instance and starts a new one.
static void on_error(j_common_ptr cinfo) { (void)cinfo; __builtin_trap(); }
static void on_message(j_common_ptr cinfo) { (void)cinfo; }

static struct jpeg_error_mgr *quiet(struct jpeg_error_mgr *err) {
  jpeg_std_error(err);
  err->error_exit = on_error;
  err->output_message = on_message;
  return err;
}

void jsimd_new_encode(void);

// Four channels are stored CMYK. ycck says to transform them and write the Adobe marker, which a
// reader undoes; without it the file has no marker and holds the samples as they are.
static unsigned char *encode(const uint8_t *px, int w, int h, int c, int quality, int sub420, int progressive, int ycck, unsigned long *len) {
  struct jpeg_compress_struct ci;
  struct jpeg_error_mgr err;
  unsigned char *out = NULL;
  *len = 0;
  jsimd_new_encode();
  ci.err = quiet(&err);
  jpeg_create_compress(&ci);
  jpeg_mem_dest(&ci, &out, len);
  ci.image_width = w;
  ci.image_height = h;
  ci.input_components = c;
  ci.in_color_space = c == 1 ? JCS_GRAYSCALE : c == 4 ? JCS_CMYK : JCS_RGB;
  jpeg_set_defaults(&ci);
  jpeg_set_colorspace(&ci, c == 1 ? JCS_GRAYSCALE : c == 3 ? JCS_YCbCr : ycck ? JCS_YCCK : JCS_CMYK);
  if (c == 4 && !ycck) ci.write_Adobe_marker = FALSE;
  jpeg_c_set_int_param(&ci, JINT_BASE_QUANT_TBL_IDX, 3);
  ci.optimize_coding = TRUE;
  jpeg_c_set_bool_param(&ci, JBOOLEAN_USE_SCANS_IN_TRELLIS, FALSE);
  jpeg_c_set_bool_param(&ci, JBOOLEAN_TRELLIS_EOB_OPT, FALSE);
  jpeg_c_set_bool_param(&ci, JBOOLEAN_TRELLIS_Q_OPT, FALSE);
  jpeg_c_set_int_param(&ci, JINT_TRELLIS_NUM_LOOPS, 1);
  jpeg_c_set_int_param(&ci, JINT_DC_SCAN_OPT_MODE, 0);
  jpeg_set_quality(&ci, quality, TRUE);
  if (c > 1) for (int i = 0; i < c; i += 3) ci.comp_info[i].h_samp_factor = ci.comp_info[i].v_samp_factor = sub420 && (c == 3 || ycck) ? 2 : 1;
  if (progressive) jpeg_simple_progression(&ci);
  else { ci.num_scans = 0; ci.scan_info = NULL; }
  jpeg_start_compress(&ci, TRUE);
  JSAMPROW rows[16];
  while (ci.next_scanline < ci.image_height) {
    int n = 0;
    for (; n < 16 && ci.next_scanline + n < ci.image_height; n++) rows[n] = (JSAMPROW)(px + (size_t)(ci.next_scanline + n) * w * c);
    jpeg_write_scanlines(&ci, rows, n);
  }
  jpeg_finish_compress(&ci);
  jpeg_destroy_compress(&ci);
  return out;
}

EXPORT(jpeg_encode) unsigned char *k_jpeg_encode(const uint8_t *px, int w, int h, int c, int quality, int sub420, int progressive, int ycck, unsigned long *len) {
  return encode(px, w, h, c, quality, sub420, progressive, ycck, len);
}

// Decodes a JPEG this module just wrote, into its own component layout.
static void decode_own(const unsigned char *jpg, unsigned long len, uint8_t *out, int w, int c) {
  struct jpeg_decompress_struct di;
  struct jpeg_error_mgr err;
  di.err = quiet(&err);
  jpeg_create_decompress(&di);
  jpeg_mem_src(&di, jpg, len);
  jpeg_read_header(&di, TRUE);
  jpeg_start_decompress(&di);
  while (di.output_scanline < di.output_height) {
    JSAMPROW row = out + (size_t)di.output_scanline * w * c;
    jpeg_read_scanlines(&di, &row, 1);
  }
  jpeg_destroy_decompress(&di);
}

// Decodes a w x h JPEG and scales it to tw x th while decoding. The result keeps the file's
// component count: 1 gray, 3 RGB, 4 CMYK as stored. info gets that count and the Adobe transform
// (-1 without the marker). 0 when the file has another size or component count.
EXPORT(jpeg_decode) uint8_t *k_jpeg_decode(const unsigned char *jpg, unsigned long len, int w, int h, int tw, int th, int *info) {
  struct jpeg_decompress_struct di;
  struct jpeg_error_mgr err;
  di.err = quiet(&err);
  jpeg_create_decompress(&di);
  jpeg_mem_src(&di, jpg, len);
  jpeg_read_header(&di, TRUE);
  int c = di.num_components;
  if (w == 0) { w = tw = di.image_width; h = th = di.image_height; }
  if ((int)di.image_width != w || (int)di.image_height != h || (c != 1 && c != 3 && c != 4)) { jpeg_destroy_decompress(&di); return NULL; }
  di.out_color_space = c == 1 ? JCS_GRAYSCALE : c == 3 ? JCS_RGB : JCS_CMYK;
  info[0] = c;
  info[1] = di.saw_Adobe_marker ? di.Adobe_transform : -1;
  info[2] = w;
  info[3] = h;
  jpeg_start_decompress(&di);
  uint8_t *out = malloc((size_t)tw * th * c);
  if (!out) __builtin_trap();
  int same = tw == w && th == h;
  Shrink s;
  uint8_t *lines = NULL;
  if (!same) { s = shrink_start(w, h, c, out, tw, th); lines = malloc((size_t)w * c * 8); }
  JSAMPROW rows[8];
  while (di.output_scanline < di.output_height) {
    int at = di.output_scanline;
    for (int i = 0; i < 8; i++) rows[i] = same ? out + (size_t)(at + i < h ? at + i : h - 1) * w * c : lines + (size_t)i * w * c;
    int got = jpeg_read_scanlines(&di, rows, h - at < 8 ? h - at : 8);
    if (!same) for (int i = 0; i < got; i++) shrink_row(&s, rows[i], at + i);
  }
  if (!same) { shrink_end(&s); free(lines); }
  jpeg_destroy_decompress(&di);
  return out;
}

#define MAX_TILES 9
typedef struct {
  int w, h, vw, vh;           // tile size, and its size at 100 DPI
  uint8_t *px, *ref, *weight; // source pixels, the same at 100 DPI, and opacity at 100 DPI
} Tile;

static uint8_t *cut(const uint8_t *px, int iw, int c, int x, int y, int w, int h) {
  uint8_t *t = malloc((size_t)w * h * c);
  for (int r = 0; r < h; r++) memcpy(t + (size_t)r * w * c, px + ((size_t)(y + r) * iw + x) * c, (size_t)w * c);
  return t;
}

static uint8_t *view(const uint8_t *px, int w, int h, int c, int vw, int vh) {
  uint8_t *v = malloc((size_t)vw * vh * c);
  if (vw == w && vh == h) memcpy(v, px, (size_t)w * h * c); else k_downscale(px, w, h, c, v, vw, vh);
  return v;
}

static double score(Tile *tiles, int n, int c, int q, int sub420, double *bytes) {
  double se = 0, count = 0;
  *bytes = 0;
  for (int i = 0; i < n; i++) {
    Tile *t = &tiles[i];
    unsigned long len;
    unsigned char *jpg = encode(t->px, t->w, t->h, c, q, sub420, 0, 0, &len);
    *bytes += len;
    uint8_t *dec = malloc((size_t)t->w * t->h * c);
    decode_own(jpg, len, dec, t->w, c);
    free(jpg);
    uint8_t *got = view(dec, t->w, t->h, c, t->vw, t->vh);
    free(dec);
    size_t total = (size_t)t->vw * t->vh * c;
    if (!t->weight) {
      uint64_t s = 0;
      for (size_t k = 0; k < total; k++) { int d = got[k] - t->ref[k]; s += (uint32_t)(d * d); }
      se += (double)s;
    } else {
      // Composited over the page, a pixel's visible error is its opacity times its difference.
      for (size_t k = 0; k < total; k++) { double d = (got[k] - t->ref[k]) * (t->weight[k / c] / 255.0); se += d * d; }
    }
    count += (double)total;
    free(got);
  }
  return se == 0 ? 99 : 10 * log10(255.0 * 255.0 * count / se);
}

// Encodes at the lowest quality whose PSNR reaches `target` dB once source and result are both
// scaled down by `factor` (to 100 DPI). Large images are measured on a 3 x 3 grid of tiles. Each
// step interpolates between the qualities already measured. Returns 0 with *len = 1 when no JPEG
// that is good enough would be smaller than `beat` bytes (0 = no limit).
EXPORT(jpeg_at_target) unsigned char *k_jpeg_at_target(const uint8_t *px, int w, int h, int c, const uint8_t *alpha, double factor, double target,
                                                       int min, int max, int guess, int sub420, double beat, unsigned long *len, int *quality) {
  Tile tiles[MAX_TILES];
  int n = 0;
  double f = factor > 1.15 ? factor : 1;
  int whole = (double)w * h <= 900000;
  int size = 304;
  if (w < size) size = w;
  if (h < size) size = h;
  size &= ~15;
  if (size < 16) whole = 1;
  for (int gy = 0; gy < (whole ? 1 : 3); gy++) for (int gx = 0; gx < (whole ? 1 : 3); gx++) {
    Tile *t = &tiles[n++];
    int x = 0, y = 0;
    t->w = w; t->h = h;
    if (!whole) {
      t->w = t->h = size;
      x = (int)((w - size) * (gx + 0.5) / 3 / 16) * 16;
      y = (int)((h - size) * (gy + 0.5) / 3 / 16) * 16;
    }
    t->vw = f > 1 ? (int)(t->w / f + 0.5) : t->w;
    t->vh = f > 1 ? (int)(t->h / f + 0.5) : t->h;
    if (t->vw < 1) t->vw = 1;
    if (t->vh < 1) t->vh = 1;
    t->px = cut(px, w, c, x, y, t->w, t->h);
    t->ref = view(t->px, t->w, t->h, c, t->vw, t->vh);
    t->weight = NULL;
    if (alpha) {
      uint8_t *a = cut(alpha, w, 1, x, y, t->w, t->h);
      t->weight = view(a, t->w, t->h, 1, t->vw, t->vh);
      free(a);
    }
  }
  // Tiles stand for the whole image. The bound is loose (half) there, because detail may sit elsewhere.
  double scale = whole ? 0.9 : 0.5 * ((double)w * h) / ((double)size * size * 9);
  if (beat > 0) {
    // Even the lowest quality may already be too big, which takes no decoding to find out.
    double bytes = 0;
    for (int i = 0; i < n; i++) {
      unsigned long l;
      free(encode(tiles[i].px, tiles[i].w, tiles[i].h, c, min, sub420, 0, 0, &l));
      bytes += l;
    }
    if (bytes * scale >= beat) beat = -1;
  }
  // fail = highest quality known to miss the target, pass = lowest known to meet it.
  int fail = min - 1, pass = max + 1, found = beat < 0 ? -1 : 0;
  double fail_at = -1, pass_at = -1;
  int q = guess >= min && guess <= max ? guess : (int)floor(min + (max - min) * 0.4 + 0.5);
  while (!found) {
    double bytes, got = score(tiles, n, c, q, sub420, &bytes);
    if (got >= target) { pass = q; pass_at = got; }
    else {
      fail = q; fail_at = got;
      // Higher quality only adds bytes. The final progressive file is up to about 10% smaller.
      if (beat > 0 && bytes * scale >= beat) { found = -1; break; }
      // Far out of reach: measuring the top quality would not change the answer.
      if (q + (target - got) * 14 > max + 10) { found = max; break; }
    }
    if (pass <= min) { found = min; break; }
    if (fail >= max) { found = max; break; }
    if (pass <= max && pass - fail <= 2) { found = pass; break; }
    int next;
    if (fail_at < 0) { double s = ceil((pass_at - target) * 14); next = pass - (s > 6 ? (int)s : 6); }
    else if (pass_at < 0) { double s = ceil((target - fail_at) * 14); next = fail + (s > 6 ? (int)s : 6); }
    else next = (int)ceil(fail + (pass - fail) * (target - fail_at) / (pass_at - fail_at));
    // Strictly inside the bracket, so every step shrinks it.
    if (next > pass - 1) next = pass - 1;
    if (next > max) next = max;
    if (next < fail + 1) next = fail + 1;
    if (next < min) next = min;
    q = next;
  }
  for (int i = 0; i < n; i++) { free(tiles[i].px); free(tiles[i].ref); free(tiles[i].weight); }
  if (found < 0) { *len = 1; return NULL; }
  *quality = found;
  return encode(px, w, h, c, found, sub420, 1, 0, len);
}

// ---------------------------------------------------------------------------
// zlib
// ---------------------------------------------------------------------------

EXPORT(zlib_pack) uint8_t *k_zlib_pack(const uint8_t *in, size_t n, int level, size_t *len) {
  struct libdeflate_compressor *c = libdeflate_alloc_compressor(level);
  size_t cap = libdeflate_zlib_compress_bound(c, n);
  uint8_t *out = malloc(cap);
  *len = libdeflate_zlib_compress(c, in, n, out, cap);
  libdeflate_free_compressor(c);
  return out;
}

// Inflates zlib data of unknown size, starting from a guess. 0 when the data is damaged.
EXPORT(zlib_unpack) uint8_t *k_zlib_unpack(const uint8_t *in, size_t n, size_t guess, size_t *len) {
  struct libdeflate_decompressor *d = libdeflate_alloc_decompressor();
  uint8_t *out = NULL;
  for (size_t cap = guess > 1024 ? guess : 1024; cap <= 1500000000u; cap *= 2) {
    out = malloc(cap);
    if (!out) break;
    enum libdeflate_result r = libdeflate_zlib_decompress(d, in, n, out, cap, len);
    if (r == LIBDEFLATE_SUCCESS) break;
    free(out);
    out = NULL;
    if (r != LIBDEFLATE_INSUFFICIENT_SPACE) break;
  }
  libdeflate_free_decompressor(d);
  return out;
}
