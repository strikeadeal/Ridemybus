/**
 * BusScreen — Phase Three: Riding the Bus.
 * The bus rider flips 10 cards one at a time.
 * Face cards and aces cost drinks; number cards are safe.
 */

import type { GameState, GameAction } from '@ridemybus/game-core';
import { busCardDrinks } from '@ridemybus/game-core';
import { Card } from '../components/Card/Card';
import styles from './BusScreen.module.css';

export interface BusScreenProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
  onOpenRules: () => void;
  onQuit: () => void;
}

export function BusScreen({ state, dispatch, onOpenRules, onQuit }: BusScreenProps) {
  const riderPlayer = state.players.find(p => p.id === state.busRiderId);
  const riderName = riderPlayer ? riderPlayer.name : 'The bus rider';

  const currentBusCard = state.busCards[state.busIndex] ?? null;
  const isFlipped = currentBusCard?.flipped ?? false;
  const drinks = currentBusCard ? busCardDrinks(currentBusCard.card) : 0;
  const isSafe = isFlipped && drinks === 0;
  const cardNum = state.busIndex + 1;

  return (
    <div className={styles.root}>
      {/* Phase eyebrow */}
      <div className={styles.eyebrow}>
        <p className={styles.eyebrowText}>Phase Three — Riding the Bus</p>
      </div>

      {/* Rider headline */}
      <div className={styles.riderSection}>
        <h2 className={styles.riderName}>{riderName} rides the bus.</h2>
      </div>

      {/* Bus cards row */}
      <div className={styles.busCardsArea} role="group" aria-label="Bus cards">
        {state.busCards.map((busCard, idx) => {
          const isPast = idx < state.busIndex;
          const isCurrent = idx === state.busIndex;
          const cardState = isCurrent
            ? 'highlight'
            : isPast
            ? 'default'
            : 'default';

          return (
            <div key={idx} className={styles.busCardSlot}>
              <Card
                card={busCard.card}
                faceUp={busCard.flipped}
                state={cardState}
                className={styles.busCard}
              />
            </div>
          );
        })}
      </div>

      {/* Progress */}
      <p className={styles.progress}>
        Card {cardNum} of {state.busCards.length}
      </p>

      {/* Action zone */}
      <div className={styles.actionArea}>
        {!isFlipped ? (
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => dispatch({ type: 'FLIP_BUS' })}
          >
            Flip card {cardNum} of 10
          </button>
        ) : (
          <>
            {isSafe ? (
              <p className={styles.safeMsg}>Safe — keep going.</p>
            ) : (
              <p className={styles.drinkMsg}>
                {riderName} drinks {drinks} {drinks === 1 ? 'drink' : 'drinks'}.
              </p>
            )}
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => dispatch({ type: 'NEXT_BUS' })}
            >
              Next card
            </button>
          </>
        )}
      </div>

      {/* Utility bar */}
      <div className={styles.utilBar}>
        <button type="button" className={styles.utilBtn} onClick={onOpenRules}>
          House rules
        </button>
        <button type="button" className={`${styles.utilBtn} ${styles.quitBtn}`} onClick={onQuit}>
          End game
        </button>
      </div>
    </div>
  );
}
