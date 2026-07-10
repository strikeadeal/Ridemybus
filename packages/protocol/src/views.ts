import { z } from 'zod';
import { CardSchema, StageIdSchema, StageResultSchema } from './cards';
import {
  AllowedActionSchema,
  DisplayNameSchema,
  IdSchema,
  PROTOCOL_VERSION,
  RoomCodeSchema,
} from './commands';

export const SeatViewSchema = z.object({
  id: IdSchema,
  name: DisplayNameSchema,
  connected: z.boolean(),
}).strict();

export const PauseViewSchema = z.object({
  active: z.boolean(),
  mode: z.enum(['grace', 'blocked']),
  offlineSeatIds: z.array(IdSchema),
}).strict();

export const PlayerViewSchema = z.object({
  id: IdSchema,
  name: DisplayNameSchema,
}).strict();

export const LaidCardViewSchema = z.object({
  playerId: IdSchema,
  card: CardSchema,
  targetId: IdSchema,
}).strict();

export const PyramidCardViewSchema = z.discriminatedUnion('flipped', [
  z.object({
    card: z.null(),
    row: z.number().int().min(0).max(4),
    flipped: z.literal(false),
    laidBy: z.array(LaidCardViewSchema).length(0),
  }).strict(),
  z.object({
    card: CardSchema,
    row: z.number().int().min(0).max(4),
    flipped: z.literal(true),
    laidBy: z.array(LaidCardViewSchema),
  }).strict(),
]);

export const BusCardViewSchema = z.discriminatedUnion('flipped', [
  z.object({ card: z.null(), flipped: z.literal(false) }).strict(),
  z.object({ card: CardSchema, flipped: z.literal(true) }).strict(),
]);

export const HandoffGameViewSchema = z.object({
  phase: z.literal('handoff'),
  activePlayerId: IdSchema,
  activePlayerName: DisplayNameSchema,
  ownHand: z.array(CardSchema).max(4),
}).strict();

export const PlayingGameViewSchema = z.object({
  phase: z.literal('playing'),
  activePlayerId: IdSchema,
  activePlayerName: DisplayNameSchema,
  stage: z.number().int().min(0).max(3),
  stageId: StageIdSchema,
  cards: z.array(CardSchema.nullable()).length(4),
  revealedCount: z.number().int().min(0).max(4),
  stageResult: StageResultSchema.nullable(),
  ownHand: z.array(CardSchema).max(4),
}).strict();

const PyramidRowsViewSchema = z.tuple([
  z.array(PyramidCardViewSchema).length(5),
  z.array(PyramidCardViewSchema).length(4),
  z.array(PyramidCardViewSchema).length(3),
  z.array(PyramidCardViewSchema).length(2),
  z.array(PyramidCardViewSchema).length(1),
]);

export const PyramidGameViewSchema = z.object({
  phase: z.literal('pyramid'),
  players: z.array(PlayerViewSchema).min(1).max(6),
  hands: z.record(IdSchema, z.array(CardSchema).max(4)),
  pyramid: PyramidRowsViewSchema,
  flipIndex: z.number().int().min(0).max(15),
}).strict().superRefine((view, context) => {
  const playerIds = view.players.map(player => player.id);
  const uniquePlayerIds = new Set(playerIds);
  const handIds = Object.keys(view.hands);

  if (uniquePlayerIds.size !== playerIds.length) {
    context.addIssue({
      code: 'custom',
      message: 'Player IDs must be unique.',
      path: ['players'],
    });
  }

  if (
    handIds.length !== uniquePlayerIds.size
    || handIds.some(handId => !uniquePlayerIds.has(handId))
    || playerIds.some(playerId => !(playerId in view.hands))
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Hand keys must match player IDs.',
      path: ['hands'],
    });
  }
});

export const BusGameViewSchema = z.object({
  phase: z.literal('bus'),
  rider: PlayerViewSchema,
  busCards: z.array(BusCardViewSchema).length(10),
  busIndex: z.number().int().min(0).max(10),
}).strict();

export const GameOverGameViewSchema = z.object({
  phase: z.literal('gameOver'),
  rider: PlayerViewSchema.nullable(),
  nobodyRode: z.boolean(),
}).strict();

export const GameViewSchema = z.discriminatedUnion('phase', [
  HandoffGameViewSchema,
  PlayingGameViewSchema,
  PyramidGameViewSchema,
  BusGameViewSchema,
  GameOverGameViewSchema,
]);

export const RoomViewSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  roomCode: RoomCodeSchema,
  revision: z.number().int().nonnegative(),
  status: z.enum(['lobby', 'active', 'complete']),
  selfSeatId: IdSchema,
  hostSeatId: IdSchema,
  seats: z.array(SeatViewSchema).min(1).max(6),
  pause: PauseViewSchema,
  allowedActions: z.array(AllowedActionSchema),
  game: GameViewSchema.nullable(),
}).strict().superRefine((view, context) => {
  if (view.game?.phase !== 'playing') return;

  const { cards, revealedCount } = view.game;
  if (view.selfSeatId !== view.game.activePlayerId) {
    cards.forEach((card, index) => {
      if (card !== null) {
        context.addIssue({
          code: 'custom',
          message: 'Spectator card slots must be hidden.',
          path: ['game', 'cards', index],
        });
      }
    });
    return;
  }

  cards.forEach((card, index) => {
    const shouldBeRevealed = index < revealedCount;
    if ((shouldBeRevealed && card === null) || (!shouldBeRevealed && card !== null)) {
      context.addIssue({
        code: 'custom',
        message: 'Active-player card slots must match revealedCount.',
        path: ['game', 'cards', index],
      });
    }
  });
});

export type SeatView = z.infer<typeof SeatViewSchema>;
export type PauseView = z.infer<typeof PauseViewSchema>;
export type PlayerView = z.infer<typeof PlayerViewSchema>;
export type LaidCardView = z.infer<typeof LaidCardViewSchema>;
export type PyramidCardView = z.infer<typeof PyramidCardViewSchema>;
export type BusCardView = z.infer<typeof BusCardViewSchema>;
export type HandoffGameView = z.infer<typeof HandoffGameViewSchema>;
export type PlayingGameView = z.infer<typeof PlayingGameViewSchema>;
export type PyramidGameView = z.infer<typeof PyramidGameViewSchema>;
export type BusGameView = z.infer<typeof BusGameViewSchema>;
export type GameOverGameView = z.infer<typeof GameOverGameViewSchema>;
export type GameView = z.infer<typeof GameViewSchema>;
export type RoomView = z.infer<typeof RoomViewSchema>;
