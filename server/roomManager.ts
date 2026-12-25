import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { rulesetRegistry } from '../shared/engine/registry.js';
import type { GameOutcome, RulesetInstance, SeatId } from '../shared/engine/types.js';
import type {
  ChatMessage,
  PlayerInfo,
  PublicLobbyRoom,
  RoomSettings,
  RoomStatePayload,
  ServerMessage,
} from '../shared/protocol.js';

export interface ConnectedClient {
  ws: WebSocket;
  sessionId: string;
  sessionToken: string;
  displayName: string;
  uid?: string;
  emailVerified?: boolean;
  photoURL?: string;
  isGuest: boolean;
  roomId?: string;
  lastChatAt: number;
}

interface InternalRoom {
  roomId: string;
  code: string;
  createdAt: number;
  status: 'waiting' | 'active' | 'finished';
  settings: RoomSettings;
  engine: RulesetInstance;
  players: Record<SeatId, PlayerInfo | null>;
  clocksMs: Record<SeatId, number>;
  lastTickAt: number;
  outcome: GameOutcome;
  drawOfferFrom: SeatId | null;
  takebackOfferFrom: SeatId | null;
  rematchVotes: Set<SeatId>;
  chat: ChatMessage[];
  disconnectTimers: Map<SeatId, ReturnType<typeof setTimeout>>;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const RECONNECT_GRACE_MS = 60_000;

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return randomUUID().slice(0, 6).toUpperCase();
}

export class RoomManager {
  private roomsById = new Map<string, InternalRoom>();
  private roomsByCode = new Map<string, InternalRoom>();
  private clientsBySessionId = new Map<string, ConnectedClient>();
  private sessionIdByToken = new Map<string, string>();
  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private lastClockBroadcast = 0;
  private onRankedGameFinished?: (room: RoomStatePayload) => void;

  constructor(options?: { onRankedGameFinished?: (room: RoomStatePayload) => void }) {
    this.onRankedGameFinished = options?.onRankedGameFinished;
  }

  startClockLoop(): void {
    if (this.clockInterval) return;
    this.clockInterval = setInterval(() => this.tickClocks(), 100);
  }

  stopClockLoop(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
    for (const room of this.roomsById.values()) {
      for (const timer of room.disconnectTimers.values()) {
        clearTimeout(timer);
      }
      room.disconnectTimers.clear();
    }
  }

  registerClient(client: ConnectedClient): { activeRoomCode?: string } {
    const existingId = this.sessionIdByToken.get(client.sessionToken);
    if (existingId) {
      const prev = this.clientsBySessionId.get(existingId);
      if (prev) {
        client.sessionId = prev.sessionId;
        client.roomId = prev.roomId;
      }
    }
    this.sessionIdByToken.set(client.sessionToken, client.sessionId);
    this.clientsBySessionId.set(client.sessionId, client);

    if (client.roomId) {
      const room = this.roomsById.get(client.roomId);
      if (room && room.status !== 'finished') {
        const seat = this.findPlayerSeat(room, client.sessionId);
        if (seat && room.players[seat]) {
          const timer = room.disconnectTimers.get(seat);
          if (timer) {
            clearTimeout(timer);
            room.disconnectTimers.delete(seat);
          }
          room.players[seat]!.connected = true;
          room.players[seat]!.disconnectedAt = undefined;
          room.players[seat]!.reconnectDeadline = undefined;
          this.broadcastRoomState(room);
          return { activeRoomCode: room.code };
        }
      }
      client.roomId = undefined;
    }
    return {};
  }

