import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Users } from 'lucide-react';
import type { PublicLobbyRoom } from '../../shared/protocol.js';

interface LobbyViewProps {
  rooms: PublicLobbyRoom[];
  onRefresh: () => void;
  onOpenCreate: () => void;
  onJoinCode: (code: string) => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  rooms,
  onRefresh,
  onOpenCreate,
  onJoinCode,
}) => {
  const [joinCode, setJoinCode] = useState('');

  useEffect(() => {
    onRefresh();
  }, [onRefresh]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim()) {
      onJoinCode(joinCode.trim().toUpperCase());
    }
  };

  return (
    <div className="lobby-grid">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: '0 0 0.35rem 0', fontSize: '1.3rem', fontWeight: 800 }}>Play Chess</h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Create a custom room and share the invite link, or join with a 6-character code.
          </p>
        </div>

        <button className="btn btn-primary" style={{ padding: '0.8rem 1.1rem', fontSize: '1rem' }} onClick={onOpenCreate}>
          <Plus size={19} />
          Create New Game
        </button>

        <form onSubmit={handleJoinSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            className="input"
            style={{ flex: 1, textTransform: 'uppercase', letterSpacing: '0.08em' }}
            placeholder="Room Code (e.g. AB12CD)"
            maxLength={8}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary">
            Join
          </button>
        </form>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={18} color="#81b64c" />
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Open Challenges</h2>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onRefresh}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>

        {rooms.length === 0 ? (
          <div
            style={{
              padding: '2.5rem 1rem',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              border: '1px dashed var(--border)',
              borderRadius: '0.6rem',
            }}
          >
            No public rooms are open right now. Create one to start a match!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {rooms.map((r) => (
              <div key={r.code} className="lobby-room-row">
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {r.hostName} <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>#{r.code}</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                    {r.timeControl.label} · {r.allowTakebacks ? 'Takebacks On' : 'No Takebacks'}
                  </div>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => onJoinCode(r.code)}>
                  Join
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
