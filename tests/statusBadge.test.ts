import { describe, expect, it } from 'vitest';
import { getStatusBadgePayload, normalizeServerStatus } from '../server/statusBadge.js';

describe('Server Status Badge', () => {
  it('defaults to online when SERVER_STATUS is unset or unknown', () => {
    expect(normalizeServerStatus(undefined)).toBe('online');
    expect(normalizeServerStatus('invalid')).toBe('online');
    expect(getStatusBadgePayload('release')).toEqual({
      schemaVersion: 1,
      label: 'release server',
      message: 'online',
      color: 'brightgreen',
      cacheSeconds: 60,
    });
  });

  it('supports maintenance, updating, and offline states', () => {
    expect(getStatusBadgePayload('beta', 'maintenance')).toEqual({
      schemaVersion: 1,
      label: 'beta server',
      message: 'maintenance',
      color: 'orange',
      cacheSeconds: 60,
    });
    expect(getStatusBadgePayload('release', 'UPDATING')).toEqual({
      schemaVersion: 1,
      label: 'release server',
      message: 'updating',
      color: 'blue',
      cacheSeconds: 60,
    });
    expect(getStatusBadgePayload('beta', 'offline')).toEqual({
      schemaVersion: 1,
      label: 'beta server',
      message: 'offline',
      color: 'red',
      cacheSeconds: 60,
    });
  });
});
