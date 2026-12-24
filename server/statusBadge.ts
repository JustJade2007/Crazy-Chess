import type { BuildChannel } from '../shared/protocol.js';

export type ServerStatusState = 'online' | 'maintenance' | 'updating' | 'offline';

export interface StatusBadgePayload {
  schemaVersion: 1;
  label: string;
  message: ServerStatusState;
  color: 'brightgreen' | 'orange' | 'blue' | 'red';
  cacheSeconds: number;
}

const STATUS_COLOR: Record<ServerStatusState, StatusBadgePayload['color']> = {
  online: 'brightgreen',
  maintenance: 'orange',
  updating: 'blue',
  offline: 'red',
};

export function normalizeServerStatus(raw?: string): ServerStatusState {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'maintenance' || val === 'updating' || val === 'offline') {
    return val;
  }
  return 'online';
}

export function getStatusBadgePayload(
  channel: BuildChannel,
  rawStatus?: string
): StatusBadgePayload {
  const state = normalizeServerStatus(rawStatus);
  return {
    schemaVersion: 1,
    label: `${channel} server`,
    message: state,
    color: STATUS_COLOR[state],
    cacheSeconds: 60,
  };
}
