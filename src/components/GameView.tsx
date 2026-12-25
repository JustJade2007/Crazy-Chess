import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Handshake,
  LogOut,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  ArrowUpDown,
} from 'lucide-react';
import type { SeatId } from '../../shared/engine/types.js';
import type { RoomStatePayload } from '../../shared/protocol.js';
import { ChessBoard } from './ChessBoard.js';
import { PieceSvg } from './PieceSvg.js';

interface GameViewProps {
  room: RoomStatePayload;
  yourSeat: SeatId | null;
  onMove: (from: string, to: string, promotion?: string) => void;
  onResign: () => void;
  onOfferDraw: () => void;
  onRespondDraw: (accept: boolean) => void;
  onRequestTakeback: () => void;
  onRespondTakeback: (accept: boolean) => void;
  onVoteRematch: () => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
}

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const GameView: React.FC<GameViewProps> = ({
  room,
  yourSeat,
  onMove,
  onResign,
  onOfferDraw,
  onRespondDraw,
  onRequestTakeback,
  onRespondTakeback,
  onVoteRematch,
  onSendChat,
  onLeave,
}) => {
  const [flipped, setFlipped] = useState(yourSeat === 'black');
  const [chatText, setChatText] = useState('');
  const [chatMuted, setChatMuted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFlipped(yourSeat === 'black');
  }, [room.roomId, yourSeat]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.chat.length]);

  const topSeat: SeatId = flipped ? 'white' : 'black';
  const bottomSeat: SeatId = flipped ? 'black' : 'white';

  const getDisplayClock = (seat: SeatId) => {
    const base = room.clocksMs[seat] ?? 0;
    if (
      room.status === 'active' &&
      room.settings.timeControl.initialMs > 0 &&
      room.snapshot.ply > 0 &&
      room.snapshot.activeSeat === seat
    ) {
      return Math.max(0, base - Math.max(0, nowMs - room.lastTickAt));
    }
    return base;
  };

  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; white?: string; black?: string }[] = [];
    for (const m of room.snapshot.history) {
      const idx = Math.floor((m.ply - 1) / 2);
      if (!pairs[idx]) pairs[idx] = { moveNumber: idx + 1 };
      if (m.seat === 'white') pairs[idx].white = m.san;
      else pairs[idx].black = m.san;
    }
    return pairs;
  }, [room.snapshot.history]);

  const copyInvite = async () => {
    const url = `${window.location.origin}/?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const opponentSeat: SeatId | null =
    yourSeat === 'white' ? 'black' : yourSeat === 'black' ? 'white' : null;
  const opponent = opponentSeat ? room.players[opponentSeat] : null;
  const disconnectSecondsLeft =
    opponent && !opponent.connected && opponent.reconnectDeadline
      ? Math.max(0, Math.ceil((opponent.reconnectDeadline - nowMs) / 1000))
      : null;

  const renderPlayerBar = (seat: SeatId) => {
    const player = room.players[seat];
    const isActiveTurn = room.status === 'active' && room.snapshot.activeSeat === seat;
    const clockMs = getDisplayClock(seat);
    const captured = room.snapshot.capturedBySeat[seat] ?? [];
    const initial = (player?.displayName || '?').slice(0, 1).toUpperCase();

    return (
      <div className={`player-bar ${isActiveTurn ? 'active-turn' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
          <div className="player-avatar">
            {player?.photoURL ? <img src={player.photoURL} alt={player.displayName} /> : initial}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: player?.connected ? '#81b64c' : '#8b8987',
                  flexShrink: 0,
                }}
              />
              <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {player ? player.displayName : 'Waiting for opponent...'}
              </span>
              {player?.rating !== undefined && (
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                  ({player.rating})
                </span>
              )}
            </div>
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

        {room.settings.timeControl.initialMs > 0 ? (
          <div className={`clock-box ${isActiveTurn ? 'active' : ''} ${clockMs < 20_000 ? 'low' : ''}`}>
            {formatClock(clockMs)}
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
        {disconnectSecondsLeft !== null && (
          <div
            style={{
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid rgba(245, 158, 11, 0.45)',
              color: '#fde68a',
              padding: '0.55rem 0.85rem',
              borderRadius: '0.5rem',
              fontSize: '0.88rem',
            }}
          >
            Opponent disconnected — auto-forfeit in {disconnectSecondsLeft}s if they do not reconnect.
          </div>
        )}

        {renderPlayerBar(topSeat)}

        <ChessBoard
          snapshot={room.snapshot}
          yourSeat={yourSeat}
          flipped={flipped}
          interactive={room.status === 'active'}
          onMove={onMove}
        />

        {renderPlayerBar(bottomSeat)}
      </div>

      <div className="side-panel">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                {room.settings.isRanked ? 'Ranked Match' : `Room #${room.code}`}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                {room.settings.timeControl.label} · Standard Chess
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              {!room.settings.isRanked && (
                <button className="btn btn-secondary btn-sm" onClick={copyInvite}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Invite Link'}
                </button>
              )}
              <button className="btn btn-secondary btn-sm" onClick={() => setFlipped((f) => !f)} title="Flip board">
                <ArrowUpDown size={14} />
              </button>
              <button className="btn btn-secondary btn-sm" onClick={onLeave} title="Leave room">
                <LogOut size={14} />
              </button>
            </div>
          </div>

          {room.status === 'finished' && (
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
                <div style={{ fontWeight: 700 }}>
                  {room.outcome.status === 'draw'
                    ? 'Game Drawn'
                    : `${room.outcome.winnerSeat === 'white' ? 'White' : 'Black'} Wins!`}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Reason: {room.outcome.reason.replace(/_/g, ' ')}
                </div>
              </div>
              {!room.settings.isRanked && yourSeat && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={room.rematchVotes.includes(yourSeat)}
                  onClick={onVoteRematch}
                >
                  {room.rematchVotes.includes(yourSeat) ? 'Waiting...' : 'Rematch'}
                </button>
              )}
            </div>
          )}

          {room.drawOfferFrom && room.drawOfferFrom !== yourSeat && room.status === 'active' && (
            <div
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--accent)',
                borderRadius: '0.5rem',
                padding: '0.6rem 0.75rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: '0.88rem' }}>Opponent offered a draw</span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button className="btn btn-primary btn-sm" onClick={() => onRespondDraw(true)}>
                  Accept
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => onRespondDraw(false)}>
                  Decline
                </button>
              </div>
            </div>
          )}

          {room.takebackOfferFrom && room.takebackOfferFrom !== yourSeat && room.status === 'active' && (
            <div
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--warning)',
                borderRadius: '0.5rem',
                padding: '0.6rem 0.75rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: '0.88rem' }}>Opponent requested a takeback</span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button className="btn btn-primary btn-sm" onClick={() => onRespondTakeback(true)}>
                  Allow
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => onRespondTakeback(false)}>
                  Decline
                </button>
              </div>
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
                const whiteIsLatest = isLastRow && !pair.black;
                const blackIsLatest = isLastRow && Boolean(pair.black);
                return (
                  <div key={pair.moveNumber} className="move-row">
                    <span style={{ color: 'var(--text-muted)' }}>{pair.moveNumber}.</span>
                    <span className={`move-cell ${whiteIsLatest ? 'latest' : ''}`}>
                      {pair.white ?? ''}
                    </span>
                    <span className={`move-cell ${blackIsLatest ? 'latest' : ''}`}>
                      {pair.black ?? ''}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {room.status === 'active' && yourSeat && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button className="btn btn-secondary btn-sm" onClick={onOfferDraw}>
                <Handshake size={14} />
                Offer Draw
              </button>
              {room.settings.allowTakebacks && !room.settings.isRanked && (
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={room.snapshot.history.length === 0}
                  onClick={onRequestTakeback}
                >
                  <RotateCcw size={14} />
                  Takeback
                </button>
              )}
              <button className="btn btn-danger btn-sm" onClick={onResign}>
                <Flag size={14} />
                Resign
              </button>
            </div>
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>Match Chat</span>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setChatMuted((m) => !m)}
              title={chatMuted ? 'Unmute chat' : 'Mute chat'}
            >
              {chatMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              {chatMuted ? 'Muted' : 'Mute'}
            </button>
          </div>

          {chatMuted ? (
            <div
              style={{
                padding: '1.5rem',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: '0.86rem',
                background: 'var(--bg-primary)',
                borderRadius: '0.5rem',
                border: '1px solid var(--border)',
              }}
            >
              Chat is muted.
            </div>
          ) : (
            <div className="chat-box">
              <div className="chat-messages">
                {room.chat.map((c) => (
                  <div key={c.id} style={{ color: c.system ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                    {!c.system && <strong style={{ color: '#a3d160' }}>{c.senderName}: </strong>}
                    <span>{c.text}</span>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form
                className="chat-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (chatText.trim()) {
                    onSendChat(chatText);
                    setChatText('');
                  }
                }}
              >
                <input
                  placeholder="Send a message..."
                  maxLength={300}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ borderRadius: 0 }}
                >
                  <Send size={14} />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
