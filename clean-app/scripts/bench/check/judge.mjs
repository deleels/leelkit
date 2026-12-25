export const LEVELS = ['lossless', 'recommended', 'strong'];
export const sizeLimit = (bytes) => Math.round(bytes * 1.02) + 64;
const leastSize = (bytes) => Math.round(bytes * 0.8) - 64;
const MARGIN = { psnr: 0.3, ssim: 0.003, region: 0.5 };
const NAMES = { psnr: 'picture quality of the worst page', ssim: 'structure of the worst page', region: 'quality of the worst small area' };

export function judge(limit, got) {
  if (!limit) return ['It has no recorded limits.'];
  if (got.failure) return [got.failure];
  if (limit.refused || got.refused) {
    return limit.refused === got.refused ? [] : [`The compressor answered "${got.refused ?? 'done'}" instead of "${limit.refused ?? 'done'}".`];
  }
  const problems = [...got.problems];
  if (got.bytes > sizeLimit(limit.bytes)) problems.push(`The size is ${got.bytes} bytes. The limit is ${sizeLimit(limit.bytes)}.`);
  if (got.bytes < leastSize(limit.bytes)) problems.push(`The size is ${got.bytes} bytes. That is far below the recorded ${limit.bytes}, so a part may be missing. If nothing is missing, run the command again with --record.`);
  for (const [key, margin] of Object.entries(MARGIN)) {
    const least = +(limit[key] - margin).toFixed(4);
    if (!(got[key] >= least)) problems.push(`The ${NAMES[key]} is ${got[key]}. The limit is ${least}. The worst area is on page ${got.worstPage}.`);
  }
  return problems;
}

export const isAsGood = (limit, got) => !got.failure && !got.refused && !limit.refused
  && got.problems.length === 0 && got.bytes <= limit.bytes && Object.keys(MARGIN).every((key) => got[key] >= limit[key]);

export const toLimit = (got) => got.refused ? { refused: got.refused } : { bytes: got.bytes, psnr: got.psnr, ssim: got.ssim, region: got.region };
