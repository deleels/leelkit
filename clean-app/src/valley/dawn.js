/** The colours and times of the sky at dawn. Another season or hour brings an object of the same shape. */
export const DAWN = {
  /** From the sun outwards: how far, as a share of the way to the upper corners, and the yarn there */
  rounds: [[0, '#ffefc6'], [0.2, '#ffe2ae'], [0.42, '#fec8a0'], [0.64, '#f6abb0'], [0.84, '#dca3c4'], [1.1, '#b48bc6']],
  /** The way from the sun to the upper corners, as a share of the distance */
  reach: { wide: 0.68, tall: 0.44 },
  /** Above the sun, where the title is, no yarn comes from further out than this. How much paler that place is, and half its width. */
  title: { last: 0.58, pale: 0.2, half: { wide: 0.3, tall: 0.16 } },
  /**
   * Waves of light: how far one is from the next, the seconds between them, and how much each counts. The yarn is `cools` further
   * out before one comes, and `warms` nearer to the sun after it.
   */
  waves: [{ long: 0.44, every: 10.7, strong: 0.7 }, { long: 0.67, every: 17.3, strong: 0.4 }],
  swing: { wide: { cools: 0.09, warms: 0.17, lights: 0.045 }, tall: { cools: 0.06, warms: 0.11, lights: 0.035 } },
  /** Ribs of paler stitches that turn with the sun: how many, their yarn, and how much of it shows */
  rays: { many: 9, yarn: '#fff1d2', shows: 0.38 },
  /** Seconds the ribs need to follow the sun, and seconds until the waves are calm again after a spin */
  lag: 1.6,
  calm: 5
};
