// Sample handling between decoding and encoding: unpacking PDF samples, flattening hidden pixels,
// telling graphics from photos, palettes, and PNG-filtered Flate data.
// Conversions match the TypeScript engine they came from: same rounding, same order.
#include "kernel.h"
#include "libdeflate.h"

static inline int clamp8(double v) { return v < 0 ? 0 : v > 255 ? 255 : (int)v; }

// Samples of any depth to one byte each. With a table, samples are indexes into entries of n bytes.
EXPORT(unpack) uint8_t *k_unpack(const uint8_t *raw, int w, int h, int comps, int bpc, const uint8_t *table, int n, int hival) {
  int row = (int)(((int64_t)w * comps * bpc + 7) / 8), per = w * comps;
  int out = table ? w * n : per;
  uint8_t *o = malloc((size_t)out * h), *line = malloc(per);
  for (int y = 0; y < h; y++) {
    const uint8_t *s = raw + (size_t)y * row;
    uint8_t *d = o + (size_t)y * out, *l = table ? line : d;
    if (bpc == 8) memcpy(l, s, per);
    else if (bpc == 16) for (int i = 0; i < per; i++) l[i] = s[i * 2];
    else for (int i = 0, m = (1 << bpc) - 1; i < per; i++) { int bit = i * bpc; l[i] = s[bit >> 3] >> (8 - bpc - (bit & 7)) & m; }
    if (table) for (int i = 0; i < w; i++) { const uint8_t *e = table + (l[i] < hival ? l[i] : hival) * n; for (int k = 0; k < n; k++) d[i * n + k] = e[k]; }
  }
  free(line);
  return o;
}

// Gray to RGB, stored CMYK to inverted C, M, Y (4 to 3), one channel of many (to 1, luma = -1 - channel),
// or any layout to gray by brightness (luma = 1).
EXPORT(convert) uint8_t *k_convert(const uint8_t *s, int px, int from, int to, int luma) {
  uint8_t *d = malloc((size_t)px * to);
  if (to == 3 && from == 4) { for (int i = 0; i < px; i++) for (int k = 0; k < 3; k++) d[i * 3 + k] = 255 - s[i * 4 + k]; return d; }
  if (to == 3) { for (int i = 0; i < px; i++) d[i * 3] = d[i * 3 + 1] = d[i * 3 + 2] = s[i]; return d; }
  if (luma < 0) { for (int i = 0; i < px; i++) d[i] = s[i * from - 1 - luma]; return d; }
  for (int i = 0; i < px; i++, s += from) {
    int r = s[0], g = s[1], b = s[2];
    if (from == 4) {
      int k = s[3];
      r = r + k > 255 ? 0 : 255 - r - k; g = g + k > 255 ? 0 : 255 - g - k; b = b + k > 255 ? 0 : 255 - b - k;
    }
    d[i] = (uint8_t)(0.299 * r + 0.587 * g + 0.114 * b + 0.5);
  }
  return d;
}

