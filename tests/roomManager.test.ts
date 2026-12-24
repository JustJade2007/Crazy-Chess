import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECONNECT_GRACE_MS, RoomManager, type ConnectedClient } from '../server/roomManager.js';

function makeClient(id: string, name: string): ConnectedClient {
  return {
    ws: {
      readyState: 1,
      send: vi.fn(),
    } as unknown as ConnectedClient['ws'],
    sessionId: id,
    sessionToken: `tok-${id}`,
    displayName: name,
    isGuest: true,
    lastChatAt: 0,
  };
}

describe('RoomManager', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a room, joins opponent, plays a move, and supports takebacks', () => {
    const rm = new RoomManager();
    const white = makeClient('s1', 'Alice');
    const black = makeClient('s2', 'Bob');
    rm.registerClient(white);
    rm.registerClient(black);

    const created = rm.createRoom(white, {
      rulesetId: 'standard-chess',
      modifiers: [],
      timeControl: { category: 'untimed', initialMs: 0, incrementMs: 0, label: 'Untimed' },
      colorPreference: 'white',
      allowTakebacks: true,
      isPublic: true,
      isRanked: false,
    });

    expect(rm.listPublicRooms()).toHaveLength(1);
    const joined = rm.joinRoom(black, created.code);
    expect(joined.ok).toBe(true);
    expect(rm.listPublicRooms()).toHaveLength(0);

    const moveRes = rm.makeMove(white, created.roomId, 'e2', 'e4');
    expect(moveRes.ok).toBe(true);
    expect(rm.getRoomPayload(created.roomId)?.snapshot.ply).toBe(1);

    rm.requestTakeback(white, created.roomId);
    rm.respondTakeback(black, created.roomId, true);
    expect(rm.getRoomPayload(created.roomId)?.snapshot.ply).toBe(0);
  });

  it('locks takebacks off in ranked rooms and forfeits after 60s disconnect', () => {
    vi.useFakeTimers();
    const rm = new RoomManager();
    const white = makeClient('w1', 'WhitePlayer');
    const black = makeClient('b1', 'BlackPlayer');
    rm.registerClient(white);
    rm.registerClient(black);

    const room = rm.createRankedRoom(
      white,
      black,
      {
        rulesetId: 'standard-chess',
        modifiers: [],
        timeControl: { category: 'blitz', initialMs: 300_000, incrementMs: 0, label: '5+0 Blitz' },
        colorPreference: 'random',
        allowTakebacks: true, // Should be forced false for ranked
        isPublic: true, // Should be forced false for ranked
        isRanked: true,
      },
      1200,
      1200
    );

    expect(room.settings.allowTakebacks).toBe(false);
    expect(room.settings.isPublic).toBe(false);

    rm.handleDisconnect(white.sessionId);
    expect(rm.getRoomPayload(room.roomId)?.status).toBe('active');

    vi.advanceTimersByTime(RECONNECT_GRACE_MS + 10);
    const finished = rm.getRoomPayload(room.roomId);
    expect(finished?.status).toBe('finished');
    expect(finished?.outcome.winnerSeat).toBe('black');
    expect(finished?.outcome.reason).toBe('abandonment');
  });
});
