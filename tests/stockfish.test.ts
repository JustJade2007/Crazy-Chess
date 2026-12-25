import { describe, expect, it } from 'vitest';
import { buildUciCommands, parseBestMove, STOCKFISH_BOTS } from '../src/lib/stockfishClient.js';

describe('Stockfish Bots Client', () => {
  it('defines 6 varying-difficulty vanilla chess bots from Beginner to Grandmaster', () => {
    expect(STOCKFISH_BOTS).toHaveLength(6);
    expect(STOCKFISH_BOTS[0].id).toBe('beginner');
    expect(STOCKFISH_BOTS[5].id).toBe('grandmaster');
    expect(STOCKFISH_BOTS[0].skillLevel).toBeLessThan(STOCKFISH_BOTS[5].skillLevel);
  });

  it('builds UCI commands with Skill Level and UCI_LimitStrength when configured', () => {
    const club = STOCKFISH_BOTS.find((b) => b.id === 'club')!;
    const cmds = buildUciCommands(
      club,
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    );
    expect(cmds).toContain('setoption name Skill Level value 12');
    expect(cmds).toContain('setoption name UCI_LimitStrength value true');
    expect(cmds).toContain('setoption name UCI_Elo value 1600');
    expect(cmds[cmds.length - 1]).toBe('go depth 10 movetime 400');
  });

  it('parses UCI bestmove responses including promotions', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({
      from: 'e2',
      to: 'e4',
      promotion: undefined,
    });
    expect(parseBestMove('bestmove a7a8q')).toEqual({
      from: 'a7',
      to: 'a8',
      promotion: 'q',
    });
    expect(parseBestMove('bestmove (none)')).toBeNull();
  });
});
