import { DurableObject } from 'cloudflare:workers';
import {
  CommandEnvelopeSchema,
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  JoinRoomRequestSchema,
  JoinRoomResponseSchema,
  PROTOCOL_VERSION,
  RoomCodeSchema,
  SocketTicketInternalRequestSchema,
  SocketTicketResponseSchema,
  ServerMessageSchema,
  PROTOCOL_VERSION as MESSAGE_PROTOCOL_VERSION,
  PUBLIC_ERROR_MESSAGE,
} from '@ridemybus/protocol';
import type { Env } from '../env';
import { HttpError, json, parseJson, roomErrorResponse } from '../http';
import { consumeTicket, createRoomState, expireRoom, issueTicket, joinRoom } from './membership';
import { loadRoom, renewRoomExpiry, saveRoom, TOMBSTONE_TTL_MS } from './persistence';
import { projectRoom } from './projection';
import { applyRoomCommandWithWorkerDependencies } from './gameDependencies';
import type { StoredRoom } from './state';
import { emitTelemetry, roomHash } from '../telemetry';

const InitializeSchema = CreateRoomRequestSchema.extend({ roomCode: RoomCodeSchema }).strict();
const JoinSchema = JoinRoomRequestSchema.extend({ roomCode: RoomCodeSchema }).strict();

