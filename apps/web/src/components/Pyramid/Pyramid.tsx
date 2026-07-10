/**
 * Pyramid — renders the 5-row pyramid apex-UP.
 * pyramid[4] (apex, 1 card, 5 drinks) is at the top.
 * pyramid[0] (base, 5 cards, 1 drink) is at the bottom.
 *
 * The flat flipIndex maps to pyramid rows bottom→top, left→right.
 */

import { Card } from '../Card/Card';
import type { PyramidGameView } from '@ridemybus/protocol';
import { rowDrinks } from '@ridemybus/game-core';
import styles from './Pyramid.module.css';

export interface PyramidProps {
  pyramid: PyramidGameView['pyramid'];
  /** 0-based flat cursor over all pyramid cards (base→apex, left→right). */
  flipIndex: number;
}

/** Convert a flat index to { rowIndex, colIndex } */
function flatToRowCol(pyramid: PyramidGameView['pyramid'], flat: number): { rowIndex: number; colIndex: number } {
  let remaining = flat;
  for (let ri = 0; ri < pyramid.length; ri++) {
    if (remaining < pyramid[ri].length) {
      return { rowIndex: ri, colIndex: remaining };
    }
    remaining -= pyramid[ri].length;
  }
  return { rowIndex: -1, colIndex: -1 };
}

export function Pyramid({ pyramid, flipIndex }: PyramidProps) {
  const { rowIndex: currentRow, colIndex: currentCol } = flatToRowCol(pyramid, flipIndex);

  // Render rows in reverse order: pyramid[4] first (apex at top), pyramid[0] last (base at bottom)
  const rows = [...pyramid].reverse();

  return (
    <div className={styles.pyramid} role="group" aria-label="Pyramid">
      {rows.map((row, reversedIdx) => {
        // The actual row index in the data array
        const rowIdx = pyramid.length - 1 - reversedIdx;
        const drinks = rowDrinks(rowIdx);
        const drinkWord = drinks === 1 ? 'drink' : 'drinks';

        return (
          <div key={rowIdx} className={styles.pyramidRow}>
            <div className={styles.rowLabel} aria-hidden="true">
              {drinks} {drinkWord}
            </div>
            <div className={styles.rowCards}>
              {row.map((pyramidCard, colIdx) => {
                const isCurrentCard = rowIdx === currentRow && colIdx === currentCol;
                const cardState = isCurrentCard ? 'highlight' : 'default';
                const hasBadge = pyramidCard.laidBy.length > 0;

                return (
                  <div key={colIdx} className={styles.cardSlot}>
                    <Card
                      card={pyramidCard.card ?? undefined}
                      faceUp={pyramidCard.flipped}
                      state={cardState}
                      className={styles.pyramidCard}
                    />
                    {hasBadge && (
                      <div className={styles.laidBadge} aria-label={`${pyramidCard.laidBy.length} laid`}>
                        {pyramidCard.laidBy.length}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
