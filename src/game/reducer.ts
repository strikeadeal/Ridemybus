import { GameAction, GameState } from './types';
import { freshDeck } from './deck';
import { resolveGuess } from './rules';

export const initialState: GameState = {
  phase: 'roster',
  players: [],
  activePlayer: 0,
  deck: [],
  revealed: [],
  stage: 0,
  lastGuess: null,
  lastCard: null,
  lastCorrect: null,
};

/** Fields that reset at the start of each turn (BEGIN_TURN and NEXT_PLAYER). */
function clearTurnFields(): Partial<GameState> {
  return {
    deck: [],
    revealed: [],
    stage: 0,
    lastGuess: null,
    lastCard: null,
    lastCorrect: null,
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'ADD_PLAYER': {
      const name = action.name.trim();
      if (!name) return state;
      const player = { id: crypto.randomUUID(), name };
      return { ...state, players: [...state.players, player] };
    }

    case 'REMOVE_PLAYER': {
      return {
        ...state,
        players: state.players.filter((p) => p.id !== action.id),
      };
    }

    case 'RENAME_PLAYER': {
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
      if (state.players.length === 0) return state;
      return {
        ...state,
        activePlayer: 0,
        phase: 'handoff',
        ...clearTurnFields(),
      };
    }

    case 'BEGIN_TURN': {
      // Deal a fresh shuffled deck; revealed starts empty — cards are revealed
      // one per GUESS action (see spec: "revealed grows by one card each GUESS").
      const deck = freshDeck();
      return {
        ...state,
        phase: 'playing',
        deck,
        revealed: [],
        stage: 0,
        lastGuess: null,
        lastCard: null,
        lastCorrect: null,
      };
    }

    case 'GUESS': {
      if (state.phase !== 'playing') return state;

      // Take the next card from the deck (deck index = revealed.length)
      const cardIndex = state.revealed.length;
      const nextCard = state.deck[cardIndex];
      if (!nextCard) return state; // guard: no card available

      const newRevealed = [...state.revealed, nextCard];
      const correct = resolveGuess(state.stage, newRevealed, action.guess);

      if (!correct) {
        return {
          ...state,
          revealed: newRevealed,
          lastCard: nextCard,
          lastGuess: action.guess,
          lastCorrect: false,
          phase: 'busted',
        };
      }

      // Correct — check if we just completed stage 3 (suit)
      if (state.stage === 3) {
        return {
          ...state,
          revealed: newRevealed,
          lastCard: nextCard,
          lastGuess: action.guess,
          lastCorrect: true,
          phase: 'cleared',
        };
      }

      // Correct and more stages remain — advance
      return {
        ...state,
        revealed: newRevealed,
        lastCard: nextCard,
        lastGuess: action.guess,
        lastCorrect: true,
        stage: state.stage + 1,
      };
    }

    case 'NEXT_PLAYER': {
      if (state.players.length === 0) return state;
      const next = (state.activePlayer + 1) % state.players.length;
      return {
        ...state,
        activePlayer: next,
        phase: 'handoff',
        ...clearTurnFields(),
      };
    }

    case 'RESET': {
      // Keep player roster, reset everything else
      return { ...initialState, players: state.players };
    }
  }
}
