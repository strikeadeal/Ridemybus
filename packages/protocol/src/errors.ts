import { z } from 'zod';
import { PROTOCOL_VERSION } from './commands';

export const RoomErrorCodeSchema = z.enum([
  'INVALID_MESSAGE',
  'ROOM_NOT_FOUND',
  'ROOM_EXPIRED',
  'ROOM_FULL',
  'ROOM_LOCKED',
  'NAME_TAKEN',
  'INVALID_CREDENTIAL',
  'TICKET_EXPIRED',
  'CLIENT_UPDATE_REQUIRED',
  'ROOM_PAUSED',
  'ACTION_FORBIDDEN',
  'ACTION_STALE',
  'ACTION_INVALID',
  'CODE_IN_USE',
  'SERVER_UNAVAILABLE',
]);

export type RoomErrorCode = z.infer<typeof RoomErrorCodeSchema>;

export const PUBLIC_ERROR_MESSAGE: Readonly<Record<RoomErrorCode, string>> = {
  INVALID_MESSAGE: 'That request could not be understood.',
  ROOM_NOT_FOUND: 'That room could not be found.',
  ROOM_EXPIRED: 'That room has expired.',
  ROOM_FULL: 'That room is already full.',
  ROOM_LOCKED: 'That game has already started.',
  NAME_TAKEN: 'That name is already in use in this room.',
  INVALID_CREDENTIAL: 'Your saved room access is no longer valid.',
  TICKET_EXPIRED: 'Your connection pass has expired.',
  CLIENT_UPDATE_REQUIRED: 'Please update the app before joining this room.',
  ROOM_PAUSED: 'The game is paused while a player is offline.',
  ACTION_FORBIDDEN: 'You cannot do that right now.',
  ACTION_STALE: 'The game has moved on, so please try again.',
  ACTION_INVALID: 'That move is not valid right now.',
  CODE_IN_USE: 'That room code is already in use.',
  SERVER_UNAVAILABLE: 'The room service is unavailable right now.',
};

export const RoomErrorResponseSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  code: RoomErrorCodeSchema,
  message: z.string().min(1),
}).strict();

export type RoomErrorResponse = z.infer<typeof RoomErrorResponseSchema>;