export class RoomObject extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const room = await loadRoom(ctx.storage);
      if (!room || room.status === 'expired') return;
      const live = new Set(ctx.getWebSockets().map(socket => this.attachment(socket)?.socketId));
      const now = Date.now();
      const seats = room.seats.map(seat => seat.socketId && !live.has(seat.socketId)
        ? { ...seat, socketId: null, offlineSince: now, pauseVisibleAt: now + 5_000 } : seat);
      if (seats.some((seat, index) => seat !== room.seats[index])) await saveRoom(ctx.storage, { ...room, seats });
      await this.scheduleNextAlarm({ ...room, seats });
    });
  }

  async fetch(request: Request): Promise<Response> {
    try {
      const path = new URL(request.url).pathname;
      const url = new URL(request.url);
      if (request.method === 'GET' && url.pathname === '/socket') return await this.openSocket(url);
      if (request.method !== 'POST') throw new HttpError(404, 'ROOM_NOT_FOUND');
      if (path === '/initialize') {
        const input = await parseJson(request, InitializeSchema);
        if (await loadRoom(this.ctx.storage)) throw new HttpError(409, 'CODE_IN_USE');
        const created = await createRoomState(input.roomCode, input.displayName, Date.now());
        await saveRoom(this.ctx.storage, created.room);
        return json(CreateRoomResponseSchema.parse({
          protocolVersion: PROTOCOL_VERSION,
          roomCode: created.room.code,
          seatId: created.seat.id,
          reconnectToken: created.reconnectToken,
          view: projectRoom(created.room, created.seat.id, Date.now()),
        }), 201);
      }

      const room = await loadRoom(this.ctx.storage);
      if (!room) throw new HttpError(404, 'ROOM_NOT_FOUND');
      if (path === '/join') {
        const input = await parseJson(request, JoinSchema);
        if (input.roomCode !== room.code) throw new HttpError(404, 'ROOM_NOT_FOUND');
        const now = Date.now();
        const joined = await joinRoom(room, input.displayName, now);
        const renewedRoom = renewRoomExpiry(joined.room, now);
        await saveRoom(this.ctx.storage, renewedRoom);
        return json(JoinRoomResponseSchema.parse({
          protocolVersion: PROTOCOL_VERSION,
          roomCode: renewedRoom.code,
          seatId: joined.seat.id,
          reconnectToken: joined.reconnectToken,
          view: projectRoom(renewedRoom, joined.seat.id, now),
        }), 201);
      }
      if (path === '/ticket') {
        const input = await parseJson(request, SocketTicketInternalRequestSchema);
        if (input.roomCode !== room.code) throw new HttpError(404, 'ROOM_NOT_FOUND');
        const issued = await issueTicket(room, input.reconnectToken, Date.now());
        await saveRoom(this.ctx.storage, issued.room);
        return json(SocketTicketResponseSchema.parse({
          protocolVersion: PROTOCOL_VERSION, ticket: issued.ticket, expiresInMs: 30_000,
        }));
      }
      throw new HttpError(404, 'ROOM_NOT_FOUND');
    } catch (error) {
      return roomErrorResponse(error);
    }
  }

  private attachment(socket: WebSocket): { seatId: string; socketId: string; protocolVersion: 1 } | null {
    try { return socket.deserializeAttachment(); } catch { return null; }
  }

  private async openSocket(url: URL): Promise<Response> {
    const room = await loadRoom(this.ctx.storage);
    if (!room) throw new HttpError(404, 'ROOM_NOT_FOUND');
    const ticket = url.searchParams.get('ticket');
    if (!ticket) throw new HttpError(401, 'INVALID_CREDENTIAL');
    const consumed = await consumeTicket(room, ticket, Date.now());
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const socketId = crypto.randomUUID();
    const previous = this.ctx.getWebSockets(`seat:${consumed.seatId}`);
    const updated: StoredRoom = { ...consumed.room, seats: consumed.room.seats.map(seat => seat.id === consumed.seatId
      ? { ...seat, socketId, offlineSince: null, pauseVisibleAt: null } : seat) };
    await saveRoom(this.ctx.storage, updated);
    server.serializeAttachment({ seatId: consumed.seatId, socketId, protocolVersion: 1 });
    for (const old of previous) {
      try { old.close(4001, 'Replaced by a newer connection'); } catch { /* stale runtime socket */ }
    }
    this.ctx.acceptWebSocket(server, [`seat:${consumed.seatId}`]);
    await this.scheduleNextAlarm(updated);
    await this.broadcast(updated);
    emitTelemetry({ event: 'socket_opened', roomHash: await roomHash(updated.code), seatCount: updated.seats.length, connectionCount: this.ctx.getWebSockets().length });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const byteLength = typeof message === 'string' ? new TextEncoder().encode(message).byteLength : message.byteLength;
    if (byteLength > 16_384) { socket.close(1009, 'Message too large'); return; }
    const started = performance.now();
    const attachment = this.attachment(socket);
    const room = await loadRoom(this.ctx.storage);
    if (!attachment || !room || room.status === 'expired') return socket.close(1011, 'Room unavailable');
    const activeSeat = room.seats.find(seat => seat.id === attachment.seatId);
    if (!activeSeat || activeSeat.socketId !== attachment.socketId) {
      socket.close(4003, 'Seat is no longer active');
      return;
    }
    let raw: unknown;
    try { raw = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message)); } catch { raw = null; }
    const parsed = CommandEnvelopeSchema.safeParse(raw);
    if (!parsed.success) {
      this.send(socket, { type: 'error', protocolVersion: MESSAGE_PROTOCOL_VERSION, clientCommandId: null,
        code: 'INVALID_MESSAGE', message: PUBLIC_ERROR_MESSAGE.INVALID_MESSAGE, view: projectRoom(room, attachment.seatId, Date.now()) });
      return;
    }
    const action = parsed.data.action;
    const removedSeatId = action.type === 'remove_player' ? action.seatId : null;
    const removedSeat = removedSeatId
      ? room.seats.find(seat => seat.id === removedSeatId)
      : undefined;
    const result = applyRoomCommandWithWorkerDependencies(room, attachment.seatId, parsed.data, Date.now());
    await saveRoom(this.ctx.storage, result.room);
    await this.scheduleNextAlarm(result.room);
    if (result.ok) {
      if (!result.duplicate && removedSeat?.socketId) this.revokeSeatSocket(removedSeat.id, removedSeat.socketId);
      this.send(socket, { type: 'ack', protocolVersion: MESSAGE_PROTOCOL_VERSION, clientCommandId: parsed.data.clientCommandId, revision: result.revision });
      if (!result.duplicate) await this.broadcast(result.room);
      emitTelemetry({ event: 'command_accepted', roomHash: await roomHash(result.room.code), revision: result.revision, latencyMs: performance.now() - started, seatCount: result.room.seats.length, connectionCount: this.ctx.getWebSockets().length });
    } else {
      this.send(socket, { type: 'error', protocolVersion: MESSAGE_PROTOCOL_VERSION, clientCommandId: parsed.data.clientCommandId,
        code: result.code, message: result.message, view: projectRoom(result.room, attachment.seatId, Date.now()) });
      emitTelemetry({ event: 'command_rejected', roomHash: await roomHash(result.room.code), revision: result.room.revision, latencyMs: performance.now() - started, code: result.code, seatCount: result.room.seats.length, connectionCount: this.ctx.getWebSockets().length });
    }
  }

  async webSocketClose(socket: WebSocket): Promise<void> { await this.disconnect(socket); }
  async webSocketError(socket: WebSocket): Promise<void> { await this.disconnect(socket); }

  private async disconnect(socket: WebSocket): Promise<void> {
    const attachment = this.attachment(socket);
    const room = await loadRoom(this.ctx.storage);
    if (!attachment || !room || room.status === 'expired') return;
    const seat = room.seats.find(item => item.id === attachment.seatId);
    if (seat?.socketId !== attachment.socketId) return;
    const now = Date.now();
    const updated = { ...room, seats: room.seats.map(item => item.id === seat.id
      ? { ...item, socketId: null, offlineSince: now, pauseVisibleAt: now + 5_000 } : item) };
    await saveRoom(this.ctx.storage, updated);
    await this.scheduleNextAlarm(updated);
    await this.broadcast(updated);
    emitTelemetry({ event: 'socket_closed', roomHash: await roomHash(updated.code), seatCount: updated.seats.length, connectionCount: this.ctx.getWebSockets().length });
  }

  private send(socket: WebSocket, value: unknown): void { socket.send(JSON.stringify(ServerMessageSchema.parse(value))); }
  private revokeSeatSocket(seatId: string, socketId: string): void {
    for (const socket of this.ctx.getWebSockets(`seat:${seatId}`)) {
      if (this.attachment(socket)?.socketId !== socketId) continue;
      try { socket.close(4003, 'Removed from room'); } catch { /* stale runtime socket */ }
    }
  }

  private async broadcast(room: StoredRoom): Promise<void> {
    const now = Date.now();
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.attachment(socket);
      const current = attachment && room.seats.find(seat => seat.id === attachment.seatId)?.socketId === attachment.socketId;
      if (attachment && current) {
        try { this.send(socket, { type: 'snapshot', protocolVersion: MESSAGE_PROTOCOL_VERSION, view: projectRoom(room, attachment.seatId, now) }); }
        catch { /* close/error callback owns presence changes */ }
      }
    }
  }

  private async scheduleNextAlarm(room: StoredRoom): Promise<void> {
    const deadlines = room.expiredAt === null
      ? [...room.seats.map(seat => seat.pauseVisibleAt), room.expiresAt]
      : [room.expiredAt + TOMBSTONE_TTL_MS];
    const concrete = deadlines.filter((value): value is number => value !== null);
    if (concrete.length) await this.ctx.storage.setAlarm(Math.min(...concrete));
  }

  async alarm(): Promise<void> {
    const room = await loadRoom(this.ctx.storage);
    if (!room) return;
    const now = Date.now();
    if (room.expiredAt !== null && now >= room.expiredAt + TOMBSTONE_TTL_MS) {
      await this.ctx.storage.deleteAll();
      return;
    }
    if (room.status !== 'expired' && now >= room.expiresAt) {
      const expired = expireRoom(room, now);
      await saveRoom(this.ctx.storage, expired);
      emitTelemetry({ event: 'room_expired', roomHash: await roomHash(room.code), revision: room.revision });
      for (const socket of this.ctx.getWebSockets()) socket.close(4004, 'Room expired');
      await this.scheduleNextAlarm(expired);
      return;
    }
    await this.scheduleNextAlarm(room);
    await this.broadcast(room);
  }
}
