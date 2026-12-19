// WebAssembly SIMD versions of mozjpeg's hot loops. Each gives exactly the same result as the C
// function it replaces, so files are byte-identical with or without them.
#define jsimd_can_rgb_ycc none_can_rgb_ycc
#define jsimd_rgb_ycc_convert none_rgb_ycc_convert
#define jsimd_can_h2v2_downsample none_can_h2v2_downsample
#define jsimd_h2v2_downsample none_h2v2_downsample
#define jsimd_can_convsamp none_can_convsamp
#define jsimd_convsamp none_convsamp
#define jsimd_can_fdct_islow none_can_fdct_islow
#define jsimd_fdct_islow none_fdct_islow
#define jsimd_can_quantize none_can_quantize
#define jsimd_quantize none_quantize
#define jsimd_can_encode_mcu_AC_first_prepare none_can_first
#define jsimd_encode_mcu_AC_first_prepare none_first
#define jsimd_can_encode_mcu_AC_refine_prepare none_can_refine
#define jsimd_encode_mcu_AC_refine_prepare none_refine
#define jsimd_can_ycc_rgb none_can_ycc_rgb
#define jsimd_ycc_rgb_convert none_ycc_rgb_convert
#define jsimd_can_h2v2_fancy_upsample none_can_h2v2_fancy_upsample
#define jsimd_h2v2_fancy_upsample none_h2v2_fancy_upsample
#define jsimd_can_h2v1_fancy_upsample none_can_h2v1_fancy_upsample
#define jsimd_h2v1_fancy_upsample none_h2v1_fancy_upsample
#define jsimd_can_idct_islow none_can_idct_islow
#define jsimd_idct_islow none_idct_islow
#include "jsimd_none.c"
#undef jsimd_can_ycc_rgb
#undef jsimd_ycc_rgb_convert
#undef jsimd_can_h2v2_fancy_upsample
#undef jsimd_h2v2_fancy_upsample
#undef jsimd_can_h2v1_fancy_upsample
#undef jsimd_h2v1_fancy_upsample
#undef jsimd_can_idct_islow
#undef jsimd_idct_islow
#undef jsimd_can_rgb_ycc
#undef jsimd_rgb_ycc_convert
#undef jsimd_can_h2v2_downsample
#undef jsimd_h2v2_downsample
#undef jsimd_can_convsamp
#undef jsimd_convsamp
#undef jsimd_can_fdct_islow
#undef jsimd_fdct_islow
#undef jsimd_can_quantize
#undef jsimd_quantize
#undef jsimd_can_encode_mcu_AC_first_prepare
#undef jsimd_encode_mcu_AC_first_prepare
#undef jsimd_can_encode_mcu_AC_refine_prepare
#undef jsimd_encode_mcu_AC_refine_prepare
#include <wasm_simd128.h>
#include "jdct.h"
#define LD(p) wasm_v128_load(p)
#define ST(p, v) wasm_v128_store(p, v)

// ---- Colour conversion (RGB only, the one layout the kernel feeds in) ----

int jsimd_can_rgb_ycc(void) { return 1; }

static inline v128_t mac3(v128_t r, v128_t g, v128_t b, int cr, int cg, int cb, int add) {
  v128_t s = wasm_i32x4_add(wasm_i32x4_mul(r, wasm_i32x4_splat(cr)), wasm_i32x4_mul(g, wasm_i32x4_splat(cg)));
  return wasm_u32x4_shr(wasm_i32x4_add(wasm_i32x4_add(s, wasm_i32x4_mul(b, wasm_i32x4_splat(cb))), wasm_i32x4_splat(add)), 16);
}

