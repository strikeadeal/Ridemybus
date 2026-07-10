import {
  initialState,
  reduceGame,
  type GameAction,
  type GameDependencies,
} from '@ridemybus/game-core';
import {
  CommandEnvelopeSchema,
  PUBLIC_ERROR_MESSAGE,
  type CommandAction,
  type CommandEnvelope,
  type RoomErrorCode,
} from '@ridemybus/protocol';
import { allowedActionsFor, currentPyramidCard } from './policy';
import { recordProcessedCommand, type ProcessedCommand, type StoredRoom } from './state';

const ROOM_TTL_MS = 86_400_000;

export interface CommandAccepted {
  ok: true;
  room: StoredRoom;
  duplicate: boolean;
  revision: number;
}

export interface CommandRejected {
  ok: false;
  room: StoredRoom;
  duplicate: boolean;
  code: RoomErrorCode;
  message: string;
}

export type CommandResult = CommandAccepted | CommandRejected;

function rejection(room: StoredRoom, code: RoomErrorCode, duplicate = false): CommandRejected {
  return { ok: false, room, duplicate, code, message: PUBLIC_ERROR_MESSAGE[code] };
}

function recordRejection(
  room: StoredRoom,
  seatId: string,
  command: CommandEnvelope,
  code: RoomErrorCode,
  now: number,
): CommandRejected {
  return rejection(recordProcessedCommand(room, {
    seatId,
    clientCommandId: command.clientCommandId,
    processedAt: now,
    ok: false,
    code,
  }), code);
}

function duplicateResult(room: StoredRoom, processed: ProcessedCommand): CommandResult {
  if (processed.ok && processed.revision !== undefined) {
    return { ok: true, room, duplicate: true, revision: processed.revision };
  }
  return rejection(room, processed.code ?? 'ACTION_INVALID', true);
}

function layDownStillCurrent(room: StoredRoom, seatId: string, action: Extract<CommandAction, { type: 'lay_down' }>): boolean {
  const current = currentPyramidCard(room);
  return current?.card.id === action.pyramidCardId
    && current.flipped
    && (room.game?.hands[seatId] ?? []).some(card => card.id === action.cardId && card.rank === current.card.rank);
}

