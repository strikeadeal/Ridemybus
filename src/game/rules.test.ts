import { describe, it, expect } from 'vitest';
import { resolveGuess, cardColour } from './rules';
import { Card } from './types';

// Helpers to build test cards quickly
function card(rank: Card['rank'], suit: Card['suit']): Card {
  return { id: `${rank}${suit[0].toUpperCase()}`, rank, suit };
}

const redCard  = card(7, 'hearts');
const blackCard = card(7, 'spades');

describe('cardColour', () => {
  it('hearts → red',    () => expect(cardColour(card(5, 'hearts'))).toBe('red'));
  it('diamonds → red',  () => expect(cardColour(card(5, 'diamonds'))).toBe('red'));
  it('spades → black',  () => expect(cardColour(card(5, 'spades'))).toBe('black'));
  it('clubs → black',   () => expect(cardColour(card(5, 'clubs'))).toBe('black'));
});

describe('stage 0 — colour', () => {
  it('correct red guess', () =>
    expect(resolveGuess(0, [redCard], 'red')).toBe(true));
  it('wrong red guess (black card)', () =>
    expect(resolveGuess(0, [blackCard], 'red')).toBe(false));
  it('correct black guess', () =>
    expect(resolveGuess(0, [blackCard], 'black')).toBe(true));
  it('wrong black guess (red card)', () =>
    expect(resolveGuess(0, [redCard], 'black')).toBe(false));
});

describe('stage 1 — highLow', () => {
  const c5 = card(5, 'spades');
  const c9 = card(9, 'hearts');

  it('higher correct when rank2 > rank1', () =>
    expect(resolveGuess(1, [c5, c9], 'higher')).toBe(true));
  it('higher wrong when rank2 < rank1', () =>
    expect(resolveGuess(1, [c9, c5], 'higher')).toBe(false));
  it('lower correct when rank2 < rank1', () =>
    expect(resolveGuess(1, [c9, c5], 'lower')).toBe(true));
  it('lower wrong when rank2 > rank1', () =>
    expect(resolveGuess(1, [c5, c9], 'lower')).toBe(false));
  it('equal rank is a loss regardless of higher guess', () =>
    expect(resolveGuess(1, [c5, c5], 'higher')).toBe(false));
  it('equal rank is a loss regardless of lower guess', () =>
    expect(resolveGuess(1, [c5, c5], 'lower')).toBe(false));

  // Edge: Ace is highest (14)
  const cAce = card(14, 'spades');
  const cTwo = card(2, 'clubs');
  it('Ace(14) beats Two(2) — higher correct', () =>
    expect(resolveGuess(1, [cTwo, cAce], 'higher')).toBe(true));
  it('Two(2) vs Ace(14) — lower correct', () =>
    expect(resolveGuess(1, [cAce, cTwo], 'lower')).toBe(true));
});

describe('stage 2 — insideOutside', () => {
  // bounds: card[0]=3, card[1]=9 → lo=3, hi=9
  const cLo = card(3, 'clubs');
  const cHi = card(9, 'diamonds');

  it('inside correct for strictly between', () =>
    expect(resolveGuess(2, [cLo, cHi, card(6, 'hearts')], 'inside')).toBe(true));
  it('inside wrong for outside range', () =>
    expect(resolveGuess(2, [cLo, cHi, card(2, 'hearts')], 'inside')).toBe(false));
  it('outside correct for strictly outside', () =>
    expect(resolveGuess(2, [cLo, cHi, card(2, 'hearts')], 'outside')).toBe(true));
  it('outside correct for rank > hi', () =>
    expect(resolveGuess(2, [cLo, cHi, card(11, 'spades')], 'outside')).toBe(true));
  it('outside wrong for inside range', () =>
    expect(resolveGuess(2, [cLo, cHi, card(5, 'spades')], 'outside')).toBe(false));

  // Boundary tie-losses (exactly on lo or hi)
  it('landing on lo bound = loss for inside guess', () =>
    expect(resolveGuess(2, [cLo, cHi, card(3, 'hearts')], 'inside')).toBe(false));
  it('landing on hi bound = loss for inside guess', () =>
    expect(resolveGuess(2, [cLo, cHi, card(9, 'clubs')], 'inside')).toBe(false));
  it('landing on lo bound = loss for outside guess', () =>
    expect(resolveGuess(2, [cLo, cHi, card(3, 'spades')], 'outside')).toBe(false));
  it('landing on hi bound = loss for outside guess', () =>
    expect(resolveGuess(2, [cLo, cHi, card(9, 'spades')], 'outside')).toBe(false));

  // Works when card[0] > card[1] (bounds are computed correctly)
  it('bounds computed correctly when c0 > c1', () =>
    expect(resolveGuess(2, [cHi, cLo, card(6, 'clubs')], 'inside')).toBe(true));

  // When lo === hi (same ranks), any card landing on bound = loss
  it('when lo===hi any card ON bound is a loss', () =>
    expect(resolveGuess(2, [card(5, 'spades'), card(5, 'clubs'), card(5, 'hearts')], 'inside')).toBe(false));
  it('when lo===hi card strictly inside impossible, outside wins', () =>
    expect(resolveGuess(2, [card(5, 'spades'), card(5, 'clubs'), card(7, 'hearts')], 'outside')).toBe(true));
});

describe('stage 3 — suit', () => {
  const cSpade   = card(7, 'spades');
  const cHeart   = card(7, 'hearts');
  const cDiamond = card(7, 'diamonds');
  const cClub    = card(7, 'clubs');

  // Need 4 cards in revealed; only card[3] matters for suit
  const pad = [card(2, 'spades'), card(5, 'hearts'), card(8, 'clubs')];

  it('correct spades guess', () =>
    expect(resolveGuess(3, [...pad, cSpade], 'spades')).toBe(true));
  it('correct hearts guess', () =>
    expect(resolveGuess(3, [...pad, cHeart], 'hearts')).toBe(true));
  it('correct diamonds guess', () =>
    expect(resolveGuess(3, [...pad, cDiamond], 'diamonds')).toBe(true));
  it('correct clubs guess', () =>
    expect(resolveGuess(3, [...pad, cClub], 'clubs')).toBe(true));
  it('wrong suit guess', () =>
    expect(resolveGuess(3, [...pad, cSpade], 'hearts')).toBe(false));
});
