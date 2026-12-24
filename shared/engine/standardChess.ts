import { Chess, type Square, type PieceSymbol } from 'chess.js';
import type {
  BoardTopology,
  GameAction,
  GameOutcome,
  GameStateSnapshot,
  LegalMoveOption,
  MoveRecord,
  PieceInstance,
  RulesetConfig,
  RulesetDefinition,
  RulesetInstance,
  SeatId,
} from './types.js';

const STANDARD_TOPOLOGY: BoardTopology = {
  rows: 8,
  cols: 8,
  fileLabels: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
  rankLabels: ['8', '7', '6', '5', '4', '3', '2', '1'],
};

function colorToSeat(c: 'w' | 'b'): SeatId {
  return c === 'w' ? 'white' : 'black';
}

function squareName(row: number, col: number): Square {
  return `${STANDARD_TOPOLOGY.fileLabels[col]}${STANDARD_TOPOLOGY.rankLabels[row]}` as Square;
}

class StandardChessInstance implements RulesetInstance {
  readonly rulesetId = 'standard-chess';
  private chess: Chess;
  private moveRecords: MoveRecord[] = [];
  private capturedBySeat: Record<SeatId, PieceInstance[]> = {
    white: [],
    black: [],
  };
  private activeModifiers: string[];

  constructor(config?: RulesetConfig) {
    this.chess = config?.initialFen ? new Chess(config.initialFen) : new Chess();
    this.activeModifiers = config?.modifiers ?? [];
  }

  getSeatForTurn(): SeatId {
    return colorToSeat(this.chess.turn());
  }

  canTakeback(_seat: SeatId): boolean {
    return this.moveRecords.length > 0 && !this.chess.isGameOver();
  }

  takeback(plyCount = 1): boolean {
    if (plyCount <= 0 || this.moveRecords.length < plyCount || this.chess.isGameOver()) {
      return false;
    }
    for (let i = 0; i < plyCount; i++) {
      const undone = this.chess.undo();
      if (!undone) return false;
      const last = this.moveRecords.pop();
      if (last?.captured) {
        this.capturedBySeat[last.seat]?.pop();
      }
    }
    return true;
  }

  applyAction(
    action: GameAction
  ): { ok: true; snapshot: GameStateSnapshot } | { ok: false; error: string } {
    if (action.type !== 'move') {
      return { ok: false, error: `Action type '${action.type}' is not supported in standard chess.` };
    }
    const currentSeat = this.getSeatForTurn();
    if (action.seat !== currentSeat) {
      return { ok: false, error: `It is ${currentSeat}'s turn.` };
    }
    if (!action.from || !action.to) {
      return { ok: false, error: 'Move requires from and to squares.' };
    }
    if (this.chess.isGameOver()) {
      return { ok: false, error: 'Game is already over.' };
    }

    try {
      const move = this.chess.move({
        from: action.from as Square,
        to: action.to as Square,
        promotion: (action.promotion as PieceSymbol | undefined) ?? undefined,
      });

      const ply = this.moveRecords.length + 1;
      const seat = colorToSeat(move.color);
      if (move.captured) {
        const enemySeat: SeatId = seat === 'white' ? 'black' : 'white';
        this.capturedBySeat[seat].push({
          id: `cap-${ply}-${move.captured}`,
          type: move.captured,
          ownerSeat: enemySeat,
        });
      }

      this.moveRecords.push({
        ply,
        seat,
        san: move.san,
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        captured: move.captured,
        fenAfter: this.chess.fen(),
      });

      return { ok: true, snapshot: this.getSnapshot() };
    } catch {
      return { ok: false, error: 'Illegal move.' };
    }
  }

  getSnapshot(): GameStateSnapshot {
    const rawBoard = this.chess.board();
    const board: (PieceInstance | null)[][] = rawBoard.map((rowArr, r) =>
      rowArr.map((cell, c) => {
        if (!cell) return null;
        return {
          id: `${squareName(r, c)}-${cell.color}${cell.type}`,
          type: cell.type,
          ownerSeat: colorToSeat(cell.color),
        };
      })
    );

    const legalMoves: Record<string, LegalMoveOption[]> = {};
    if (!this.chess.isGameOver()) {
      const verboseMoves = this.chess.moves({ verbose: true });
      const grouped = new Map<string, LegalMoveOption>();
      for (const m of verboseMoves) {
        const key = `${m.from}->${m.to}`;
        const existing = grouped.get(key);
        if (existing) {
          if (m.promotion) {
            existing.promotion = existing.promotion ?? [];
            if (!existing.promotion.includes(m.promotion)) {
              existing.promotion.push(m.promotion);
            }
          }
        } else {
          grouped.set(key, {
            from: m.from,
            to: m.to,
            promotion: m.promotion ? [m.promotion] : undefined,
            flags: m.flags,
          });
        }
      }
      for (const opt of grouped.values()) {
        if (!legalMoves[opt.from]) {
          legalMoves[opt.from] = [];
        }
        legalMoves[opt.from].push(opt);
      }
    }

    const activeSeat = this.getSeatForTurn();
    const inCheckSeat = this.chess.inCheck() ? activeSeat : null;
    const last = this.moveRecords[this.moveRecords.length - 1];

    let outcome: GameOutcome = { status: 'ongoing', reason: 'ongoing' };
    if (this.chess.isCheckmate()) {
      const winnerSeat: SeatId = activeSeat === 'white' ? 'black' : 'white';
      outcome = { status: 'win', winnerSeat, reason: 'checkmate' };
    } else if (this.chess.isStalemate()) {
      outcome = { status: 'draw', reason: 'stalemate' };
    } else if (this.chess.isInsufficientMaterial()) {
      outcome = { status: 'draw', reason: 'insufficient_material' };
    } else if (this.chess.isThreefoldRepetition()) {
      outcome = { status: 'draw', reason: 'threefold_repetition' };
    } else if (this.chess.isDraw()) {
      outcome = { status: 'draw', reason: 'fifty_move_rule' };
    }

    return {
      rulesetId: this.rulesetId,
      topology: STANDARD_TOPOLOGY,
      seats: ['white', 'black'],
      activeSeat,
      board,
      fen: this.chess.fen(),
      ply: this.moveRecords.length,
      lastMove: last ? { from: last.from, to: last.to } : undefined,
      inCheckSeat,
      legalMoves,
      capturedBySeat: {
        white: [...this.capturedBySeat.white],
        black: [...this.capturedBySeat.black],
      },
      history: [...this.moveRecords],
      outcome,
      activeModifiers: [...this.activeModifiers],
    };
  }
}

export const standardChessRuleset: RulesetDefinition = {
  id: 'standard-chess',
  name: 'Standard Chess',
  description: 'Classic FIDE rules on an 8x8 board.',
  minSeats: 2,
  maxSeats: 2,
  seatIds: ['white', 'black'],
  supportsModifiers: true,
  availableModifiers: [],
  createInstance(config?: RulesetConfig): RulesetInstance {
    return new StandardChessInstance(config);
  },
};
