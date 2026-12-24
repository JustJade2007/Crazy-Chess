import { describe, expect, it } from 'vitest';
import { rulesetRegistry } from '../shared/engine/registry.js';

describe('Standard Chess Engine', () => {
  it('registers standard-chess in the ruleset registry', () => {
    const list = rulesetRegistry.list();
    expect(list.some((r) => r.id === 'standard-chess')).toBe(true);
  });

  it('validates legal moves and detects checkmate', () => {
    const game = rulesetRegistry.createInstance('standard-chess');
    expect(game.getSeatForTurn()).toBe('white');

    // Scholar's Mate
    expect(game.applyAction({ type: 'move', seat: 'white', from: 'e2', to: 'e4' }).ok).toBe(true);
    expect(game.applyAction({ type: 'move', seat: 'black', from: 'e7', to: 'e5' }).ok).toBe(true);
    expect(game.applyAction({ type: 'move', seat: 'white', from: 'f1', to: 'c4' }).ok).toBe(true);
    expect(game.applyAction({ type: 'move', seat: 'black', from: 'b8', to: 'c6' }).ok).toBe(true);
    expect(game.applyAction({ type: 'move', seat: 'white', from: 'd1', to: 'h5' }).ok).toBe(true);
    expect(game.applyAction({ type: 'move', seat: 'black', from: 'g8', to: 'f6' }).ok).toBe(true);

    const mate = game.applyAction({ type: 'move', seat: 'white', from: 'h5', to: 'f7' });
    expect(mate.ok).toBe(true);
    if (mate.ok) {
      expect(mate.snapshot.outcome.status).toBe('win');
      expect(mate.snapshot.outcome.winnerSeat).toBe('white');
      expect(mate.snapshot.outcome.reason).toBe('checkmate');
    }
  });

  it('supports pawn promotion and rejects moves out of turn', () => {
    const game = rulesetRegistry.createInstance('standard-chess', {
      initialFen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1',
    });

    const wrongTurn = game.applyAction({ type: 'move', seat: 'black', from: 'e8', to: 'd8' });
    expect(wrongTurn.ok).toBe(false);

    const promo = game.applyAction({
      type: 'move',
      seat: 'white',
      from: 'a7',
      to: 'a8',
      promotion: 'q',
    });
    expect(promo.ok).toBe(true);
    if (promo.ok) {
      expect(promo.snapshot.board[0][0]?.type).toBe('q');
    }
  });
});
