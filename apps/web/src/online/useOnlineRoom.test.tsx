import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, type RoomView } from '@ridemybus/protocol';
import type { OnlineApi } from './api';
import { saveSession } from './sessionStore';
import { useOnlineRoom } from './useOnlineRoom';

const view = (): RoomView => ({ protocolVersion: PROTOCOL_VERSION, roomCode: 'ABC234', revision: 3, status: 'lobby', selfSeatId: 'seat-1', hostSeatId: 'seat-1', seats: [{ id: 'seat-1', name: 'Alice', connected: true }], pause: { active: false, mode: 'grace', offlineSeatIds: [] }, allowedActions: ['start_game'], game: null });

class HookSocket extends EventTarget {
  static OPEN = 1; static instances: HookSocket[] = [];
  readyState = 0; sent: string[] = [];
  constructor(public url: string) { super(); HookSocket.instances.push(this); }
  send(value: string) { this.sent.push(value); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
  message(value: unknown) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) })); }
}

beforeEach(() => { window.localStorage.clear(); HookSocket.instances = []; });

it('drives state only from snapshots and sends stable command metadata', async () => {
  saveSession({ roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret' });
  const api = { requestSocketTicket: vi.fn().mockResolvedValue({ protocolVersion: PROTOCOL_VERSION, ticket: 'ticket', expiresInMs: 30_000 }) } as unknown as OnlineApi;
  const { result } = renderHook(() => useOnlineRoom('ABC234', { api, environment: { WebSocketImpl: HookSocket as unknown as typeof WebSocket, setTimeoutImpl: setTimeout, clearTimeoutImpl: clearTimeout, windowImpl: window, documentImpl: document }, randomUUID: () => 'command-1' }));
  await act(async () => {});
  act(() => { HookSocket.instances[0].open(); HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: view() }); });
  expect(result.current.view?.revision).toBe(3);
  act(() => result.current.command({ type: 'start_game' }));
  expect(JSON.parse(HookSocket.instances[0].sent[0])).toMatchObject({ clientCommandId: 'command-1', expectedRevision: 3 });
  expect(result.current.pendingActions).toEqual(['start_game']);
  expect(result.current.view?.revision).toBe(3);
  act(() => HookSocket.instances[0].message({ type: 'ack', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'command-1', revision: 4 }));
  expect(result.current.pendingActions).toEqual([]);
});

it('clears room state and blocks commands until a changed session receives a snapshot', async () => {
  saveSession({ roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret-a' });
  saveSession({ roomCode: 'DEF234', seatId: 'seat-2', reconnectToken: 'secret-b' });
  const api = { requestSocketTicket: vi.fn().mockResolvedValue({ protocolVersion: PROTOCOL_VERSION, ticket: 'ticket', expiresInMs: 30_000 }) } as unknown as OnlineApi;
  const options = { api, environment: { WebSocketImpl: HookSocket as unknown as typeof WebSocket, setTimeoutImpl: setTimeout, clearTimeoutImpl: clearTimeout, windowImpl: window, documentImpl: document }, randomUUID: () => 'command-1' };
  const { result, rerender } = renderHook(({ code }) => useOnlineRoom(code, options), { initialProps: { code: 'ABC234' } });
  await act(async () => {});
  act(() => { HookSocket.instances[0].open(); HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: view() }); });
  expect(result.current.view?.roomCode).toBe('ABC234');
  rerender({ code: 'DEF234' });
  await act(async () => {});
  expect(result.current.view).toBeNull();
  act(() => result.current.command({ type: 'start_game' }));
  expect(HookSocket.instances[1].sent).toHaveLength(0);
});

it('preserves the last snapshot across manual retry and accepts a newer snapshot', async () => {
  saveSession({ roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret' });
  const api = { requestSocketTicket: vi.fn().mockResolvedValue({ protocolVersion: PROTOCOL_VERSION, ticket: 'ticket', expiresInMs: 30_000 }) } as unknown as OnlineApi;
  const { result } = renderHook(() => useOnlineRoom('ABC234', { api, environment: { WebSocketImpl: HookSocket as unknown as typeof WebSocket, setTimeoutImpl: setTimeout, clearTimeoutImpl: clearTimeout, windowImpl: window, documentImpl: document } }));
  await act(async () => {});
  act(() => { HookSocket.instances[0].open(); HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: view() }); });
  act(() => result.current.retry());
  await act(async () => {});
  expect(result.current.view?.revision).toBe(3);
  act(() => { HookSocket.instances[1].open(); HookSocket.instances[1].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: { ...view(), revision: 4 } }); });
  expect(result.current.view?.revision).toBe(4);
});

it('reconciles a command whose acknowledgement was lost when reconnect receives an advanced snapshot', async () => {
  saveSession({ roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret' });
  const api = { requestSocketTicket: vi.fn().mockResolvedValue({ protocolVersion: PROTOCOL_VERSION, ticket: 'ticket', expiresInMs: 30_000 }) } as unknown as OnlineApi;
  const { result } = renderHook(() => useOnlineRoom('ABC234', {
    api,
    environment: { WebSocketImpl: HookSocket as unknown as typeof WebSocket, setTimeoutImpl: setTimeout, clearTimeoutImpl: clearTimeout, windowImpl: window, documentImpl: document },
    randomUUID: () => 'lost-ack',
  }));
  await act(async () => {});
  act(() => { HookSocket.instances[0].open(); HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: view() }); });
  act(() => result.current.command({ type: 'start_game' }));
  expect(result.current.pendingActions).toEqual(['start_game']);

  act(() => result.current.retry());
  await act(async () => {});
  act(() => {
    HookSocket.instances[1].open();
    HookSocket.instances[1].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: { ...view(), revision: 4 } });
  });

  expect(result.current.pendingActions).toEqual([]);
  expect(result.current.view?.revision).toBe(4);
});

it('keeps an in-flight command pending on equal or stale snapshots', async () => {
  saveSession({ roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret' });
  const api = { requestSocketTicket: vi.fn().mockResolvedValue({ protocolVersion: PROTOCOL_VERSION, ticket: 'ticket', expiresInMs: 30_000 }) } as unknown as OnlineApi;
  const { result } = renderHook(() => useOnlineRoom('ABC234', {
    api,
    environment: { WebSocketImpl: HookSocket as unknown as typeof WebSocket, setTimeoutImpl: setTimeout, clearTimeoutImpl: clearTimeout, windowImpl: window, documentImpl: document },
    randomUUID: () => 'in-flight',
  }));
  await act(async () => {});
  act(() => { HookSocket.instances[0].open(); HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: view() }); });
  act(() => result.current.command({ type: 'start_game' }));

  act(() => HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: view() }));
  act(() => HookSocket.instances[0].message({ type: 'snapshot', protocolVersion: PROTOCOL_VERSION, view: { ...view(), revision: 2 } }));

  expect(result.current.pendingActions).toEqual(['start_game']);
  expect(result.current.view?.revision).toBe(3);
});
