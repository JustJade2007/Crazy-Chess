import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Bot, Flag, Play, RotateCcw } from 'lucide-react';
import { rulesetRegistry } from '../../shared/engine/registry.js';
import type { GameOutcome, GameStateSnapshot, RulesetInstance, SeatId } from '../../shared/engine/types.js';
import type { ColorPreference, TimeControl } from '../../shared/protocol.js';
import { STOCKFISH_BOTS, StockfishEngine, type BotDifficulty } from '../lib/stockfishClient.js';
import { ChessBoard } from './ChessBoard.js';
import { PieceSvg } from './PieceSvg.js';

const BOT_TIME_CONTROLS: { id: string; tc: TimeControl }[] = [
  { id: 'untimed', tc: { category: 'untimed', initialMs: 0, incrementMs: 0, label: 'Untimed' } },
  { id: '3+2', tc: { category: 'blitz', initialMs: 3 * 60_000, incrementMs: 2_000, label: '3+2 Blitz' } },
  { id: '5+0', tc: { category: 'blitz', initialMs: 5 * 60_000, incrementMs: 0, label: '5+0 Blitz' } },
  { id: '10+0', tc: { category: 'rapid', initialMs: 10 * 60_000, incrementMs: 0, label: '10+0 Rapid' } },
  { id: '15+10', tc: { category: 'rapid', initialMs: 15 * 60_000, incrementMs: 10_000, label: '15+10 Rapid' } },
];

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const BotView: React.FC<{ playerDisplayName: string }> = ({ playerDisplayName }) => {
  const [selectedBot, setSelectedBot] = useState<BotDifficulty>(STOCKFISH_BOTS[2]);
  const [colorPref, setColorPref] = useState<ColorPreference>('white');
  const [timeControlId, setTimeControlId] = useState('untimed');

  const [inGame, setInGame] = useState(false);
  const [playerSeat, setPlayerSeat] = useState<SeatId>('white');
  const [flipped, setFlipped] = useState(false);
  const [snapshot, setSnapshot] = useState<GameStateSnapshot | null>(null);
  const [outcome, setOutcome] = useState<GameOutcome>({ status: 'ongoing', reason: 'ongoing' });
  const [thinking, setThinking] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  const [clocksMs, setClocksMs] = useState<Record<SeatId, number>>({ white: 0, black: 0 });

  const engineRef = useRef<RulesetInstance | null>(null);
  const stockfishRef = useRef<StockfishEngine | null>(null);
  const activeTcRef = useRef<TimeControl>(BOT_TIME_CONTROLS[0].tc);
  const lastTickRef = useRef<number>(Date.now());

  useEffect(() => {
    return () => {
      stockfishRef.current?.terminate();
    };
  }, []);

  useEffect(() => {
    if (!inGame || outcome.status !== 'ongoing' || activeTcRef.current.initialMs <= 0) return;

    const id = setInterval(() => {
      const snap = engineRef.current?.getSnapshot();
      if (!snap || snap.ply === 0) {
        lastTickRef.current = Date.now();
        return;
      }
      const now = Date.now();
      const elapsed = now - lastTickRef.current;
      lastTickRef.current = now;
      const turn = snap.activeSeat;
      setClocksMs((prev) => {
        const nextVal = Math.max(0, (prev[turn] ?? 0) - elapsed);
        if (nextVal <= 0) {
          const winner: SeatId = turn === 'white' ? 'black' : 'white';
          setOutcome({ status: 'win', winnerSeat: winner, reason: 'timeout' });
        }
        return { ...prev, [turn]: nextVal };
      });
    }, 200);

    return () => clearInterval(id);
  }, [inGame, outcome.status]);

  const requestBotMove = async (snap: GameStateSnapshot, bot: BotDifficulty) => {
    if (snap.outcome.status !== 'ongoing') return;
    setThinking(true);
    setBotError(null);
    try {
      if (!stockfishRef.current) {
        stockfishRef.current = new StockfishEngine();
      }
      const best = await stockfishRef.current.getBestMove(snap.fen, bot);
      if (!best || !engineRef.current) return;

      const botSeat = snap.activeSeat;
      const res = engineRef.current.applyAction({
        type: 'move',
        seat: botSeat,
        from: best.from,
        to: best.to,
        promotion: best.promotion,
      });

      if (res.ok) {
        if (activeTcRef.current.initialMs > 0 && activeTcRef.current.incrementMs > 0) {
          setClocksMs((prev) => ({
            ...prev,
            [botSeat]: (prev[botSeat] ?? 0) + activeTcRef.current.incrementMs,
          }));
        }
        lastTickRef.current = Date.now();
        setSnapshot(res.snapshot);
        if (res.snapshot.outcome.status !== 'ongoing') {
          setOutcome(res.snapshot.outcome);
        }
      }
    } catch (err) {
      setBotError((err as Error).message || 'Stockfish failed to respond.');
    } finally {
      setThinking(false);
    }
  };

  const startNewGame = () => {
    const tc = BOT_TIME_CONTROLS.find((t) => t.id === timeControlId)?.tc ?? BOT_TIME_CONTROLS[0].tc;
    activeTcRef.current = tc;

    const assignedSeat: SeatId =
      colorPref === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : colorPref;
    const instance = rulesetRegistry.createInstance('standard-chess');
    engineRef.current = instance;

    const initialSnap = instance.getSnapshot();
    setPlayerSeat(assignedSeat);
    setFlipped(assignedSeat === 'black');
    setSnapshot(initialSnap);
    setOutcome({ status: 'ongoing', reason: 'ongoing' });
    setClocksMs({ white: tc.initialMs, black: tc.initialMs });
    lastTickRef.current = Date.now();
    setBotError(null);
    setInGame(true);

    if (assignedSeat === 'black') {
      void requestBotMove(initialSnap, selectedBot);
    }
  };

  const handlePlayerMove = (from: string, to: string, promotion?: string) => {
    if (!engineRef.current || outcome.status !== 'ongoing' || thinking) return;
    const res = engineRef.current.applyAction({
      type: 'move',
      seat: playerSeat,
      from,
      to,
      promotion,
    });
    if (!res.ok) return;

    if (activeTcRef.current.initialMs > 0 && activeTcRef.current.incrementMs > 0) {
      setClocksMs((prev) => ({
        ...prev,
        [playerSeat]: (prev[playerSeat] ?? 0) + activeTcRef.current.incrementMs,
      }));
    }
    lastTickRef.current = Date.now();
    setSnapshot(res.snapshot);

    if (res.snapshot.outcome.status !== 'ongoing') {
      setOutcome(res.snapshot.outcome);
    } else {
      void requestBotMove(res.snapshot, selectedBot);
    }
  };

  const handleTakeback = () => {
    if (!engineRef.current || thinking || outcome.status !== 'ongoing') return;
    const ply = engineRef.current.getSnapshot().ply;
    const count = ply >= 2 ? 2 : 1;
    if (engineRef.current.takeback(count)) {
      setSnapshot(engineRef.current.getSnapshot());
    }
  };

  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; white?: string; black?: string }[] = [];
    for (const m of snapshot?.history ?? []) {
      const idx = Math.floor((m.ply - 1) / 2);
      if (!pairs[idx]) pairs[idx] = { moveNumber: idx + 1 };
      if (m.seat === 'white') pairs[idx].white = m.san;
      else pairs[idx].black = m.san;
    }
    return pairs;
  }, [snapshot?.history]);

  if (!inGame || !snapshot) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.4rem' }}>
            <Bot size={22} color="#81b64c" />
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
              Play vs Stockfish Bots
            </h2>
          </div>
          <p style={{ margin: '0 0 1.1rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Practice standard chess offline-ready in your browser against Stockfish at varying skill
            levels.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '0.75rem',
              marginBottom: '1.25rem',
            }}
          >
            {STOCKFISH_BOTS.map((bot) => {
              const active = selectedBot.id === bot.id;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => setSelectedBot(bot)}
                  style={{
                    textAlign: 'left',
                    background: active ? 'rgba(129, 182, 76, 0.16)' : 'var(--bg-primary)',
                    border: `2px solid ${active ? 'var(--green)' : 'var(--border)'}`,
                    borderRadius: '8px',
                    padding: '0.85rem',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '1rem' }}>{bot.name}</span>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        background: 'var(--bg-tertiary)',
                        color: '#a3d160',
                      }}
                    >
                      {bot.eloLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                    {bot.description}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.85rem',
              marginBottom: '1.25rem',
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.88rem' }}>
              <span>Play As</span>
              <select
                className="select"
                value={colorPref}
                onChange={(e) => setColorPref(e.target.value as ColorPreference)}
              >
                <option value="white">White</option>
                <option value="black">Black</option>
                <option value="random">Random</option>
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.88rem' }}>
              <span>Time Control</span>
              <select
                className="select"
                value={timeControlId}
                onChange={(e) => setTimeControlId(e.target.value)}
              >
                {BOT_TIME_CONTROLS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tc.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button className="btn btn-primary" style={{ padding: '0.8rem 1.35rem', fontSize: '1rem' }} onClick={startNewGame}>
            <Play size={18} />
            Play vs {selectedBot.name} ({selectedBot.eloLabel})
          </button>
        </div>
      </div>
    );
  }

  const topSeat: SeatId = flipped ? 'white' : 'black';
  const bottomSeat: SeatId = flipped ? 'black' : 'white';
  const botSeat: SeatId = playerSeat === 'white' ? 'black' : 'white';

  const renderBar = (seat: SeatId) => {
    const isBot = seat === botSeat;
    const isTurn = outcome.status === 'ongoing' && snapshot.activeSeat === seat;
    const captured = snapshot.capturedBySeat[seat] ?? [];
    const name = isBot ? `Stockfish — ${selectedBot.name} (${selectedBot.eloLabel})` : playerDisplayName;

    return (
      <div className={`player-bar ${isTurn ? 'active-turn' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
          <div className="player-avatar">
            {isBot ? <Bot size={18} color="#81b64c" /> : name.slice(0, 1).toUpperCase()}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
            <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {name}
            </span>
            {captured.length > 0 && (
              <div style={{ display: 'flex', gap: 2, height: 17 }}>
                {captured.map((p) => (
                  <div key={p.id} style={{ width: 16, height: 16 }}>
                    <PieceSvg type={p.type} seat={p.ownerSeat} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {activeTcRef.current.initialMs > 0 ? (
          <div className={`clock-box ${isTurn ? 'active' : ''} ${(clocksMs[seat] ?? 0) < 20_000 ? 'low' : ''}`}>
            {formatClock(clocksMs[seat] ?? 0)}
          </div>
        ) : (
          <div className="clock-box" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Untimed
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="game-layout">
      <div className="board-column">
        {renderBar(topSeat)}
        <ChessBoard
          snapshot={snapshot}
          yourSeat={playerSeat}
          flipped={flipped}
          interactive={outcome.status === 'ongoing' && !thinking}
          onMove={handlePlayerMove}
        />
        {renderBar(bottomSeat)}
      </div>

      <div className="side-panel">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                vs {selectedBot.name} ({selectedBot.eloLabel})
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                {thinking ? 'Stockfish is thinking...' : activeTcRef.current.label}
              </div>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => setFlipped((f) => !f)} title="Flip board">
              <ArrowUpDown size={14} />
            </button>
          </div>

          {botError && (
            <div style={{ color: '#fecaca', background: 'rgba(202, 52, 49, 0.2)', padding: '0.55rem', borderRadius: '6px', fontSize: '0.85rem' }}>
              {botError}
            </div>
          )}

          {outcome.status !== 'ongoing' && (
            <div
              style={{
                background: 'rgba(129, 182, 76, 0.16)',
                border: '1px solid rgba(129, 182, 76, 0.45)',
                borderRadius: '6px',
                padding: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <div>
                <div style={{ fontWeight: 800 }}>
                  {outcome.status === 'draw'
                    ? 'Game Drawn'
                    : outcome.winnerSeat === playerSeat
                    ? 'You Won!'
                    : 'Stockfish Wins'}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Reason: {outcome.reason.replace(/_/g, ' ')}
                </div>
              </div>
              <button className="btn btn-primary btn-sm" onClick={startNewGame}>
                Rematch
              </button>
            </div>
          )}

          <div className="moves-list">
            {movePairs.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', padding: '0.65rem' }}>
                No moves played yet.
              </div>
            ) : (
              movePairs.map((pair, idx) => {
                const isLastRow = idx === movePairs.length - 1;
                return (
                  <div key={pair.moveNumber} className="move-row">
                    <span style={{ color: 'var(--text-muted)' }}>{pair.moveNumber}.</span>
                    <span className={`move-cell ${isLastRow && !pair.black ? 'latest' : ''}`}>
                      {pair.white ?? ''}
                    </span>
                    <span className={`move-cell ${isLastRow && Boolean(pair.black) ? 'latest' : ''}`}>
                      {pair.black ?? ''}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {outcome.status === 'ongoing' && (
              <>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={thinking || snapshot.history.length === 0}
                  onClick={handleTakeback}
                >
                  <RotateCcw size={14} />
                  Takeback
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => setOutcome({ status: 'win', winnerSeat: botSeat, reason: 'resignation' })}
                >
                  <Flag size={14} />
                  Resign
                </button>
              </>
            )}
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setInGame(false);
                setThinking(false);
              }}
            >
              Change Bot
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
