import { describe, expect, it } from 'vitest';
import { buildDeck, type GameState } from '@ridemybus/game-core';
import { projectLocalGame } from './localProjection';

const deck = buildDeck();
const players = [
  { id: 'alice', name: 'Alice' },
  { id: 'bob', name: 'Bob' },
];

const base: GameState = {
  phase: 'playing',
  players,
  activePlayer: 0,
  deck,
  dealCursor: 2,
  revealed: deck.slice(0, 2),
  stage: 2,
  stageResult: null,
  hands: { alice: deck.slice(0, 4), bob: deck.slice(4, 8) },
  pyramid: [],
  flipIndex: 0,
  busRiderId: null,
  busCards: [],
  busIndex: 0,
};

describe('projectLocalGame', () => {
  it('projects the local playing phase into four card slots', () => {
    const view = projectLocalGame(base);
    expect(view.phase).toBe('playing');
    if (view.phase !== 'playing') throw new Error('expected playing');
    expect(view.cards).toHaveLength(4);
    expect(view.cards.filter(Boolean)).toHaveLength(base.revealed.length);
    expect(JSON.stringify(view)).not.toContain('dealCursor');
  });

  it('projects pyramid hands and bus results without the deck', () => {
    const pyramidState: GameState = {
      ...base,
      phase: 'pyramid',
      pyramid: [5, 4, 3, 2, 1].map((size, row) =>
        deck.slice(8 + row, 8 + row + size).map(card => ({
          card,
          row,
          flipped: true,
          laidBy: [],
        })),
      ),
    };
    const busState: GameState = {
      ...base,
      phase: 'bus',
      busRiderId: 'alice',
      busCards: deck.slice(20, 30).map((card, index) => ({ card, flipped: index < 2 })),
      busIndex: 2,
    };

    expect(projectLocalGame(pyramidState).phase).toBe('pyramid');
    expect(JSON.stringify(projectLocalGame(busState))).not.toContain('"deck"');
  });

  it('keeps an unflipped pyramid card identifier out of the safe view', () => {
    const hiddenCard = deck[8];
    const pyramidState: GameState = {
      ...base,
      phase: 'pyramid',
      pyramid: [5, 4, 3, 2, 1].map((size, row) =>
        deck.slice(8 + row, 8 + row + size).map(card => ({
          card, row, flipped: false, laidBy: [],
        })),
      ),
    };
    const serialized = JSON.stringify(projectLocalGame(pyramidState));
    expect(serialized).not.toContain(hiddenCard.id);
  });
});