// Replaces pixels the mask hides completely with the mean of the visible pixels in their 16 x 16
// block (one 4:2:0 unit), or of the whole image when the block has none. In place.
EXPORT(fill_hidden) void k_fill_hidden(uint8_t *d, int w, int h, int c, const uint8_t *alpha) {
  size_t px = (size_t)w * h, shown = 0;
  double all[4] = {0};
  for (size_t p = 0; p < px; p++) if (alpha[p]) { shown++; for (int k = 0; k < c; k++) all[k] += d[p * c + k]; }
  if (shown == 0 || shown == px) return;
  for (int by = 0; by < h; by += 16) for (int bx = 0; bx < w; bx += 16) {
    int ey = by + 16 < h ? by + 16 : h, ex = bx + 16 < w ? bx + 16 : w, n = 0, hid = 0, sum[4] = {0};
    for (int y = by; y < ey; y++) for (int x = bx; x < ex; x++) {
      size_t p = (size_t)y * w + x;
      if (!alpha[p]) { hid++; continue; }
      for (int k = 0; k < c; k++) sum[k] += d[p * c + k];
      n++;
    }
    if (!hid) continue;
    uint8_t mean[4];
    for (int k = 0; k < c; k++) mean[k] = (uint8_t)((n ? (double)sum[k] / n : all[k] / shown) + 0.5);
    for (int y = by; y < ey; y++) for (int x = bx; x < ex; x++) {
      size_t p = (size_t)y * w + x;
      if (!alpha[p]) for (int k = 0; k < c; k++) d[p * c + k] = mean[k];
    }
  }
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

// Distinct RGB colours with their pixel counts, in order of first appearance.
typedef struct { uint32_t *slot, *color, *count; int n, bits; } Colors;

static inline uint32_t hash(uint32_t v, int bits) { return v * 2654435769u >> (32 - bits); }

static void grow(Colors *t) {
  t->bits++;
  free(t->slot);
  t->slot = calloc((size_t)1 << t->bits, 4);
  t->color = realloc(t->color, (size_t)2 << t->bits);
  t->count = realloc(t->count, (size_t)2 << t->bits);
  uint32_t mask = (1u << t->bits) - 1;
  for (int i = 0; i < t->n; i++) {
    uint32_t h = hash(t->color[i], t->bits);
    while (t->slot[h]) h = (h + 1) & mask;
    t->slot[h] = i + 1;
  }
}

static inline int find(const Colors *t, uint32_t v) {
  uint32_t h = hash(v, t->bits), mask = (1u << t->bits) - 1;
  while (t->slot[h]) { if (t->color[t->slot[h] - 1] == v) return t->slot[h] - 1; h = (h + 1) & mask; }
  return -1 - (int)h;
}

static inline uint32_t rgb(const uint8_t *p) { return (uint32_t)p[0] << 16 | p[1] << 8 | p[2]; }

// Stops with n = limit + 1 when there are more than `limit` colours.
static Colors colors_of(const uint8_t *d, size_t px, int limit) {
  Colors t = {0};
  t.bits = 11;
  grow(&t);
  uint32_t last = 0xffffffff;
  int at = 0;
  for (size_t p = 0; p < px; p++, d += 3) {
    uint32_t v = rgb(d);
    if (v == last) { t.count[at]++; continue; }
    last = v;
    at = find(&t, v);
    if (at < 0) {
      if (t.n >= limit) { t.n = limit + 1; return t; }
      t.slot[-1 - at] = t.n + 1;
      at = t.n++;
      t.color[at] = v;
      t.count[at] = 0;
      if (t.n * 2 >= 1 << t.bits) grow(&t);
    }
    t.count[at]++;
  }
  return t;
}

static void colors_end(Colors *t) { free(t->slot); free(t->color); free(t->count); }

// The number of distinct colours when it is small (gray 16, RGB 4096), -1 when there are more but
// most neighbouring pixels are equal, and -2 for photos.
EXPORT(flatness) int k_flatness(const uint8_t *d, int w, int h, int c) {
  size_t px = (size_t)w * h;
  if (c == 1) {
    int seen[256] = {0}, n = 0;
    for (size_t p = 0; p < px && n <= 16; p++) if (!seen[d[p]]) { seen[d[p]] = 1; n++; }
    if (n <= 16) return n;
  } else {
    Colors t = colors_of(d, px, 4096);
    colors_end(&t);
    if (t.n <= 4096) return t.n;
  }
  int step = h / 200 > 1 ? h / 200 : 1;
  size_t same = 0, total = 0;
  for (int y = 0; y < h; y += step) {
    const uint8_t *r = d + (size_t)y * w * c;
    for (int x = 1; x < w; x++, r += c) same += c == 1 ? r[0] == r[1] : r[0] == r[3] && r[1] == r[4] && r[2] == r[5];
    total += w - 1;
  }
  return total && (double)same / total > 0.6 ? -1 : -2;
}

// ---------------------------------------------------------------------------
// Flate images
// ---------------------------------------------------------------------------

// An image ready for PNG-style compression: 8-bit samples or palette indexes.
typedef struct {
  uint8_t *px;
  int w, h, c;      // c = bytes per pixel in px
  int depth;        // fewest bits that hold the samples
  int colors;       // palette entries, 0 = none
  uint8_t palette[768];
} Flat;

EXPORT(flat_free) void k_flat_free(Flat *f) { if (f) { free(f->px); free(f); } }

static int depth_for(int colors) { return colors <= 2 ? 1 : colors <= 4 ? 2 : colors <= 16 ? 4 : 8; }

// Orders a palette by brightness, so neighbouring indexes are similar colours. rank: old index to new.
static void order_palette(const uint32_t *color, int n, uint8_t *rank, uint8_t *palette) {
  int idx[256];
  for (int i = 0; i < n; i++) {
    uint32_t v = color[i];
    int l = (v >> 16) * 299 + (v >> 8 & 255) * 587 + (v & 255) * 114, j = i;
    for (; j > 0; j--) { uint32_t u = color[idx[j - 1]]; if ((int)((u >> 16) * 299 + (u >> 8 & 255) * 587 + (u & 255) * 114) <= l) break; idx[j] = idx[j - 1]; }
    idx[j] = i;
  }
  for (int i = 0; i < n; i++) {
    uint32_t v = color[idx[i]];
    rank[idx[i]] = i;
    palette[i * 3] = v >> 16; palette[i * 3 + 1] = v >> 8; palette[i * 3 + 2] = v;
  }
}

// The exact image in its smallest form: gray when all pixels are, a palette for up to 256 colours.
// `indexed` allows a palette; a mask must stay gray.
EXPORT(flat_exact) Flat *k_flat_exact(const uint8_t *d, int w, int h, int c, int indexed) {
  size_t px = (size_t)w * h;
  Flat *f = calloc(1, sizeof(Flat));
  f->w = w; f->h = h; f->c = c; f->depth = 8;
  if (c == 3) {
    Colors t = colors_of(d, px, 256);
    int few = t.n <= 256, gray = few;
    for (int i = 0; gray && i < t.n; i++) { uint32_t v = t.color[i]; if ((v & 255) != (v >> 8 & 255) || (v & 255) != v >> 16) gray = 0; }
    if (gray) {
      f->c = 1;
      f->px = malloc(px);
      for (size_t p = 0; p < px; p++) f->px[p] = d[p * 3];
    } else if (few && indexed) {
      uint8_t rank[256];
      order_palette(t.color, t.n, rank, f->palette);
      f->colors = t.n; f->c = 1; f->depth = depth_for(t.n);
      f->px = malloc(px);
      uint32_t last = 0xffffffff;
      for (size_t p = 0; p < px; p++) { uint32_t v = rgb(d + p * 3); f->px[p] = v == last ? f->px[p - 1] : rank[find(&t, v)]; last = v; }
    }
    colors_end(&t);
    if (!f->px) { f->px = malloc(px * 3); memcpy(f->px, d, px * 3); return f; }
    if (f->colors) return f;
  } else {
    f->px = malloc(px);
    memcpy(f->px, d, px);
  }
  // Gray: fewer bits when every level exists at that depth, else a palette of 16 levels or fewer.
  int seen[256] = {0}, n = 0, fit = 1;
  for (size_t p = 0; p < px; p++) seen[f->px[p]] = 1;
  for (int v = 0; v < 256; v++) if (seen[v]) { n++; int need = v % 255 == 0 ? 1 : v % 85 == 0 ? 2 : v % 17 == 0 ? 4 : 8; if (need > fit) fit = need; }
  if (indexed && depth_for(n) < fit) {
    uint8_t rank[256];
    int k = 0;
    for (int v = 0; v < 256; v++) if (seen[v]) { f->palette[k * 3] = f->palette[k * 3 + 1] = f->palette[k * 3 + 2] = v; rank[v] = k++; }
    for (size_t p = 0; p < px; p++) f->px[p] = rank[f->px[p]];
    f->colors = n;
    f->depth = depth_for(n);
  } else f->depth = fit;
  return f;
}

typedef struct { float c, v[3]; } Bucket;

static void sort_buckets(Bucket *a, int n, int axis, Bucket *tmp) {
  if (n < 2) return;
  int m = n / 2;
  sort_buckets(a, m, axis, tmp);
  sort_buckets(a + m, n - m, axis, tmp);
  memcpy(tmp, a, sizeof(Bucket) * m);
  for (int i = 0, j = m, k = 0; i < m;) a[k++] = j < n && a[j].v[axis] < tmp[i].v[axis] ? a[j++] : tmp[i++];
}

typedef struct { float v[3][256]; int n; } Centers;

static int nearest(const Centers *t, float r, float g, float b, float *dist) {
  v128_t R = wasm_f32x4_splat(r), G = wasm_f32x4_splat(g), B = wasm_f32x4_splat(b);
  v128_t low = wasm_f32x4_splat(1e9f), at = wasm_i32x4_splat(0), i4 = wasm_i32x4_make(0, 1, 2, 3);
  for (int i = 0; i < t->n; i += 4, i4 = wasm_i32x4_add(i4, wasm_i32x4_splat(4))) {
    v128_t x = wasm_f32x4_sub(wasm_v128_load(t->v[0] + i), R), y = wasm_f32x4_sub(wasm_v128_load(t->v[1] + i), G), z = wasm_f32x4_sub(wasm_v128_load(t->v[2] + i), B);
    v128_t e = wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(x, x), wasm_f32x4_mul(y, y)), wasm_f32x4_mul(z, z));
    v128_t lt = wasm_f32x4_lt(e, low);
    low = wasm_v128_bitselect(e, low, lt);
    at = wasm_v128_bitselect(i4, at, lt);
  }
  float l[4]; int a[4];
  wasm_v128_store(l, low); wasm_v128_store(a, at);
  int best = 0;
  for (int i = 1; i < 4; i++) if (l[i] < l[best] || (l[i] == l[best] && a[i] < a[best])) best = i;
  *dist = l[best];
  return a[best];
}

