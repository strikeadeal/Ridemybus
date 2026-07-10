import { freshDeck, type GameDependencies } from '@ridemybus/game-core';
import type { CommandEnvelope } from '@ridemybus/protocol';
import { applyRoomCommand } from './commands';
import type { StoredRoom } from './state';

function secureRandom(): number {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] / 0x1_0000_0000;
}

export const workerGameDependencies: GameDependencies = {
  createPlayerId: () => crypto.randomUUID(),
  createDeck: () => freshDeck(secureRandom),
};

export function applyRoomCommandWithWorkerDependencies(
  room: StoredRoom,
  seatId: string,
  command: CommandEnvelope,
  now: number,
  dependencies: GameDependencies = workerGameDependencies,
) {
  return applyRoomCommand(room, seatId, command, dependencies, now);
}
