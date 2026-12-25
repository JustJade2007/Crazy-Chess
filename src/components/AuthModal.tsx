import React, { useState } from 'react';
import { LogIn, Mail, UserPlus, X } from 'lucide-react';
import {
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.js';

interface AuthModalProps {
  onClose: () => void;
  onSuccessMessage?: (msg: string) => void;
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed.';
    default:
      return (err as Error)?.message || 'Authentication failed.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, onSuccessMessage }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        if (!displayName.trim()) {
          setError('Please enter a display name.');
          setBusy(false);
          return;
        }
        await signUpWithEmail(email, password, displayName);
        onSuccessMessage?.(
          'Account created! Check your inbox for the verification link to unlock Ranked play.'
        );
        onClose();
      } else {
        await signInWithEmail(email, password);
        onClose();
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError('Enter your email address first to reset your password.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setInfo('Password reset email sent. Check your inbox.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
            {mode === 'signin' ? 'Sign In to Crazy Chess' : 'Create Account'}
          </h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', marginBottom: '1rem' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'signin' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setMode('signin');
              setError(null);
              setInfo(null);
            }}
          >
            <LogIn size={14} />
            Sign In
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'signup' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setMode('signup');
              setError(null);
              setInfo(null);
            }}
          >
            <UserPlus size={14} />
            Create Account
          </button>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: '100%', marginBottom: '1rem' }}
          disabled={busy}
          onClick={handleGoogle}
        >
          <Mail size={16} />
          Continue with Google
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          <span>or with email</span>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        </div>

        {error && (
          <div
            style={{
              background: 'rgba(202, 52, 49, 0.2)',
              border: '1px solid var(--danger)',
              color: '#fecaca',
              padding: '0.55rem 0.75rem',
              borderRadius: '6px',
              fontSize: '0.85rem',
              marginBottom: '0.85rem',
            }}
          >
            {error}
          </div>
        )}

        {info && (
          <div
            style={{
              background: 'rgba(129, 182, 76, 0.18)',
              border: '1px solid var(--green)',
              color: '#d9f99d',
              padding: '0.55rem 0.75rem',
              borderRadius: '6px',
              fontSize: '0.85rem',
              marginBottom: '0.85rem',
            }}
          >
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {mode === 'signup' && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.88rem' }}>
              <span>Display Name</span>
              <input
                className="input"
                required
                maxLength={24}
                placeholder="GrandmasterJane"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
          )}

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.88rem' }}>
            <span>Email</span>
            <input
              type="email"
              className="input"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.88rem' }}>
            <span>Password</span>
            <input
              type="password"
              className="input"
              required
              minLength={6}
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {mode === 'signin' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleForgotPassword}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  fontSize: '0.8rem',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                Forgot password?
              </button>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'signup' ? 'Create Account & Send Verification' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};
