import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OnlineApi } from './api';
import { RoomSocket, type RoomSocketCallbacks } from './RoomSocket';
import type { SavedRoomSession } from './sessionStore';

const session: SavedRoomSession = { roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'reconnect-secret' };

class FakeWebSocket extends EventTarget {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  close = vi.fn((code?: number) => {
    this.readyState = 3;
    this.dispatchEvent(new CloseEvent('close', { code }));
  });
  constructor(public url: string) { super(); FakeWebSocket.instances.push(this); }
  send(data: string) { this.sent.push(data); }
  open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
  message(data: unknown) { this.dispatchEvent(new MessageEvent('message', { data })); }
  disconnect() { this.readyState = 3; this.dispatchEvent(new CloseEvent('close')); }
}

describe('RoomSocket', () => {
  beforeEach(() => { FakeWebSocket.instances = []; vi.useFakeTimers(); });

  it('uses a fresh one-use ticket and never places the reconnect token in the URL', async () => {
    const requestSocketTicket = vi.fn().mockResolvedValue({ protocolVersion: 1, ticket: 'one-use-ticket', expiresInMs: 30_000 });
    const socket = new RoomSocket({ requestSocketTicket } as unknown as OnlineApi, environment());
    await socket.connect(session, callbacks());
    expect(requestSocketTicket).toHaveBeenCalledWith('ABC234', 'reconnect-secret');
    expect(FakeWebSocket.instances[0].url).toContain('ticket=one-use-ticket');
    expect(FakeWebSocket.instances[0].url).not.toContain(session.reconnectToken);
  });

  it('validates frames and closes invalid server messages with protocol error', async () => {
    const cb = callbacks();
    const socket = new RoomSocket(api(), environment());
    await socket.connect(session, cb);
    const ws = FakeWebSocket.instances[0];
    ws.message(JSON.stringify({ type: 'not-a-message' }));
    expect(cb.onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_MESSAGE' }));
    expect(ws.close).toHaveBeenCalledWith(1002, 'Invalid server message');
  });

  it('ignores late frames from a closed transport', async () => {
    const cb = callbacks();
    const socket = new RoomSocket(api(), environment());
    await socket.connect(session, cb);
    const oldSocket = FakeWebSocket.instances[0];
    socket.close();
    oldSocket.message(JSON.stringify({ type: 'ack', protocolVersion: 1, clientCommandId: 'late', revision: 1 }));
    expect(cb.onMessage).not.toHaveBeenCalled();
  });

  it('backs off, requests a new ticket for each retry, and close prevents retries', async () => {
    const requestSocketTicket = vi.fn().mockResolvedValue({ protocolVersion: 1, ticket: 'ticket', expiresInMs: 30_000 });
    const socket = new RoomSocket({ requestSocketTicket } as unknown as OnlineApi, environment());
    await socket.connect(session, callbacks());
    for (const delay of [0, 500, 1_000, 2_000, 5_000, 5_000]) {
      FakeWebSocket.instances.at(-1)!.disconnect();
      await vi.advanceTimersByTimeAsync(delay);
    }
    expect(requestSocketTicket).toHaveBeenCalledTimes(7);
    socket.close();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(requestSocketTicket).toHaveBeenCalledTimes(7);
  });

  it('retries immediately when connectivity returns or the page becomes visible', async () => {
    const env = environment();
    const requestSocketTicket = vi.fn().mockResolvedValue({ protocolVersion: 1, ticket: 'ticket', expiresInMs: 30_000 });
    const socket = new RoomSocket({ requestSocketTicket } as unknown as OnlineApi, env);
    await socket.connect(session, callbacks());
    FakeWebSocket.instances[0].disconnect();
    await vi.runOnlyPendingTimersAsync();
    FakeWebSocket.instances[1].disconnect();
    env.windowImpl.dispatchEvent(new Event('online'));
    await Promise.resolve();
    expect(requestSocketTicket).toHaveBeenCalledTimes(3);
    FakeWebSocket.instances[2].disconnect();
    Object.defineProperty(env.documentImpl, 'visibilityState', { configurable: true, value: 'visible' });
    env.documentImpl.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(requestSocketTicket).toHaveBeenCalledTimes(4);
  });
});

function api(): OnlineApi {
  return { requestSocketTicket: vi.fn().mockResolvedValue({ protocolVersion: 1, ticket: 'ticket', expiresInMs: 30_000 }) } as unknown as OnlineApi;
}
function callbacks(): RoomSocketCallbacks {
  return { onStatus: vi.fn(), onMessage: vi.fn(), onError: vi.fn() };
}
function environment() {
  return {
    WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    setTimeoutImpl: setTimeout,
    clearTimeoutImpl: clearTimeout,
    windowImpl: new EventTarget(),
    documentImpl: Object.assign(new EventTarget(), { visibilityState: 'hidden' as DocumentVisibilityState }),
  };
}