void jsimd_rgb_ycc_convert(j_compress_ptr cinfo, JSAMPARRAY in, JSAMPIMAGE out, JDIMENSION row, int rows) {
  int w = cinfo->image_width;
  const int half = 1 << 15, chroma = (128 << 16) + half - 1;
  for (; rows-- > 0; row++) {
    const uint8_t *s = *in++;
    uint8_t *y = out[0][row], *u = out[1][row], *v = out[2][row];
    int x = 0;
    for (; x + 16 <= w; x += 16, s += 48) {
      v128_t a = LD(s), b = LD(s + 16), c = LD(s + 32);
      v128_t r = wasm_i8x16_shuffle(wasm_i8x16_shuffle(a, b, 0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 0, 0, 0, 0, 0), c, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 17, 20, 23, 26, 29);
      v128_t g = wasm_i8x16_shuffle(wasm_i8x16_shuffle(a, b, 1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 0, 0, 0, 0, 0), c, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 18, 21, 24, 27, 30);
      v128_t l = wasm_i8x16_shuffle(wasm_i8x16_shuffle(a, b, 2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 0, 0, 0, 0, 0, 0), c, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 16, 19, 22, 25, 28, 31);
      v128_t Y[4], U[4], V[4];
      for (int k = 0; k < 4; k++) {
        v128_t r16 = k < 2 ? wasm_u16x8_extend_low_u8x16(r) : wasm_u16x8_extend_high_u8x16(r);
        v128_t g16 = k < 2 ? wasm_u16x8_extend_low_u8x16(g) : wasm_u16x8_extend_high_u8x16(g);
        v128_t b16 = k < 2 ? wasm_u16x8_extend_low_u8x16(l) : wasm_u16x8_extend_high_u8x16(l);
        v128_t R = k & 1 ? wasm_u32x4_extend_high_u16x8(r16) : wasm_u32x4_extend_low_u16x8(r16);
        v128_t G = k & 1 ? wasm_u32x4_extend_high_u16x8(g16) : wasm_u32x4_extend_low_u16x8(g16);
        v128_t B = k & 1 ? wasm_u32x4_extend_high_u16x8(b16) : wasm_u32x4_extend_low_u16x8(b16);
        Y[k] = mac3(R, G, B, 19595, 38470, 7471, half);
        U[k] = mac3(R, G, B, -11059, -21709, 32768, chroma);
        V[k] = mac3(R, G, B, 32768, -27439, -5329, chroma);
      }
#define PACK(q) wasm_u8x16_narrow_i16x8(wasm_i16x8_narrow_i32x4(q[0], q[1]), wasm_i16x8_narrow_i32x4(q[2], q[3]))
      ST(y + x, PACK(Y));
      ST(u + x, PACK(U));
      ST(v + x, PACK(V));
#undef PACK
    }
    for (; x < w; x++, s += 3) {
      int r = s[0], g = s[1], b = s[2];
      y[x] = (19595 * r + 38470 * g + 7471 * b + half) >> 16;
      u[x] = (-11059 * r - 21709 * g + 32768 * b + chroma) >> 16;
      v[x] = (32768 * r - 27439 * g - 5329 * b + chroma) >> 16;
    }
  }
}

int jsimd_can_h2v2_downsample(void) { return 1; }

void jsimd_h2v2_downsample(j_compress_ptr cinfo, jpeg_component_info *comp, JSAMPARRAY in, JSAMPARRAY out) {
  int cols = comp->width_in_blocks * DCTSIZE, w = cinfo->image_width;
  // Repeat the last column so the width is a whole number of blocks.
  for (int r = 0; r < cinfo->max_v_samp_factor; r++) if (cols * 2 > w) memset(in[r] + w, in[r][w - 1], cols * 2 - w);
  const v128_t bias = wasm_i32x4_splat(0x00020001);
  for (int r = 0; r < comp->v_samp_factor; r++) {
    const uint8_t *a = in[r * 2], *b = in[r * 2 + 1];
    for (int x = 0; x < cols; x += 8) {
      v128_t s = wasm_i16x8_add(wasm_u16x8_extadd_pairwise_u8x16(LD(a + x * 2)), wasm_u16x8_extadd_pairwise_u8x16(LD(b + x * 2)));
      s = wasm_u16x8_shr(wasm_i16x8_add(s, bias), 2);
      wasm_v128_store64_lane(out[r] + x, wasm_u8x16_narrow_i16x8(s, s), 0);
    }
  }
}

// ---- Forward DCT ----

int jsimd_can_convsamp(void) { return 1; }

void jsimd_convsamp(JSAMPARRAY rows, JDIMENSION col, DCTELEM *w) {
  for (int i = 0; i < 8; i++) ST(w + i * 8, wasm_i16x8_sub(wasm_u16x8_load8x8(rows[i] + col), wasm_i16x8_splat(128)));
}

