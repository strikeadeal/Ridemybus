// Public API barrel for the game logic module.

// Types & constants (re-exported from types.ts for convenience)
export type {
  Card,
  CardProps,
  Colour,
  ColourGuess,
  GameAction,
  GameState,
  Guess,
  HighLowGuess,
  InsideOutsideGuess,
  Phase,
  Player,
  Rank,
  StageId,
  Suit,
  SuitGuess,
} from './types';
export { RANKS, STAGE_LABEL, STAGE_ORDER, SUITS } from './types';

// Deck utilities
export { buildDeck, freshDeck, shuffle } from './deck';

// Rules
export { cardColour, resolveGuess } from './rules';

// Reducer
export { gameReducer, initialState } from './reducer';
