import {
  PROTOCOL_VERSION,
  PUBLIC_ERROR_MESSAGE,
  RoomErrorResponseSchema,
  type RoomErrorCode,
  type ProtocolSchema,
} from '@ridemybus/protocol';
import type { Env } from './env';
import { RoomDomainError } from './room/membership';

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly code: RoomErrorCode) {
    super(code);
    this.name = 'HttpError';
  }
}

const STATUS_BY_CODE: Readonly<Partial<Record<RoomErrorCode, number>>> = {
  INVALID_MESSAGE: 400,
  ROOM_NOT_FOUND: 404,
  ROOM_EXPIRED: 410,
  ROOM_FULL: 409,
  ROOM_LOCKED: 409,
  NAME_TAKEN: 409,
  INVALID_CREDENTIAL: 401,
  CLIENT_UPDATE_REQUIRED: 426,
  CODE_IN_USE: 409,
  SERVER_UNAVAILABLE: 503,
};

function headers(origin?: string): Headers {
  const result = new Headers({
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (origin) {
    result.set('access-control-allow-origin', origin);
    result.set('vary', 'Origin');
  }
  return result;
}

export function json(data: unknown, status = 200, origin?: string): Response {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}

export async function parseJson<T>(request: Request, schema: ProtocolSchema<T>): Promise<T> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' && new URL(request.url).hostname !== 'room.internal') throw new HttpError(415, 'INVALID_MESSAGE');
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > 16_384) throw new HttpError(413, 'INVALID_MESSAGE');
  let value: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > 16_384) throw new HttpError(413, 'INVALID_MESSAGE');
    value = JSON.parse(text);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'INVALID_MESSAGE');
  }
  const protocolVersion = value && typeof value === 'object'
    ? (value as Record<string, unknown>).protocolVersion
    : undefined;
  if (protocolVersion !== undefined && protocolVersion !== PROTOCOL_VERSION) {
    throw new HttpError(426, 'CLIENT_UPDATE_REQUIRED');
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, 'INVALID_MESSAGE');
  return parsed.data;
}

export function bearerToken(request: Request): string {
  const authorization = request.headers.get('authorization');
  const match = authorization?.match(/^Bearer ([A-Za-z0-9_-]{1,512})$/);
  if (!match?.[1]) throw new HttpError(401, 'INVALID_CREDENTIAL');
  return match[1];
}

export function assertAllowedOrigin(request: Request, env: Env): string {
  const origin = request.headers.get('origin');
  const allowed = env.ALLOWED_ORIGINS.split(',').map(value => value.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) throw new HttpError(403, 'ACTION_FORBIDDEN');
  return origin;
}

export function roomErrorResponse(error: unknown, origin?: string): Response {
  const code = error instanceof HttpError || error instanceof RoomDomainError
    ? error.code
    : 'SERVER_UNAVAILABLE';
  const status = error instanceof HttpError ? error.status : (STATUS_BY_CODE[code] ?? 500);
  const body = RoomErrorResponseSchema.parse({
    protocolVersion: PROTOCOL_VERSION,
    code,
    message: PUBLIC_ERROR_MESSAGE[code],
  });
  return json(body, status, origin);
}

export function corsPreflight(origin: string): Response {
  const responseHeaders = headers(origin);
  responseHeaders.delete('content-type');
  responseHeaders.set('access-control-allow-methods', 'GET, POST, OPTIONS');
  responseHeaders.set('access-control-allow-headers', 'Authorization, Content-Type');
  responseHeaders.set('access-control-max-age', '86400');
  return new Response(null, { status: 204, headers: responseHeaders });
}
