import React, { useState } from 'react';
import { Crown, Loader2, LogIn, MailCheck, RefreshCw, Timer, XCircle, Zap } from 'lucide-react';
import { RANKED_PRESETS, type UserProfile } from '../../shared/protocol.js';

interface RankedViewProps {
  user: { uid: string; displayName: string; emailVerified: boolean } | null;
  firebaseConfigured: boolean;
  profile: UserProfile | null;
  searchingPresetId: string | null;
  onOpenAuth: () => void;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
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
  onOpenAuth,
  onResendVerification,
  onRefreshVerification,
  onJoinQueue,
  onLeaveQueue,
}) => {
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: 540, margin: '2rem auto', textAlign: 'center' }}>
        <Crown size={40} color="#e58f2a" style={{ marginBottom: '0.75rem' }} />
        <h2 style={{ margin: '0 0 0.5rem 0', fontWeight: 800 }}>Ranked Matchmaking</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
          Sign in with Google or a verified email account to compete for Blitz, Rapid, and
          Classical Elo ratings and appear on the global leaderboard.
        </p>
        {firebaseConfigured ? (
          <button className="btn btn-primary" onClick={onOpenAuth}>
            <LogIn size={16} />
            Sign In / Create Account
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

  if (!user.emailVerified) {
    return (
      <div className="card" style={{ maxWidth: 540, margin: '2rem auto', textAlign: 'center' }}>
        <MailCheck size={40} color="#e58f2a" style={{ marginBottom: '0.75rem' }} />
        <h2 style={{ margin: '0 0 0.5rem 0', fontWeight: 800 }}>Verify Your Email</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
          We sent a verification link to your email address. Please click the link to unlock Ranked
          matchmaking, then refresh your status below.
        </p>
        {verifyMsg && (
          <div
            style={{
              background: 'rgba(129, 182, 76, 0.16)',
              border: '1px solid var(--green)',
              color: '#d9f99d',
              padding: '0.55rem 0.75rem',
              borderRadius: '6px',
              fontSize: '0.86rem',
              marginBottom: '1rem',
            }}
          >
            {verifyMsg}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setVerifyMsg(null);
              try {
                await onRefreshVerification();
                setVerifyMsg('Checked verification status.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw size={15} />
            I&apos;ve Verified — Refresh Status
          </button>
          <button
            className="btn btn-secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setVerifyMsg(null);
              try {
                await onResendVerification();
                setVerifyMsg('Verification email resent! Check your inbox.');
              } finally {
                setBusy(false);
              }
            }}
          >
            Resend Verification Email
          </button>
        </div>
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
