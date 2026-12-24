import React from 'react';
import { Crown, FlaskConical, LogIn, LogOut, Swords, Trophy } from 'lucide-react';
import type { BuildInfo } from '../../shared/protocol.js';

export type NavTab = 'lobby' | 'ranked' | 'leaderboard';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  buildInfo: BuildInfo | null;
  user: { uid: string; displayName: string; photoURL?: string } | null;
  firebaseConfigured: boolean;
  guestName: string;
  onGuestNameChange: (name: string) => void;
  onSignIn: () => void;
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
  onSignIn,
  onSignOut,
  wsConnected,
}) => {
  const channel = buildInfo?.channel ?? 'release';
  const version = buildInfo?.version ?? '0.1.0';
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
    <header className="navbar">
      <div className="nav-left">
        <div className="brand">
          <Crown size={22} color="#38bdf8" />
          <span>Crazy Chess</span>
          <span className={`brand-badge ${channel}`}>
            {channel === 'beta' ? `Beta v${version}` : `v${version}`}
          </span>
        </div>

        <nav className="nav-tabs">
          <button
            className={`nav-tab ${activeTab === 'lobby' ? 'active' : ''}`}
            onClick={() => onSelectTab('lobby')}
          >
            <Swords size={16} />
            Play
          </button>
          <button
            className={`nav-tab ${activeTab === 'ranked' ? 'active' : ''}`}
            onClick={() => onSelectTab('ranked')}
          >
            <Crown size={16} />
            Ranked
          </button>
          <button
            className={`nav-tab ${activeTab === 'leaderboard' ? 'active' : ''}`}
            onClick={() => onSelectTab('leaderboard')}
          >
            <Trophy size={16} />
            Leaderboard
          </button>
        </nav>
      </div>

      <div className="nav-right">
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
            <FlaskConical size={13} />
            Beta Build
          </button>
        </div>

        <span
          style={{
            width: 9,
            height: 9,
            borderRadius: '50%',
            background: wsConnected ? '#22c55e' : '#ef4444',
            display: 'inline-block',
          }}
          title={wsConnected ? 'Server connected' : 'Reconnecting...'}
        />

        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            {user.photoURL && (
              <img
                src={user.photoURL}
                alt={user.displayName}
                style={{ width: 28, height: 28, borderRadius: '50%' }}
              />
            )}
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{user.displayName}</span>
            <button className="btn btn-secondary btn-sm" onClick={onSignOut} title="Sign out">
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              className="input"
              style={{ width: 135, padding: '0.35rem 0.6rem', fontSize: '0.84rem' }}
              value={guestName}
              maxLength={24}
              placeholder="Guest Name"
              onChange={(e) => onGuestNameChange(e.target.value)}
            />
            {firebaseConfigured && (
              <button className="btn btn-primary btn-sm" onClick={onSignIn}>
                <LogIn size={14} />
                Google Sign-In
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
