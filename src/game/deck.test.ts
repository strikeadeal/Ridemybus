import { describe, it, expect } from 'vitest';
import { buildDeck, shuffle, freshDeck } from './deck';
import { SUITS, RANKS } from './types';

describe('buildDeck', () => {
  it('produces exactly 52 cards', () => {
    expect(buildDeck()).toHaveLength(52);
  });

  it('all ids are unique', () => {
    const deck = buildDeck();
    const ids = deck.map((c) => c.id);
    expect(new Set(ids).size).toBe(52);
  });

  it('contains every rank × suit combination', () => {
    const deck = buildDeck();
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const found = deck.some((c) => c.rank === rank && c.suit === suit);
        expect(found, `missing ${rank} of ${suit}`).toBe(true);
      }
    }
  });

  it('Ace has rank 14 and id starting with A', () => {
    const deck = buildDeck();
    const aces = deck.filter((c) => c.rank === 14);
    expect(aces).toHaveLength(4);
    expect(aces.every((c) => c.id.startsWith('A'))).toBe(true);
  });

  it('Ten has id containing "10"', () => {
    const deck = buildDeck();
    const tens = deck.filter((c) => c.rank === 10);
    expect(tens).toHaveLength(4);
    expect(tens.every((c) => c.id.startsWith('10'))).toBe(true);
  });

  it('id format: AS, KH, 10D, 2C', () => {
    const deck = buildDeck();
    const byId = Object.fromEntries(deck.map((c) => [c.id, c]));
    expect(byId['AS']).toBeDefined();
    expect(byId['AS'].rank).toBe(14);
    expect(byId['KH']).toBeDefined();
    expect(byId['KH'].rank).toBe(13);
    expect(byId['10D']).toBeDefined();
    expect(byId['10D'].rank).toBe(10);
    expect(byId['2C']).toBeDefined();
    expect(byId['2C'].rank).toBe(2);
  });

  it('Jack=11, Queen=12, King=13', () => {
    const deck = buildDeck();
    const byId = Object.fromEntries(deck.map((c) => [c.id, c]));
    expect(byId['JS'].rank).toBe(11);
    expect(byId['QH'].rank).toBe(12);
    expect(byId['KD'].rank).toBe(13);
  });
});

describe('shuffle', () => {
  it('returns the same length array', () => {
    const arr = [1, 2, 3, 4, 5];
    expect(shuffle([...arr])).toHaveLength(5);
  });

  it('is a permutation (same elements)', () => {
    const deck = buildDeck();
    const shuffled = shuffle([...deck]);
    expect(shuffled).toHaveLength(52);
    const originalIds = new Set(deck.map((c) => c.id));
    for (const card of shuffled) {
      expect(originalIds.has(card.id)).toBe(true);
    }
  });

  it('is deterministic with a seeded RNG', () => {
    // Simple LCG seeded RNG for determinism
    function makeRng(seed: number) {
      let s = seed;
      return () => {
        s = (s * 1664525 + 1013904223) & 0xffffffff;
        return (s >>> 0) / 0x100000000;
      };
    }
    const deck1 = buildDeck();
    const deck2 = buildDeck();
    const r1 = shuffle(deck1, makeRng(42));
    const r2 = shuffle(deck2, makeRng(42));
    expect(r1.map((c) => c.id)).toEqual(r2.map((c) => c.id));
  });

  it('produces a different order from the input (probabilistic)', () => {
    const deck = buildDeck();
    const original = deck.map((c) => c.id).join(',');
    const shuffled = shuffle([...deck]);
    const shuffledOrder = shuffled.map((c) => c.id).join(',');
    // With 52 cards the probability of matching original order is astronomically small
    expect(shuffledOrder).not.toBe(original);
  });
});

describe('freshDeck', () => {
  it('returns 52 unique cards', () => {
    const deck = freshDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => c.id)).size).toBe(52);
  });

  it('accepts an optional RNG', () => {
    let counter = 0;
    const rng = () => {
      counter++;
      return 0; // always pick index 0 → reverse order
    };
    const deck = freshDeck(rng);
    expect(deck).toHaveLength(52);
    expect(counter).toBeGreaterThan(0);
  });
});
