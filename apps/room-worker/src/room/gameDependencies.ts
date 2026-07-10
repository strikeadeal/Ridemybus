import { freshDeck, type GameDependencies } from '@ridemybus/game-core';

function secureRandom(): number {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] / 0x1_0000_0000;
}

export const workerGameDependencies: GameDependencies = {
  createPlayerId: () => crypto.randomUUID(),
  createDeck: () => freshDeck(secureRandom),
};