// At most 256 colours for an RGB image: median cut, then k-means. 0 when the PSNR is below `floor`.
EXPORT(flat_quantized) Flat *k_flat_quantized(const uint8_t *d, int w, int h, double floor) {
  size_t px = (size_t)w * h;
  Colors t = colors_of(d, px, 0x7ffffffe);
  // Buckets of 6 bits per channel with exact averages.
  int *where = calloc(1 << 18, sizeof(int)), n = 0;
  Bucket *all = malloc(sizeof(Bucket) * (t.n < 1 << 18 ? t.n + 1 : 1 << 18)), *tmp = NULL;
  double (*sum)[4] = malloc(sizeof(double[4]) * (t.n < 1 << 18 ? t.n + 1 : 1 << 18));
  for (int i = 0; i < t.n; i++) {
    uint32_t v = t.color[i];
    int r = v >> 16, g = v >> 8 & 255, b = v & 255, key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
    if (!where[key]) { where[key] = ++n; memset(sum[n - 1], 0, sizeof(double[4])); }
    double *s = sum[where[key] - 1], c = t.count[i];
    s[0] += c; s[1] += r * c; s[2] += g * c; s[3] += b * c;
  }
  for (int i = 0; i < n; i++) { all[i].c = (float)sum[i][0]; for (int k = 0; k < 3; k++) all[i].v[k] = (float)(sum[i][k + 1] / sum[i][0]); }
  free(where); free(sum);
  tmp = malloc(sizeof(Bucket) * (n + 1));
  struct { int at, n, axis; double weight; } box[256];
  int boxes = 0, fresh[2] = {0, -1};
  box[boxes++].at = 0; box[0].n = n;
  while (1) {
    for (int f = 0; f < 2; f++) {
      int i = fresh[f];
      if (i < 0) continue;
      float lo[3] = {255, 255, 255}, hi[3] = {0, 0, 0}, range = 0;
      double count = 0;
      for (int j = box[i].at; j < box[i].at + box[i].n; j++) { count += all[j].c; for (int k = 0; k < 3; k++) { float v = all[j].v[k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
      for (int k = 2; k >= 0; k--) if (hi[k] - lo[k] >= range) { range = hi[k] - lo[k]; box[i].axis = k; }
      box[i].weight = box[i].n < 2 ? 0 : range * sqrt(count);
    }
    if (boxes == 256) break;
    int b = -1;
    double best = 0;
    for (int i = 0; i < boxes; i++) if (box[i].weight > best) { best = box[i].weight; b = i; }
    if (b < 0) break;
    Bucket *it = all + box[b].at;
    int m = box[b].n, cut = 1;
    sort_buckets(it, m, box[b].axis, tmp);
    double total = 0, acc = 0;
    for (int i = 0; i < m; i++) total += it[i].c;
    for (int i = 0; i < m - 1; i++) { acc += it[i].c; if (acc >= total / 2) { cut = i + 1; break; } }
    box[boxes].at = box[b].at + cut;
    box[boxes].n = m - cut;
    box[b].n = cut;
    fresh[0] = b; fresh[1] = boxes++;
  }
  Centers ce = { .n = boxes };
  for (int k = 0; k < 3; k++) for (int i = 0; i < 256; i++) ce.v[k][i] = 1e6f;
  for (int i = 0; i < boxes; i++) {
    double s[4] = {0};
    for (int j = box[i].at; j < box[i].at + box[i].n; j++) { s[3] += all[j].c; for (int k = 0; k < 3; k++) s[k] += (double)all[j].v[k] * all[j].c; }
    for (int k = 0; k < 3; k++) ce.v[k][i] = (float)(s[k] / s[3]);
  }
  for (int iter = 0; iter < 6; iter++) {
    static double s[256][4];
    memset(s, 0, sizeof s);
    for (int j = 0; j < n; j++) {
      float e;
      double *q = s[nearest(&ce, all[j].v[0], all[j].v[1], all[j].v[2], &e)], c = all[j].c;
      for (int k = 0; k < 3; k++) q[k] += all[j].v[k] * c;
      q[3] += c;
    }
    for (int i = 0; i < boxes; i++) if (s[i][3]) for (int k = 0; k < 3; k++) ce.v[k][i] = (float)(s[i][k] / s[i][3]);
  }
  free(all); free(tmp);
  uint32_t pal[256];
  for (int i = 0; i < boxes; i++) {
    pal[i] = 0;
    for (int k = 0; k < 3; k++) { int v = (int)(ce.v[k][i] + 0.5f); ce.v[k][i] = v; pal[i] = pal[i] << 8 | v; }
  }
  Flat *f = calloc(1, sizeof(Flat));
  uint8_t rank[256], *map = malloc(t.n + 1);
  order_palette(pal, boxes, rank, f->palette);
  double se = 0;
  for (int i = 0; i < t.n; i++) {
    uint32_t v = t.color[i];
    float e;
    map[i] = rank[nearest(&ce, v >> 16, v >> 8 & 255, v & 255, &e)];
    se += (double)e * t.count[i];
  }
  if (se > 0 && 10 * log10(255.0 * 255.0 * px * 3 / se) < floor) { free(f); f = NULL; }
  else {
    f->w = w; f->h = h; f->c = 1; f->colors = boxes; f->depth = depth_for(boxes);
    f->px = malloc(px);
    uint32_t last = 0xffffffff;
    for (size_t p = 0; p < px; p++) { uint32_t v = rgb(d + p * 3); f->px[p] = v == last ? f->px[p - 1] : map[find(&t, v)]; last = v; }
  }
  free(map);
  colors_end(&t);
  return f;
}

static inline int paeth(int a, int b, int c) {
  int pa = abs(b - c), pb = abs(a - c), pc = abs(a + b - 2 * c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

// Undoes PNG row filters. `bpp` is bytes per whole pixel. Returns 0 on an unknown filter.
EXPORT(unfilter) uint8_t *k_unfilter(const uint8_t *in, int row, int rows, int bpp) {
  uint8_t *zero = calloc(row, 1), *out = malloc((size_t)row * rows);
  for (int y = 0; y < rows; y++) {
    const uint8_t *s = in + (size_t)y * (row + 1);
    uint8_t *d = out + (size_t)y * row;
    const uint8_t *u = y ? d - row : zero;
    int type = *s++, i = 0;
    switch (type) {
      case 0: memcpy(d, s, row); break;
      case 1: memcpy(d, s, bpp); for (i = bpp; i < row; i++) d[i] = s[i] + d[i - bpp]; break;
      case 2: for (; i < row; i++) d[i] = s[i] + u[i]; break;
      case 3: for (; i < bpp; i++) d[i] = s[i] + (u[i] >> 1); for (; i < row; i++) d[i] = s[i] + ((d[i - bpp] + u[i]) >> 1); break;
      case 4: for (; i < bpp; i++) d[i] = s[i] + u[i]; for (; i < row; i++) d[i] = s[i] + paeth(d[i - bpp], u[i], u[i - bpp]); break;
      default: free(zero); free(out); return NULL;
    }
  }
  free(zero);
  return out;
}

static void filter_row(int type, const uint8_t *s, const uint8_t *u, uint8_t *d, int row, int bpp) {
  int i = 0;
  switch (type) {
    case 0: memcpy(d, s, row); break;
    case 1: memcpy(d, s, bpp); for (i = bpp; i < row; i++) d[i] = s[i] - s[i - bpp]; break;
    case 2: for (; i < row; i++) d[i] = s[i] - u[i]; break;
    case 3: for (; i < bpp; i++) d[i] = s[i] - (u[i] >> 1); for (; i < row; i++) d[i] = s[i] - ((s[i - bpp] + u[i]) >> 1); break;
    default:
      for (; i < bpp; i++) d[i] = s[i] - u[i];
      for (; i + 8 <= row; i += 8) {
        v128_t a = wasm_u16x8_load8x8(s + i - bpp), b = wasm_u16x8_load8x8(u + i), c = wasm_u16x8_load8x8(u + i - bpp);
        v128_t bc = wasm_i16x8_sub(b, c), ac = wasm_i16x8_sub(a, c);
        v128_t pa = wasm_i16x8_abs(bc), pb = wasm_i16x8_abs(ac), pc = wasm_i16x8_abs(wasm_i16x8_add(bc, ac));
        v128_t ua = wasm_v128_and(wasm_i16x8_le(pa, pb), wasm_i16x8_le(pa, pc));
        v128_t p = wasm_v128_bitselect(a, wasm_v128_bitselect(b, c, wasm_i16x8_le(pb, pc)), ua);
        v128_t r = wasm_v128_and(wasm_i16x8_sub(wasm_u16x8_load8x8(s + i), p), wasm_i16x8_splat(255));
        wasm_v128_store64_lane(d + i, wasm_u8x16_narrow_i16x8(r, r), 0);
      }
      for (; i < row; i++) d[i] = s[i] - paeth(s[i - bpp], u[i], u[i - bpp]);
  }
}

// Row costs: the sum of absolute differences suits photos, entropy suits graphics.
static uint32_t sum_abs(const uint8_t *d, int n) {
  uint32_t s = 0;
  for (int i = 0; i < n; i++) { int8_t v = (int8_t)d[i]; s += v < 0 ? -v : v; }
  return s;
}

static float entropy(const uint8_t *d, int n, const float *nlog) {
  uint32_t h[256] = {0};
  float s = 0;
  for (int i = 0; i < n; i++) h[d[i]]++;
  for (int i = 0; i < 256; i++) s -= nlog[h[i]];
  return s;
}

// Number of different byte pairs.
static int pairs(const uint8_t *d, int n) {
  static uint64_t seen[1024];
  memset(seen, 0, sizeof seen);
  int count = 0;
  for (int i = 1; i < n; i++) {
    uint32_t p = d[i - 1] << 8 | d[i];
    count += ~seen[p >> 6] >> (p & 63) & 1;
    seen[p >> 6] |= 1ull << (p & 63);
  }
  return count;
}

// How rows get their filters: none, or per row the least absolute sum, entropy or pairs, or one filter.
enum { NONE, SUMS, ENTROPY, UP, SUB, PAETH, PAIRS, STRATEGIES };

static void filter_all(const uint8_t *px, int row, int rows, int bpp, int st, uint8_t *out, uint8_t *line, const uint8_t *zero, const float *nlog) {
  static const int fixed[STRATEGIES] = { 0, 0, 0, 2, 1, 4, 0 };
  for (int y = 0; y < rows; y++) {
    const uint8_t *s = px + (size_t)y * row, *u = y ? s - row : zero;
    uint8_t *d = out + (size_t)y * (row + 1);
    if (st != SUMS && st != ENTROPY && st != PAIRS) { d[0] = fixed[st]; filter_row(d[0], s, u, d + 1, row, bpp); continue; }
    float low = INFINITY;
    for (int type = 0; type < 5; type++) {
      filter_row(type, s, u, line, row, bpp);
      float cost = st == SUMS ? (float)sum_abs(line, row) : st == PAIRS ? (float)pairs(line, row) : entropy(line, row, nlog);
      if (cost < low) { low = cost; d[0] = type; memcpy(d + 1, line, row); }
    }
  }
}

static uint8_t *pack_bits(const Flat *f, int depth, int *row) {
  *row = (f->w * depth + 7) / 8;
  uint8_t *o = calloc((size_t)*row * f->h, 1);
  // Gray levels scale down to the depth; palette indexes are used as they are.
  int div = f->colors ? 1 : 255 / ((1 << depth) - 1);
  for (int y = 0; y < f->h; y++) for (int x = 0; x < f->w; x++) o[(size_t)y * *row + (x * depth >> 3)] |= f->px[(size_t)y * f->w + x] / div << (8 - depth - (x * depth & 7));
  return o;
}

// Filters and compresses a Flat: the data of a PDF image with /Predictor 15. Every strategy in the
// bit mask is tried at `trial`, at the packed depth and at 8 bits, and the best is compressed at
// `level`. info gets the bit depth, the palette size and the palette's address.
EXPORT(flat_pack) uint8_t *k_flat_pack(const Flat *f, int strategies, int trial, int level, size_t *len, int *info) {
  uint8_t *best = NULL, *packed = NULL;
  size_t best_len = SIZE_MAX, best_size = 0;
  int wide = f->w * f->c, best_depth = 8;
  size_t full = (size_t)(wide + 1) * f->h;
  uint8_t *cur = malloc(full), *line = malloc(wide + 1), *zero = calloc(wide + 1, 1);
  float *nlog = malloc(sizeof(float) * (wide + 2));
  nlog[0] = 0;
  for (int i = 1; i <= wide; i++) nlog[i] = i * log2f((float)i);
  struct libdeflate_compressor *z = libdeflate_alloc_compressor(trial);
  size_t cap = libdeflate_zlib_compress_bound(z, full);
  uint8_t *tmp = malloc(cap), *kept = NULL;
  for (int pass = f->depth < 8 ? 0 : 1; pass < 2; pass++) {
    int depth = pass ? 8 : f->depth, row = wide;
    const uint8_t *px = f->px;
    if (!pass) px = packed = pack_bits(f, depth, &row);
    size_t size = (size_t)(row + 1) * f->h;
    for (int st = 0; st < STRATEGIES; st++) {
      // Filters rarely help packed bits.
      if (!(strategies >> st & 1) || (!pass && st != NONE && st != ENTROPY && st != UP)) continue;
      filter_all(px, row, f->h, f->c, st, cur, line, zero, nlog);
      size_t l = libdeflate_zlib_compress(z, cur, size, tmp, cap);
      if (!l || l >= best_len) continue;
      best_len = l; best_size = size; best_depth = depth;
      uint8_t *swap = best ? best : malloc(full);
      best = cur; cur = swap;
      if (level <= trial) { swap = kept ? kept : malloc(cap); kept = tmp; tmp = swap; }
    }
  }
  libdeflate_free_compressor(z);
  free(tmp); free(cur); free(line); free(zero); free(nlog); free(packed);
  info[0] = best_depth;
  info[1] = f->colors;
  info[2] = (int)(intptr_t)f->palette;
  info[3] = f->c;
  if (kept) { *len = best_len; free(best); return kept; }
  uint8_t *out = k_zlib_pack(best, best_size, level, len);
  free(best);
  return out;
}

// PSNR in dB between two sample arrays.
EXPORT(psnr) double k_psnr(const uint8_t *a, const uint8_t *b, size_t n) {
  uint64_t s = 0;
  for (size_t i = 0; i < n; i++) { int d = a[i] - b[i]; s += (uint32_t)(d * d); }
  return s ? 10 * log10(255.0 * 255.0 * n / s) : 99;
}