  handleDisconnect(sessionId: string): void {
    const client = this.clientsBySessionId.get(sessionId);
    if (!client || !client.roomId) return;
    const room = this.roomsById.get(client.roomId);
    if (!room) return;

    const seat = this.findPlayerSeat(room, sessionId);
    if (!seat || !room.players[seat]) return;

    room.players[seat]!.connected = false;
    const now = Date.now();
    room.players[seat]!.disconnectedAt = now;

    if (room.status === 'waiting') {
      this.leaveRoom(client);
      return;
    }

    if (room.status === 'active') {
      room.players[seat]!.reconnectDeadline = now + RECONNECT_GRACE_MS;
      this.pushSystemChat(
        room,
        `${room.players[seat]!.displayName} disconnected. 60s to reconnect.`
      );
      this.broadcastRoomState(room);

      const existingTimer = room.disconnectTimers.get(seat);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        this.forfeitDisconnected(room.roomId, seat);
      }, RECONNECT_GRACE_MS);
      room.disconnectTimers.set(seat, timer);
    }
  }

  private forfeitDisconnected(roomId: string, seat: SeatId): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'active') return;
    const player = room.players[seat];
    if (!player || player.connected) return;

    const winnerSeat: SeatId = seat === 'white' ? 'black' : 'white';
    this.finishRoom(room, { status: 'win', winnerSeat, reason: 'abandonment' });
  }

  createRoom(
    host: ConnectedClient,
    settings: RoomSettings,
    autoJoinHost = true
  ): RoomStatePayload {
    if (autoJoinHost && host.roomId) {
      this.leaveRoom(host);
    }

    const code = generateRoomCode(new Set(this.roomsByCode.keys()));
    const roomId = randomUUID();
    const sanitizedSettings: RoomSettings = {
      ...settings,
      allowTakebacks: settings.isRanked ? false : settings.allowTakebacks,
      isPublic: settings.isRanked ? false : settings.isPublic,
    };

    const engine = rulesetRegistry.createInstance(sanitizedSettings.rulesetId, {
      modifiers: sanitizedSettings.modifiers,
    });

    const initialMs = sanitizedSettings.timeControl.initialMs;
    const room: InternalRoom = {
      roomId,
      code,
      createdAt: Date.now(),
      status: 'waiting',
      settings: sanitizedSettings,
      engine,
      players: { white: null, black: null },
      clocksMs: { white: initialMs, black: initialMs },
      lastTickAt: Date.now(),
      outcome: { status: 'ongoing', reason: 'ongoing' },
      drawOfferFrom: null,
      takebackOfferFrom: null,
      rematchVotes: new Set(),
      chat: [],
      disconnectTimers: new Map(),
    };

    this.roomsById.set(roomId, room);
    this.roomsByCode.set(code, room);

    if (autoJoinHost) {
      const hostSeat: SeatId =
        sanitizedSettings.colorPreference === 'random'
          ? Math.random() < 0.5
            ? 'white'
            : 'black'
          : sanitizedSettings.colorPreference;

      room.players[hostSeat] = this.toPlayerInfo(host, hostSeat);
      host.roomId = roomId;
      this.broadcastRoomState(room);
    }

    return this.toPayload(room);
  }

  createRankedRoom(
    whiteClient: ConnectedClient,
    blackClient: ConnectedClient,
    settings: RoomSettings,
    whiteRating: number,
    blackRating: number
  ): RoomStatePayload {
    const payload = this.createRoom(whiteClient, settings, false);
    const room = this.roomsById.get(payload.roomId)!;

    room.players.white = { ...this.toPlayerInfo(whiteClient, 'white'), rating: whiteRating };
    room.players.black = { ...this.toPlayerInfo(blackClient, 'black'), rating: blackRating };
    whiteClient.roomId = room.roomId;
    blackClient.roomId = room.roomId;

    room.status = 'active';
    room.lastTickAt = Date.now();
    this.pushSystemChat(room, `Ranked match started (${settings.timeControl.label}). Good luck!`);
    this.broadcastRoomState(room);
    return this.toPayload(room);
  }

  joinRoom(client: ConnectedClient, codeInput: string): { ok: true } | { ok: false; error: string } {
    const code = codeInput.trim().toUpperCase();
    const room = this.roomsByCode.get(code);
    if (!room) {
      return { ok: false, error: `Room '${code}' not found.` };
    }

    const existingSeat = this.findPlayerSeat(room, client.sessionId);
    if (existingSeat) {
      client.roomId = room.roomId;
      room.players[existingSeat]!.connected = true;
      room.players[existingSeat]!.disconnectedAt = undefined;
      room.players[existingSeat]!.reconnectDeadline = undefined;
      const timer = room.disconnectTimers.get(existingSeat);
      if (timer) {
        clearTimeout(timer);
        room.disconnectTimers.delete(existingSeat);
      }
      this.broadcastRoomState(room);
      return { ok: true };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'This match is already in progress or finished.' };
    }

    const openSeat: SeatId | null = !room.players.white
      ? 'white'
      : !room.players.black
      ? 'black'
      : null;

    if (!openSeat) {
      return { ok: false, error: 'Room is full.' };
    }

    if (client.roomId && client.roomId !== room.roomId) {
      this.leaveRoom(client);
    }

    room.players[openSeat] = this.toPlayerInfo(client, openSeat);
    client.roomId = room.roomId;

    if (room.players.white && room.players.black) {
      room.status = 'active';
      room.lastTickAt = Date.now();
      this.pushSystemChat(room, 'Both players connected. Game started!');
    }

    this.broadcastRoomState(room);
    return { ok: true };
  }

  leaveRoom(client: ConnectedClient): void {
    if (!client.roomId) return;
    const room = this.roomsById.get(client.roomId);
    client.roomId = undefined;
    if (!room) return;

    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat) return;

    if (room.status === 'active') {
      const winnerSeat: SeatId = seat === 'white' ? 'black' : 'white';
      this.finishRoom(room, { status: 'win', winnerSeat, reason: 'resignation' });
      return;
    }

    room.players[seat] = null;
    if (!room.players.white && !room.players.black) {
      this.deleteRoom(room);
    } else {
      this.broadcastRoomState(room);
    }
  }

  makeMove(
    client: ConnectedClient,
    roomId: string,
    from: string,
    to: string,
    promotion?: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.roomsById.get(roomId);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'active') return { ok: false, error: 'Game is not active.' };

    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat) return { ok: false, error: 'You are not a player in this room.' };

    this.applyElapsedClock(room);
    if (room.status !== 'active') {
      return { ok: false, error: 'Time expired.' };
    }

    const result = room.engine.applyAction({
      type: 'move',
      seat,
      from,
      to,
      promotion,
    });

    if (!result.ok) {
      return result;
    }

    // Add increment to the player who just moved (after first move of each side)
    if (room.settings.timeControl.initialMs > 0 && room.settings.timeControl.incrementMs > 0) {
      room.clocksMs[seat] += room.settings.timeControl.incrementMs;
    }
    room.lastTickAt = Date.now();
    room.drawOfferFrom = null;
    room.takebackOfferFrom = null;

    if (result.snapshot.outcome.status !== 'ongoing') {
      this.finishRoom(room, result.snapshot.outcome);
    } else {
      this.broadcastRoomState(room);
    }
    return { ok: true };
  }

  resign(client: ConnectedClient, roomId: string): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'active') return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat) return;
    const winnerSeat: SeatId = seat === 'white' ? 'black' : 'white';
    this.finishRoom(room, { status: 'win', winnerSeat, reason: 'resignation' });
  }

  offerDraw(client: ConnectedClient, roomId: string): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'active') return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat || room.drawOfferFrom === seat) return;
    room.drawOfferFrom = seat;
    this.pushSystemChat(room, `${client.displayName} offered a draw.`);
    this.broadcastRoomState(room);
  }

  respondDraw(client: ConnectedClient, roomId: string, accept: boolean): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'active' || !room.drawOfferFrom) return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat || seat === room.drawOfferFrom) return;

    if (accept) {
      this.finishRoom(room, { status: 'draw', reason: 'agreement' });
    } else {
      room.drawOfferFrom = null;
      this.pushSystemChat(room, `${client.displayName} declined the draw.`);
      this.broadcastRoomState(room);
    }
  }

  requestTakeback(client: ConnectedClient, roomId: string): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'active') return;
    if (!room.settings.allowTakebacks || room.settings.isRanked) return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat || !room.engine.canTakeback(seat)) return;
    room.takebackOfferFrom = seat;
    this.pushSystemChat(room, `${client.displayName} requested a takeback.`);
    this.broadcastRoomState(room);
  }

  respondTakeback(client: ConnectedClient, roomId: string, accept: boolean): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'active' || !room.takebackOfferFrom) return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat || seat === room.takebackOfferFrom) return;

    if (accept) {
      room.engine.takeback(1);
      room.takebackOfferFrom = null;
      room.lastTickAt = Date.now();
      this.pushSystemChat(room, `${client.displayName} accepted the takeback.`);
    } else {
      room.takebackOfferFrom = null;
      this.pushSystemChat(room, `${client.displayName} declined the takeback.`);
    }
    this.broadcastRoomState(room);
  }

  voteRematch(client: ConnectedClient, roomId: string): void {
    const room = this.roomsById.get(roomId);
    if (!room || room.status !== 'finished') return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat) return;

    room.rematchVotes.add(seat);
    if (room.rematchVotes.has('white') && room.rematchVotes.has('black')) {
      // Swap colors on rematch
      const prevWhite = room.players.white;
      const prevBlack = room.players.black;
      if (prevWhite) prevWhite.seat = 'black';
      if (prevBlack) prevBlack.seat = 'white';
      room.players.white = prevBlack;
      room.players.black = prevWhite;

      room.engine = rulesetRegistry.createInstance(room.settings.rulesetId, {
        modifiers: room.settings.modifiers,
      });
      const initialMs = room.settings.timeControl.initialMs;
      room.clocksMs = { white: initialMs, black: initialMs };
      room.status = 'active';
      room.outcome = { status: 'ongoing', reason: 'ongoing' };
      room.drawOfferFrom = null;
      room.takebackOfferFrom = null;
      room.rematchVotes.clear();
      room.lastTickAt = Date.now();
      this.pushSystemChat(room, 'Rematch started! Colors swapped.');
    } else {
      this.pushSystemChat(room, `${client.displayName} wants a rematch.`);
    }
    this.broadcastRoomState(room);
  }

  sendChat(client: ConnectedClient, roomId: string, rawText: string): void {
    const room = this.roomsById.get(roomId);
    if (!room) return;
    const seat = this.findPlayerSeat(room, client.sessionId);
    if (!seat) return;

    const now = Date.now();
    if (now - client.lastChatAt < 400) return;
    client.lastChatAt = now;

    const text = rawText.trim().slice(0, 300);
    if (!text) return;

    const message: ChatMessage = {
      id: randomUUID(),
      senderName: client.displayName,
      senderSeat: seat,
      text,
      timestamp: now,
    };
    room.chat.push(message);
    if (room.chat.length > 100) room.chat.shift();

    this.broadcast(room, { type: 'chat_message', roomId: room.roomId, message });
  }

  listPublicRooms(): PublicLobbyRoom[] {
    const list: PublicLobbyRoom[] = [];
    for (const room of this.roomsById.values()) {
      if (room.status === 'waiting' && room.settings.isPublic && !room.settings.isRanked) {
        const host = room.players.white ?? room.players.black;
        list.push({
          code: room.code,
          hostName: host?.displayName ?? 'Host',
          rulesetId: room.settings.rulesetId,
          timeControl: room.settings.timeControl,
          allowTakebacks: room.settings.allowTakebacks,
          createdAt: room.createdAt,
        });
      }
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  getRoomPayload(roomId: string): RoomStatePayload | null {
    const room = this.roomsById.get(roomId);
    return room ? this.toPayload(room) : null;
  }

  private tickClocks(): void {
    const now = Date.now();
    const shouldBroadcastSync = now - this.lastClockBroadcast >= 1000;
    if (shouldBroadcastSync) this.lastClockBroadcast = now;

    for (const room of this.roomsById.values()) {
      if (room.status !== 'active' || room.settings.timeControl.initialMs <= 0) continue;
      this.applyElapsedClock(room, now);
      if (room.status === 'active' && shouldBroadcastSync) {
        this.broadcast(room, {
          type: 'clock_sync',
          roomId: room.roomId,
          clocksMs: { ...room.clocksMs },
          lastTickAt: room.lastTickAt,
        });
      }
    }
  }

  private applyElapsedClock(room: InternalRoom, now = Date.now()): void {
    if (room.status !== 'active' || room.settings.timeControl.initialMs <= 0) return;
    // Start clock countdown after White's first move (or immediately if desired; ply >= 1 keeps first-move fair)
    const snapshot = room.engine.getSnapshot();
    if (snapshot.ply === 0) {
      room.lastTickAt = now;
      return;
    }

    const elapsed = Math.max(0, now - room.lastTickAt);
    room.lastTickAt = now;
    const activeSeat = room.engine.getSeatForTurn();
    room.clocksMs[activeSeat] = Math.max(0, room.clocksMs[activeSeat] - elapsed);

    if (room.clocksMs[activeSeat] <= 0) {
      const winnerSeat: SeatId = activeSeat === 'white' ? 'black' : 'white';
      this.finishRoom(room, { status: 'win', winnerSeat, reason: 'timeout' });
    }
  }

  private finishRoom(room: InternalRoom, outcome: GameOutcome): void {
    room.status = 'finished';
    room.outcome = outcome;
    room.drawOfferFrom = null;
    room.takebackOfferFrom = null;
    for (const timer of room.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    room.disconnectTimers.clear();

    const payload = this.toPayload(room);
    this.broadcastRoomState(room);
    if (room.settings.isRanked && this.onRankedGameFinished) {
      this.onRankedGameFinished(payload);
    }
  }

  private deleteRoom(room: InternalRoom): void {
    for (const timer of room.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.roomsById.delete(room.roomId);
    this.roomsByCode.delete(room.code);
  }

  private findPlayerSeat(room: InternalRoom, sessionId: string): SeatId | null {
    for (const [seat, p] of Object.entries(room.players)) {
      if (p && p.sessionId === sessionId) return seat;
    }
    return null;
  }

  private toPlayerInfo(client: ConnectedClient, seat: SeatId): PlayerInfo {
    return {
      sessionId: client.sessionId,
      uid: client.uid,
      displayName: client.displayName,
      photoURL: client.photoURL,
      isGuest: client.isGuest,
      seat,
      connected: true,
    };
  }

  private pushSystemChat(room: InternalRoom, text: string): void {
    const msg: ChatMessage = {
      id: randomUUID(),
      senderName: 'System',
      text,
      timestamp: Date.now(),
      system: true,
    };
    room.chat.push(msg);
    if (room.chat.length > 100) room.chat.shift();
  }

  private toPayload(room: InternalRoom): RoomStatePayload {
    return {
      roomId: room.roomId,
      code: room.code,
      status: room.status,
      settings: room.settings,
      players: { ...room.players },
      clocksMs: { ...room.clocksMs },
      lastTickAt: room.lastTickAt,
      snapshot: room.engine.getSnapshot(),
      outcome: room.outcome,
      drawOfferFrom: room.drawOfferFrom,
      takebackOfferFrom: room.takebackOfferFrom,
      rematchVotes: Array.from(room.rematchVotes),
      chat: [...room.chat],
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    const payload = this.toPayload(room);
    for (const [seat, player] of Object.entries(room.players)) {
      if (!player) continue;
      const client = this.clientsBySessionId.get(player.sessionId);
      if (client && client.ws.readyState === 1) {
        this.sendTo(client, {
          type: 'room_state',
          room: payload,
          yourSeat: seat,
        });
      }
    }
  }

  private broadcast(room: InternalRoom, msg: ServerMessage): void {
    for (const player of Object.values(room.players)) {
      if (!player) continue;
      const client = this.clientsBySessionId.get(player.sessionId);
      if (client && client.ws.readyState === 1) {
        this.sendTo(client, msg);
      }
    }
  }

  sendTo(client: ConnectedClient, msg: ServerMessage): void {
    if (client.ws.readyState === 1) {
      client.ws.send(JSON.stringify(msg));
    }
  }
}
