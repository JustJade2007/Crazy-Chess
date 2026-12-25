export interface BotDifficulty {
  id: string;
  name: string;
  eloLabel: string;
  description: string;
  skillLevel: number; // 0..20
  limitStrength: boolean;
  uciElo?: number;
  depth: number;
  moveTimeMs: number;
}

export const STOCKFISH_BOTS: BotDifficulty[] = [
  {
    id: 'beginner',
    name: 'Beginner',
    eloLabel: '~400',
    description: 'Learns the ropes and makes frequent tactical slips.',
    skillLevel: 0,
    limitStrength: false,
    depth: 1,
    moveTimeMs: 80,
  },
  {
    id: 'casual',
    name: 'Casual',
    eloLabel: '~800',
    description: 'Plays basic development with occasional blunders.',
    skillLevel: 3,
    limitStrength: false,
    depth: 3,
    moveTimeMs: 150,
  },
  {
    id: 'intermediate',
    name: 'Intermediate',
    eloLabel: '~1200',
    description: 'Spots simple forks and pins; solid everyday opponent.',
    skillLevel: 7,
    limitStrength: false,
    depth: 6,
    moveTimeMs: 250,
  },
  {
    id: 'club',
    name: 'Club Player',
    eloLabel: '~1600',
    description: 'Strong tactical vision and solid endgame technique.',
    skillLevel: 12,
    limitStrength: true,
    uciElo: 1600,
    depth: 10,
    moveTimeMs: 400,
  },
  {
    id: 'master',
    name: 'Master',
    eloLabel: '~2000',
    description: 'Punishes inaccuracies and calculates deep combinations.',
    skillLevel: 16,
    limitStrength: true,
    uciElo: 2000,
    depth: 13,
    moveTimeMs: 600,
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster',
    eloLabel: 'Max',
    description: 'Full-strength Stockfish calculation.',
    skillLevel: 20,
    limitStrength: false,
    depth: 16,
    moveTimeMs: 900,
  },
];

export function buildUciCommands(bot: BotDifficulty, fen: string): string[] {
  const cmds: string[] = [
    `setoption name Skill Level value ${bot.skillLevel}`,
    `setoption name UCI_LimitStrength value ${bot.limitStrength ? 'true' : 'false'}`,
  ];
  if (bot.limitStrength && bot.uciElo !== undefined) {
    cmds.push(`setoption name UCI_Elo value ${bot.uciElo}`);
  }
  cmds.push(`position fen ${fen}`);
  cmds.push(`go depth ${bot.depth} movetime ${bot.moveTimeMs}`);
  return cmds;
}

export function parseBestMove(
  line: string
): { from: string; to: string; promotion?: string } | null {
  const match = line.trim().match(/^bestmove\s+([a-h][1-8])([a-h][1-8])([qrbn])?/);
  if (!match) return null;
  return {
    from: match[1],
    to: match[2],
    promotion: match[3],
  };
}

export class StockfishEngine {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private pendingMoveResolve: ((move: { from: string; to: string; promotion?: string } | null) => void) | null = null;
  private pendingMoveReject: ((err: Error) => void) | null = null;

  init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve, reject) => {
      try {
        const worker = new Worker('/stockfish/stockfish.js');
        this.worker = worker;
        let isReady = false;

        worker.onmessage = (ev: MessageEvent) => {
          const line = String(ev.data || '');
          if (!isReady && line.includes('uciok')) {
            worker.postMessage('isready');
            return;
          }
          if (!isReady && line.includes('readyok')) {
            isReady = true;
            resolve();
            return;
          }
          if (line.startsWith('bestmove') && this.pendingMoveResolve) {
            const res = this.pendingMoveResolve;
            this.pendingMoveResolve = null;
            this.pendingMoveReject = null;
            res(parseBestMove(line));
          }
        };

        worker.onerror = (err) => {
          const error = new Error(err.message || 'Stockfish worker error');
          if (!isReady) reject(error);
          if (this.pendingMoveReject) {
            const rej = this.pendingMoveReject;
            this.pendingMoveResolve = null;
            this.pendingMoveReject = null;
            rej(error);
          }
        };

        worker.postMessage('uci');
      } catch (err) {
        reject(err);
      }
    });

    return this.readyPromise;
  }

  async getBestMove(
    fen: string,
    bot: BotDifficulty
  ): Promise<{ from: string; to: string; promotion?: string } | null> {
    await this.init();
    if (!this.worker) throw new Error('Stockfish worker is not running.');

    return new Promise((resolve, reject) => {
      this.pendingMoveResolve = resolve;
      this.pendingMoveReject = reject;
      for (const cmd of buildUciCommands(bot, fen)) {
        this.worker!.postMessage(cmd);
      }
    });
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
    this.pendingMoveResolve = null;
    this.pendingMoveReject = null;
  }
}
