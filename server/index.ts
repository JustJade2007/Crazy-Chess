import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { WebSocketServer } from 'ws';
import { rulesetRegistry } from '../shared/engine/registry.js';
import type { BuildChannel, BuildInfo, ClientMessage } from '../shared/protocol.js';
import { verifyIdToken } from './auth.js';
import { createDataStore, type RankedCategory } from './firestore.js';
import { RankedMatchmaker } from './matchmaker.js';
import { RoomManager, type ConnectedClient } from './roomManager.js';
import { getStatusBadgePayload, normalizeServerStatus } from './statusBadge.js';

const PORT = Number(process.env.PORT || 8080);
const APP_VERSION = '0.1.4';
const BUILD_CHANNEL: BuildChannel =
  process.env.BUILD_CHANNEL === 'beta' ? 'beta' : 'release';

export function createAppServer() {
  const app = express();
  app.use(express.json());

  const dataStore = createDataStore();

  const roomManager = new RoomManager({
    onRankedGameFinished: async (room) => {
      const white = room.players.white;
      const black = room.players.black;
      if (!white?.uid || !black?.uid) return;
      const cat = room.settings.timeControl.category;
      if (cat !== 'blitz' && cat !== 'rapid' && cat !== 'classical') return;
      try {
        await dataStore.recordRankedMatch({
          category: cat,
          timeLabel: room.settings.timeControl.label,
          whiteUid: white.uid,
          whiteName: white.displayName,
          blackUid: black.uid,
          blackName: black.displayName,
          winnerSeat: room.outcome.winnerSeat,
          reason: room.outcome.reason,
        });
      } catch (err) {
        console.error('[ranked] Failed to record match:', err);
      }
    },
  });
  roomManager.startClockLoop();

  const matchmaker = new RankedMatchmaker(roomManager, dataStore);
  matchmaker.start();

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    channel: BUILD_CHANNEL,
    version: APP_VERSION,
    status: normalizeServerStatus(process.env.SERVER_STATUS),
  });
});

app.get('/api/status-badge', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, max-age=0');
  res.json(getStatusBadgePayload(BUILD_CHANNEL, process.env.SERVER_STATUS));
});

app.get('/api/build-info', (_req, res) => {
  const info: BuildInfo = {
    channel: BUILD_CHANNEL,
    version: APP_VERSION,
    releaseUrl: process.env.RELEASE_URL || '',
    betaUrl: process.env.BETA_URL || '',
  };
  res.json(info);
});

app.get('/api/config', (_req, res) => {
  const apiKey = process.env.FIREBASE_API_KEY || '';
  const authDomain = process.env.FIREBASE_AUTH_DOMAIN || '';
  const projectId = process.env.FIREBASE_PROJECT_ID || '';
  const appId = process.env.FIREBASE_APP_ID || '';

  if (apiKey && authDomain && projectId && appId) {
    res.json({ firebase: { apiKey, authDomain, projectId, appId } });
  } else {
    res.json({ firebase: null });
  }
});

app.get('/api/rulesets', (_req, res) => {
  const rulesets = rulesetRegistry.list().map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    minSeats: r.minSeats,
    maxSeats: r.maxSeats,
    supportsModifiers: r.supportsModifiers,
    availableModifiers: r.availableModifiers,
  }));
  res.json({ rulesets });
});

app.get('/api/leaderboard', async (req, res) => {
  const rawCat = String(req.query.category || 'blitz');
  const category: RankedCategory =
    rawCat === 'rapid' || rawCat === 'classical' ? rawCat : 'blitz';
  try {
    const entries = await dataStore.getLeaderboard(category, 50);
    res.json({ category, entries });
  } catch (err) {
    console.error('[leaderboard] Error:', err);
    res.json({ category, entries: [] });
  }
});

