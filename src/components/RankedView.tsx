import React from 'react';
import { Crown, Loader2, LogIn, Timer, XCircle, Zap } from 'lucide-react';
import { RANKED_PRESETS, type UserProfile } from '../../shared/protocol.js';

interface RankedViewProps {
  user: { uid: string; displayName: string } | null;
  firebaseConfigured: boolean;
  profile: UserProfile | null;
  searchingPresetId: string | null;
  onSignIn: () => void;
  onJoinQueue: (presetId: string) => void;
  onLeaveQueue: () => void;
}

function categoryIcon(category: 'blitz' | 'rapid' | 'classical') {
  if (category === 'blitz') return <Zap size={18} color="#e58f2a" />;
  if (category === 'rapid') return <Timer size={18} color="#81b64c" />;
  return <Crown size={18} color="#facc15" />;
}

export const RankedView: React.FC<RankedViewProps> = ({
  user,
  firebaseConfigured,
  profile,
  searchingPresetId,
  onSignIn,
  onJoinQueue,
  onLeaveQueue,
}) => {
  if (!user) {
    return (
      <div className="card" style={{ maxWidth: 540, margin: '2rem auto', textAlign: 'center' }}>
        <Crown size={40} color="#e58f2a" style={{ marginBottom: '0.75rem' }} />
        <h2 style={{ margin: '0 0 0.5rem 0', fontWeight: 800 }}>Ranked Matchmaking</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
          Sign in with Google to compete for Blitz, Rapid, and Classical Elo ratings and appear on
          the global leaderboard.
        </p>
        {firebaseConfigured ? (
          <button className="btn btn-primary" onClick={onSignIn}>
            <LogIn size={16} />
            Sign in with Google
          </button>
        ) : (
          <div
            style={{
              padding: '0.85rem',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              color: 'var(--text-secondary)',
              fontSize: '0.86rem',
            }}
          >
            Firebase Web configuration is not set on this server yet. Quick & Private matches are
            available without signing in.
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="card">
        <h2 style={{ margin: '0 0 0.85rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
          Your Ranked Ratings
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.85rem',
          }}
        >
          {(['blitz', 'rapid', 'classical'] as const).map((cat) => {
            const bucket = profile?.ratings[cat];
            return (
              <div
                key={cat}
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border)',
                  borderRadius: '6px',
                  padding: '0.9rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'capitalize', color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 700 }}>
                  {categoryIcon(cat)}
                  {cat}
                </div>
                <div style={{ fontSize: '1.7rem', fontWeight: 800, margin: '0.25rem 0' }}>
                  {bucket?.rating ?? 1200}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {bucket ? `${bucket.wins}W · ${bucket.losses}L · ${bucket.draws}D` : '0 games'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 0.4rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
          Play Ranked
        </h2>
        <p style={{ margin: '0 0 1rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Standard FIDE rules, takebacks disabled. Matches are paired automatically by Elo.
        </p>

        {searchingPresetId ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '1rem',
              background: 'var(--bg-primary)',
              border: '1px solid var(--green)',
              borderRadius: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Loader2 size={20} color="#81b64c" className="spin" />
              <span>
                Searching for opponent in{' '}
                <strong>{RANKED_PRESETS.find((p) => p.id === searchingPresetId)?.label}</strong>...
              </span>
            </div>
            <button className="btn btn-danger btn-sm" onClick={onLeaveQueue}>
              <XCircle size={15} />
              Cancel
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '0.75rem',
            }}
          >
            {RANKED_PRESETS.map((preset) => (
              <button
                key={preset.id}
                className="btn btn-secondary"
                style={{ padding: '1rem', flexDirection: 'column', gap: '0.3rem' }}
                onClick={() => onJoinQueue(preset.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {categoryIcon(preset.category)}
                  <span style={{ fontSize: '1.05rem', fontWeight: 800 }}>{preset.label}</span>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                  {preset.category}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
