import { describe, it, expect } from 'vitest';
import { initialState } from './reducer';
import { GameState, GameAction, Card } from './types';
import { buildDeck, freshDeck } from './deck';
import { createGameReducer, MAX_PLAYERS, MIN_PLAYERS } from './index';

// Helper: dispatch a sequence of actions from a starting state
function dispatch(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce((s, a) => gameReducer(s, a), state);
}

// Seeded LCG RNG (matches deck.test.ts pattern)
function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0x100000000;
  };
}

let nextPlayerId = 0;
let nextDeckSeed = 1;
const gameReducer = createGameReducer({
  createPlayerId: () => `test-player-${nextPlayerId++}`,
  createDeck: () => freshDeck(makeRng(nextDeckSeed++)),
});

// ---------------------------------------------------------------------------
describe('initialState', () => {
  it('phase is roster',         () => expect(initialState.phase).toBe('roster'));
  it('no players',              () => expect(initialState.players).toHaveLength(0));
  it('deck is empty',           () => expect(initialState.deck).toHaveLength(0));
  it('dealCursor is 0',         () => expect(initialState.dealCursor).toBe(0));
  it('revealed is empty',       () => expect(initialState.revealed).toHaveLength(0));
  it('stage is 0',              () => expect(initialState.stage).toBe(0));
  it('stageResult is null',     () => expect(initialState.stageResult).toBeNull());
  it('hands is empty object',   () => expect(initialState.hands).toEqual({}));
  it('pyramid is empty',        () => expect(initialState.pyramid).toHaveLength(0));
  it('flipIndex is 0',          () => expect(initialState.flipIndex).toBe(0));
  it('busRiderId is null',      () => expect(initialState.busRiderId).toBeNull());
  it('busCards is empty',       () => expect(initialState.busCards).toHaveLength(0));
  it('busIndex is 0',           () => expect(initialState.busIndex).toBe(0));
});

