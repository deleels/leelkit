import { describe, expect, it } from 'vitest';
// @ts-expect-error the valley is plain JavaScript
import { seamOf, TURN } from '../../src/valley/turning.js';

/** How much of the slope that turns into view is shown from the picture of its side, as a share of half the mountain */
const handedOver = (turned: number) => 1 - Math.abs(Math.sin(Math.min(0, seamOf(turned) + turned)));

describe('the mountain when it turns', () => {
  it('goes over to the picture of its side at the pace of the turn, not all at once', () => {
    for (const way of [1, -1]) for (let turned = 0.05; turned < TURN; turned += 0.05) expect(handedOver(turned * way), `turned by ${turned.toFixed(2)}`).toBeLessThan((1.5 * turned) / TURN);
  });

  it('shows no cloth from the side at rest, and nearly the whole slope at a full turn', () => {
    expect(handedOver(0)).toBeLessThan(0.01);
    expect(handedOver(TURN)).toBeGreaterThan(0.9);
  });
});
