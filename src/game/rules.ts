import { Card, Colour, Guess, STAGE_ORDER } from './types';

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
