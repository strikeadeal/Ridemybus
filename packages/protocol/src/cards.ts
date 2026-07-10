import { z } from 'zod';
import type {
  Card as CoreCard,
  Guess as CoreGuess,
  StageId as CoreStageId,
  StageResult as CoreStageResult,
} from '@ridemybus/game-core';

export const RankSchema = z.union([
  z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6),
  z.literal(7), z.literal(8), z.literal(9), z.literal(10), z.literal(11),
  z.literal(12), z.literal(13), z.literal(14),
]);

export const CardSchema = z.object({
  id: z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
  rank: RankSchema,
  suit: z.enum(['spades', 'hearts', 'diamonds', 'clubs']),
}).strict() satisfies z.ZodType<CoreCard>;

export const GuessSchema = z.enum([
  'red',
  'black',
  'higher',
  'lower',
  'inside',
  'outside',
  'spades',
  'hearts',
  'diamonds',
  'clubs',
]) satisfies z.ZodType<CoreGuess>;

export const StageIdSchema = z.enum([
  'colour', 'highLow', 'insideOutside', 'suit',
]) satisfies z.ZodType<CoreStageId>;

export const StageResultSchema = z.object({
  correct: z.boolean(),
  drinks: z.number().int().nonnegative(),
}).strict() satisfies z.ZodType<CoreStageResult>;

export type Card = z.infer<typeof CardSchema>;
export type Rank = z.infer<typeof RankSchema>;
export type Guess = z.infer<typeof GuessSchema>;
export type StageId = z.infer<typeof StageIdSchema>;
export type StageResult = z.infer<typeof StageResultSchema>;
