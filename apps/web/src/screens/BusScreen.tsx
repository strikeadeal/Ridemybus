/**
 * BusScreen — Phase Three: Riding the Bus.
 * The bus rider flips 10 cards one at a time.
 * Face cards and aces cost drinks; number cards are safe.
 */

import { busCardDrinks } from '@ridemybus/game-core';
import type { BusGameView } from '@ridemybus/protocol';
import type { GameUiProps } from '../game-ui/types';
import { Card } from '../components/Card/Card';
import styles from './BusScreen.module.css';

export type BusScreenProps = GameUiProps & { view: BusGameView };

export function BusScreen({ view, actions, disabledActions = [], onOpenRules, utilityAction }: BusScreenProps) {
  const riderName = view.rider.name;

  const currentBusCard = view.busCards[view.busIndex] ?? null;
  const isFlipped = currentBusCard?.flipped ?? false;
  const drinks = currentBusCard?.card ? busCardDrinks(currentBusCard.card) : 0;
  const isSafe = isFlipped && drinks === 0;
  const cardNum = view.busIndex + 1;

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
        {view.busCards.map((busCard, idx) => {
          const isPast = idx < view.busIndex;
          const isCurrent = idx === view.busIndex;
          const cardState = isCurrent
            ? 'highlight'
            : isPast
            ? 'default'
            : 'default';

          return (
            <div key={idx} className={styles.busCardSlot}>
              <Card
                card={busCard.card ?? undefined}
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
        Card {cardNum} of {view.busCards.length}
      </p>

      {/* Action zone */}
      <div className={styles.actionArea}>
        {!isFlipped ? (
          actions.flipBus ? <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => actions.flipBus?.(view.busIndex)}
            disabled={disabledActions.includes('flip_bus')}
          >
            Flip card {cardNum} of 10
          </button> : <p>Waiting for the host to flip the next card.</p>
        ) : (
          <>
            {isSafe ? (
              <p className={styles.safeMsg}>Safe — keep going.</p>
            ) : (
              <p className={styles.drinkMsg}>
                {riderName} drinks {drinks} {drinks === 1 ? 'drink' : 'drinks'}.
              </p>
            )}
            {actions.nextBus && <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => actions.nextBus?.(view.busIndex)}
              disabled={disabledActions.includes('next_bus')}
            >
              Next card
            </button>}
          </>
        )}
      </div>

      {/* Utility bar */}
      <div className={styles.utilBar}>
        <button type="button" className={styles.utilBtn} onClick={onOpenRules}>
          House rules
        </button>
        {utilityAction && <button type="button" className={`${styles.utilBtn} ${styles.quitBtn}`} disabled={utilityAction.disabled} onClick={utilityAction.onActivate}>
          {utilityAction.label}
        </button>}
      </div>
    </div>
  );
}
