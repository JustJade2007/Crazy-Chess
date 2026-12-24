import { describe, expect, it } from 'vitest';
import { calculateElo } from '../server/firestore.js';

describe('Elo Rating Calculation', () => {
  it('awards +16 for an even match win with K=32', () => {
    expect(calculateElo(1200, 1200, 1, 0)).toBe(1216);
    expect(calculateElo(1200, 1200, 0, 0)).toBe(1184);
    expect(calculateElo(1200, 1200, 0.5, 0)).toBe(1200);
  });

  it('uses K=16 after 30 games', () => {
    expect(calculateElo(1200, 1200, 1, 30)).toBe(1208);
    expect(calculateElo(1200, 1200, 0, 30)).toBe(1192);
  });
});
