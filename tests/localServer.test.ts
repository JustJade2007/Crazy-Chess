import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import type { ServerMessage } from '../shared/protocol.js';

process.env.USE_MEMORY_STORE = 'true';

class TestWsClient {
  private queue: ServerMessage[] = [];
  private waiters: Array<(msg: ServerMessage) => void> = [];

  constructor(public ws: WebSocket) {
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as ServerMessage;
      const waiter = this.waiters.shift();
      if (waiter) {
        waiter(msg);
      } else {
        this.queue.push(msg);
      }
    });
  }

  static connect(url: string): Promise<TestWsClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.once('open', () => resolve(new TestWsClient(ws)));
      ws.once('error', reject);
    });
  }

  send(msg: unknown): void {
    this.ws.send(JSON.stringify(msg));
  }

  async nextMatching<T extends ServerMessage['type']>(
    type: T,
    predicate?: (msg: Extract<ServerMessage, { type: T }>) => boolean
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const idx = this.queue.findIndex(
        (m) => m.type === type && (!predicate || predicate(m as Extract<ServerMessage, { type: T }>))
      );
      if (idx !== -1) {
        const [found] = this.queue.splice(idx, 1);
        return found as Extract<ServerMessage, { type: T }>;
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 50);
        this.waiters.push((m) => {
          clearTimeout(timer);
          this.queue.push(m);
          resolve();
        });
      });
    }
    throw new Error(`Timed out waiting for message type '${type}'`);
  }

  close(): void {
    this.ws.close();
  }
}

describe('Local Website Integration (HTTP + WebSocket)', () => {
  let baseUrl = '';
  let wsUrl = '';
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const { createAppServer } = await import('../server/index.js');
    const instance = createAppServer();
    closeServer = instance.close;

    await new Promise<void>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = instance.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
  });

  afterAll(async () => {
    if (closeServer) await closeServer();
  });

  it('serves health, build-info, status-badge, rulesets, and leaderboard endpoints', async () => {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    expect(health.ok).toBe(true);
    expect(health.status).toBe('online');

    const buildInfo = await fetch(`${baseUrl}/api/build-info`).then((r) => r.json());
    expect(buildInfo.channel).toBe('release');

    const badge = await fetch(`${baseUrl}/api/status-badge`).then((r) => r.json());
    expect(badge.schemaVersion).toBe(1);
    expect(badge.message).toBe('online');

    const rulesets = await fetch(`${baseUrl}/api/rulesets`).then((r) => r.json());
    expect(rulesets.rulesets.some((r: { id: string }) => r.id === 'standard-chess')).toBe(true);

    const lb = await fetch(`${baseUrl}/api/leaderboard?category=blitz`).then((r) => r.json());
    expect(Array.isArray(lb.entries)).toBe(true);
  });

  it('runs a full multiplayer game over WebSockets from lobby to checkmate', async () => {
    const c1 = await TestWsClient.connect(wsUrl);
    const c2 = await TestWsClient.connect(wsUrl);

    try {
      c1.send({ type: 'auth_hello', sessionToken: 'local-test-1', displayName: 'TesterWhite' });
      c2.send({ type: 'auth_hello', sessionToken: 'local-test-2', displayName: 'TesterBlack' });
      await c1.nextMatching('hello_ack');
      await c2.nextMatching('hello_ack');

      c1.send({
        type: 'create_room',
        settings: {
          rulesetId: 'standard-chess',
          modifiers: [],
          timeControl: { category: 'untimed', initialMs: 0, incrementMs: 0, label: 'Untimed' },
          colorPreference: 'white',
          allowTakebacks: true,
          isPublic: true,
        },
      });

      const created = await c1.nextMatching('room_state');
      const code = created.room.code;
      const roomId = created.room.roomId;

      c2.send({ type: 'list_lobby' });
      const lobby = await c2.nextMatching('lobby_list');
      expect(lobby.rooms.some((r) => r.code === code)).toBe(true);

      c2.send({ type: 'join_room', code });
      const joined = await c2.nextMatching('room_state', (m) => m.room.status === 'active');
      expect(joined.yourSeat).toBe('black');

      c1.send({ type: 'send_chat', roomId, text: 'glhf' });
      const chat = await c2.nextMatching('chat_message');
      expect(chat.message.text).toBe('glhf');

      // Scholar's Mate
      const moves = [
        { c: c1, from: 'e2', to: 'e4' },
        { c: c2, from: 'e7', to: 'e5' },
        { c: c1, from: 'f1', to: 'c4' },
        { c: c2, from: 'b8', to: 'c6' },
        { c: c1, from: 'd1', to: 'h5' },
        { c: c2, from: 'g8', to: 'f6' },
        { c: c1, from: 'h5', to: 'f7' },
      ];

      for (const m of moves) {
        m.c.send({ type: 'make_move', roomId, from: m.from, to: m.to });
        await c1.nextMatching('room_state');
      }

      const finalState = await c2.nextMatching(
        'room_state',
        (m) => m.room.status === 'finished'
      );
      expect(finalState.room.outcome.status).toBe('win');
      expect(finalState.room.outcome.winnerSeat).toBe('white');
      expect(finalState.room.outcome.reason).toBe('checkmate');
    } finally {
      c1.close();
      c2.close();
    }
  });
});
