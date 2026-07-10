import type { Card, GameAction, GameState } from './types';
import { gameReducerWithDependencies } from './reducer';

export interface GameDependencies {
  createPlayerId(): string;
  createDeck(): Card[];
}

export type GameReducer = (state: GameState, action: GameAction) => GameState;

export function reduceGame(
  state: GameState,
  action: GameAction,
  dependencies: GameDependencies,
): GameState {
  return gameReducerWithDependencies(state, action, dependencies);
}

export function createGameReducer(dependencies: GameDependencies): GameReducer {
  return (state, action) => reduceGame(state, action, dependencies);
}