// ---------------------------------------------------------------------------
describe('ADD_PLAYER', () => {
  it('uses injected player ids and deck order', () => {
    const deck = buildDeck().reverse();
    const ids = ['injected-id', 'injected-id-2'];
    const reduce = createGameReducer({
      createPlayerId: () => ids.shift()!,
      createDeck: () => deck,
    });
    const withPlayer = reduce(initialState, { type: 'ADD_PLAYER', name: ' Alice ' });
    const withTwo = reduce(withPlayer, { type: 'ADD_PLAYER', name: 'Bob' });
    const started = reduce(withTwo, { type: 'START_GAME' });
    expect(withPlayer.players[0]).toEqual({ id: 'injected-id', name: 'Alice' });
    expect(started.deck).toEqual(deck);
  });

  it(`requires ${MIN_PLAYERS} through ${MAX_PLAYERS} players`, () => {
    const reduce = createGameReducer({
      createPlayerId: (() => { let id = 0; return () => `p${id++}`; })(),
      createDeck: buildDeck,
    });
    const one = reduce(initialState, { type: 'ADD_PLAYER', name: 'Solo' });
    expect(reduce(one, { type: 'START_GAME' }).phase).toBe('roster');
    let six = initialState;
    for (let i = 0; i < MAX_PLAYERS; i += 1) {
      six = reduce(six, { type: 'ADD_PLAYER', name: `P${i + 1}` });
    }
    expect(reduce(six, { type: 'START_GAME' }).phase).toBe('handoff');
    expect(reduce(six, { type: 'ADD_PLAYER', name: 'P7' })).toBe(six);
  });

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

  it('does not add a player after the roster phase', () => {
    const started = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(gameReducer(started, { type: 'ADD_PLAYER', name: 'Carol' })).toBe(started);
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

  it('does not remove a player after the roster phase', () => {
    const started = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(gameReducer(started, {
      type: 'REMOVE_PLAYER',
      id: started.players[0].id,
    })).toBe(started);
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

  it('does not rename a player after the roster phase', () => {
    const started = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(gameReducer(started, {
      type: 'RENAME_PLAYER',
      id: started.players[0].id,
      name: 'Alicia',
    })).toBe(started);
  });
});

// ---------------------------------------------------------------------------
describe('START_GAME', () => {
  it('does nothing with no players', () => {
    const s = gameReducer(initialState, { type: 'START_GAME' });
    expect(s.phase).toBe('roster');
  });

  it('moves to handoff with 2–6 players', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(s.phase).toBe('handoff');
    expect(s.activePlayer).toBe(0);
  });

  it('deals a fresh shared 52-card deck', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(s.deck).toHaveLength(52);
    expect(new Set(s.deck.map((c) => c.id)).size).toBe(52);
  });

  it('sets dealCursor to 0', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(s.dealCursor).toBe(0);
  });

  it('clears hands and pyramid', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    expect(s.hands).toEqual({});
    expect(s.pyramid).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe('BEGIN_TURN', () => {
  it('transitions to playing phase', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.phase).toBe('playing');
  });

  it('does NOT reshuffle — shared deck unchanged', () => {
    const withPlayer = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    const deckAfterStart = withPlayer.deck.map((c) => c.id);
    const s = gameReducer(withPlayer, { type: 'BEGIN_TURN' });
    expect(s.deck.map((c) => c.id)).toEqual(deckAfterStart);
  });

  it('revealed starts empty', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.revealed).toHaveLength(0);
  });

  it('stage is 0', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
    );
    expect(s.stage).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Helpers for known-deck tests

function stateWithKnownDeck(deck: Card[], players = ['Alice', 'Bob']): GameState {
  let s = initialState;
  for (const name of players) {
    s = gameReducer(s, { type: 'ADD_PLAYER', name });
  }
  s = gameReducer(s, { type: 'START_GAME' });
  s = { ...s, deck, dealCursor: 0 }; // inject known deck
  s = gameReducer(s, { type: 'BEGIN_TURN' });
  return s;
}

// Known deck: first 4 cards map to all-correct guesses for the first player
const c0: Card = { id: '5H', rank: 5,  suit: 'hearts' };   // stage 0: red
const c1: Card = { id: '9S', rank: 9,  suit: 'spades' };   // stage 1: higher (9>5)
const c2: Card = { id: '7D', rank: 7,  suit: 'diamonds' }; // stage 2: inside [5,9]
const c3: Card = { id: 'KH', rank: 13, suit: 'hearts' };   // stage 3: hearts

const filler: Card[] = Array.from({ length: 48 }, (_, i) => ({
  id: `F${i}S`,
  rank: 2,
  suit: 'spades' as const,
}));

// A 67-card "deck" so we have room for 4 player cards + 15 pyramid cards + buffer
const bigFiller: Card[] = Array.from({ length: 63 }, (_, i) => ({
  id: `F${i}S`,
  rank: 2 as const,
  suit: 'spades' as const,
}));
const knownDeck: Card[] = [c0, c1, c2, c3, ...filler];

function completeCurrentTurn(state: GameState): GameState {
  return dispatch(
    gameReducer(state, { type: 'BEGIN_TURN' }),
    { type: 'GUESS', guess: 'red' },
    { type: 'ADVANCE_STAGE' },
    { type: 'GUESS', guess: 'higher' },
    { type: 'ADVANCE_STAGE' },
    { type: 'GUESS', guess: 'inside' },
    { type: 'ADVANCE_STAGE' },
    { type: 'GUESS', guess: 'hearts' },
    { type: 'ADVANCE_STAGE' },
  );
}

// ---------------------------------------------------------------------------
describe('GUESS — stage mechanics', () => {
  it('GUESS deals card from deck at dealCursor', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'red' });
    expect(s2.revealed).toHaveLength(1);
    expect(s2.revealed[0].id).toBe('5H');
    expect(s2.dealCursor).toBe(1);
  });

  it('GUESS sets stageResult with correct=true for right guess', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'red' }); // 5H is red
    expect(s2.stageResult).not.toBeNull();
    expect(s2.stageResult!.correct).toBe(true);
    expect(s2.stageResult!.drinks).toBe(1); // colour = 1 drink
  });

  it('GUESS sets stageResult with correct=false for wrong guess', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'black' }); // 5H is red
    expect(s2.stageResult!.correct).toBe(false);
    expect(s2.stageResult!.drinks).toBe(1);
  });

  it('wrong guess does NOT bust — stays in playing phase', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'black' }); // wrong
    expect(s2.phase).toBe('playing'); // NOT busted
  });

  it('GUESS is a no-op when stageResult is pending', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'red' }); // sets stageResult
    const s3 = gameReducer(s2, { type: 'GUESS', guess: 'higher' }); // should no-op
    expect(s3.revealed).toHaveLength(1); // unchanged
    expect(s3.dealCursor).toBe(1);      // unchanged
  });

  it('STAGE_DRINKS: every Phase One stage is worth 1 drink', () => {
    // highLow stage
    let s = stateWithKnownDeck(knownDeck);
    s = dispatch(s,
      { type: 'GUESS', guess: 'red' },
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'higher' },
    );
    expect(s.stageResult!.drinks).toBe(1);

    // insideOutside stage
    s = dispatch(s,
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'inside' },
    );
    expect(s.stageResult!.drinks).toBe(1);

    // suit stage
    s = dispatch(s,
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'hearts' },
    );
    expect(s.stageResult!.drinks).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe('ADVANCE_STAGE', () => {
  it('no-op when stageResult is null', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = gameReducer(s, { type: 'ADVANCE_STAGE' });
    expect(s2).toBe(s); // exact same reference = no change
  });

  it('clears stageResult and advances stage', () => {
    const s = stateWithKnownDeck(knownDeck);
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },
      { type: 'ADVANCE_STAGE' },
    );
    expect(s2.stageResult).toBeNull();
    expect(s2.stage).toBe(1);
  });

  it('after stage 3, stores the first hand and transitions after the roster finishes', () => {
    const s = stateWithKnownDeck(knownDeck);
    const playerId = s.players[0].id;
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'red' },     // stage 0
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'higher' },  // stage 1
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'inside' },  // stage 2
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'hearts' },  // stage 3
      { type: 'ADVANCE_STAGE' },
    );
    expect(s2.phase).toBe('handoff');
    expect(s2.hands[playerId]).toHaveLength(4);
    const finished = completeCurrentTurn(s2);
    expect(finished.phase).toBe('pyramid');
    expect(finished.pyramid).toHaveLength(5); // 5 rows
  });

  it('even with wrong guesses, player keeps all 4 cards (no bust)', () => {
    const s = stateWithKnownDeck(knownDeck);
    const playerId = s.players[0].id;
    const s2 = dispatch(s,
      { type: 'GUESS', guess: 'black' },  // wrong (5H is red)
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'lower' },  // wrong (9 > 5)
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'outside' }, // wrong (7 is inside)
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'spades' }, // wrong (KH is hearts)
      { type: 'ADVANCE_STAGE' },
    );
    // Player still has 4 cards despite all wrong
    expect(s2.hands[playerId]).toHaveLength(4);
    expect(completeCurrentTurn(s2).phase).toBe('pyramid');
  });
});

