import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../../shared/protocol.js';

type Category = 'blitz' | 'rapid' | 'classical';

export const LeaderboardView: React.FC = () => {
  const [category, setCategory] = useState<Category>('blitz');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async (cat: Category) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leaderboard?category=${cat}`);
      const data = (await res.json()) as { entries: LeaderboardEntry[] };
      setEntries(data.entries ?? []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(category);
  }, [category]);

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Trophy size={20} color="#facc15" />
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Leaderboard</h2>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {(['blitz', 'rapid', 'classical'] as const).map((cat) => (
            <button
              key={cat}
              className={`btn btn-sm ${category === cat ? 'btn-primary' : 'btn-secondary'}`}
              style={{ textTransform: 'capitalize' }}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
          <button className="btn btn-secondary btn-sm" onClick={() => load(category)} disabled={loading}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div
          style={{
            padding: '2.5rem 1rem',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            border: '1px dashed var(--border)',
            borderRadius: '0.6rem',
          }}
        >
          {loading
            ? 'Loading leaderboard...'
            : `No ranked ${category} matches have been completed yet.`}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '0.6rem' }}>#</th>
                <th style={{ padding: '0.6rem' }}>Player</th>
                <th style={{ padding: '0.6rem' }}>Rating</th>
                <th style={{ padding: '0.6rem' }}>Games</th>
                <th style={{ padding: '0.6rem' }}>W / L / D</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const pillClass =
                  entry.rank === 1
                    ? 'rank-pill gold'
                    : entry.rank === 2
                    ? 'rank-pill silver'
                    : entry.rank === 3
                    ? 'rank-pill bronze'
                    : '';
                return (
                  <tr key={entry.uid} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.65rem', fontWeight: 700 }}>
                      {pillClass ? <span className={pillClass}>#{entry.rank}</span> : `#${entry.rank}`}
                    </td>
                    <td style={{ padding: '0.65rem', fontWeight: 700 }}>{entry.displayName}</td>
                    <td style={{ padding: '0.65rem', color: 'var(--green)', fontWeight: 800 }}>
                      {entry.rating}
                    </td>
                    <td style={{ padding: '0.65rem' }}>{entry.games}</td>
                    <td style={{ padding: '0.65rem', color: 'var(--text-secondary)' }}>
                      {entry.wins} / {entry.losses} / {entry.draws}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
