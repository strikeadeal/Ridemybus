/* =========================================================================
   Ride the Bus — shared game contract.
   This file is the interface every module (logic, cards, screens) builds to.
   Keep it pure: types and small constants only, no runtime behaviour.
   ========================================================================= */

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

/** Rank 2..14. Ace is high (14); 2 is the lowest card. */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  /** Stable id within a deck, e.g. "AS", "10H". */
  id: string;
  rank: Rank;
  suit: Suit;
}

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

/** Hearts and diamonds are red; spades and clubs are black. */
export type Colour = 'red' | 'black';

/* --- The four stages, in order ------------------------------------------- */
export type StageId = 'colour' | 'highLow' | 'insideOutside' | 'suit';

export const STAGE_ORDER: readonly StageId[] = [
  'colour',
  'highLow',
  'insideOutside',
  'suit',
];

/** Human-facing labels for each stage (player's side of the screen). */
export const STAGE_LABEL: Record<StageId, string> = {
  colour: 'Red or Black',
  highLow: 'Higher or Lower',
  insideOutside: 'Inside or Outside',
  suit: 'Pick the Suit',
};

/* --- A guess is one of these, depending on the stage --------------------- */
export type ColourGuess = Colour;
export type HighLowGuess = 'higher' | 'lower';
export type InsideOutsideGuess = 'inside' | 'outside';
export type SuitGuess = Suit;
export type Guess =
  | ColourGuess
  | HighLowGuess
  | InsideOutsideGuess
  | SuitGuess;

/* --- Players ------------------------------------------------------------- */
export interface Player {
  id: string;
  name: string;
}

/* --- Phase: which screen the app is showing ------------------------------ */
export type Phase =
  | 'roster' // setting up the player list
  | 'handoff' // "Pass to <name>" before a turn begins
  | 'playing' // mid-turn, answering a stage
  | 'busted' // wrong guess: DRINK takeover
  | 'cleared'; // clean sweep: round won takeover

/* --- The full game state -------------------------------------------------
   The reducer (game/reducer.ts) owns all transitions. Screens read this
   shape and dispatch the actions below; they never mutate it directly. */
export interface GameState {
  phase: Phase;
  players: Player[];
  /** Index into players[] whose turn it is. */
  activePlayer: number;

  /** Fresh, shuffled deck for the current turn. */
  deck: Card[];
  /** Cards revealed so far this turn, in deal order (max 4). */
  revealed: Card[];
  /** The stage currently being answered (0..3). */
  stage: number;

  /** The guess just made (for the verdict screen), null until a guess. */
  lastGuess: Guess | null;
  /** The card that resolved the last guess (the 4th-flipped etc.). */
  lastCard: Card | null;
  /** Did the last guess survive? Drives busted vs. advance. */
  lastCorrect: boolean | null;
}

/* --- Actions the screens may dispatch ------------------------------------ */
export type GameAction =
  | { type: 'ADD_PLAYER'; name: string }
  | { type: 'REMOVE_PLAYER'; id: string }
  | { type: 'RENAME_PLAYER'; id: string; name: string }
  | { type: 'START_GAME' }
  | { type: 'BEGIN_TURN' } // leave handoff -> deal first card face-down
  | { type: 'GUESS'; guess: Guess } // resolve the current stage
  | { type: 'NEXT_PLAYER' } // from a verdict screen, advance the roster
  | { type: 'RESET' }; // back to roster

/* =========================================================================
   Component prop contracts (so card + screen agents build to the same shape)
   ========================================================================= */

/** A single playing card. When faceUp is false, the brass back shows. */
export interface CardProps {
  card?: Card; // omitted while still face-down / undealt
  faceUp: boolean;
  /** Optional dim treatment, e.g. the losing card on the verdict screen. */
  state?: 'default' | 'dimmed' | 'highlight';
}
