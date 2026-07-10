import { z } from 'zod';
import { GuessSchema } from './cards';

export const PROTOCOL_VERSION = 1 as const;

export const IdSchema = z.string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

export const DisplayNameSchema = z.string().trim().min(1).max(32);
export const RoomCodeSchema = z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/);

export const AllowedActionSchema = z.enum([
  'rename_self',
  'remove_player',
  'start_game',
  'begin_turn',
  'guess',
  'advance_stage',
  'flip_pyramid',
  'lay_down',
  'next_pyramid',
  'flip_bus',
  'next_bus',
  'play_again',
  'return_lobby',
  'end_round',
]);

export const CommandActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rename_self'), name: DisplayNameSchema }).strict(),
  z.object({ type: z.literal('remove_player'), seatId: IdSchema }).strict(),
  z.object({ type: z.literal('start_game') }).strict(),
  z.object({ type: z.literal('begin_turn') }).strict(),
  z.object({ type: z.literal('guess'), guess: GuessSchema }).strict(),
  z.object({ type: z.literal('advance_stage') }).strict(),
  z.object({ type: z.literal('flip_pyramid'), pyramidCardId: IdSchema }).strict(),
  z.object({
    type: z.literal('lay_down'),
    pyramidCardId: IdSchema,
    cardId: IdSchema,
    targetId: IdSchema,
  }).strict(),
  z.object({ type: z.literal('next_pyramid'), pyramidCardId: IdSchema }).strict(),
  z.object({ type: z.literal('flip_bus'), busIndex: z.number().int().min(0).max(9) }).strict(),
  z.object({ type: z.literal('next_bus'), busIndex: z.number().int().min(0).max(9) }).strict(),
  z.object({ type: z.literal('play_again') }).strict(),
  z.object({ type: z.literal('return_lobby') }).strict(),
  z.object({ type: z.literal('end_round') }).strict(),
]);

export const CommandEnvelopeSchema = z.object({
  type: z.literal('command'),
  protocolVersion: z.literal(PROTOCOL_VERSION),
  clientCommandId: IdSchema,
  expectedRevision: z.number().int().nonnegative(),
  action: CommandActionSchema,
}).strict();

export type Id = z.infer<typeof IdSchema>;
export type DisplayName = z.infer<typeof DisplayNameSchema>;
export type RoomCode = z.infer<typeof RoomCodeSchema>;
export type AllowedAction = z.infer<typeof AllowedActionSchema>;
export type CommandAction = z.infer<typeof CommandActionSchema>;
export type CommandEnvelope = z.infer<typeof CommandEnvelopeSchema>;
