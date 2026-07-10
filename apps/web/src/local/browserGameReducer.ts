import { createGameReducer, freshDeck } from '@ridemybus/game-core';

export const browserGameReducer = createGameReducer({
  createPlayerId: () => crypto.randomUUID(),
  createDeck: () => freshDeck(Math.random),
});