int jsimd_can_fdct_islow(void) { return 1; }

static inline void transpose(v128_t *r) {
  v128_t a[8], b[8];
  for (int i = 0; i < 4; i++) {
    a[i * 2] = wasm_i16x8_shuffle(r[i], r[i + 4], 0, 8, 1, 9, 2, 10, 3, 11);
    a[i * 2 + 1] = wasm_i16x8_shuffle(r[i], r[i + 4], 4, 12, 5, 13, 6, 14, 7, 15);
  }
  for (int i = 0; i < 4; i++) {
    b[i * 2] = wasm_i16x8_shuffle(a[i], a[i + 4], 0, 8, 1, 9, 2, 10, 3, 11);
    b[i * 2 + 1] = wasm_i16x8_shuffle(a[i], a[i + 4], 4, 12, 5, 13, 6, 14, 7, 15);
  }
  for (int i = 0; i < 4; i++) {
    r[i * 2] = wasm_i16x8_shuffle(b[i], b[i + 4], 0, 8, 1, 9, 2, 10, 3, 11);
    r[i * 2 + 1] = wasm_i16x8_shuffle(b[i], b[i + 4], 4, 12, 5, 13, 6, 14, 7, 15);
  }
}

// a * ca + b * cb for each lane, rounded and shifted right by n.
#define ROT(a, b, ca, cb, n) ({ \
  v128_t k_ = wasm_i32x4_splat((int)(((uint32_t)(uint16_t)(int16_t)(cb) << 16) | (uint16_t)(int16_t)(ca))); \
  v128_t lo_ = wasm_i32x4_dot_i16x8(wasm_i16x8_shuffle(a, b, 0, 8, 1, 9, 2, 10, 3, 11), k_); \
  v128_t hi_ = wasm_i32x4_dot_i16x8(wasm_i16x8_shuffle(a, b, 4, 12, 5, 13, 6, 14, 7, 15), k_); \
  (Pair){ lo_, hi_ }; })
typedef struct { v128_t lo, hi; } Pair;
static inline v128_t descale(Pair a, Pair b, int n) {
  v128_t r = wasm_i32x4_splat(1 << (n - 1));
  return wasm_i16x8_narrow_i32x4(wasm_i32x4_shr(wasm_i32x4_add(wasm_i32x4_add(a.lo, b.lo), r), n), wasm_i32x4_shr(wasm_i32x4_add(wasm_i32x4_add(a.hi, b.hi), r), n));
}

static inline void fdct_pass(v128_t *d, int second) {
  int n = second ? 15 : 11;
  v128_t t0 = wasm_i16x8_add(d[0], d[7]), t7 = wasm_i16x8_sub(d[0], d[7]);
  v128_t t1 = wasm_i16x8_add(d[1], d[6]), t6 = wasm_i16x8_sub(d[1], d[6]);
  v128_t t2 = wasm_i16x8_add(d[2], d[5]), t5 = wasm_i16x8_sub(d[2], d[5]);
  v128_t t3 = wasm_i16x8_add(d[3], d[4]), t4 = wasm_i16x8_sub(d[3], d[4]);
  v128_t t10 = wasm_i16x8_add(t0, t3), t13 = wasm_i16x8_sub(t0, t3);
  v128_t t11 = wasm_i16x8_add(t1, t2), t12 = wasm_i16x8_sub(t1, t2);
  v128_t e0 = wasm_i16x8_add(t10, t11), e4 = wasm_i16x8_sub(t10, t11);
  if (second) {
    v128_t r = wasm_i16x8_splat(2);
    d[0] = wasm_i16x8_shr(wasm_i16x8_add(e0, r), 2);
    d[4] = wasm_i16x8_shr(wasm_i16x8_add(e4, r), 2);
  } else {
    d[0] = wasm_i16x8_shl(e0, 2);
    d[4] = wasm_i16x8_shl(e4, 2);
  }
  const Pair zero = { wasm_i32x4_splat(0), wasm_i32x4_splat(0) };
  d[2] = descale(ROT(t13, t12, 4433 + 6270, 4433, n), zero, n);
  d[6] = descale(ROT(t13, t12, 4433, 4433 - 15137, n), zero, n);
  // The odd part, with the shared rotations expanded into two products per pair.
  v128_t z3 = wasm_i16x8_add(t4, t6), z4 = wasm_i16x8_add(t5, t7);
  Pair p3 = ROT(z3, z4, 9633 - 16069, 9633, n), p4 = ROT(z3, z4, 9633, 9633 - 3196, n);
  d[7] = descale(ROT(t4, t7, 2446 - 7373, -7373, n), p3, n);
  d[1] = descale(ROT(t4, t7, -7373, 12299 - 7373, n), p4, n);
  d[5] = descale(ROT(t5, t6, 16819 - 20995, -20995, n), p4, n);
  d[3] = descale(ROT(t5, t6, -20995, 25172 - 20995, n), p3, n);
}

