import type { ClientMessage, ServerMessage } from '../../shared/protocol.js';

const SESSION_TOKEN_KEY = 'crazy_chess_session_token';

export function getOrCreateSessionToken(): string {
  let token = sessionStorage.getItem(SESSION_TOKEN_KEY);
  if (!token) {
    token = crypto.randomUUID();
    sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  }
  return token;
}

export class WsClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(msg: ServerMessage) => void>();
  private statusListeners = new Set<(connected: boolean) => void>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private authPayload: { displayName?: string; idToken?: string } = {};
  private closedManually = false;

  connect(authPayload?: { displayName?: string; idToken?: string }): void {
    if (authPayload) {
      this.authPayload = authPayload;
    }
    this.closedManually = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.notifyStatus(true);
      this.send({
        type: 'auth_hello',
        sessionToken: getOrCreateSessionToken(),
        displayName: this.authPayload.displayName,
        idToken: this.authPayload.idToken,
      });
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage;
        for (const fn of this.listeners) fn(msg);
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onclose = () => {
      this.notifyStatus(false);
      this.ws = null;
      if (!this.closedManually) {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 1500);
      }
    };
  }

  updateAuth(authPayload: { displayName?: string; idToken?: string }): void {
    this.authPayload = authPayload;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({
        type: 'auth_hello',
        sessionToken: getOrCreateSessionToken(),
        displayName: authPayload.displayName,
        idToken: authPayload.idToken,
      });
    }
  }

  send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  subscribe(fn: (msg: ServerMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  subscribeStatus(fn: (connected: boolean) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.ws?.readyState === WebSocket.OPEN);
    return () => this.statusListeners.delete(fn);
  }

  close(): void {
    this.closedManually = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }

  private notifyStatus(connected: boolean): void {
    for (const fn of this.statusListeners) fn(connected);
  }
}
