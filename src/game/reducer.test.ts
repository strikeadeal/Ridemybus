import { describe, it, expect } from 'vitest';
import { gameReducer, initialState } from './reducer';
import { GameState, GameAction, Card } from './types';

// Helper: dispatch a sequence of actions from a starting state
function dispatch(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce((s, a) => gameReducer(s, a), state);
}

// --- Seeded RNG for deterministic deck draws --------------------------------
// LCG that matches the one in deck.test.ts
function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0x100000000;
  };
}

// Build a deck array via freshDeck with a seeded RNG so we know the order
import { freshDeck } from './deck';

// ---------------------------------------------------------------------------
describe('initialState', () => {
  it('phase is roster', () => expect(initialState.phase).toBe('roster'));
  it('no players', () => expect(initialState.players).toHaveLength(0));
  it('deck is empty', () => expect(initialState.deck).toHaveLength(0));
  it('revealed is empty', () => expect(initialState.revealed).toHaveLength(0));
  it('stage is 0', () => expect(initialState.stage).toBe(0));
  it('lastGuess is null', () => expect(initialState.lastGuess).toBeNull());
  it('lastCard is null', () => expect(initialState.lastCard).toBeNull());
  it('lastCorrect is null', () => expect(initialState.lastCorrect).toBeNull());
});

// ---------------------------------------------------------------------------
describe('ADD_PLAYER', () => {
  it('adds a player with a trimmed name', () => {
    const s = gameReducer(initialState, { type: 'ADD_PLAYER', name: '  Alice  ' });
    expect(s.players).toHaveLength(1);
    expect(s.players[0].name).toBe('Alice');
  });

  it('assigns unique ids', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
    );
    expect(s.players[0].id).not.toBe(s.players[1].id);
  });

  it('ignores empty or whitespace-only names', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: '' },
      { type: 'ADD_PLAYER', name: '   ' },
    );
    expect(s.players).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('REMOVE_PLAYER', () => {
  it('removes a player by id', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
    );
    const aliceId = s.players[0].id;
    const s2 = gameReducer(s, { type: 'REMOVE_PLAYER', id: aliceId });
    expect(s2.players).toHaveLength(1);
    expect(s2.players[0].name).toBe('Bob');
  });

  it('no-ops for unknown id', () => {
    const s = gameReducer(initialState, { type: 'ADD_PLAYER', name: 'Alice' });
    const s2 = gameReducer(s, { type: 'REMOVE_PLAYER', id: 'nonexistent' });
    expect(s2.players).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
describe('RENAME_PLAYER', () => {
  it('renames a player', () => {
    const s = gameReducer(initialState, { type: 'ADD_PLAYER', name: 'Alice' });
    const id = s.players[0].id;
    const s2 = gameReducer(s, { type: 'RENAME_PLAYER', id, name: 'Alicia' });
    expect(s2.players[0].name).toBe('Alicia');
  });

  it('trims whitespace from new name', () => {
    const s = gameReducer(initialState, { type: 'ADD_PLAYER', name: 'Alice' });
    const id = s.players[0].id;
    const s2 = gameReducer(s, { type: 'RENAME_PLAYER', id, name: '  Bob  ' });
    expect(s2.players[0].name).toBe('Bob');
  });

  it('ignores empty rename', () => {
    const s = gameReducer(initialState, { type: 'ADD_PLAYER', name: 'Alice' });
    const id = s.players[0].id;
    const s2 = gameReducer(s, { type: 'RENAME_PLAYER', id, name: '' });
    expect(s2.players[0].name).toBe('Alice');
  });
});

// ---------------------------------------------------------------------------
describe('START_GAME', () => {
  it('does nothing with no players', () => {
    const s = gameReducer(initialState, { type: 'START_GAME' });
    expect(s.phase).toBe('roster');
  });

  it('moves to handoff with >=1 player', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
    );
    expect(s.phase).toBe('handoff');
    expect(s.activePlayer).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe('BEGIN_TURN', () => {
  it('transitions to playing phase', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.phase).toBe('playing');
  });

  it('deals a full 52-card deck', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.deck).toHaveLength(52);
  });

  it('revealed starts empty', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.revealed).toHaveLength(0);
  });

  it('stage is 0', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.stage).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Full turn flow using a known deck so we can craft correct/incorrect guesses.
