import { Card, Colour, Guess, Hands, Player, Rank, STAGE_ORDER } from './types';

/** Return the colour of a card's suit. */
export function cardColour(card: Card): Colour {
  return card.suit === 'hearts' || card.suit === 'diamonds' ? 'red' : 'black';
}

/**
 * Resolve a guess for a given stage.
 *
 * @param stage     0-based index into STAGE_ORDER (0..3).
 * @param revealed  All cards revealed so far including the newly-flipped one.
 *                  At the moment resolveGuess is called, `revealed` already
 *                  contains the card for this stage at index `stage`.
 * @param guess     The player's guess.
 * @returns         true  = correct (survived)
 *                  false = wrong or tie-loss (DRINK)
 */
export function resolveGuess(
  stage: number,
  revealed: Card[],
  guess: Guess,
): boolean {
  const stageId = STAGE_ORDER[stage];

  switch (stageId) {
    case 'colour': {
      // Stage 0: card[0] colour
      const card = revealed[0];
      return cardColour(card) === (guess as Colour);
    }

    case 'highLow': {
      // Stage 1: card[1] vs card[0] rank — equal rank is always a loss
      const prev = revealed[0].rank;
      const curr = revealed[1].rank;
      if (curr === prev) return false; // tie = loss
      if (guess === 'higher') return curr > prev;
      if (guess === 'lower')  return curr < prev;
      return false;
    }

    case 'insideOutside': {
      // Stage 2: card[2] strictly between (or outside) bounds of card[0] and card[1]
      const lo = Math.min(revealed[0].rank, revealed[1].rank);
      const hi = Math.max(revealed[0].rank, revealed[1].rank);
      const curr = revealed[2].rank;
      // Landing exactly on a bound is always a loss
      if (curr === lo || curr === hi) return false;
      if (guess === 'inside')  return curr > lo && curr < hi;
      if (guess === 'outside') return curr < lo || curr > hi;
      return false;
    }

    case 'suit': {
      // Stage 3: exact suit match
      return revealed[3].suit === guess;
    }
  }
}

/**
 * Drinks that flipping a pyramid row is worth.
 * Row 0 = base (1 drink) .. row 4 = apex (5 drinks).
 */
export function rowDrinks(row: number): number {
  return row + 1;
}

/**
 * Return the player ids who hold at least one card of the given rank.
 * Used for open-table highlighting when a pyramid card is flipped.
 */
export function matchingHolders(hands: Hands, rank: Rank): string[] {
  return Object.entries(hands)
    .filter(([, cards]) => cards.some((c) => c.rank === rank))
    .map(([id]) => id);
}

/**
 * Determine who rides the bus (the loser of Phase Two).
 *
 * Rules (in order of priority):
 * 1. Most cards remaining in hand loses.
 * 2. Tie → highest total rank across the hand rides.
 * 3. Still tied → earliest in seat order (position in `players` array) rides.
 *
 * Returns null if every hand is empty (or no players).
 */
export function determineBusRider(
  players: Player[],
  hands: Hands,
): string | null {
  // Only consider players who still have cards
  const candidates = players.filter(
    (p) => (hands[p.id] ?? []).length > 0,
  );

  if (candidates.length === 0) return null;

  // Sort candidates: most cards first, then highest rank sum, then seat order
  const rankSum = (cards: Card[]) => cards.reduce((sum, c) => sum + c.rank, 0);
  const sorted = [...candidates].sort((a, b) => {
    const aCards = hands[a.id] ?? [];
    const bCards = hands[b.id] ?? [];

    // 1. Most cards
    if (bCards.length !== aCards.length) return bCards.length - aCards.length;

    // 2. Highest total rank
    if (rankSum(bCards) !== rankSum(aCards)) return rankSum(bCards) - rankSum(aCards);

    // 3. Seat order (earlier seat loses = rides)
    return players.indexOf(a) - players.indexOf(b);
  });

  return sorted[0].id;
}
