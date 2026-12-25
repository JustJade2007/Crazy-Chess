import { describe, expect, it, vi } from 'vitest';
import { RankedMatchmaker } from '../server/matchmaker.js';
import { RoomManager, type ConnectedClient } from '../server/roomManager.js';
import type { DataStore } from '../server/firestore.js';

function makeClient(opts: {
  id: string;
  uid?: string;
  emailVerified?: boolean;
  isGuest?: boolean;
}): { client: ConnectedClient; sent: unknown[] } {
  const sent: unknown[] = [];
  const client: ConnectedClient = {
    ws: {
      readyState: 1,
      send: (raw: string) => sent.push(JSON.parse(raw)),
    } as unknown as ConnectedClient['ws'],
    sessionId: opts.id,
    sessionToken: `tok-${opts.id}`,
    displayName: `User-${opts.id}`,
    uid: opts.uid,
    emailVerified: opts.emailVerified,
    isGuest: opts.isGuest ?? false,
    lastChatAt: 0,
  };
  return { client, sent };
}

function makeMockStore(): DataStore {
  return {
    getOrCreateUser: vi.fn(async (uid, displayName) => ({
      uid,
      displayName,
      ratings: {
        blitz: { rating: 1200, games: 0, wins: 0, losses: 0, draws: 0 },
        rapid: { rating: 1200, games: 0, wins: 0, losses: 0, draws: 0 },
        classical: { rating: 1200, games: 0, wins: 0, losses: 0, draws: 0 },
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })),
    getUser: vi.fn(async () => null),
    recordRankedMatch: vi.fn(),
    getLeaderboard: vi.fn(async () => []),
    getUserMatches: vi.fn(async () => []),
  };
}

describe('RankedMatchmaker Email Verification Gate', () => {
  it('blocks unverified accounts from joining the ranked queue', async () => {
    const rm = new RoomManager();
    const mm = new RankedMatchmaker(rm, makeMockStore());
    const { client, sent } = makeClient({
      id: 'u1',
      uid: 'uid-1',
      emailVerified: false,
      isGuest: false,
    });

    await mm.enqueue(client, 'blitz-3-2');
    expect(sent).toContainEqual({
      type: 'error',
      message: 'Please verify your email address before playing Ranked matches.',
    });
  });

  it('allows verified accounts to join the ranked queue', async () => {
    const rm = new RoomManager();
    const mm = new RankedMatchmaker(rm, makeMockStore());
    const { client, sent } = makeClient({
      id: 'u2',
      uid: 'uid-2',
      emailVerified: true,
      isGuest: false,
    });

    await mm.enqueue(client, 'blitz-3-2');
    expect(sent.some((m) => (m as { type: string; searching?: boolean }).type === 'ranked_queue_status' && (m as { searching?: boolean }).searching === true)).toBe(true);
  });
});