// We inject the deck directly into state for deterministic testing.

function stateWithKnownDeck(deck: Card[]): GameState {
  const withPlayer = gameReducer(initialState, { type: 'ADD_PLAYER', name: 'Alice' });
  const started    = gameReducer(withPlayer, { type: 'START_GAME' });
  const playing    = gameReducer(started, { type: 'BEGIN_TURN' });
  // Override the deck with our known sequence
  return { ...playing, deck };
}

describe('GUESS — full turn flow', () => {
  // Build a deck so we know cards 0..3:
  //   card0: 5H (red, rank 5)
  //   card1: 9S (black, rank 9)  → higher than 5
  //   card2: 7D (red, rank 7)    → inside [5,9]
  //   card3: KH (hearts, rank 13)
  const c0: Card = { id: '5H', rank: 5, suit: 'hearts' };
  const c1: Card = { id: '9S', rank: 9, suit: 'spades' };
  const c2: Card = { id: '7D', rank: 7, suit: 'diamonds' };
  const c3: Card = { id: 'KH', rank: 13, suit: 'hearts' };
  // Filler to pad deck to 52 so indices are safe
  const filler: Card[] = Array.from({ length: 48 }, (_, i) => ({
    id: `F${i}S`,
    rank: 2,
    suit: 'spades' as const,
  }));
  const knownDeck: Card[] = [c0, c1, c2, c3, ...filler];

  it('GUESS reveals card[0] and sets lastCard', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'red' });
    expect(s2.revealed).toHaveLength(1);
    expect(s2.lastCard?.id).toBe('5H');
    expect(s2.lastGuess).toBe('red');
  });

  it('correct colour guess advances to stage 1', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'red' }); // 5H is red
    expect(s2.phase).toBe('playing');
    expect(s2.lastCorrect).toBe(true);
    expect(s2.stage).toBe(1);
  });

  it('wrong colour guess → busted', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'black' }); // 5H is red
    expect(s2.phase).toBe('busted');
    expect(s2.lastCorrect).toBe(false);
  });

  it('correct highLow guess advances to stage 2', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },    // stage 0 correct
      { type: 'GUESS', guess: 'higher' }, // stage 1: 9 > 5 = correct
    );
    expect(s2.phase).toBe('playing');
    expect(s2.stage).toBe(2);
    expect(s2.lastCorrect).toBe(true);
  });

  it('correct insideOutside guess advances to stage 3', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },    // stage 0
      { type: 'GUESS', guess: 'higher' }, // stage 1
      { type: 'GUESS', guess: 'inside' }, // stage 2: 7 inside [5,9]
    );
    expect(s2.phase).toBe('playing');
    expect(s2.stage).toBe(3);
  });

  it('correct suit guess → cleared', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },
      { type: 'GUESS', guess: 'higher' },
      { type: 'GUESS', guess: 'inside' },
      { type: 'GUESS', guess: 'hearts' }, // KH = hearts
    );
    expect(s2.phase).toBe('cleared');
    expect(s2.lastCorrect).toBe(true);
    expect(s2.lastCard?.id).toBe('KH');
  });

  it('wrong suit guess → busted', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },
      { type: 'GUESS', guess: 'higher' },
      { type: 'GUESS', guess: 'inside' },
      { type: 'GUESS', guess: 'spades' }, // KH is not spades
    );
    expect(s2.phase).toBe('busted');
    expect(s2.lastCorrect).toBe(false);
  });

  // Equal rank on stage 1 = loss
  it('equal rank on highLow → busted', () => {
    const c0eq: Card = { id: '5H', rank: 5, suit: 'hearts' };
    const c1eq: Card = { id: '5D', rank: 5, suit: 'diamonds' };
    const d = [c0eq, c1eq, ...filler.slice(0, 50)];
    const s = stateWithKnownDeck(d);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },   // 5H correct
      { type: 'GUESS', guess: 'higher' }, // 5 vs 5 = tie = loss
    );
    expect(s2.phase).toBe('busted');
  });

  // Landing on bound in insideOutside = loss
  it('landing on lo bound → busted for inside guess', () => {
    const c0b: Card = { id: '3C', rank: 3, suit: 'clubs' };
    const c1b: Card = { id: '9D', rank: 9, suit: 'diamonds' };
    const c2b: Card = { id: '3H', rank: 3, suit: 'hearts' }; // exactly on lo
    const d = [c0b, c1b, c2b, ...filler.slice(0, 49)];
    const s = stateWithKnownDeck(d);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'black' }, // 3C correct
      { type: 'GUESS', guess: 'higher' }, // 9 > 3 correct
      { type: 'GUESS', guess: 'inside' }, // 3 == lo = loss
    );
    expect(s2.phase).toBe('busted');
  });
});

