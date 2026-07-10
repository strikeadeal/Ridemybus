import { beforeEach, expect, it } from 'vitest';
import { loadSession, removeSession, saveSession } from './sessionStore';

beforeEach(() => window.localStorage.clear());

it('scopes credentials to normalized room and seat data without changing the URL', () => {
  saveSession({ roomCode: 'abc234', seatId: 'seat-1', reconnectToken: 'secret' });
  expect(loadSession('ABC234')).toEqual({ roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret' });
  expect(window.location.href).not.toContain('secret');
  removeSession('abc234');
  expect(loadSession('ABC234')).toBeNull();
});
