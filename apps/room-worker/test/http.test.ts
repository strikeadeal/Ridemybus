import { SELF, env, runInDurableObject } from 'cloudflare:test';
import {
  PROTOCOL_VERSION,
  CreateRoomResponseSchema,
  JoinRoomResponseSchema,
  RoomErrorResponseSchema,
  SocketTicketResponseSchema,
  PUBLIC_ERROR_MESSAGE,
} from '@ridemybus/protocol';
import { describe, expect, it } from 'vitest';
import worker from '../src/index';
import type { Env } from '../src/env';
import type { RoomObject } from '../src/room/RoomObject';
import type { StoredRoom } from '../src/room/state';

const ALLOWED_ORIGIN = 'http://localhost:5173';

async function createRoom(displayName = 'Alice') {
  const response = await SELF.fetch('https://rooms.test/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName }),
  });
  return { response, body: CreateRoomResponseSchema.parse(await response.json()) };
}

describe('room HTTP boundary', () => {
  it('creates a room and joins a second player using a normalized room code', async () => {
    const created = await createRoom();
    expect(created.response.status).toBe(201);
    expect(created.body.roomCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(created.body.view.selfSeatId).toBe(created.body.seatId);

    const joined = await SELF.fetch(`https://rooms.test/rooms/${created.body.roomCode.toLowerCase()}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Bob' }),
    });
    expect(joined.status).toBe(201);
    const guest = JoinRoomResponseSchema.parse(await joined.json());
    expect(guest.roomCode).toBe(created.body.roomCode);
    expect(guest.view.selfSeatId).toBe(guest.seatId);
    expect(guest.view.seats.map(seat => seat.name)).toEqual(['Alice', 'Bob']);
  });

  it('exchanges a reconnect token for a single-use ticket', async () => {
    const created = await createRoom();
    const response = await SELF.fetch(`https://rooms.test/rooms/${created.body.roomCode}/socket-ticket`, {
      method: 'POST',
      headers: { authorization: `Bearer ${created.body.reconnectToken}`, origin: ALLOWED_ORIGIN },
    });
    expect(response.status).toBe(200);
    expect(SocketTicketResponseSchema.parse(await response.json()).expiresInMs).toBe(30_000);
  });

  it.each([
    ['malformed JSON', '{', 400, 'INVALID_MESSAGE'],
    ['an invalid schema', JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Alice', extra: true }), 400, 'INVALID_MESSAGE'],
    ['a mismatched protocol', JSON.stringify({ protocolVersion: PROTOCOL_VERSION + 1, displayName: 'Alice' }), 426, 'CLIENT_UPDATE_REQUIRED'],
  ])('rejects %s', async (_case, body, status, code) => {
    const response = await SELF.fetch('https://rooms.test/rooms', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN }, body,
    });
    expect(response.status).toBe(status);
    expect(RoomErrorResponseSchema.parse(await response.json()).code).toBe(code);
  });

  it('rejects invalid credentials, origins, unknown rooms, and duplicate names', async () => {
    const created = await createRoom();
    const invalidCredential = await SELF.fetch(`https://rooms.test/rooms/${created.body.roomCode}/socket-ticket`, {
      method: 'POST', headers: { authorization: 'Bearer invalid', origin: ALLOWED_ORIGIN },
    });
    expect(invalidCredential.status).toBe(401);

    const forbidden = await SELF.fetch('https://rooms.test/rooms', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://attacker.test' },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Mallory' }),
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.headers.get('access-control-allow-origin')).toBeNull();

    const missing = await SELF.fetch('https://rooms.test/rooms/ABC234/join', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Bob' }),
    });
    expect(missing.status).toBe(404);

    const duplicate = await SELF.fetch(`https://rooms.test/rooms/${created.body.roomCode}/join`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: ' alice ' }),
    });
    expect(duplicate.status).toBe(409);
  });

  it('returns explicit CORS, cache, and content security headers', async () => {
    const preflight = await SELF.fetch('https://rooms.test/rooms', {
      method: 'OPTIONS',
      headers: { origin: ALLOWED_ORIGIN, 'access-control-request-method': 'POST' },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN);
    expect(preflight.headers.get('access-control-allow-methods')).toBe('GET, POST, OPTIONS');

    const { response } = await createRoom('Carol');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN);

    const health = await SELF.fetch('https://rooms.test/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });
  });

  it('renews the inactivity expiry when a player joins', async () => {
    const created = await createRoom('Renew Host');
    const stub = env.ROOMS.get(env.ROOMS.idFromName(created.body.roomCode)) as DurableObjectStub<RoomObject>;
    const previousExpiry = Date.now() + 1_000;
    await runInDurableObject(stub, async (_instance, state) => {
      const room = await state.storage.get<StoredRoom>('room:v1');
      if (!room) throw new Error('Expected created room state.');
      await state.storage.put('room:v1', { ...room, expiresAt: previousExpiry });
    });

    const response = await SELF.fetch(`https://rooms.test/rooms/${created.body.roomCode}/join`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Renew Guest' }),
    });
    expect(response.status).toBe(201);
    const renewedExpiry = await runInDurableObject(stub, async (_instance, state) =>
      (await state.storage.get<StoredRoom>('room:v1'))?.expiresAt);
    expect(renewedExpiry).toBeGreaterThan(previousExpiry + 86_000_000);
  });

  it('marks an occupied internal room code with the allocation-only sentinel', async () => {
    const code = 'HJK234';
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code)) as DurableObjectStub<RoomObject>;
    const initialize = () => stub.fetch('https://room.internal/initialize', {
      method: 'POST', body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Alice', roomCode: code }),
    });
    expect((await initialize()).status).toBe(201);
    const collision = await initialize();
    expect(collision.status).toBe(409);
    expect(RoomErrorResponseSchema.parse(await collision.json()).code).toBe('CODE_IN_USE');
  });

  it('retries allocation only for CODE_IN_USE', async () => {
    const created = await createRoom('Allocation Source');
    const error = (code: 'CODE_IN_USE' | 'ACTION_STALE') => new Response(JSON.stringify({
      protocolVersion: PROTOCOL_VERSION, code, message: PUBLIC_ERROR_MESSAGE[code],
    }), { status: 409 });
    const success = () => new Response(JSON.stringify(created.body), { status: 201 });

    let collisionCalls = 0;
    const collisionEnv = {
      ALLOWED_ORIGINS: ALLOWED_ORIGIN,
      ROOMS: {
        idFromName: () => ({}),
        get: () => ({ fetch: () => ++collisionCalls === 1 ? error('CODE_IN_USE') : success() }),
      },
    } as unknown as Env;
    const retried = await worker.fetch(new Request('https://rooms.test/rooms', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Retry Host' }),
    }), collisionEnv);
    expect(retried.status).toBe(201);
    expect(collisionCalls).toBe(2);

    let staleCalls = 0;
    const staleEnv = {
      ALLOWED_ORIGINS: ALLOWED_ORIGIN,
      ROOMS: {
        idFromName: () => ({}),
        get: () => ({ fetch: () => { staleCalls += 1; return error('ACTION_STALE'); } }),
      },
    } as unknown as Env;
    const notRetried = await worker.fetch(new Request('https://rooms.test/rooms', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Stale Host' }),
    }), staleEnv);
    expect(notRetried.status).toBe(409);
    expect(staleCalls).toBe(1);
  });
});
