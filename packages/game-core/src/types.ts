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

/** Every Phase One stage is worth exactly 1 drink — give it on a correct call, drink it on a wrong one. */
export const STAGE_DRINKS: Record<StageId, number> = {
  colour: 1,
  highLow: 1,
  insideOutside: 1,
  suit: 1,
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
  | 'roster'    // setting up the player list
  | 'handoff'   // "Pass to <name>" before a turn begins
  | 'playing'   // mid-turn, answering a stage
  | 'pyramid'   // Phase Two: flip pyramid cards
  | 'bus'       // Phase Three: bus rider answers 4 questions in a row
  | 'gameOver'; // game complete

/* --- Per-stage feedback (inline, not a separate phase) ------------------- */
export interface StageResult {
  correct: boolean;
  drinks: number;
}

/* --- Phase Two: Pyramid -------------------------------------------------- */
export interface LaidCard {
  playerId: string;
  card: Card;
  targetId: string;
}

export interface PyramidCard {
  card: Card;
  row: number;      // 0 = base row (worth 1 drink) .. 4 = apex (worth 5)
  flipped: boolean;
  laidBy: LaidCard[];
}

export type PyramidRow = PyramidCard[];

export const PYRAMID_ROW_SIZES = [5, 4, 3, 2, 1] as const;

/* --- Phase Three: Bus ----------------------------------------------------
   The rider answers the four Phase One questions in a row from a fresh
   52-card deck. A wrong answer costs one drink and restarts from question 1
   with newly-drawn cards; four straight correct answers escape the bus. */
export const BUS_STAGE_COUNT = 4;

/* --- Hands carried from Phase One into Phase Two ------------------------- */
export type Hands = Record<string /* playerId */, Card[]>;

/* --- The full game state -------------------------------------------------
   The reducer (game/reducer.ts) owns all transitions. Screens read this
   shape and dispatch the actions below; they never mutate it directly. */
export interface GameState {
  phase: Phase;
  players: Player[];
  /** Index into players[] whose turn it is. */
  activePlayer: number;

  /** Shared round deck — shuffled once at START_GAME / PLAY_AGAIN. */
  deck: Card[];
  /** Index of the next undealt card in deck. */
  dealCursor: number;

  /** Cards revealed so far this turn, in deal order (max 4). */
  revealed: Card[];
  /** The stage currently being answered (0..3). */
  stage: number;
  /** Inline per-stage feedback (give/drink); null between stages. */
  stageResult: StageResult | null;

  /** Hands carried into Phase Two (mutated as cards are laid down). */
  hands: Hands;

  /** Phase Two pyramid — rows[0]=base(5 cards) .. rows[4]=apex(1 card). */
  pyramid: PyramidRow[];
  /** 0-based flat cursor over pyramid, bottom->top, left->right. */
  flipIndex: number;

  /** Phase Three */
  busRiderId: string | null;
  /** Fresh 52-card deck for the bus, independent of `deck`. */
  busDeck: Card[];
  /** Index of the next undealt card in busDeck. */
  busCursor: number;
  /** Cards revealed this attempt, in deal order (max 4, positional like `revealed`). */
  busRevealed: Card[];
  /** The bus question currently being answered (0..3 → STAGE_ORDER). */
  busStage: number;
  /** Inline feedback for the last bus guess; null while awaiting a guess. */
  busResult: StageResult | null;
  /** Total drinks the rider has taken on the bus (one per failed attempt). */
  busDrinks: number;
}

/* --- Actions the screens may dispatch ------------------------------------ */
export type GameAction =
  | { type: 'ADD_PLAYER'; name: string }
  | { type: 'REMOVE_PLAYER'; id: string }
  | { type: 'RENAME_PLAYER'; id: string; name: string }
  | { type: 'START_GAME' }
  | { type: 'BEGIN_TURN' }           // handoff → playing for the current player
  | { type: 'GUESS'; guess: Guess }  // resolve the current stage
  | { type: 'ADVANCE_STAGE' }        // dismiss stageResult and advance
  | { type: 'FLIP_PYRAMID' }         // flip the current pyramid card
  | { type: 'LAY_DOWN'; playerId: string; cardId: string; targetId: string }
  | { type: 'NEXT_PYRAMID' }         // move flipIndex forward
  | { type: 'BUS_GUESS'; guess: Guess } // rider answers the current bus question
  | { type: 'BUS_ADVANCE' }          // dismiss busResult: next question, restart, or escape
  | { type: 'PLAY_AGAIN' }           // keep roster, fresh deck, back to handoff
  | { type: 'RESET' };               // back to roster, keep players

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
