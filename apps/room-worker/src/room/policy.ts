import type { AllowedAction } from '@ridemybus/protocol';
import type { PyramidCard } from '@ridemybus/game-core';
import { MAX_PLAYERS, MIN_PLAYERS } from '@ridemybus/game-core';
import type { StoredRoom } from './state';

export function currentPyramidCard(room: StoredRoom): PyramidCard | null {
  if (!room.game) return null;
  let index = room.game.flipIndex;
  for (const row of room.game.pyramid) {
    if (index < row.length) return row[index] ?? null;
    index -= row.length;
  }
  return null;
}

export function allowedActionsFor(room: StoredRoom, seatId: string): AllowedAction[] {
  const seatExists = room.seats.some(seat => seat.id === seatId);
  if (!seatExists || room.status === 'expired') return [];

  const isHost = room.hostSeatId === seatId;
  if (room.status === 'lobby') {
    const actions: AllowedAction[] = ['rename_self'];
    if (isHost) {
      actions.push('remove_player');
      if (room.seats.length >= MIN_PLAYERS && room.seats.length <= MAX_PLAYERS) {
        actions.push('start_game');
      }
    }
    return actions;
  }

  if (!room.game) return [];

  if (room.status === 'complete' || room.game.phase === 'gameOver') {
    if (!isHost) return [];
    const actions: AllowedAction[] = [];
    if (room.seats.every(seat => seat.socketId !== null)) actions.push('play_again');
    actions.push('return_lobby');
    return actions;
  }

  if (room.status !== 'active') return [];
  const hostEndRound: AllowedAction[] = isHost ? ['end_round'] : [];
  if (room.seats.some(seat => seat.offlineSince !== null)) return hostEndRound;

  const activePlayerId = room.game.players[room.game.activePlayer]?.id;
  switch (room.game.phase) {
    case 'roster':
      return hostEndRound;
    case 'handoff':
      return seatId === activePlayerId ? ['begin_turn', ...hostEndRound] : hostEndRound;
    case 'playing':
      if (seatId !== activePlayerId) return hostEndRound;
      return [room.game.stageResult === null ? 'guess' : 'advance_stage', ...hostEndRound];
    case 'pyramid': {
      const card = currentPyramidCard(room);
      const actions: AllowedAction[] = [];
      if (card?.flipped && (room.game.hands[seatId] ?? []).some(handCard => handCard.rank === card.card.rank)) {
        actions.push('lay_down');
      }
      if (isHost && card) actions.push(card.flipped ? 'next_pyramid' : 'flip_pyramid');
      return [...actions, ...hostEndRound];
    }
    case 'bus': {
      const card = room.game.busCards[room.game.busIndex];
      const actions: AllowedAction[] = [];
      if (isHost && card) actions.push(card.flipped ? 'next_bus' : 'flip_bus');
      return [...actions, ...hostEndRound];
    }
    default: {
      const exhaustive: never = room.game.phase;
      return exhaustive;
    }
  }
}