void jsimd_fdct_islow(DCTELEM *data) {
  v128_t d[8];
  for (int i = 0; i < 8; i++) d[i] = LD(data + i * 8);
  transpose(d);
  fdct_pass(d, 0);
  transpose(d);
  fdct_pass(d, 1);
  for (int i = 0; i < 8; i++) ST(data + i * 8, d[i]);
}

int jsimd_can_quantize(void) { return 1; }

static inline v128_t mulhi(v128_t a, v128_t b) {
  return wasm_i16x8_shuffle(wasm_u32x4_extmul_low_u16x8(a, b), wasm_u32x4_extmul_high_u16x8(a, b), 1, 3, 5, 7, 9, 11, 13, 15);
}

void jsimd_quantize(JCOEFPTR out, DCTELEM *div, DCTELEM *w) {
  for (int i = 0; i < 64; i += 8) {
    v128_t x = LD(w + i), sign = wasm_i16x8_shr(x, 15), a = wasm_i16x8_abs(x);
    a = mulhi(mulhi(wasm_i16x8_add(a, LD(div + i + 64)), LD(div + i)), LD(div + i + 128));
    ST(out + i, wasm_i16x8_sub(wasm_v128_xor(a, sign), sign));
  }
}

// ---- Progressive scans ----
// Most coefficients are zero, so find the nonzero ones with SIMD and visit only those.

static uint64_t zigzag[8][256]; // natural-order byte of a 64-bit mask to zigzag-order bits

__attribute__((constructor)) static void init_zigzag(void) {
  for (int i = 0; i < 64; i++) {
    int n = jpeg_natural_order[i];
    for (int b = 0; b < 256; b++) if (b >> (n & 7) & 1) zigzag[n >> 3][b] |= 1ull << i;
  }
}

static uint64_t find_nonzero(const JCOEF *block) {
  uint64_t m = 0;
  const v128_t zero = wasm_i16x8_splat(0);
  for (int i = 0; i < 8; i += 2) {
    v128_t a = LD(block + i * 8), b = LD(block + i * 8 + 8);
    if (!wasm_v128_any_true(wasm_v128_or(a, b))) continue;
    uint32_t bits = wasm_i8x16_bitmask(wasm_i8x16_narrow_i16x8(wasm_i16x8_ne(a, zero), wasm_i16x8_ne(b, zero)));
    m |= zigzag[i][bits & 255] | zigzag[i + 1][bits >> 8];
  }
  return m;
}

// The search for the best scan script visits every block many times while its coefficients stay
// the same, so each block's mask is kept. The tag holds the block's address and the encode's number.
#define KEPT (1 << 18)
static uint64_t kept_mask[KEPT];
static uint32_t kept_tag[KEPT], encode_number;

void jsimd_new_encode(void) {
  if (++encode_number < 64) return;
  memset(kept_tag, 0, sizeof kept_tag);
  encode_number = 1;
}

static inline uint64_t nonzero(const JCOEF *block) {
  uint32_t at = (uint32_t)(uintptr_t)block >> 6, i = (at >> 1) & (KEPT - 1), tag = at << 6 | encode_number;
  if (kept_tag[i] == tag) return kept_mask[i];
  kept_tag[i] = tag;
  return kept_mask[i] = find_nonzero(block);
}

