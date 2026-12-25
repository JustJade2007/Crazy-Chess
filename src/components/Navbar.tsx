import React from 'react';
import { Bot, Crown, FlaskConical, LogIn, LogOut, Swords, Trophy } from 'lucide-react';
import type { BuildInfo } from '../../shared/protocol.js';

export type NavTab = 'lobby' | 'bots' | 'ranked' | 'leaderboard';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  buildInfo: BuildInfo | null;
  user: { uid: string; displayName: string; emailVerified: boolean; photoURL?: string } | null;
  firebaseConfigured: boolean;
  guestName: string;
  onGuestNameChange: (name: string) => void;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  wsConnected: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  buildInfo,
  user,
  firebaseConfigured,
  guestName,
  onGuestNameChange,
  onOpenAuthModal,
  onSignOut,
  wsConnected,
}) => {
  const channel = buildInfo?.channel ?? 'release';
  const version = buildInfo?.version ?? '0.1.4';
  const canSwitchToBeta = Boolean(buildInfo?.betaUrl) && channel !== 'beta';
  const canSwitchToRelease = Boolean(buildInfo?.releaseUrl) && channel !== 'release';

  const handleSwitchChannel = (target: 'release' | 'beta') => {
    if (!buildInfo) return;
    const targetUrl = target === 'beta' ? buildInfo.betaUrl : buildInfo.releaseUrl;
    if (targetUrl) {
      window.location.href = targetUrl;
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="brand">
          <Crown size={24} color="#81b64c" />
          <span>Crazy Chess</span>
          <span className={`brand-badge ${channel}`}>
            {channel === 'beta' ? 'BETA' : `v${version}`}
          </span>
        </div>

        <nav className="nav-tabs">
          <button
            className={`nav-tab ${activeTab === 'lobby' ? 'active' : ''}`}
            onClick={() => onSelectTab('lobby')}
          >
            <Swords size={18} color={activeTab === 'lobby' ? '#81b64c' : '#bababa'} />
            Play
          </button>
          <button
            className={`nav-tab ${activeTab === 'bots' ? 'active' : ''}`}
            onClick={() => onSelectTab('bots')}
          >
            <Bot size={18} color={activeTab === 'bots' ? '#81b64c' : '#bababa'} />
            Bots
          </button>
          <button
            className={`nav-tab ${activeTab === 'ranked' ? 'active' : ''}`}
            onClick={() => onSelectTab('ranked')}
          >
            <Crown size={18} color={activeTab === 'ranked' ? '#e58f2a' : '#bababa'} />
            Ranked
          </button>
          <button
            className={`nav-tab ${activeTab === 'leaderboard' ? 'active' : ''}`}
            onClick={() => onSelectTab('leaderboard')}
          >
            <Trophy size={18} color={activeTab === 'leaderboard' ? '#facc15' : '#bababa'} />
            Leaderboard
          </button>
        </nav>
      </div>

      <div className="sidebar-bottom">
        <div className="channel-switcher" title="Switch between Release and Beta Build">
          <button
            className={`channel-btn ${channel === 'release' ? 'active' : ''}`}
            disabled={channel === 'release' || !canSwitchToRelease}
            onClick={() => handleSwitchChannel('release')}
            title={buildInfo?.releaseUrl ? 'Switch to Release build' : 'Release URL not configured'}
          >
            Release
          </button>
          <button
            className={`channel-btn beta ${channel === 'beta' ? 'active' : ''}`}
            disabled={channel === 'beta' || !canSwitchToBeta}
            onClick={() => handleSwitchChannel('beta')}
            title={buildInfo?.betaUrl ? 'Switch to Beta Build' : 'Beta URL not configured'}
          >
            <FlaskConical size={12} />
            Beta
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: wsConnected ? '#81b64c' : '#ca3431',
              display: 'inline-block',
            }}
          />
          <span>{wsConnected ? 'Connected' : 'Reconnecting...'}</span>
        </div>

        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  style={{ width: 28, height: 28, borderRadius: 4, flexShrink: 0 }}
                />
              )}
              <span style={{ fontSize: '0.86rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.displayName}
              </span>
              {!user.emailVerified && (
                <span
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    padding: '0.1rem 0.35rem',
                    borderRadius: 4,
                    background: 'rgba(229, 143, 42, 0.22)',
                    color: '#f5b041',
                    flexShrink: 0,
                  }}
                >
                  Unverified
                </span>
              )}
            </div>
            <button className="btn btn-secondary btn-sm" onClick={onSignOut} title="Sign out">
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <input
              className="input"
              style={{ width: '100%', padding: '0.4rem 0.6rem', fontSize: '0.84rem' }}
              value={guestName}
              maxLength={24}
              placeholder="Guest Name"
              onChange={(e) => onGuestNameChange(e.target.value)}
            />
            {firebaseConfigured && (
              <button className="btn btn-primary btn-sm" onClick={onOpenAuthModal}>
                <LogIn size={14} />
                Sign In / Sign Up
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
