import {
  BUS_STAGE_COUNT,
  GameAction,
  GameState,
  Hands,
  STAGE_DRINKS,
  STAGE_ORDER,
} from './types';
import { buildPyramid } from './deck';
import { determineBusRider, resolveGuess } from './rules';
import type { GameDependencies } from './dependencies';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export const initialState: GameState = {
  phase: 'roster',
  players: [],
  activePlayer: 0,
  deck: [],
  dealCursor: 0,
  revealed: [],
  stage: 0,
  stageResult: null,
  hands: {},
  pyramid: [],
  flipIndex: 0,
  busRiderId: null,
  busDeck: [],
  busCursor: 0,
  busRevealed: [],
  busStage: 0,
  busResult: null,
  busDrinks: 0,
};

/** Fields that reset at the start of each player's turn. */
function clearTurnFields(): Partial<GameState> {
  return {
    revealed: [],
    stage: 0,
    stageResult: null,
  };
}

/** Fields that reset when the bus phase starts or the round restarts. */
function clearBusFields(): Pick<
  GameState,
  'busRiderId' | 'busDeck' | 'busCursor' | 'busRevealed' | 'busStage' | 'busResult' | 'busDrinks'
> {
  return {
    busRiderId: null,
    busDeck: [],
    busCursor: 0,
    busRevealed: [],
    busStage: 0,
    busResult: null,
    busDrinks: 0,
  };
}

