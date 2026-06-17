/**
 * CardTable — the felt layout of cards for a single player turn.
 *
 * Renders a horizontal row of up to 4 cards:
 *   - `revealed`   already-flipped cards, shown face-up in deal order
 *   - The "pending" slot: a face-down card for the stage being guessed at
 *     (shown when `stage < 4`, i.e. the turn is still in progress)
 *   - A quiet deck stub on the right to suggest "the bus" is still loaded
 *
 * Props:
 * -------
 *   revealed      Card[]         Cards already revealed this turn (0–4 items).
 *   stage         number         The current stage index (0–3). Drives which
 *                                slot shows a face-down card.
 *   pendingFlip?  boolean        When true, the pending slot animates as if
 *                                it was just dealt (deal-in translate).
 *   lastCorrect?  boolean|null   When a verdict is available, the last card
 *                                gains a dimmed (false) or highlight (true) state.
 *   className?    string         Extra class on the table wrapper.
 *   style?        React.CSSProperties
 */

import React from 'react';
import type { Card as CardType } from '../../game/types';
import { Card } from '../Card/Card';
import styles from './CardTable.module.css';

export interface CardTableProps {
  /** Cards already revealed this turn, in deal order. Max 4. */
  revealed: CardType[];
  /** Current stage index, 0–3. */
  stage: number;
  /** If true, the pending (face-down) card animates as a fresh deal. */
  pendingFlip?: boolean;
  /**
   * Verdict state for the most-recently-revealed card.
   * null / undefined = no verdict shown yet.
   * true  = correct guess → highlight the last revealed card.
   * false = wrong guess   → dim the last revealed card.
   */
  lastCorrect?: boolean | null;
  /** Extra wrapper class. */
  className?: string;
  style?: React.CSSProperties;
}

export function CardTable({
  revealed,
  stage,
  pendingFlip = false,
  lastCorrect = null,
  className,
  style,
}: CardTableProps) {
  // The turn is "complete" when all 4 cards have been revealed (stage === 4)
  // or revealed.length === 4.
  const turnComplete = stage >= 4 || revealed.length >= 4;

  // Build the slot array: 4 slots total.
  // slot 0 = stage 0 (colour), …, slot 3 = stage 3 (suit).
  const slots = Array.from({ length: 4 }, (_, i) => {
    const card = revealed[i] ?? null;
    const isLastRevealed = i === revealed.length - 1 && card !== null;
    const isActive = i === stage && !turnComplete;

    let cardState: 'default' | 'dimmed' | 'highlight' = 'default';
    if (isLastRevealed && lastCorrect === true)  cardState = 'highlight';
    if (isLastRevealed && lastCorrect === false) cardState = 'dimmed';

    return { card, isActive, cardState };
  });

  const wrapperClass = [styles.wrapper, className].filter(Boolean).join(' ');

  return (
    <div className={wrapperClass} style={style} role="group" aria-label="Card table">
      <div className={styles.row}>
        {slots.map(({ card, isActive, cardState }, i) => {
          // A slot is visible (rendered) if a card has been or will be dealt here.
          // Slots past the current active one are empty.
          const isVisible = card !== null || isActive;
          if (!isVisible) return null;

          const isFaceUp = card !== null && !isActive;
          // The active (pending) slot gets a deal-in animation if pendingFlip is set.
          const isDealIn = isActive && pendingFlip;

          return (
            <div
              key={i}
              className={[
                styles.slot,
                isDealIn ? styles.dealIn : '',
                isActive  ? styles.slotActive : '',
              ].filter(Boolean).join(' ')}
            >
              <Card
                card={card ?? undefined}
                faceUp={isFaceUp}
                state={cardState}
              />
              {/* Stage indicator dot below each slot */}
              <div
                className={[
                  styles.stageDot,
                  i < revealed.length ? styles.dotRevealed : '',
                  isActive ? styles.dotActive : '',
                ].filter(Boolean).join(' ')}
                aria-hidden="true"
              />
            </div>
          );
        })}

        {/* Deck stub — sits just off the active slot to suggest remaining cards */}
        {!turnComplete && (
          <div className={styles.deckStub} aria-hidden="true">
            <div className={styles.deckLayer3} />
            <div className={styles.deckLayer2} />
            <div className={styles.deckLayer1} />
          </div>
        )}
      </div>
    </div>
  );
}

export default CardTable;
