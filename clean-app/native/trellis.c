// quantize_trellis from mozjpeg 4.1.5 (jcdctmgr.c), restricted to the options the kernel uses and
// rewritten to skip coefficients that quantize to zero. Floating-point operations keep their
// original order, so the chosen coefficients are identical.
#define JPEG_INTERNALS
#include "jinclude.h"
#include "jpeglib.h"
#include "jdct.h"
#include "jchuff.h"
#include <math.h>
#include <stdlib.h>

#define MAX_DC 9

static inline int nbits(int v) { return v ? 32 - __builtin_clz(v) : 0; }

void quantize_trellis(j_compress_ptr cinfo, c_derived_tbl *dctbl, c_derived_tbl *actbl, JBLOCKROW out, JBLOCKROW src, JDIMENSION num_blocks,
                      JQUANT_TBL *qtbl, double *norm_src, double *norm_coef, JCOEF *last_dc, JBLOCKROW out_above, JBLOCKROW src_above) {
  const int Ss = cinfo->Ss ? cinfo->Ss : 1, Se = cinfo->Se, n = num_blocks;
  if (Se < Ss) return;
  const int cands = MIN(MAX_DC, (2 + 60 / qtbl->quantval[0]) | 1);
  float *dc_cost = malloc(sizeof(float) * n * cands);
  int *dc_back = malloc(sizeof(int) * n * cands);
  JCOEF *dc_cand = malloc(sizeof(JCOEF) * n * cands);
  float weight[64];
  int q8[64], order[64];
  for (int i = 0; i < 64; i++) {
    order[i] = jpeg_natural_order[i];
    q8[i] = 8 * qtbl->quantval[order[i]];
    weight[i] = 1.0 / (qtbl->quantval[order[i]] * qtbl->quantval[order[i]]);
  }
  const char *acsize = actbl->ehufsi;
  const double scale1 = pow(2.0, cinfo->master->lambda_log_scale1), scale2 = pow(2.0, cinfo->master->lambda_log_scale2);
  const double fixed = pow(2.0, cinfo->master->lambda_log_scale1 - 12.0);
  const int adaptive = cinfo->master->lambda_log_scale2 > 0.0;
  const float base = 1.0;

  for (int bi = 0; bi < n; bi++) {
    const JCOEF *s = src[bi];
    JCOEF *o = out[bi];
    float norm = 0.0;
    for (int i = 1; i < 64; i++) norm += s[i] * s[i];
    norm /= 63.0;
    const float lambda = adaptive ? scale1 * base / (scale2 + norm) : fixed * base;
    const float lambda_dc = lambda * weight[0];

    // DC: a Viterbi path over a few candidates per block.
    {
      const int neg = s[0] < 0, x = abs(s[0]), q = q8[0], qval = (x + q / 2) / q;
      const float *prev_cost = dc_cost + (bi - 1) * cands;
      const JCOEF *prev = dc_cand + (bi - 1) * cands;
      for (int k = 0; k < cands; k++) {
        int c = qval - cands / 2 + k;
        if (c >= (1 << MAX_COEF_BITS)) c = (1 << MAX_COEF_BITS) - 1;
        if (c <= -(1 << MAX_COEF_BITS)) c = -(1 << MAX_COEF_BITS) + 1;
        const int delta = c * q - x;
        const float dist = delta * delta * lambda_dc;
        if (neg) c = -c;
        dc_cand[bi * cands + k] = c;
        if (bi == 0) {
          int b = nbits(abs(c - *last_dc));
          dc_cost[k] = b + dctbl->ehufsi[b] + dist;
          dc_back[k] = -1;
          continue;
        }
        float best = 0;
        int from = 0;
        for (int l = 0; l < cands; l++) {
          int b = nbits(abs(c - prev[l]));
          float cost = b + dctbl->ehufsi[b] + dist + prev_cost[l];
          if (l == 0 || cost < best) { best = cost; from = l; }
        }
        dc_cost[bi * cands + k] = best;
        dc_back[bi * cands + k] = from;
      }
    }

    // AC: dist[i] is the error so far if every coefficient up to i became zero.
    float dist[64], cost[64];
    int start[64], nz[64], count = 0;
    dist[Ss - 1] = 0.0;
    cost[Ss - 1] = 0.0;
    for (int i = Ss; i <= Se; i++) {
      const int z = order[i], v = s[z], x = abs(v), q = q8[i];
      dist[i] = x * x * lambda * weight[i] + dist[i - 1];
      if (x + q / 2 < q) { o[z] = 0; continue; }
      int qval = (x + q / 2) / q;
      if (qval >= (1 << MAX_COEF_BITS)) qval = (1 << MAX_COEF_BITS) - 1;
      const int num = nbits(qval);
      float cdist[16];
      int cand[16];
      for (int k = 0; k < num; k++) {
        cand[k] = k < num - 1 ? (2 << k) - 1 : qval;
        int delta = cand[k] * q - x;
        cdist[k] = delta * delta * lambda * weight[i];
      }
      float best = 1e38;
      start[i] = Ss - 1;
      for (int m = -1; m < count; m++) {
        const int j = m < 0 ? Ss - 1 : nz[m];
        int run = i - 1 - j;
        if ((run >> 4) && acsize[0xf0] == 0) continue;
        const int run_bits = (run >> 4) * acsize[0xf0];
        run &= 15;
        for (int k = 0; k < num; k++) {
          const int size = acsize[16 * run + k + 1];
          if (size == 0) continue;
          float c = size + k + 1 + run_bits + cdist[k];
          c += dist[i - 1] - dist[j] + cost[j];
          if (c < best) { o[z] = v < 0 ? -cand[k] : cand[k]; best = c; start[i] = j; }
        }
      }
      cost[i] = best;
      if (o[z]) nz[count++] = i;
    }

    int last = Ss - 1;
    float best = dist[Se] + acsize[0];
    for (int m = 0; m < count; m++) {
      const int i = nz[m];
      float c = cost[i] + dist[Se] - dist[i];
      if (i < Se) c += acsize[0];
      if (c < best) { best = c; last = i; }
    }
    // Zero the coefficients that are not on the best path.
    for (int m = count - 1; m >= 0; m--) {
      if (nz[m] > last) o[order[nz[m]]] = 0;
      else last = start[nz[m]];
    }
  }

  int j = 0;
  for (int i = 1; i < cands; i++) if (dc_cost[(n - 1) * cands + i] < dc_cost[(n - 1) * cands + j]) j = i;
  for (int bi = n - 1; bi >= 0; bi--) {
    out[bi][0] = dc_cand[bi * cands + j];
    j = dc_back[bi * cands + j];
  }
  *last_dc = out[n - 1][0];
  free(dc_cost); free(dc_back); free(dc_cand);
}