function validateAction(room: StoredRoom, seatId: string, action: CommandAction): RoomErrorCode | null {
  switch (action.type) {
    case 'rename_self':
      return room.seats.some(seat => seat.id !== seatId && seat.name.toLocaleLowerCase() === action.name.toLocaleLowerCase())
        ? 'NAME_TAKEN' : null;
    case 'remove_player':
      return action.seatId === room.hostSeatId || !room.seats.some(seat => seat.id === action.seatId)
        ? 'ACTION_INVALID' : null;
    case 'lay_down':
      if (action.targetId === seatId || !room.seats.some(seat => seat.id === action.targetId)) return 'ACTION_INVALID';
      return layDownStillCurrent(room, seatId, action) ? null : 'ACTION_INVALID';
    case 'guess': {
      const guesses = [
        ['red', 'black'],
        ['higher', 'lower'],
        ['inside', 'outside'],
        ['spades', 'hearts', 'diamonds', 'clubs'],
      ];
      return guesses[room.game?.stage ?? -1]?.includes(action.guess) ? null : 'ACTION_INVALID';
    }
    case 'flip_pyramid':
    case 'next_pyramid':
      return currentPyramidCard(room)?.card.id === action.pyramidCardId ? null : 'ACTION_INVALID';
    case 'flip_bus':
    case 'next_bus':
      return room.game?.phase === 'bus' && room.game.busIndex === action.busIndex
        && room.game.busCards[action.busIndex] ? null : 'ACTION_INVALID';
    case 'start_game':
    case 'begin_turn':
    case 'advance_stage':
    case 'play_again':
    case 'return_lobby':
    case 'end_round':
      return null;
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

function execute(room: StoredRoom, seatId: string, action: CommandAction, dependencies: GameDependencies): StoredRoom {
  switch (action.type) {
    case 'rename_self':
      return { ...room, seats: room.seats.map(seat => seat.id === seatId ? { ...seat, name: action.name } : seat) };
    case 'remove_player':
      return {
        ...room,
        seats: room.seats.filter(seat => seat.id !== action.seatId),
        tickets: room.tickets.filter(ticket => ticket.seatId !== action.seatId),
        processedCommands: room.processedCommands.filter(command => command.seatId !== action.seatId),
      };
    case 'start_game': {
      const roster = room.seats.map(({ id, name }) => ({ id, name }));
      const game = reduceGame({ ...initialState, players: roster }, { type: 'START_GAME' }, dependencies);
      return { ...room, status: 'active', game };
    }
    case 'end_round':
    case 'return_lobby':
      return { ...room, status: 'lobby', game: null };
    case 'play_again':
      return { ...room, status: 'active', game: reduceGame(room.game!, { type: 'PLAY_AGAIN' }, dependencies) };
    case 'begin_turn':
      return reduceRoomGame(room, { type: 'BEGIN_TURN' }, dependencies);
    case 'advance_stage':
      return reduceRoomGame(room, { type: 'ADVANCE_STAGE' }, dependencies);
    case 'flip_pyramid':
      return reduceRoomGame(room, { type: 'FLIP_PYRAMID' }, dependencies);
    case 'next_pyramid':
      return reduceRoomGame(room, { type: 'NEXT_PYRAMID' }, dependencies);
    case 'flip_bus':
      return reduceRoomGame(room, { type: 'FLIP_BUS' }, dependencies);
    case 'next_bus':
      return reduceRoomGame(room, { type: 'NEXT_BUS' }, dependencies);
    case 'guess':
      return { ...room, game: reduceGame(room.game!, { type: 'GUESS', guess: action.guess }, dependencies) };
    case 'lay_down':
      return { ...room, game: reduceGame(room.game!, {
        type: 'LAY_DOWN', playerId: seatId, cardId: action.cardId, targetId: action.targetId,
      }, dependencies) };
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

function reduceRoomGame(room: StoredRoom, action: GameAction, dependencies: GameDependencies): StoredRoom {
  return { ...room, game: reduceGame(room.game!, action, dependencies) };
}

export function applyRoomCommand(
  room: StoredRoom,
  seatId: string,
  input: CommandEnvelope,
  dependencies: GameDependencies,
  now: number,
): CommandResult {
  const parsed = CommandEnvelopeSchema.safeParse(input);
  if (!parsed.success) return rejection(room, 'INVALID_MESSAGE');
  const command = parsed.data;

  const processed = room.processedCommands.find(record =>
    record.seatId === seatId && record.clientCommandId === command.clientCommandId);
  if (processed) return duplicateResult(room, processed);

  if (command.expectedRevision !== room.revision
    && !(command.action.type === 'lay_down' && layDownStillCurrent(room, seatId, command.action))) {
    return recordRejection(room, seatId, command, 'ACTION_STALE', now);
  }

  if (!allowedActionsFor(room, seatId).includes(command.action.type)) {
    return recordRejection(room, seatId, command, 'ACTION_FORBIDDEN', now);
  }

  const invalid = validateAction(room, seatId, command.action);
  if (invalid) return recordRejection(room, seatId, command, invalid, now);

  const executed = execute(room, seatId, command.action, dependencies);
  const revision = room.revision + 1;
  const status = executed.game?.phase === 'gameOver' ? 'complete' : executed.status;
  const updated = { ...executed, status, revision, updatedAt: now, expiresAt: now + ROOM_TTL_MS };
  const recorded = recordProcessedCommand(updated, {
    seatId,
    clientCommandId: command.clientCommandId,
    processedAt: now,
    ok: true,
    revision,
  });
  return { ok: true, room: recorded, duplicate: false, revision };
}
