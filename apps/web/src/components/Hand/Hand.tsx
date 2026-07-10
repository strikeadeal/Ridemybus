/**
 * Hand — renders one player's open hand of cards.
 * When matchRank is set, cards matching that rank are tappable lay-down targets.
 */

import type { Card, Rank } from '@ridemybus/game-core';
import { Card as CardComponent } from '../Card/Card';
import styles from './Hand.module.css';

const rankName: Record<number, string> = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const suitName = (suit: Card['suit']) => suit[0].toUpperCase() + suit.slice(1);

export interface HandProps {
  playerId: string;
  playerName: string;
  cards: Card[];
  /** If set, cards of this rank are highlighted and tappable. */
  matchRank?: Rank | null;
  /** Called when a matching card is tapped. */
  onCardTap?: (playerId: string, cardId: string) => void;
}

export function Hand({ playerId, playerName, cards, matchRank, onCardTap }: HandProps) {
  return (
    <div className={styles.hand}>
      <div className={styles.header}>
        <span className={styles.playerName}>{playerName}</span>
        <span className={styles.cardCount}>
          {cards.length} {cards.length === 1 ? 'card' : 'cards'}
        </span>
      </div>
      {cards.length === 0 ? (
        <p className={styles.emptyHand}>No cards</p>
      ) : (
        <div className={styles.cards}>
          {cards.map(card => {
            const isMatch = matchRank != null && card.rank === matchRank;
            const isTappable = isMatch && onCardTap != null;

            return isTappable ? (
              <button
                key={card.id}
                type="button"
                className={styles.cardBtn}
                onClick={() => onCardTap(playerId, card.id)}
                aria-label={`Play my ${rankName[card.rank] ?? card.rank} of ${suitName(card.suit)}`}
              >
                <CardComponent
                  card={card}
                  faceUp={true}
                  state="highlight"
                  className={styles.handCard}
                />
              </button>
            ) : (
              <div key={card.id} className={styles.cardWrapper}>
                <CardComponent
                  card={card}
                  faceUp={true}
                  state={isMatch ? 'highlight' : 'default'}
                  className={styles.handCard}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
