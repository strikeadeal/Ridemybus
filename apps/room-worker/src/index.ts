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

export { RoomObject } from './room/RoomObject';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const CODE_ALLOCATION_ATTEMPTS = 8;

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
  const input = await parseJson(request, CreateRoomRequestSchema);
  for (let attempt = 0; attempt < CODE_ALLOCATION_ATTEMPTS; attempt += 1) {
    const code = roomCode();
    const response = await objectFor(env, code).fetch('https://room.internal/initialize', {
      method: 'POST', body: JSON.stringify({ ...input, roomCode: code }),
    });
    if (response.status === 409) {
      const collision = RoomErrorResponseSchema.safeParse(await response.clone().json());
      if (collision.success && collision.data.code === 'CODE_IN_USE') continue;
    }
    return json(await readInternal(response, CreateRoomResponseSchema), 201, origin);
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
      const input = await parseJson(request, JoinRoomRequestSchema);
      const response = await stub.fetch('https://room.internal/join', {
        method: 'POST', body: JSON.stringify({ ...input, roomCode: code }),
      });
      return json(await readInternal(response, JoinRoomResponseSchema), 201, origin);
    }
    const response = await stub.fetch('https://room.internal/ticket', {
      method: 'POST', body: JSON.stringify({ reconnectToken: bearerToken(request), roomCode: code }),
    });
    return json(await readInternal(response, SocketTicketResponseSchema), 200, origin);
  } catch (error) {
    return roomErrorResponse(error, origin);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    return route(request, env);
  },
} satisfies ExportedHandler<Env>;
