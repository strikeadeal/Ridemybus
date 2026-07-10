import { z } from 'zod';
import { IdSchema, PROTOCOL_VERSION } from './commands';
import { RoomErrorCodeSchema } from './errors';
import { RoomViewSchema } from './views';

export const SnapshotMessageSchema = z.object({
  type: z.literal('snapshot'),
  protocolVersion: z.literal(PROTOCOL_VERSION),
  view: RoomViewSchema,
}).strict();

export const AckMessageSchema = z.object({
  type: z.literal('ack'),
  protocolVersion: z.literal(PROTOCOL_VERSION),
  clientCommandId: IdSchema,
  revision: z.number().int().nonnegative(),
}).strict();

export const ErrorMessageSchema = z.object({
  type: z.literal('error'),
  protocolVersion: z.literal(PROTOCOL_VERSION),
  clientCommandId: IdSchema.nullable(),
  code: RoomErrorCodeSchema,
  message: z.string().min(1),
  view: RoomViewSchema,
}).strict();

export const ServerMessageSchema = z.discriminatedUnion('type', [
  SnapshotMessageSchema,
  AckMessageSchema,
  ErrorMessageSchema,
]);

export type SnapshotMessage = z.infer<typeof SnapshotMessageSchema>;
export type AckMessage = z.infer<typeof AckMessageSchema>;
export type ErrorMessage = z.infer<typeof ErrorMessageSchema>;
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