app.get('/api/me', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const verified = await verifyIdToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const profile = await dataStore.getOrCreateUser(
      verified.uid,
      verified.displayName,
      verified.photoURL
    );
    const matches = await dataStore.getUserMatches(verified.uid, 20);
    res.json({ profile, matches, emailVerified: verified.emailVerified });
  } catch (err) {
    console.error('[me] Error:', err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// Serve built client static assets in production
const clientDist = path.resolve(process.cwd(), 'dist/client');
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
    next();
    return;
  }
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) {
      res.status(404).send('Client build not found. Run npm run build.');
    }
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const client: ConnectedClient = {
    ws,
    sessionId: randomUUID(),
    sessionToken: randomUUID(),
    displayName: 'Guest',
    isGuest: true,
    lastChatAt: 0,
  };

  ws.on('message', async (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      roomManager.sendTo(client, { type: 'error', message: 'Invalid message payload.' });
      return;
    }

    switch (msg.type) {
      case 'auth_hello': {
        client.sessionToken = msg.sessionToken || client.sessionToken;
        if (msg.idToken) {
          const verified = await verifyIdToken(msg.idToken);
          if (verified) {
            client.uid = verified.uid;
            client.displayName = verified.displayName.slice(0, 24);
            client.emailVerified = verified.emailVerified;
            client.photoURL = verified.photoURL;
            client.isGuest = false;
            await dataStore.getOrCreateUser(
              verified.uid,
              client.displayName,
              verified.photoURL
            );
          } else {
            client.uid = undefined;
            client.emailVerified = false;
            client.isGuest = true;
          }
        } else {
          client.uid = undefined;
          client.emailVerified = false;
          client.isGuest = true;
          const cleanName = (msg.displayName || '').trim().slice(0, 24);
          client.displayName = cleanName || `Guest-${client.sessionToken.slice(0, 4).toUpperCase()}`;
        }

        const { activeRoomCode } = roomManager.registerClient(client);
        roomManager.sendTo(client, {
          type: 'hello_ack',
          sessionId: client.sessionId,
          displayName: client.displayName,
          uid: client.uid,
          activeRoomCode,
        });
        break;
      }

      case 'list_lobby': {
        roomManager.sendTo(client, {
          type: 'lobby_list',
          rooms: roomManager.listPublicRooms(),
        });
        break;
      }

      case 'create_room': {
        matchmaker.removeClient(client.sessionId);
        roomManager.createRoom(client, { ...msg.settings, isRanked: false });
        break;
      }

      case 'join_room': {
        matchmaker.removeClient(client.sessionId);
        const res = roomManager.joinRoom(client, msg.code);
        if (!res.ok) {
          roomManager.sendTo(client, { type: 'error', message: res.error });
        }
        break;
      }

      case 'leave_room': {
        roomManager.leaveRoom(client);
        break;
      }

      case 'make_move': {
        const res = roomManager.makeMove(client, msg.roomId, msg.from, msg.to, msg.promotion);
        if (!res.ok) {
          roomManager.sendTo(client, { type: 'error', message: res.error });
        }
        break;
      }

      case 'resign': {
        roomManager.resign(client, msg.roomId);
        break;
      }

      case 'offer_draw': {
        roomManager.offerDraw(client, msg.roomId);
        break;
      }

      case 'respond_draw': {
        roomManager.respondDraw(client, msg.roomId, msg.accept);
        break;
      }

      case 'request_takeback': {
        roomManager.requestTakeback(client, msg.roomId);
        break;
      }

      case 'respond_takeback': {
        roomManager.respondTakeback(client, msg.roomId, msg.accept);
        break;
      }

      case 'vote_rematch': {
        roomManager.voteRematch(client, msg.roomId);
        break;
      }

      case 'send_chat': {
        roomManager.sendChat(client, msg.roomId, msg.text);
        break;
      }

      case 'join_ranked_queue': {
        await matchmaker.enqueue(client, msg.presetId);
        break;
      }

      case 'leave_ranked_queue': {
        matchmaker.removeClient(client.sessionId);
        break;
      }
    }
  });

  ws.on('close', () => {
    matchmaker.removeClient(client.sessionId);
    roomManager.handleDisconnect(client.sessionId);
  });
});

  const close = () =>
    new Promise<void>((resolve) => {
      matchmaker.stop();
      roomManager.stopClockLoop();
      wss.close(() => {
        server.close(() => resolve());
      });
    });

  return { app, server, wss, close };
}

if (process.env.VITEST !== 'true') {
  const { server } = createAppServer();
  server.listen(PORT, () => {
    console.log(`[crazy-chess] v${APP_VERSION} (${BUILD_CHANNEL}) listening on port ${PORT}`);
  });
}