static inline uint64_t scan_bits(uint64_t m, const int *order, int Sl) {
  m >>= order - jpeg_natural_order;
  return Sl < 64 ? m & ((1ull << Sl) - 1) : m;
}

int jsimd_can_encode_mcu_AC_first_prepare(void) { return 1; }

void jsimd_encode_mcu_AC_first_prepare(const JCOEF *block, const int *order, int Sl, int Al, UJCOEF *values, size_t *bits) {
  uint64_t set = 0;
  for (uint64_t m = scan_bits(nonzero(block), order, Sl); m; m &= m - 1) {
    int k = __builtin_ctzll(m), v = block[order[k]], mag = (v < 0 ? -v : v) >> Al;
    if (!mag) continue;
    set |= m & -m;
    values[k] = mag;
    values[k + 64] = (UJCOEF)(v < 0 ? ~mag : mag);
  }
  bits[0] = (size_t)set;
  bits[1] = (size_t)(set >> 32);
}

int jsimd_can_encode_mcu_AC_refine_prepare(void) { return 1; }

int jsimd_encode_mcu_AC_refine_prepare(const JCOEF *block, const int *order, int Sl, int Al, UJCOEF *absvalues, size_t *bits) {
  uint64_t set = 0, positive = 0;
  int eob = 0;
  for (uint64_t m = scan_bits(nonzero(block), order, Sl); m; m &= m - 1) {
    int k = __builtin_ctzll(m), v = block[order[k]], mag = (v < 0 ? -v : v) >> Al;
    if (!mag) continue;
    set |= m & -m;
    absvalues[k] = mag;
    if (v >= 0) positive |= m & -m;
    if (mag == 1) eob = k;
  }
  bits[0] = (size_t)set;
  bits[1] = (size_t)(set >> 32);
  bits[2] = (size_t)positive;
  bits[3] = (size_t)(positive >> 32);
  return eob;
}

// ---- Decoder ----

int jsimd_can_idct_islow(void) { return 1; }

static inline void butterfly(v128_t *hi, v128_t *lo, Pair a, Pair b, int n) {
  v128_t r = wasm_i32x4_splat(1 << (n - 1));
  a.lo = wasm_i32x4_add(a.lo, r);
  a.hi = wasm_i32x4_add(a.hi, r);
  *hi = wasm_i16x8_narrow_i32x4(wasm_i32x4_shr(wasm_i32x4_add(a.lo, b.lo), n), wasm_i32x4_shr(wasm_i32x4_add(a.hi, b.hi), n));
  *lo = wasm_i16x8_narrow_i32x4(wasm_i32x4_shr(wasm_i32x4_sub(a.lo, b.lo), n), wasm_i32x4_shr(wasm_i32x4_sub(a.hi, b.hi), n));
}
static inline Pair padd(Pair a, Pair b) { return (Pair){ wasm_i32x4_add(a.lo, b.lo), wasm_i32x4_add(a.hi, b.hi) }; }
static inline Pair psub(Pair a, Pair b) { return (Pair){ wasm_i32x4_sub(a.lo, b.lo), wasm_i32x4_sub(a.hi, b.hi) }; }

static inline void idct_pass(v128_t *d, int n) {
  Pair t2 = ROT(d[2], d[6], 4433, 4433 - 15137, n), t3 = ROT(d[2], d[6], 4433 + 6270, 4433, n);
  Pair t0 = ROT(d[0], d[4], 8192, 8192, n), t1 = ROT(d[0], d[4], 8192, -8192, n);
  v128_t z3 = wasm_i16x8_add(d[7], d[3]), z4 = wasm_i16x8_add(d[5], d[1]);
  Pair p3 = ROT(z3, z4, 9633 - 16069, 9633, n), p4 = ROT(z3, z4, 9633, 9633 - 3196, n);
  Pair o0 = padd(ROT(d[7], d[1], 2446 - 7373, -7373, n), p3), o3 = padd(ROT(d[7], d[1], -7373, 12299 - 7373, n), p4);
  Pair o1 = padd(ROT(d[5], d[3], 16819 - 20995, -20995, n), p4), o2 = padd(ROT(d[5], d[3], -20995, 25172 - 20995, n), p3);
  butterfly(&d[0], &d[7], padd(t0, t3), o3, n);
  butterfly(&d[1], &d[6], padd(t1, t2), o2, n);
  butterfly(&d[2], &d[5], psub(t1, t2), o1, n);
  butterfly(&d[3], &d[4], psub(t0, t3), o0, n);
}

