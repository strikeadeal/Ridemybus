import {
  CreateRoomResponseSchema, JoinRoomResponseSchema, PROTOCOL_VERSION,
  RoomErrorResponseSchema,
  SocketTicketResponseSchema, type CreateRoomResponse, type JoinRoomResponse,
  type ProtocolSchema, type SocketTicketResponse,
} from '@ridemybus/protocol';

export class OnlineApiError extends Error {
  constructor(public readonly code = 'SERVER_UNAVAILABLE') { super(code); this.name = 'OnlineApiError'; }
}

export interface OnlineApi {
  createRoom(displayName: string): Promise<CreateRoomResponse>;
  joinRoom(roomCode: string, displayName: string): Promise<JoinRoomResponse>;
  requestSocketTicket(roomCode: string, reconnectToken: string): Promise<SocketTicketResponse>;
  socketUrl?(roomCode: string, ticket: string): string;
}

export function createOnlineApi(baseUrl = import.meta.env.VITE_ROOM_API_URL): OnlineApi {
  const endpoint = baseUrl?.replace(/\/$/, '');
  async function request<T>(path: string, schema: ProtocolSchema<T>, init: RequestInit): Promise<T> {
    if (!endpoint) throw new OnlineApiError();
    let response: Response;
    try { response = await fetch(`${endpoint}${path}`, { ...init, cache: 'no-store' }); }
    catch { throw new OnlineApiError(); }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const error = RoomErrorResponseSchema.safeParse(body);
      throw new OnlineApiError(error.success ? error.data.code : 'SERVER_UNAVAILABLE');
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new OnlineApiError('INVALID_MESSAGE');
    return parsed.data;
  }
  const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return {
    createRoom: name => request('/rooms', CreateRoomResponseSchema, json({ protocolVersion: PROTOCOL_VERSION, displayName: name })),
    joinRoom: (code, name) => request(`/rooms/${code.toUpperCase()}/join`, JoinRoomResponseSchema, json({ protocolVersion: PROTOCOL_VERSION, displayName: name })),
    requestSocketTicket: (code, token) => request(`/rooms/${code.toUpperCase()}/socket-ticket`, SocketTicketResponseSchema, { method: 'POST', headers: { authorization: `Bearer ${token}` } }),
    socketUrl: (code, ticket) => {
      if (!endpoint) throw new OnlineApiError();
      const url = new URL(`${endpoint}/rooms/${code.toUpperCase()}/socket`);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      url.searchParams.set('ticket', ticket);
      return url.toString();
    },
  };
}
