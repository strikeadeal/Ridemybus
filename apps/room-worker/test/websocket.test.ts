import { SELF } from 'cloudflare:test';
import { PROTOCOL_VERSION, CreateRoomResponseSchema, JoinRoomResponseSchema, ServerMessageSchema, SocketTicketResponseSchema } from '@ridemybus/protocol';
import { describe, expect, it } from 'vitest';

const origin = 'http://localhost:5173';
const headers = { 'content-type': 'application/json', origin };

async function setup() {
  const created = await SELF.fetch('https://rooms.test/rooms', { method: 'POST', headers, body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Alice' }) });
  const host = CreateRoomResponseSchema.parse(await created.json());
  const joined = await SELF.fetch(`https://rooms.test/rooms/${host.roomCode}/join`, { method: 'POST', headers, body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Bob' }) });
  const guest = JoinRoomResponseSchema.parse(await joined.json());
  return { host, guest };
}

async function ticket(code: string, token: string) {
  const response = await SELF.fetch(`https://rooms.test/rooms/${code}/socket-ticket`, { method: 'POST', headers: { origin, authorization: `Bearer ${token}` } });
  return SocketTicketResponseSchema.parse(await response.json()).ticket;
}

async function connect(code: string, value: string) {
  const response = await SELF.fetch(`https://rooms.test/rooms/${code}/socket?ticket=${encodeURIComponent(value)}`, { headers: { origin, upgrade: 'websocket' } });
  expect(response.status, response.status === 101 ? undefined : await response.clone().text()).toBe(101);
  const socket = response.webSocket!;
  socket.accept();
  return socket;
}

function next(socket: WebSocket): Promise<ReturnType<typeof ServerMessageSchema.parse>> {
  return new Promise((resolve, reject) => {
    socket.addEventListener('message', event => resolve(ServerMessageSchema.parse(JSON.parse(String(event.data)))), { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
}

function nextMany(socket: WebSocket, count: number): Promise<ReturnType<typeof ServerMessageSchema.parse>[]> {
  return new Promise((resolve, reject) => {
    const messages: ReturnType<typeof ServerMessageSchema.parse>[] = [];
    socket.addEventListener('message', event => {
      messages.push(ServerMessageSchema.parse(JSON.parse(String(event.data))));
      if (messages.length === count) resolve(messages);
    });
    socket.addEventListener('error', reject, { once: true });
  });
}

function closed(socket: WebSocket): Promise<CloseEvent> {
  return new Promise(resolve => socket.addEventListener('close', event => resolve(event as CloseEvent), { once: true }));
}

describe('room websocket boundary', () => {
  it('requires and consumes a single-use ticket', async () => {
    const { host } = await setup();
    const value = await ticket(host.roomCode, host.reconnectToken);
    await connect(host.roomCode, value);
    const reused = await SELF.fetch(`https://rooms.test/rooms/${host.roomCode}/socket?ticket=${value}`, { headers: { origin, upgrade: 'websocket' } });
    expect(reused.status).toBe(401);
  });

  it('rejects malformed messages and broadcasts personalized snapshots', async () => {
    const { host, guest } = await setup();
    const hostSocket = await connect(host.roomCode, await ticket(host.roomCode, host.reconnectToken));
    await next(hostSocket);
    const hostPresence = next(hostSocket);
    const guestSocket = await connect(host.roomCode, await ticket(host.roomCode, guest.reconnectToken));
    await next(guestSocket);
    await hostPresence;

    const malformed = next(hostSocket);
    hostSocket.send('{"type":"command","deck":["AS"]}');
    expect(await malformed).toMatchObject({ type: 'error', code: 'INVALID_MESSAGE' });

    const hostNext = nextMany(hostSocket, 2);
    const guestNext = next(guestSocket);
    hostSocket.send(JSON.stringify({ type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'start-1', expectedRevision: 0, action: { type: 'start_game' } }));
    const [hostMessages, guestSnapshot] = await Promise.all([hostNext, guestNext]);
    expect(hostMessages[0]).toMatchObject({ type: 'ack', clientCommandId: 'start-1', revision: 1 });
    const hostSnapshot = hostMessages[1];
    expect(hostSnapshot).toMatchObject({ type: 'snapshot', view: { revision: 1, selfSeatId: host.seatId } });
    expect(guestSnapshot).toMatchObject({ type: 'snapshot', view: { revision: 1, selfSeatId: guest.seatId } });
    expect(JSON.stringify(guestSnapshot)).not.toContain('reconnectTokenHash');
  });

  it('pauses immediately on disconnect and ignores the replaced socket close', async () => {
    const { host, guest } = await setup();
    const hostSocket = await connect(host.roomCode, await ticket(host.roomCode, host.reconnectToken));
    await next(hostSocket);
    const hostJoin = next(hostSocket);
    const oldGuest = await connect(host.roomCode, await ticket(host.roomCode, guest.reconnectToken));
    await next(oldGuest);
    await hostJoin;

    const hostReplacement = next(hostSocket);
    const replacement = await connect(host.roomCode, await ticket(host.roomCode, guest.reconnectToken));
    expect((await next(replacement))).toMatchObject({ type: 'snapshot', view: { pause: { active: false } } });
    expect(await hostReplacement).toMatchObject({ type: 'snapshot', view: { pause: { active: false } } });

    const hostStarted = nextMany(hostSocket, 2);
    const guestStarted = next(replacement);
    hostSocket.send(JSON.stringify({ type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'start-replacement', expectedRevision: 0, action: { type: 'start_game' } }));
    await Promise.all([hostStarted, guestStarted]);
    const paused = next(hostSocket);
    replacement.close(1000, 'network lost');
    expect(await paused).toMatchObject({ type: 'snapshot', view: { pause: { active: true, mode: 'grace', offlineSeatIds: [guest.seatId] } } });
  });

  it('ejects a removed seat and ignores its queued commands while retained seats continue', async () => {
    const { host, guest } = await setup();
    const hostSocket = await connect(host.roomCode, await ticket(host.roomCode, host.reconnectToken));
    await next(hostSocket);
    const hostJoin = next(hostSocket);
    const guestSocket = await connect(host.roomCode, await ticket(host.roomCode, guest.reconnectToken));
    await next(guestSocket);
    await hostJoin;

    const guestClosed = closed(guestSocket);
    const removed = nextMany(hostSocket, 2);
    hostSocket.send(JSON.stringify({
      type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'remove-guest', expectedRevision: 0,
      action: { type: 'remove_player', seatId: guest.seatId },
    }));
    guestSocket.send(JSON.stringify({
      type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'removed-rename', expectedRevision: 1,
      action: { type: 'rename_self', name: 'Intruder' },
    }));

    const [removeAck, removeSnapshot] = await removed;
    expect(removeAck).toMatchObject({ type: 'ack', clientCommandId: 'remove-guest', revision: 1 });
    expect(removeSnapshot).toMatchObject({ type: 'snapshot', view: { revision: 1, seats: [{ id: host.seatId, name: 'Alice' }] } });
    expect(await guestClosed).toMatchObject({ code: 4003 });

    const renamed = nextMany(hostSocket, 2);
    hostSocket.send(JSON.stringify({
      type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'host-rename', expectedRevision: 1,
      action: { type: 'rename_self', name: 'Alice Updated' },
    }));
    const [renameAck, renameSnapshot] = await renamed;
    expect(renameAck).toMatchObject({ type: 'ack', clientCommandId: 'host-rename', revision: 2 });
    expect(renameSnapshot).toMatchObject({
      type: 'snapshot',
      view: { revision: 2, seats: [{ id: host.seatId, name: 'Alice Updated' }] },
    });
  });
});