export function gameReducerWithDependencies(
  state: GameState,
  action: GameAction,
  dependencies: GameDependencies,
): GameState {
  switch (action.type) {
    case 'ADD_PLAYER': {
      if (state.phase !== 'roster') return state;
      const name = action.name.trim();
      if (!name || state.players.length >= MAX_PLAYERS) return state;
      const player = { id: dependencies.createPlayerId(), name };
      return { ...state, players: [...state.players, player] };
    }

    case 'REMOVE_PLAYER': {
      if (state.phase !== 'roster') return state;
      return {
        ...state,
        players: state.players.filter((p) => p.id !== action.id),
      };
    }

    case 'RENAME_PLAYER': {
      if (state.phase !== 'roster') return state;
      const name = action.name.trim();
      if (!name) return state;
      return {
        ...state,
        players: state.players.map((p) =>
          p.id === action.id ? { ...p, name } : p,
        ),
      };
    }

    case 'START_GAME': {
      if (
        state.players.length < MIN_PLAYERS ||
        state.players.length > MAX_PLAYERS
      ) return state;
      const deck = dependencies.createDeck();
      return {
        ...state,
        activePlayer: 0,
        phase: 'handoff',
        deck,
        dealCursor: 0,
        hands: {},
        pyramid: [],
        flipIndex: 0,
        ...clearBusFields(),
        ...clearTurnFields(),
      };
    }

    case 'BEGIN_TURN': {
      // handoff → playing; does NOT reshuffle — uses shared deck
      return {
        ...state,
        phase: 'playing',
        ...clearTurnFields(),
      };
    }

    case 'GUESS': {
      if (state.phase !== 'playing') return state;
      if (state.stageResult !== null) return state; // wait for ADVANCE_STAGE

      const nextCard = state.deck[state.dealCursor];
      if (!nextCard) return state; // guard: deck exhausted

      const newRevealed = [...state.revealed, nextCard];
      const correct = resolveGuess(state.stage, newRevealed, action.guess);
      const stageId = STAGE_ORDER[state.stage];
      const drinks = STAGE_DRINKS[stageId];

      return {
        ...state,
        revealed: newRevealed,
        dealCursor: state.dealCursor + 1,
        stageResult: { correct, drinks },
      };
    }

    case 'ADVANCE_STAGE': {
      if (state.stageResult === null) return state;

      // Clear feedback
      const next = { ...state, stageResult: null };

      if (state.stage < 3) {
        // More stages remain — advance
        return { ...next, stage: state.stage + 1 };
      }

      // Stage 3 done — store hand for this player
      const playerId = state.players[state.activePlayer].id;
      const newHands: Hands = {
        ...state.hands,
        [playerId]: state.revealed,
      };

      const isLastPlayer = state.activePlayer === state.players.length - 1;

      if (!isLastPlayer) {
        // More players to go — advance to next player
        return {
          ...next,
          hands: newHands,
          activePlayer: state.activePlayer + 1,
          phase: 'handoff',
          ...clearTurnFields(),
        };
      }

      // Last player done — build pyramid
      const { rows, cursor } = buildPyramid(state.deck, state.dealCursor);
      return {
        ...next,
        hands: newHands,
        pyramid: rows,
        dealCursor: cursor,
        phase: 'pyramid',
        flipIndex: 0,
      };
    }

    case 'FLIP_PYRAMID': {
      if (state.phase !== 'pyramid') return state;

      // Locate the card at flat index flipIndex
      const { rowIndex, colIndex } = flatToRowCol(state.pyramid, state.flipIndex);
      if (rowIndex === -1) return state;

      const newPyramid = state.pyramid.map((row, ri) =>
        ri === rowIndex
          ? row.map((cell, ci) =>
              ci === colIndex ? { ...cell, flipped: true } : cell,
            )
          : row,
      );

      return { ...state, pyramid: newPyramid };
    }

    case 'LAY_DOWN': {
      if (state.phase !== 'pyramid') return state;

      const { rowIndex, colIndex } = flatToRowCol(state.pyramid, state.flipIndex);
      if (rowIndex === -1) return state;

      const currentCard = state.pyramid[rowIndex][colIndex];
      if (!currentCard.flipped) return state; // must be flipped first

      // Find the card in the player's hand
      const playerHand = state.hands[action.playerId] ?? [];
      const cardIdx = playerHand.findIndex(
        (c) => c.id === action.cardId && c.rank === currentCard.card.rank,
      );
      if (cardIdx === -1) return state; // reject: no matching rank/id

      const matchedCard = playerHand[cardIdx];
      const newHand = [...playerHand.slice(0, cardIdx), ...playerHand.slice(cardIdx + 1)];
      const newHands: Hands = { ...state.hands, [action.playerId]: newHand };

      const laidEntry = {
        playerId: action.playerId,
        card: matchedCard,
        targetId: action.targetId,
      };

      const newPyramid = state.pyramid.map((row, ri) =>
        ri === rowIndex
          ? row.map((cell, ci) =>
              ci === colIndex
                ? { ...cell, laidBy: [...cell.laidBy, laidEntry] }
                : cell,
            )
          : row,
      );

      return { ...state, hands: newHands, pyramid: newPyramid };
    }

    case 'NEXT_PYRAMID': {
      if (state.phase !== 'pyramid') return state;

      const nextFlipIndex = state.flipIndex + 1;
      const totalPyramidCards = state.pyramid.reduce((sum, row) => sum + row.length, 0);

      if (nextFlipIndex < totalPyramidCards) {
        return { ...state, flipIndex: nextFlipIndex };
      }

      // Apex resolved — determine bus rider
      const busRiderId = determineBusRider(state.players, state.hands);

      if (busRiderId === null) {
        // All hands empty → game over
        return { ...state, flipIndex: nextFlipIndex, phase: 'gameOver' };
      }

      // The bus deals from its own freshly-shuffled 52-card deck
      return {
        ...state,
        flipIndex: nextFlipIndex,
        phase: 'bus',
        ...clearBusFields(),
        busRiderId,
        busDeck: dependencies.createDeck(),
      };
    }

    case 'BUS_GUESS': {
      if (state.phase !== 'bus') return state;
      if (state.busResult !== null) return state; // wait for BUS_ADVANCE

      const card = state.busDeck[state.busCursor];
      if (!card) return state;

      const busRevealed = [...state.busRevealed, card];
      const correct = resolveGuess(state.busStage, busRevealed, action.guess);

      return {
        ...state,
        busRevealed,
        busCursor: state.busCursor + 1,
        busResult: { correct, drinks: correct ? 0 : 1 },
      };
    }

    case 'BUS_ADVANCE': {
      if (state.phase !== 'bus') return state;
      if (state.busResult === null) return state;

      if (state.busResult.correct) {
        const nextStage = state.busStage + 1;
        if (nextStage >= BUS_STAGE_COUNT) {
          // Four in a row — the rider escapes the bus
          return { ...state, busResult: null, phase: 'gameOver' };
        }
        return { ...state, busStage: nextStage, busResult: null };
      }

      // Wrong answer: drink one, restart from question 1 with new cards.
      // Reshuffle a fresh 52 when the deck can't cover a full attempt, so an
      // attempt never spans a reshuffle (no duplicate cards within an attempt).
      const needsReshuffle =
        state.busDeck.length - state.busCursor < BUS_STAGE_COUNT;
      return {
        ...state,
        busDrinks: state.busDrinks + 1,
        busRevealed: [],
        busStage: 0,
        busResult: null,
        busDeck: needsReshuffle ? dependencies.createDeck() : state.busDeck,
        busCursor: needsReshuffle ? 0 : state.busCursor,
      };
    }

    case 'PLAY_AGAIN': {
      if (
        state.players.length < MIN_PLAYERS ||
        state.players.length > MAX_PLAYERS
      ) return state;
      const deck = dependencies.createDeck();
      return {
        ...state,
        activePlayer: 0,
        phase: 'handoff',
        deck,
        dealCursor: 0,
        hands: {},
        pyramid: [],
        flipIndex: 0,
        ...clearBusFields(),
        ...clearTurnFields(),
      };
    }

    case 'RESET': {
      // Keep player roster, reset everything else
      return { ...initialState, players: state.players };
    }
  }
}

/* ---------------------------------------------------------------------------
   Internal utility: convert a flat pyramid index (bottom→top, left→right)
   to a { rowIndex, colIndex } pair. Returns { rowIndex: -1, colIndex: -1 }
   if the flat index is out of bounds.
--------------------------------------------------------------------------- */
function flatToRowCol(
  pyramid: import('./types').PyramidRow[],
  flat: number,
): { rowIndex: number; colIndex: number } {
  let remaining = flat;
  for (let ri = 0; ri < pyramid.length; ri++) {
    if (remaining < pyramid[ri].length) {
      return { rowIndex: ri, colIndex: remaining };
    }
    remaining -= pyramid[ri].length;
  }
  return { rowIndex: -1, colIndex: -1 };
}
