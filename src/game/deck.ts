import { Card, Rank, Suit, RANKS, SUITS, PYRAMID_ROW_SIZES, PyramidRow, PyramidCard } from './types';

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

/**
 * Build a 5-row pyramid from a deck starting at cursor.
 *
 * rows[0] = base (PYRAMID_ROW_SIZES[0] = 5 cards, row=0, worth 1 drink)
 * rows[4] = apex (PYRAMID_ROW_SIZES[4] = 1 card,  row=4, worth 5 drinks)
 *
 * Consumes exactly 15 cards from deck[cursor..cursor+14].
 *
 * @param deck   The shared round deck.
 * @param cursor Index of the first card to consume.
 * @returns      The built rows and the new cursor position.
 */
export function buildPyramid(
  deck: Card[],
  cursor: number,
): { rows: PyramidRow[]; cursor: number } {
  const rows: PyramidRow[] = [];
  let cur = cursor;

  for (let rowIndex = 0; rowIndex < PYRAMID_ROW_SIZES.length; rowIndex++) {
    const size = PYRAMID_ROW_SIZES[rowIndex];
    const row: PyramidRow = [];
    for (let i = 0; i < size; i++) {
      const pyramidCard: PyramidCard = {
        card: deck[cur],
        row: rowIndex,
        flipped: false,
        laidBy: [],
      };
      row.push(pyramidCard);
      cur++;
    }
    rows.push(row);
  }

  return { rows, cursor: cur };
}
