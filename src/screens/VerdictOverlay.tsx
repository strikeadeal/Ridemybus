import type { GameState, GameAction, Card, Guess, Suit } from '../game/types';
import styles from './VerdictOverlay.module.css';

export interface VerdictOverlayProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
}

/* ---- Formatting helpers -------------------------------------------------- */

const RANK_NAME: Record<number, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8',
  9: '9', 10: '10', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace',
};

const SUIT_NAME: Record<Suit, string> = {
  spades: 'Spades', hearts: 'Hearts', diamonds: 'Diamonds', clubs: 'Clubs',
};

function formatCard(card: Card): string {
  return `the ${RANK_NAME[card.rank]} of ${SUIT_NAME[card.suit]}`;
}

function formatGuess(guess: Guess): string {
  switch (guess) {
    case 'red':     return 'Red';
    case 'black':   return 'Black';
    case 'higher':  return 'Higher';
    case 'lower':   return 'Lower';
    case 'inside':  return 'Inside';
    case 'outside': return 'Outside';
    case 'spades':  return 'Spades';
    case 'hearts':  return 'Hearts';
    case 'diamonds': return 'Diamonds';
    case 'clubs':   return 'Clubs';
  }
}

function buildRecap(state: GameState): string {
  const player = state.players[state.activePlayer];
  const name = player ? player.name : 'They';
  const guess = state.lastGuess;
  const card = state.lastCard;

  if (!guess || !card) {
    return state.phase === 'cleared'
      ? `${name} cleared all four stages.`
      : `${name} missed this one.`;
  }

  // Tie detection: for highLow, check if the new card matches the previous card's rank
  const prev = state.revealed.length >= 2 ? state.revealed[state.revealed.length - 2] : null;

  if ((guess === 'higher' || guess === 'lower') && prev && prev.rank === card.rank) {
    return `Same rank. That's a drink.`;
  }

  // Inside/Outside — landing on either boundary is a drink
  if ((guess === 'inside' || guess === 'outside') && state.revealed.length >= 3) {
    const first = state.revealed[0];
    const second = state.revealed[1];
    if (first && second && (card.rank === first.rank || card.rank === second.rank)) {
      return `${name} guessed ${formatGuess(guess)} — it landed on the line. That's a drink.`;
    }
  }

  if (state.phase === 'cleared') {
    return `${name} guessed ${formatGuess(guess)} — it was ${formatCard(card)}. Clean sweep.`;
  }

  return `${name} guessed ${formatGuess(guess)} — it was ${formatCard(card)}.`;
}

/* ---- Component ----------------------------------------------------------- */

export function VerdictOverlay({ state, dispatch }: VerdictOverlayProps) {
  const isBusted = state.phase === 'busted';
  const recap = buildRecap(state);
  const overlayClass = `${styles.overlay} ${isBusted ? styles.busted : styles.cleared}`;

  return (
    <div className={overlayClass} role="alertdialog" aria-live="assertive">
      <p className={styles.verdictWord} aria-label={isBusted ? 'Drink' : 'You rode the bus'}>
        {isBusted ? 'Drink' : 'You rode the bus.'}
      </p>

      <p className={styles.recap}>{recap}</p>

      <div className={styles.spacer} aria-hidden="true" />

      <button
        type="button"
        className={styles.passBtn}
        onClick={() => dispatch({ type: 'NEXT_PLAYER' })}
      >
        Pass the phone
      </button>
    </div>
  );
}