// ---------------------------------------------------------------------------
describe('NEXT_PLAYER', () => {
  it('advances activePlayer by 1', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(s.activePlayer).toBe(0);
    const s2 = gameReducer(s, { type: 'NEXT_PLAYER' });
    expect(s2.activePlayer).toBe(1);
  });

  it('wraps around to 0 after the last player', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    const s2 = dispatch(s,
      { type: 'NEXT_PLAYER' }, // → 1
      { type: 'NEXT_PLAYER' }, // → 0 (wraparound)
    );
    expect(s2.activePlayer).toBe(0);
  });

  it('sets phase to handoff and clears turn fields', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    const s2 = gameReducer(s, { type: 'NEXT_PLAYER' });
    expect(s2.phase).toBe('handoff');
    expect(s2.deck).toHaveLength(0);
    expect(s2.revealed).toHaveLength(0);
    expect(s2.stage).toBe(0);
    expect(s2.lastGuess).toBeNull();
    expect(s2.lastCard).toBeNull();
    expect(s2.lastCorrect).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('RESET', () => {
  it('resets phase to roster', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
      { type: 'RESET' },
    );
    expect(s.phase).toBe('roster');
  });

  it('keeps players roster', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'RESET' },
    );
    expect(s.players).toHaveLength(2);
    expect(s.players[0].name).toBe('Alice');
    expect(s.players[1].name).toBe('Bob');
  });

  it('clears deck, revealed, stage, and last fields', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
      { type: 'RESET' },
    );
    expect(s.deck).toHaveLength(0);
    expect(s.revealed).toHaveLength(0);
    expect(s.stage).toBe(0);
    expect(s.lastGuess).toBeNull();
    expect(s.lastCard).toBeNull();
    expect(s.lastCorrect).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('State immutability', () => {
  it('ADD_PLAYER does not mutate prior state', () => {
    const original = { ...initialState, players: [] };
    gameReducer(original, { type: 'ADD_PLAYER', name: 'Alice' });
    expect(original.players).toHaveLength(0);
  });

  it('GUESS does not mutate prior revealed array', () => {
    const c0: Card = { id: '5H', rank: 5, suit: 'hearts' };
    const c1: Card = { id: '9S', rank: 9, suit: 'spades' };
    const filler: Card[] = Array.from({ length: 50 }, (_, i) => ({
      id: `F${i}S`,
      rank: 2,
      suit: 'spades' as const,
    }));
    const s = stateWithKnownDeck([c0, c1, ...filler]);
    const prevRevealed = s.revealed;
    gameReducer(s, { type: 'GUESS', guess: 'red' });
    expect(prevRevealed).toHaveLength(0); // unchanged
  });
});

// Silence unused import warning
void freshDeck;
void makeRng;
