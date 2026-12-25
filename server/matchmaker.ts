import { RANKED_PRESETS } from '../shared/protocol.js';
import type { DataStore, RankedCategory } from './firestore.js';
import type { ConnectedClient, RoomManager } from './roomManager.js';

interface QueueEntry {
  client: ConnectedClient;
  uid: string;
  presetId: string;
  category: RankedCategory;
  rating: number;
  joinedAt: number;
}

export class RankedMatchmaker {
  private queues = new Map<string, QueueEntry[]>();
  private interval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private roomManager: RoomManager,
    private dataStore: DataStore
  ) {}

  start(): void {
    if (this.interval) return;
    this.interval = setInterval(() => this.tryMatchAll(), 1500);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  async enqueue(client: ConnectedClient, presetId: string): Promise<void> {
    if (client.isGuest || !client.uid) {
      this.roomManager.sendTo(client, {
        type: 'error',
        message: 'Ranked mode requires signing in.',
      });
      return;
    }

    if (!client.emailVerified) {
      this.roomManager.sendTo(client, {
        type: 'error',
        message: 'Please verify your email address before playing Ranked matches.',
      });
      return;
    }

    const preset = RANKED_PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      this.roomManager.sendTo(client, {
        type: 'error',
        message: `Unknown ranked preset '${presetId}'.`,
      });
      return;
    }

    this.removeClient(client.sessionId);

    const profile = await this.dataStore.getOrCreateUser(
      client.uid,
      client.displayName,
      client.photoURL
    );
    const rating = profile.ratings[preset.category].rating;

    const list = this.queues.get(presetId) ?? [];
    list.push({
      client,
      uid: client.uid,
      presetId,
      category: preset.category,
      rating,
      joinedAt: Date.now(),
    });
    this.queues.set(presetId, list);

    this.roomManager.sendTo(client, {
      type: 'ranked_queue_status',
      searching: true,
      presetId,
      queuedAt: Date.now(),
    });

    this.tryMatchPreset(presetId);
  }

  removeClient(sessionId: string): void {
    for (const [presetId, entries] of this.queues.entries()) {
      const idx = entries.findIndex((e) => e.client.sessionId === sessionId);
      if (idx !== -1) {
        const [removed] = entries.splice(idx, 1);
        this.queues.set(presetId, entries);
        this.roomManager.sendTo(removed.client, {
          type: 'ranked_queue_status',
          searching: false,
        });
      }
    }
  }

  private tryMatchAll(): void {
    for (const presetId of this.queues.keys()) {
      this.tryMatchPreset(presetId);
    }
  }

  private tryMatchPreset(presetId: string): void {
    const entries = this.queues.get(presetId);
    if (!entries || entries.length < 2) return;

    // Remove disconnected sockets
    const active = entries.filter((e) => e.client.ws.readyState === 1);
    this.queues.set(presetId, active);
    if (active.length < 2) return;

    const now = Date.now();
    const preset = RANKED_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        if (a.uid === b.uid) continue;

        const maxWaitSec = Math.max(now - a.joinedAt, now - b.joinedAt) / 1000;
        const allowedDiff = 100 + maxWaitSec * 15;
        if (Math.abs(a.rating - b.rating) <= allowedDiff) {
          // Pair them!
          active.splice(j, 1);
          active.splice(i, 1);
          this.queues.set(presetId, active);

          const aIsWhite = Math.random() < 0.5;
          const white = aIsWhite ? a : b;
          const black = aIsWhite ? b : a;

          this.roomManager.sendTo(white.client, {
            type: 'ranked_queue_status',
            searching: false,
          });
          this.roomManager.sendTo(black.client, {
            type: 'ranked_queue_status',
            searching: false,
          });

          this.roomManager.createRankedRoom(
            white.client,
            black.client,
            {
              rulesetId: 'standard-chess',
              modifiers: [],
              timeControl: {
                category: preset.category,
                initialMs: preset.initialMs,
                incrementMs: preset.incrementMs,
                label: preset.label,
              },
              colorPreference: 'random',
              allowTakebacks: false,
              isPublic: false,
              isRanked: true,
            },
            white.rating,
            black.rating
          );
          return;
        }
      }
    }
  }
}
