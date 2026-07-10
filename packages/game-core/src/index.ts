// Public API barrel for the game logic module.

// Types & constants (re-exported from types.ts for convenience)
export type {
  BusCard,
  Card,
  CardProps,
  Colour,
  ColourGuess,
  GameAction,
  GameState,
  Guess,
  Hands,
  HighLowGuess,
  InsideOutsideGuess,
  LaidCard,
  Phase,
  Player,
  PyramidCard,
  PyramidRow,
  Rank,
  StageId,
  StageResult,
  Suit,
  SuitGuess,
} from './types';
export {
  BUS_CARD_COUNT,
  PYRAMID_ROW_SIZES,
  RANKS,
  STAGE_DRINKS,
  STAGE_LABEL,
  STAGE_ORDER,
  SUITS,
} from './types';

// Deck utilities
export { buildDeck, buildPyramid, freshDeck, shuffle } from './deck';

// Rules
export {
  busCardDrinks,
  cardColour,
  determineBusRider,
  matchingHolders,
  resolveGuess,
  rowDrinks,
} from './rules';

// Reducer
export { initialState, MAX_PLAYERS, MIN_PLAYERS } from './reducer';
export { createGameReducer, reduceGame } from './dependencies';
export type { GameDependencies, GameReducer } from './dependencies';