void jsimd_idct_islow(j_decompress_ptr cinfo, jpeg_component_info *comp, JCOEFPTR in, JSAMPARRAY out, JDIMENSION col) {
  const ISLOW_MULT_TYPE *q = (const ISLOW_MULT_TYPE *)comp->dct_table;
  v128_t d[8], ac = wasm_v128_or(LD(in + 8), LD(in + 16));
  for (int i = 3; i < 8; i++) ac = wasm_v128_or(ac, LD(in + i * 8));
  v128_t top = LD(in);
  int flat_columns = !wasm_v128_any_true(ac);
  if (flat_columns && !wasm_v128_any_true(wasm_i16x8_replace_lane(top, 0, 0))) {
    // Only the block's mean is set.
    int v = (((int16_t)(in[0] * q[0]) * 4 + 16) >> 5) + 128;
    v128_t px = wasm_u8x16_splat(v < 0 ? 0 : v > 255 ? 255 : v);
    for (int i = 0; i < 8; i++) wasm_v128_store64_lane(out[i] + col, px, 0);
    return;
  }
  if (flat_columns) {
    v128_t v = wasm_i16x8_shl(wasm_i16x8_mul(top, LD(q)), 2);
    for (int i = 0; i < 8; i++) d[i] = v;
  } else {
    for (int i = 0; i < 8; i++) d[i] = wasm_i16x8_mul(LD(in + i * 8), LD(q + i * 8));
    idct_pass(d, 11);
  }
  transpose(d);
  idct_pass(d, 18);
  transpose(d);
  const v128_t mid = wasm_i8x16_splat(-128);
  for (int i = 0; i < 8; i += 2) {
    v128_t px = wasm_v128_xor(wasm_i8x16_narrow_i16x8(d[i], d[i + 1]), mid);
    wasm_v128_store64_lane(out[i] + col, px, 0);
    wasm_v128_store64_lane(out[i + 1] + col, px, 1);
  }
}

int jsimd_can_h2v2_fancy_upsample(void) { return 1; }
int jsimd_can_h2v1_fancy_upsample(void) { return 1; }

// s holds n values with one copy of the edge value on each side.
static inline void spread(const uint16_t *s, uint8_t *out, int n, int near, int left, int right, int shift) {
  int i = 0;
  for (; i + 8 <= n; i += 8) {
    v128_t t = wasm_i16x8_mul(LD(s + i), wasm_i16x8_splat(near));
    v128_t a = wasm_u16x8_shr(wasm_i16x8_add(wasm_i16x8_add(t, LD(s + i - 1)), wasm_i16x8_splat(left)), shift);
    v128_t b = wasm_u16x8_shr(wasm_i16x8_add(wasm_i16x8_add(t, LD(s + i + 1)), wasm_i16x8_splat(right)), shift);
    ST(out + i * 2, wasm_v128_or(a, wasm_i16x8_shl(b, 8)));
  }
  for (; i < n; i++) {
    out[i * 2] = (s[i] * near + s[i - 1] + left) >> shift;
    out[i * 2 + 1] = (s[i] * near + s[i + 1] + right) >> shift;
  }
}

static uint16_t columns[65536 + 2];

void jsimd_h2v2_fancy_upsample(j_decompress_ptr cinfo, jpeg_component_info *comp, JSAMPARRAY in, JSAMPARRAY *out) {
  int n = comp->downsampled_width;
  uint16_t *s = columns + 1;
  for (int r = 0; r < cinfo->max_v_samp_factor; r++) {
    const uint8_t *a = in[r >> 1], *b = in[(r >> 1) + (r & 1 ? 1 : -1)];
    for (int i = 0; i < n; i++) s[i] = a[i] * 3 + b[i];
    s[-1] = s[0];
    s[n] = s[n - 1];
    spread(s, (*out)[r], n, 3, 8, 7, 4);
  }
}

