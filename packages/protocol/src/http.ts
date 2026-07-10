import { z } from 'zod';
import {
  DisplayNameSchema,
  IdSchema,
  PROTOCOL_VERSION,
  RoomCodeSchema,
} from './commands';
import { RoomViewSchema } from './views';

export const CreateRoomRequestSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  displayName: DisplayNameSchema,
}).strict();

export const JoinRoomRequestSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  displayName: DisplayNameSchema,
}).strict();

export const ReconnectAuthorizationSchema = z.string()
  .regex(/^Bearer [A-Za-z0-9_-]{1,512}$/);

export const SocketTicketInternalRequestSchema = z.object({
  roomCode: RoomCodeSchema,
  reconnectToken: z.string().min(1).max(512).regex(/^[A-Za-z0-9_-]+$/),
}).strict();

export type ProtocolSchema<T> = z.ZodType<T>;

const RoomSessionResponseSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  roomCode: RoomCodeSchema,
  seatId: IdSchema,
  reconnectToken: z.string().min(1).max(512).regex(/^[A-Za-z0-9_-]+$/),
  view: RoomViewSchema,
}).strict();

export const CreateRoomResponseSchema = RoomSessionResponseSchema;
export const JoinRoomResponseSchema = RoomSessionResponseSchema;

export const SocketTicketResponseSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  ticket: z.string().min(1).max(512).regex(/^[A-Za-z0-9_-]+$/),
  expiresInMs: z.literal(30_000),
}).strict();

export type CreateRoomRequest = z.infer<typeof CreateRoomRequestSchema>;
export type JoinRoomRequest = z.infer<typeof JoinRoomRequestSchema>;
export type ReconnectAuthorization = z.infer<typeof ReconnectAuthorizationSchema>;
export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;
export type JoinRoomResponse = z.infer<typeof JoinRoomResponseSchema>;
export type SocketTicketResponse = z.infer<typeof SocketTicketResponseSchema>;