// ---------------------------------------------------------------------------
describe('Multi-player Phase One — shared deck', () => {
  it('uses one 52-card deck for a complete six-player game', () => {
    const reduce = createGameReducer({
      createPlayerId: (() => { let id = 0; return () => `six-player-${id++}`; })(),
      createDeck: buildDeck,
    });
    let s = initialState;
    for (let i = 0; i < MAX_PLAYERS; i += 1) {
      s = reduce(s, { type: 'ADD_PLAYER', name: `P${i + 1}` });
    }
    s = reduce(s, { type: 'START_GAME' });

    for (let player = 0; player < MAX_PLAYERS; player += 1) {
      s = reduce(s, { type: 'BEGIN_TURN' });
      s = [
        { type: 'GUESS', guess: 'red' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'higher' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'inside' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'hearts' },
        { type: 'ADVANCE_STAGE' },
      ].reduce((state, action) => reduce(state, action as GameAction), s);
    }

    for (let card = 0; card < 15; card += 1) {
      s = reduce(s, { type: 'FLIP_PYRAMID' });
      s = reduce(s, { type: 'NEXT_PYRAMID' });
    }
    for (let card = 0; card < 10; card += 1) {
      s = reduce(s, { type: 'FLIP_BUS' });
      s = reduce(s, { type: 'NEXT_BUS' });
    }

    const dealtIds = [
      ...Object.values(s.hands).flatMap((hand) => hand.map((card) => card.id)),
      ...s.pyramid.flatMap((row) => row.map((cell) => cell.card.id)),
      ...s.busCards.map(({ card }) => card.id),
    ];
    expect(s.phase).toBe('gameOver');
    expect(s.dealCursor).toBe(49);
    expect(dealtIds).toHaveLength(49);
    expect(new Set(dealtIds).size).toBe(49);
  });

  it('shared deck is never reshuffled between players', () => {
    // Two players, inject known 67-card deck
    const twoPlayerDeck: Card[] = [...knownDeck.slice(0, 4), ...bigFiller];
    let s = initialState;
    s = dispatch(s,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck: twoPlayerDeck, dealCursor: 0 };

    const deckId = twoPlayerDeck[0].id;

    // Alice's turn
    s = gameReducer(s, { type: 'BEGIN_TURN' });
    expect(s.deck[0].id).toBe(deckId); // same deck

    s = dispatch(s,
      { type: 'GUESS', guess: 'red' },
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'higher' },
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'inside' },
      { type: 'ADVANCE_STAGE' },
      { type: 'GUESS', guess: 'hearts' },
      { type: 'ADVANCE_STAGE' }, // → handoff for Bob
    );

    expect(s.phase).toBe('handoff');
    expect(s.activePlayer).toBe(1);
    expect(s.dealCursor).toBe(4); // 4 cards consumed

    // Bob's turn — same deck, cursor continues
    s = gameReducer(s, { type: 'BEGIN_TURN' });
    const s2 = gameReducer(s, { type: 'GUESS', guess: 'black' }); // Bob's first card
    expect(s2.dealCursor).toBe(5); // cursor advanced from 4
    expect(s2.revealed[0].id).toBe(twoPlayerDeck[4].id); // 5th card of shared deck
  });

  it('each player ends Phase One with exactly 4 cards in hand', () => {
    // Three players; deck needs 12 cards for phase one + 15 for pyramid = 27
    const threeDeck: Card[] = Array.from({ length: 52 }, (_, i) => ({
      id: `C${i}`,
      rank: 7 as const,
      suit: 'hearts' as const,
    }));

    let s = initialState;
    s = dispatch(s,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'ADD_PLAYER', name: 'Carol' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck: threeDeck, dealCursor: 0 };

    for (let p = 0; p < 3; p++) {
      s = gameReducer(s, { type: 'BEGIN_TURN' });
      s = dispatch(s,
        { type: 'GUESS', guess: 'red' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'higher' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'inside' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'hearts' },
        { type: 'ADVANCE_STAGE' },
      );
    }

    // After 3 players, should be in pyramid phase
    expect(s.phase).toBe('pyramid');
    // Each of the 3 players has exactly 4 cards
    for (const player of s.players) {
      expect(s.hands[player.id]).toHaveLength(4);
    }
    // Cursor advanced by 12 (3 players × 4 cards) + 15 pyramid = 27
    expect(s.dealCursor).toBe(27);
  });

  it('no shared card IDs across players in Phase One', () => {
    const realDeck = freshDeck(makeRng(99));
    let s = initialState;
    s = dispatch(s,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck: realDeck, dealCursor: 0 };

    for (let p = 0; p < 2; p++) {
      s = gameReducer(s, { type: 'BEGIN_TURN' });
      s = dispatch(s,
        { type: 'GUESS', guess: 'red' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'higher' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'inside' },
        { type: 'ADVANCE_STAGE' },
        { type: 'GUESS', guess: 'hearts' },
        { type: 'ADVANCE_STAGE' },
      );
    }

    // Collect all card IDs from both hands
    const allHandCardIds = Object.values(s.hands).flatMap((hand) =>
      hand.map((c) => c.id),
    );
    // All should be unique — no card dealt to both players
    expect(new Set(allHandCardIds).size).toBe(allHandCardIds.length);
  });
});

