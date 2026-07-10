import {
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  JoinRoomRequestSchema,
  JoinRoomResponseSchema,
  RoomCodeSchema,
  RoomErrorResponseSchema,
  SocketTicketResponseSchema,
} from '@ridemybus/protocol';
import type { Env } from './env';
import {
  HttpError,
  assertAllowedOrigin,
  bearerToken,
  corsPreflight,
  json,
  parseJson,
  roomErrorResponse,
} from './http';
import { emitTelemetry, roomHash } from './telemetry';

export { RoomObject } from './room/RoomObject';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const CODE_ALLOCATION_ATTEMPTS = 8;
const WINDOW_MS = 60_000;
const buckets = new Map<string, { updatedAt: number; tokens: number }>();
let lastBucketSweep = 0;

function enforceRateLimit(request: Request, route: string, limit: number): void {
  const address = (request.headers.get('cf-connecting-ip') ?? 'unknown').slice(0, 48);
  const key = `${route}:${address}`;
  const now = Date.now();
  if (now - lastBucketSweep >= WINDOW_MS) {
    for (const [bucketKey, bucket] of buckets) if (now - bucket.updatedAt >= WINDOW_MS * 2) buckets.delete(bucketKey);
    lastBucketSweep = now;
  }
  const bucket = buckets.get(key);
  if (!bucket) {
    buckets.set(key, { updatedAt: now, tokens: limit + 4 });
    return;
  }
  bucket.tokens = Math.min(limit + 5, bucket.tokens + ((now - bucket.updatedAt) / WINDOW_MS) * limit);
  bucket.updatedAt = now;
  if (bucket.tokens < 1) throw new HttpError(429, 'ACTION_FORBIDDEN');
  bucket.tokens -= 1;
}

function roomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return Array.from(bytes, value => ROOM_CODE_ALPHABET[value % ROOM_CODE_ALPHABET.length]).join('');
}

function objectFor(env: Env, code: string): DurableObjectStub {
  return env.ROOMS.get(env.ROOMS.idFromName(code));
}

async function readInternal<T>(response: Response, schema: { parse(value: unknown): T }): Promise<T> {
  const value = await response.json();
  if (!response.ok) {
    const error = RoomErrorResponseSchema.parse(value);
    throw new HttpError(response.status, error.code);
  }
  return schema.parse(value);
}

async function create(request: Request, env: Env, origin: string): Promise<Response> {
  enforceRateLimit(request, 'create', 20);
  const input = await parseJson(request, CreateRoomRequestSchema);
  for (let attempt = 0; attempt < CODE_ALLOCATION_ATTEMPTS; attempt += 1) {
    const code = roomCode();
    const response = await objectFor(env, code).fetch('https://room.internal/initialize', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...input, roomCode: code }),
    });
    if (response.status === 409) {
      const collision = RoomErrorResponseSchema.safeParse(await response.clone().json());
      if (collision.success && collision.data.code === 'CODE_IN_USE') continue;
    }
    const result = await readInternal(response, CreateRoomResponseSchema);
    emitTelemetry({ event: 'room_created', roomHash: await roomHash(result.roomCode), seatCount: result.view.seats.length });
    return json(result, 201, origin);
  }
  throw new HttpError(503, 'SERVER_UNAVAILABLE');
}

function normalizedCode(value: string): string {
  const parsed = RoomCodeSchema.safeParse(value.toUpperCase());
  if (!parsed.success) throw new HttpError(404, 'ROOM_NOT_FOUND');
  return parsed.data;
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === 'GET' && url.pathname === '/health') return json({ ok: true });

  let origin: string | undefined;
  try {
    origin = assertAllowedOrigin(request, env);
    if (request.method === 'OPTIONS') {
      const requestedMethod = request.headers.get('access-control-request-method');
      if (!requestedMethod || !['GET', 'POST', 'OPTIONS'].includes(requestedMethod)) {
        throw new HttpError(403, 'ACTION_FORBIDDEN');
      }
      return corsPreflight(origin);
    }
    if (request.method === 'POST' && url.pathname === '/rooms') return await create(request, env, origin);

    const socketMatch = url.pathname.match(/^\/rooms\/([^/]+)\/socket$/);
    if (request.method === 'GET' && socketMatch?.[1]) {
      const code = normalizedCode(socketMatch[1]);
      const ticket = url.searchParams.get('ticket');
      if (!ticket) throw new HttpError(401, 'INVALID_CREDENTIAL');
      return objectFor(env, code).fetch(`https://room.internal/socket?ticket=${encodeURIComponent(ticket)}`, {
        headers: { upgrade: 'websocket' },
      });
    }

    const match = url.pathname.match(/^\/rooms\/([^/]+)\/(join|socket-ticket)$/);
    if (request.method !== 'POST' || !match?.[1] || !match[2]) throw new HttpError(404, 'ROOM_NOT_FOUND');
    const code = normalizedCode(match[1]);
    const stub = objectFor(env, code);
    if (match[2] === 'join') {
      enforceRateLimit(request, 'join', 60);
      const input = await parseJson(request, JoinRoomRequestSchema);
      const response = await stub.fetch('https://room.internal/join', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...input, roomCode: code }),
      });
      const result = await readInternal(response, JoinRoomResponseSchema);
      emitTelemetry({ event: 'room_joined', roomHash: await roomHash(code), seatCount: result.view.seats.length });
      return json(result, 201, origin);
    }
    enforceRateLimit(request, 'ticket', 120);
    const response = await stub.fetch('https://room.internal/ticket', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reconnectToken: bearerToken(request), roomCode: code }),
    });
    return json(await readInternal(response, SocketTicketResponseSchema), 200, origin);
  } catch (error) {
    return roomErrorResponse(error, origin);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const started = performance.now();
    const response = await route(request, env);
    if (response.status === 101) return response;
    const headers = new Headers(response.headers);
    headers.set('server-timing', `total;dur=${(performance.now() - started).toFixed(1)}`);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
} satisfies ExportedHandler<Env>;
