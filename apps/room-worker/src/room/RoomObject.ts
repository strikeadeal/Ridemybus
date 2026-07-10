import { DurableObject } from 'cloudflare:workers';
import {
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  JoinRoomRequestSchema,
  JoinRoomResponseSchema,
  PROTOCOL_VERSION,
  RoomCodeSchema,
  SocketTicketInternalRequestSchema,
  SocketTicketResponseSchema,
} from '@ridemybus/protocol';
import type { Env } from '../env';
import { HttpError, json, parseJson, roomErrorResponse } from '../http';
import { createRoomState, issueTicket, joinRoom } from './membership';
import { loadRoom, renewRoomExpiry, saveRoom } from './persistence';
import { projectRoom } from './projection';

const InitializeSchema = CreateRoomRequestSchema.extend({ roomCode: RoomCodeSchema }).strict();
const JoinSchema = JoinRoomRequestSchema.extend({ roomCode: RoomCodeSchema }).strict();

export class RoomObject extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    try {
      const path = new URL(request.url).pathname;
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
}