// ---------------------------------------------------------------------------
describe('Pyramid built after last player', () => {
  it('pyramid has 5 rows with sizes [5,4,3,2,1]', () => {
    let s = initialState;
    s = dispatch(s,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck: buildDeck(), dealCursor: 0 };
    for (let player = 0; player < 2; player += 1) s = completeCurrentTurn(s);
    expect(s.phase).toBe('pyramid');
    expect(s.pyramid).toHaveLength(5);
    expect(s.pyramid[0]).toHaveLength(5); // base
    expect(s.pyramid[1]).toHaveLength(4);
    expect(s.pyramid[2]).toHaveLength(3);
    expect(s.pyramid[3]).toHaveLength(2);
    expect(s.pyramid[4]).toHaveLength(1); // apex
  });

  it('pyramid cards are distinct from player hand cards', () => {
    const deck = buildDeck();
    let s = initialState;
    s = dispatch(s,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck, dealCursor: 0 };
    for (let player = 0; player < 2; player += 1) s = completeCurrentTurn(s);
    const handIds = new Set(
      Object.values(s.hands).flatMap((h) => h.map((c) => c.id)),
    );
    const pyramidIds = s.pyramid.flatMap((row) => row.map((cell) => cell.card.id));
    for (const id of pyramidIds) {
      expect(handIds.has(id)).toBe(false);
    }
  });

  it('flipIndex starts at 0', () => {
    let s = initialState;
    s = dispatch(s,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck: buildDeck(), dealCursor: 0 };
    for (let player = 0; player < 2; player += 1) s = completeCurrentTurn(s);
    expect(s.flipIndex).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Helpers for pyramid-phase tests

function buildPyramidState(handRanks: number[][] = [[7, 9, 11, 13]]): GameState {
  // Build a state already in pyramid phase with known hands.
  // handRanks is an array (one per player) of 4 rank values.
  // Pyramid cards are filled with rank=2 (filler).

  const players = handRanks.map((_, i) => ({
    id: `player${i}`,
    name: `Player ${i}`,
  }));

  const hands: Record<string, Card[]> = {};
  players.forEach((p, pi) => {
    hands[p.id] = handRanks[pi].map((rank, ci) => ({
      id: `H${pi}_${ci}`,
      rank: rank as Card['rank'],
      suit: 'spades' as const,
    }));
  });

  // Build pyramid with filler cards (rank 2)
  const pyramidRows = [5, 4, 3, 2, 1].map((size, rowIndex) =>
    Array.from({ length: size }, (_, ci) => ({
      card: { id: `P${rowIndex}_${ci}`, rank: 2 as const, suit: 'clubs' as const },
      row: rowIndex,
      flipped: false,
      laidBy: [],
    })),
  );

  return {
    ...initialState,
    phase: 'pyramid' as const,
    players,
    hands,
    pyramid: pyramidRows,
    flipIndex: 0,
    deck: buildDeck(),
    dealCursor: 0,
    activePlayer: 0,
  };
}

describe('FLIP_PYRAMID', () => {
  it('marks the current flipIndex card as flipped', () => {
    const s = buildPyramidState();
    const s2 = gameReducer(s, { type: 'FLIP_PYRAMID' });
    expect(s2.pyramid[0][0].flipped).toBe(true);
  });

  it('only flips the card at flipIndex, not others', () => {
    const s = buildPyramidState();
    const s2 = gameReducer(s, { type: 'FLIP_PYRAMID' });
    expect(s2.pyramid[0][1].flipped).toBe(false);
    expect(s2.pyramid[1][0].flipped).toBe(false);
  });

  it('flipping second card (after NEXT_PYRAMID)', () => {
    const s = buildPyramidState();
    const s2 = dispatch(s,
      { type: 'FLIP_PYRAMID' },
      { type: 'NEXT_PYRAMID' },
      { type: 'FLIP_PYRAMID' },
    );
    expect(s2.pyramid[0][0].flipped).toBe(true);
    expect(s2.pyramid[0][1].flipped).toBe(true);
  });
});

describe('LAY_DOWN', () => {
  it('removes the card from the player hand and pushes to laidBy', () => {
    const s = buildPyramidState([[2, 9, 11, 13]]); // rank-2 card matches pyramid[0][0]
    const s2 = dispatch(s,
      { type: 'FLIP_PYRAMID' },
    );
    const playerId = s2.players[0].id;
    const cardId = s2.hands[playerId][0].id; // the rank-2 card

    const s3 = gameReducer(s2, {
      type: 'LAY_DOWN',
      playerId,
      cardId,
      targetId: 'someTarget',
    });

    expect(s3.hands[playerId]).toHaveLength(3); // 4 - 1
    expect(s3.pyramid[0][0].laidBy).toHaveLength(1);
    expect(s3.pyramid[0][0].laidBy[0].playerId).toBe(playerId);
    expect(s3.pyramid[0][0].laidBy[0].card.id).toBe(cardId);
    expect(s3.pyramid[0][0].laidBy[0].targetId).toBe('someTarget');
  });

  it('rejects when the card id does not exist in hand', () => {
    const s = buildPyramidState([[2, 9, 11, 13]]);
    const s2 = gameReducer(s, { type: 'FLIP_PYRAMID' });
    const playerId = s2.players[0].id;

    const s3 = gameReducer(s2, {
      type: 'LAY_DOWN',
      playerId,
      cardId: 'nonexistent_id',
      targetId: 'someTarget',
    });
    // State should be unchanged
    expect(s3.hands[playerId]).toHaveLength(4);
    expect(s3.pyramid[0][0].laidBy).toHaveLength(0);
  });

  it('rejects when the card rank does not match the pyramid card rank', () => {
    // Pyramid card is rank 2, but player's card with given id has rank 9
    const s = buildPyramidState([[9, 11, 12, 13]]); // no rank-2 card
    const s2 = gameReducer(s, { type: 'FLIP_PYRAMID' });
    const playerId = s2.players[0].id;
    const cardId = s2.hands[playerId][0].id; // rank 9, not 2

    const s3 = gameReducer(s2, {
      type: 'LAY_DOWN',
      playerId,
      cardId,
      targetId: 'someTarget',
    });
    expect(s3.hands[playerId]).toHaveLength(4); // unchanged
    expect(s3.pyramid[0][0].laidBy).toHaveLength(0);
  });

  it('rejects when pyramid card is not yet flipped', () => {
    const s = buildPyramidState([[2, 9, 11, 13]]);
    // Do NOT flip first
    const playerId = s.players[0].id;
    const cardId = s.hands[playerId][0].id;

    const s2 = gameReducer(s, {
      type: 'LAY_DOWN',
      playerId,
      cardId,
      targetId: 'target',
    });
    expect(s2.hands[playerId]).toHaveLength(4); // unchanged
  });

  it('multiple lays on the same pyramid card accumulate', () => {
    // Two players both holding rank-2 cards
    const s = buildPyramidState([[2, 9, 11, 13], [2, 8, 10, 12]]);
    const s2 = gameReducer(s, { type: 'FLIP_PYRAMID' });

    const p0 = s2.players[0].id;
    const p1 = s2.players[1].id;
    const card0 = s2.hands[p0][0].id;
    const card1 = s2.hands[p1][0].id;

    const s3 = dispatch(s2,
      { type: 'LAY_DOWN', playerId: p0, cardId: card0, targetId: 't0' },
      { type: 'LAY_DOWN', playerId: p1, cardId: card1, targetId: 't1' },
    );
    expect(s3.pyramid[0][0].laidBy).toHaveLength(2);
    expect(s3.hands[p0]).toHaveLength(3);
    expect(s3.hands[p1]).toHaveLength(3);
  });
});

describe('NEXT_PYRAMID', () => {
  it('increments flipIndex', () => {
    const s = buildPyramidState();
    const s2 = gameReducer(s, { type: 'NEXT_PYRAMID' });
    expect(s2.flipIndex).toBe(1);
  });

  it('past all 15 cards sets busRiderId and transitions to bus', () => {
    // Build a state where we're at the last pyramid card (index 14)
    const s = buildPyramidState([[2, 9, 11, 13]]);
    // Advance to flipIndex=14 (the apex)
    let cur = { ...s, flipIndex: 14 };

    // NEXT_PYRAMID from 14 → 15 → triggers bus phase
    const s2 = gameReducer(cur, { type: 'NEXT_PYRAMID' });
    expect(s2.phase).toBe('bus');
    expect(s2.busRiderId).not.toBeNull();
    expect(s2.busCards).toHaveLength(10);
    expect(s2.busIndex).toBe(0);
  });

  it('all hands empty after pyramid → gameOver', () => {
    const s = buildPyramidState();
    // Clear all hands
    const emptyHands: Record<string, Card[]> = {};
    for (const p of s.players) {
      emptyHands[p.id] = [];
    }
    const s2 = { ...s, flipIndex: 14, hands: emptyHands };
    const s3 = gameReducer(s2, { type: 'NEXT_PYRAMID' });
    expect(s3.phase).toBe('gameOver');
  });

  it('deals 10 bus cards', () => {
    // Give enough deck room
    const bigDeck = buildDeck(); // 52 cards
    const s = { ...buildPyramidState([[2, 9, 11, 13]]), deck: bigDeck, dealCursor: 0, flipIndex: 14 };
    const s2 = gameReducer(s, { type: 'NEXT_PYRAMID' });
    expect(s2.busCards).toHaveLength(10);
    expect(s2.busCards.every((bc) => !bc.flipped)).toBe(true);
  });

  it('keeps pyramid state unchanged when the original deck cannot supply 10 bus cards', () => {
    const s = {
      ...buildPyramidState([[2, 9, 11, 13]]),
      deck: buildDeck(),
      dealCursor: 43,
      flipIndex: 14,
    };
    expect(gameReducer(s, { type: 'NEXT_PYRAMID' })).toBe(s);
  });
});

// ---------------------------------------------------------------------------
describe('FLIP_BUS / NEXT_BUS', () => {
  function buildBusState(): GameState {
    const busCards = Array.from({ length: 10 }, (_, i) => ({
      card: { id: `B${i}`, rank: 7 as const, suit: 'spades' as const },
      flipped: false,
    }));
    return {
      ...initialState,
      phase: 'bus' as const,
      busCards,
      busIndex: 0,
      busRiderId: 'player0',
      players: [{ id: 'player0', name: 'Player 0' }],
    };
  }

  it('FLIP_BUS marks busCards[busIndex].flipped = true', () => {
    const s = buildBusState();
    const s2 = gameReducer(s, { type: 'FLIP_BUS' });
    expect(s2.busCards[0].flipped).toBe(true);
    expect(s2.busCards[1].flipped).toBe(false);
  });

  it('NEXT_BUS increments busIndex', () => {
    const s = buildBusState();
    const s2 = gameReducer(s, { type: 'NEXT_BUS' });
    expect(s2.busIndex).toBe(1);
  });

  it('NEXT_BUS at index 9 transitions to gameOver', () => {
    const s = { ...buildBusState(), busIndex: 9 };
    const s2 = gameReducer(s, { type: 'NEXT_BUS' });
    expect(s2.phase).toBe('gameOver');
    expect(s2.busIndex).toBe(10);
  });

  it('reaches gameOver after BUS_CARD_COUNT steps', () => {
    let s = buildBusState();
    for (let i = 0; i < 10; i++) {
      s = gameReducer(s, { type: 'NEXT_BUS' });
    }
    expect(s.phase).toBe('gameOver');
  });
});

// ---------------------------------------------------------------------------
describe('PLAY_AGAIN', () => {
  it('returns the identical state with no players', () => {
    expect(gameReducer(initialState, { type: 'PLAY_AGAIN' })).toBe(initialState);
  });

  it('returns the identical state with one player', () => {
    const one = gameReducer(initialState, { type: 'ADD_PLAYER', name: 'Solo' });
    expect(gameReducer(one, { type: 'PLAY_AGAIN' })).toBe(one);
  });

  it('keeps players roster', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'PLAY_AGAIN' },
    );
    expect(s.players).toHaveLength(2);
    expect(s.players[0].name).toBe('Alice');
    expect(s.players[1].name).toBe('Bob');
  });

  it('sets phase to handoff', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'PLAY_AGAIN' },
    );
    expect(s.phase).toBe('handoff');
  });

  it('deals a fresh 52-card deck', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'PLAY_AGAIN' },
    );
    expect(s.deck).toHaveLength(52);
    expect(new Set(s.deck.map((c) => c.id)).size).toBe(52);
  });

  it('resets dealCursor to 0', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'PLAY_AGAIN' },
    );
    expect(s.dealCursor).toBe(0);
  });

  it('clears hands, pyramid, bus state', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'PLAY_AGAIN' },
    );
    expect(s.hands).toEqual({});
    expect(s.pyramid).toHaveLength(0);
    expect(s.busCards).toHaveLength(0);
    expect(s.busRiderId).toBeNull();
  });

  it('PLAY_AGAIN after START_GAME deals a different deck (reshuffled)', () => {
    let s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    const deck1 = s.deck.map((c) => c.id).join(',');
    s = gameReducer(s, { type: 'PLAY_AGAIN' });
    const deck2 = s.deck.map((c) => c.id).join(',');
    // Extremely unlikely to be the same shuffle
    expect(deck1).not.toBe(deck2);
  });
});

