import { STAGE_ORDER } from '@ridemybus/game-core';
import type { Card, GameState, Player } from '@ridemybus/game-core';
import { RoomViewSchema } from '@ridemybus/protocol';
import type { GameView, PyramidCardView, RoomView } from '@ridemybus/protocol';
import { allowedActionsFor } from './policy';
import type { StoredRoom } from './state';

function activePlayer(game: GameState): Player {
  const player = game.players[game.activePlayer];
  if (!player) throw new Error('Active player is missing from the room game.');
  return player;
}

function phaseOneHand(game: GameState, seatId: string): Card[] {
  const stored = game.hands[seatId];
  if (stored) return stored;
  return activePlayer(game).id === seatId ? game.revealed : [];
}

function projectGame(game: GameState, seatId: string): GameView | null {
  switch (game.phase) {
    case 'roster':
      return null;
    case 'handoff': {
      const active = activePlayer(game);
      return {
        phase: 'handoff',
        activePlayerId: active.id,
        activePlayerName: active.name,
        ownHand: phaseOneHand(game, seatId),
      };
    }
    case 'playing': {
      const active = activePlayer(game);
      const isOwner = active.id === seatId;
      const cards = Array.from({ length: 4 }, (_, index) =>
        isOwner && index < game.revealed.length ? game.revealed[index] ?? null : null,
      );
      const stageId = STAGE_ORDER[game.stage];
      if (!stageId) throw new Error(`Invalid Phase One stage: ${game.stage}`);
      return {
        phase: 'playing',
        activePlayerId: active.id,
        activePlayerName: active.name,
        stage: game.stage,
        stageId,
        cards,
        revealedCount: game.revealed.length,
        stageResult: game.stageResult,
        ownHand: phaseOneHand(game, seatId),
      };
    }
    case 'pyramid':
      return {
        phase: 'pyramid',
        players: game.players.map(({ id, name }) => ({ id, name })),
        hands: game.hands,
        pyramid: game.pyramid.map(row => row.map((entry): PyramidCardView => entry.flipped
          ? { card: entry.card, row: entry.row, flipped: true, laidBy: entry.laidBy }
          : { card: null, row: entry.row, flipped: false, laidBy: [] })),
        flipIndex: game.flipIndex,
      } as GameView;
    case 'bus': {
      const rider = game.players.find(player => player.id === game.busRiderId);
      if (!rider) throw new Error('Bus rider is missing from the room game.');
      const stageId = STAGE_ORDER[game.busStage];
      if (!stageId) throw new Error(`Invalid bus stage: ${game.busStage}`);
      // Revealed bus cards are an open table — the same view for every seat
      return {
        phase: 'bus',
        rider: { id: rider.id, name: rider.name },
        stage: game.busStage,
        stageId,
        revealed: game.busRevealed,
        stageResult: game.busResult,
        drinks: game.busDrinks,
      };
    }
    case 'gameOver': {
      const rider = game.players.find(player => player.id === game.busRiderId) ?? null;
      return {
        phase: 'gameOver',
        rider: rider ? { id: rider.id, name: rider.name } : null,
        nobodyRode: game.busRiderId === null,
        busDrinks: game.busRiderId === null ? null : game.busDrinks,
      };
    }
    default: {
      const exhaustive: never = game.phase;
      return exhaustive;
    }
  }
}

export function projectRoom(room: StoredRoom, seatId: string, now: number): RoomView {
  if (room.status === 'expired') throw new Error('Expired rooms cannot be projected.');
  if (!room.seats.some(seat => seat.id === seatId)) throw new Error('Viewer seat is not in the room.');

  const offlineSeats = room.seats.filter(seat => seat.offlineSince !== null);
  const view = {
    protocolVersion: room.protocolVersion,
    roomCode: room.code,
    revision: room.revision,
    status: room.status,
    selfSeatId: seatId,
    hostSeatId: room.hostSeatId,
    seats: room.seats.map(({ id, name, socketId }) => ({ id, name, connected: socketId !== null })),
    pause: {
      active: room.status === 'active' && offlineSeats.length > 0,
      mode: offlineSeats.some(seat => seat.pauseVisibleAt !== null && now >= seat.pauseVisibleAt)
        ? 'blocked' as const
        : 'grace' as const,
      offlineSeatIds: offlineSeats.map(seat => seat.id),
    },
    allowedActions: allowedActionsFor(room, seatId),
    game: room.game ? projectGame(room.game, seatId) : null,
  };

  return RoomViewSchema.parse(view);
}