void jsimd_h2v1_fancy_upsample(j_decompress_ptr cinfo, jpeg_component_info *comp, JSAMPARRAY in, JSAMPARRAY *out) {
  int n = comp->downsampled_width;
  uint16_t *s = columns + 1;
  for (int r = 0; r < cinfo->max_v_samp_factor; r++) {
    for (int i = 0; i < n; i++) s[i] = in[r][i];
    s[-1] = s[0];
    s[n] = s[n - 1];
    spread(s, (*out)[r], n, 3, 1, 2, 2);
  }
}

int jsimd_can_ycc_rgb(void) { return 1; }

static inline v128_t scaled(v128_t a, v128_t b, int ca, int cb) {
  Pair p = ROT(a, b, ca, cb, 16);
  return wasm_i16x8_narrow_i32x4(wasm_i32x4_shr(p.lo, 16), wasm_i32x4_shr(p.hi, 16));
}

// RGB only, the one layout the kernel asks for.
void jsimd_ycc_rgb_convert(j_decompress_ptr cinfo, JSAMPIMAGE in, JDIMENSION row, JSAMPARRAY out, int rows) {
  int w = cinfo->output_width;
  const v128_t two = wasm_i16x8_splat(2), mid = wasm_i16x8_splat(128);
  for (; rows-- > 0; row++) {
    uint8_t *d = *out++, tail[48];
    for (int x = 0; x < w; x += 16, d += 48) {
      uint8_t ty[16], tu[16], tv[16];
      const uint8_t *py = in[0][row] + x, *pu = in[1][row] + x, *pv = in[2][row] + x;
      int left = w - x;
      if (left < 16) { memcpy(ty, py, left); memcpy(tu, pu, left); memcpy(tv, pv, left); py = ty; pu = tu; pv = tv; }
      v128_t r[2], g[2], b[2];
      for (int k = 0; k < 2; k++) {
        v128_t y = wasm_u16x8_load8x8(py + k * 8);
        v128_t u = wasm_i16x8_sub(wasm_u16x8_load8x8(pu + k * 8), mid), v = wasm_i16x8_sub(wasm_u16x8_load8x8(pv + k * 8), mid);
        r[k] = wasm_i16x8_add(wasm_i16x8_add(y, v), scaled(v, two, 26345, 16384));
        b[k] = wasm_i16x8_add(wasm_i16x8_add(y, wasm_i16x8_shl(u, 1)), scaled(u, two, -14942, 16384));
        Pair p = ROT(u, v, -22554, 18734, 16);
        const v128_t half = wasm_i32x4_splat(32768);
        v128_t t = wasm_i16x8_narrow_i32x4(wasm_i32x4_shr(wasm_i32x4_add(p.lo, half), 16), wasm_i32x4_shr(wasm_i32x4_add(p.hi, half), 16));
        g[k] = wasm_i16x8_add(wasm_i16x8_sub(y, v), t);
      }
      v128_t R = wasm_u8x16_narrow_i16x8(r[0], r[1]), G = wasm_u8x16_narrow_i16x8(g[0], g[1]), B = wasm_u8x16_narrow_i16x8(b[0], b[1]);
      uint8_t *o = left < 16 ? tail : d;
      ST(o, wasm_i8x16_shuffle(wasm_i8x16_shuffle(R, G, 0, 16, 0, 1, 17, 0, 2, 18, 0, 3, 19, 0, 4, 20, 0, 5), B, 0, 1, 16, 3, 4, 17, 6, 7, 18, 9, 10, 19, 12, 13, 20, 15));
      ST(o + 16, wasm_i8x16_shuffle(wasm_i8x16_shuffle(G, B, 5, 21, 0, 6, 22, 0, 7, 23, 0, 8, 24, 0, 9, 25, 0, 10), R, 0, 1, 22, 3, 4, 23, 6, 7, 24, 9, 10, 25, 12, 13, 26, 15));
      ST(o + 32, wasm_i8x16_shuffle(wasm_i8x16_shuffle(B, R, 10, 27, 0, 11, 28, 0, 12, 29, 0, 13, 30, 0, 14, 31, 0, 15), G, 0, 1, 27, 3, 4, 28, 6, 7, 29, 9, 10, 30, 12, 13, 31, 15));
      if (left < 16) memcpy(d, tail, left * 3);
    }
  }
}
