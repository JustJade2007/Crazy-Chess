export type SeatId = string; // e.g., 'white', 'black', or future 'red', 'blue', etc.

export interface BoardCoord {
  row: number; // 0 = top rank (rank 8 in standard 8x8)
  col: number; // 0 = leftmost file (a-file in standard 8x8)
}

export interface BoardTopology {
  rows: number;
  cols: number;
  disabledCells?: string[]; // square keys like 'a1' or '0,0'
  fileLabels: string[];
  rankLabels: string[];
}

export interface PieceInstance {
  id: string;
  type: string; // 'p' | 'n' | 'b' | 'r' | 'q' | 'k' or future custom piece types
  ownerSeat: SeatId;
  metadata?: Record<string, unknown>;
}

export interface LegalMoveOption {
  from: string;
  to: string;
  promotion?: string[];
  flags?: string;
}

export interface MoveRecord {
  ply: number;
  seat: SeatId;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  fenAfter: string;
}

export interface GameOutcome {
  status: 'ongoing' | 'win' | 'draw';
  winnerSeat?: SeatId;
  reason:
    | 'ongoing'
    | 'checkmate'
    | 'resignation'
    | 'timeout'
    | 'abandonment'
    | 'stalemate'
    | 'insufficient_material'
    | 'threefold_repetition'
    | 'fifty_move_rule'
    | 'agreement'
    | 'custom';
}

export interface GameAction {
  type: 'move' | 'ability' | 'pass';
  seat: SeatId;
  from?: string;
  to?: string;
  promotion?: string;
  abilityId?: string;
  payload?: Record<string, unknown>;
}

export interface ModifierDefinition {
  id: string;
  name: string;
  description: string;
}

export interface GameStateSnapshot {
  rulesetId: string;
  topology: BoardTopology;
  seats: SeatId[];
  activeSeat: SeatId;
  board: (PieceInstance | null)[][];
  fen: string;
  ply: number;
  lastMove?: { from: string; to: string };
  inCheckSeat?: SeatId | null;
  legalMoves: Record<string, LegalMoveOption[]>; // keyed by 'from' square
  capturedBySeat: Record<SeatId, PieceInstance[]>;
  history: MoveRecord[];
  outcome: GameOutcome;
  activeModifiers: string[];
  customState?: Record<string, unknown>;
}

export interface RulesetConfig {
  initialFen?: string;
  modifiers?: string[];
  options?: Record<string, unknown>;
}

export interface RulesetInstance {
  readonly rulesetId: string;
  getSnapshot(): GameStateSnapshot;
  applyAction(action: GameAction): { ok: true; snapshot: GameStateSnapshot } | { ok: false; error: string };
  canTakeback(seat: SeatId): boolean;
  takeback(plyCount?: number): boolean;
  getSeatForTurn(): SeatId;
}

export interface RulesetDefinition {
  id: string;
  name: string;
  description: string;
  minSeats: number;
  maxSeats: number;
  seatIds: SeatId[];
  supportsModifiers: boolean;
  availableModifiers: ModifierDefinition[];
  createInstance(config?: RulesetConfig): RulesetInstance;
}
