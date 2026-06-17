import { Card, Rank, Suit, RANKS, SUITS } from './types';

/** Map rank number to the string token used in a card id. */
function rankToken(rank: Rank): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank); // 2..10; produces "10" for ten
}

/** Map suit to the single uppercase letter used in a card id. */
function suitLetter(suit: Suit): string {
  switch (suit) {
    case 'spades':   return 'S';
    case 'hearts':   return 'H';
    case 'diamonds': return 'D';
    case 'clubs':    return 'C';
  }
}

/** Build an ordered 52-card deck (unshuffled). */
export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: rankToken(rank) + suitLetter(suit),
        rank,
        suit,
      });
    }
  }
  return deck;
}

/**
 * Fisher–Yates in-place shuffle.
 * @param arr  The array to shuffle (will be mutated).
 * @param rng  Optional RNG for deterministic tests; defaults to Math.random.
 * @returns    The same array, shuffled.
 */
export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** Convenience: build + shuffle a fresh 52-card deck. */
export function freshDeck(rng?: () => number): Card[] {
  return shuffle(buildDeck(), rng);
}