// ---------------------------------------------------------------------------
describe('RESET', () => {
  it('resets phase to roster', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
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

  it('clears deck, hands, pyramid, bus fields', () => {
    const s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
      { type: 'BEGIN_TURN' },
      { type: 'RESET' },
    );
    expect(s.deck).toHaveLength(0);
    expect(s.dealCursor).toBe(0);
    expect(s.revealed).toHaveLength(0);
    expect(s.stage).toBe(0);
    expect(s.stageResult).toBeNull();
    expect(s.hands).toEqual({});
    expect(s.pyramid).toHaveLength(0);
    expect(s.busCards).toHaveLength(0);
    expect(s.busRiderId).toBeNull();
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
    const deck = buildDeck();
    let s = dispatch(
      initialState,
      { type: 'ADD_PLAYER', name: 'Alice' },
      { type: 'ADD_PLAYER', name: 'Bob' },
      { type: 'START_GAME' },
    );
    s = { ...s, deck, dealCursor: 0 };
    s = gameReducer(s, { type: 'BEGIN_TURN' });
    const prevRevealed = s.revealed;
    gameReducer(s, { type: 'GUESS', guess: 'red' });
    expect(prevRevealed).toHaveLength(0); // unchanged
  });

  it('LAY_DOWN does not mutate prior hands', () => {
    const s = buildPyramidState([[2, 9, 11, 13]]);
    const s2 = gameReducer(s, { type: 'FLIP_PYRAMID' });
    const playerId = s2.players[0].id;
    const prevHand = s2.hands[playerId];
    const cardId = prevHand[0].id;
    gameReducer(s2, { type: 'LAY_DOWN', playerId, cardId, targetId: 't' });
    expect(prevHand).toHaveLength(4); // original hand unchanged
  });

  it('FLIP_PYRAMID does not mutate prior pyramid', () => {
    const s = buildPyramidState();
    const prevPyramid = s.pyramid;
    gameReducer(s, { type: 'FLIP_PYRAMID' });
    expect(prevPyramid[0][0].flipped).toBe(false); // original unchanged
  });
});

// Keep unused imports from causing TS errors
void freshDeck;
void makeRng;
