import { SELF } from 'cloudflare:test';
import { PROTOCOL_VERSION, CreateRoomResponseSchema, JoinRoomResponseSchema, ServerMessageSchema, SocketTicketResponseSchema } from '@ridemybus/protocol';
import { expect, it, vi } from 'vitest';

const origin = 'http://localhost:5173';
const body = JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Alice' });

it.each([
  ['oversized body', new Request('https://rooms.test/rooms', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: 'x'.repeat(16_385) }), 413],
  ['unsupported origin', new Request('https://rooms.test/rooms', { method: 'POST', headers: { origin: 'https://attacker.test', 'content-type': 'application/json' }, body }), 403],
  ['wrong content type', new Request('https://rooms.test/rooms', { method: 'POST', headers: { origin, 'content-type': 'text/plain' }, body }), 415],
  ['invalid bearer', new Request('https://rooms.test/rooms/ABC234/socket-ticket', { method: 'POST', headers: { origin, authorization: 'Basic bad' } }), 401],
] as const)('rejects %s', async (_label, request, status) => {
  expect((await SELF.fetch(request)).status).toBe(status);
});

async function next(socket: WebSocket) {
  return new Promise<ReturnType<typeof ServerMessageSchema.parse>>((resolve, reject) => {
    socket.addEventListener('message', event => resolve(ServerMessageSchema.parse(JSON.parse(String(event.data)))), { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
}

async function command(socket: WebSocket, value: unknown) {
  const first = next(socket);
  socket.send(JSON.stringify(value));
  const ack = await first;
  expect(ack.type).toBe('ack');
  return next(socket);
}

it('rejects a WebSocket handshake from an unsupported origin', async () => {
  const createdResponse = await SELF.fetch('https://rooms.test/rooms', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body });
  const created = CreateRoomResponseSchema.parse(await createdResponse.json());
  const ticketResponse = await SELF.fetch(`https://rooms.test/rooms/${created.roomCode}/socket-ticket`, { method: 'POST', headers: { origin, authorization: `Bearer ${created.reconnectToken}` } });
  const ticket = SocketTicketResponseSchema.parse(await ticketResponse.json()).ticket;
  const response = await SELF.fetch(`https://rooms.test/rooms/${created.roomCode}/socket?ticket=${ticket}`, { headers: { origin: 'https://attacker.test', upgrade: 'websocket' } });
  expect(response.status).toBe(403);
});

it('logs command metadata without actual credentials, deck, or private card identifiers', async () => {
  const captured: unknown[][] = [];
  const spy = vi.spyOn(console, 'log').mockImplementation((...values) => captured.push(values));
  const createdResponse = await SELF.fetch('https://rooms.test/rooms', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body });
  const host = CreateRoomResponseSchema.parse(await createdResponse.json());
  const joinedResponse = await SELF.fetch(`https://rooms.test/rooms/${host.roomCode}/join`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Bob' }) });
  JoinRoomResponseSchema.parse(await joinedResponse.json());
  const ticketResponse = await SELF.fetch(`https://rooms.test/rooms/${host.roomCode}/socket-ticket`, { method: 'POST', headers: { origin, authorization: `Bearer ${host.reconnectToken}` } });
  const socketTicket = SocketTicketResponseSchema.parse(await ticketResponse.json()).ticket;
  const connected = await SELF.fetch(`https://rooms.test/rooms/${host.roomCode}/socket?ticket=${socketTicket}`, { headers: { origin, upgrade: 'websocket' } });
  const socket = connected.webSocket!;
  socket.accept();
  await next(socket);
  await command(socket, { type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'secure-start', expectedRevision: 0, action: { type: 'start_game' } });
  await command(socket, { type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'secure-begin', expectedRevision: 1, action: { type: 'begin_turn' } });
  const snapshot = await command(socket, { type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'secure-guess', expectedRevision: 2, action: { type: 'guess', guess: 'red' } });
  const cardIds = snapshot.type === 'snapshot' && snapshot.view.game && 'ownHand' in snapshot.view.game
    ? snapshot.view.game.ownHand.map(card => card.id) : [];
  expect(cardIds.length).toBeGreaterThan(0);
  const output = JSON.stringify(captured);
  expect(output).not.toContain(host.reconnectToken);
  expect(output).not.toContain(socketTicket);
  expect(output).not.toContain('"deck"');
  for (const cardId of cardIds) expect(output).not.toContain(cardId);
  spy.mockRestore();
});

it('rate limits repeated creates without logging request secrets', async () => {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  let status = 0;
  for (let i = 0; i < 26; i++) status = (await SELF.fetch('https://rooms.test/rooms', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' }, body,
  })).status;
  expect(status).toBe(429);
  expect(JSON.stringify(spy.mock.calls)).not.toMatch(/reconnectToken|ticket|"deck"/);
  spy.mockRestore();
});
