/**
 * Card — the visual signature of Ride the Bus.
 *
 * Implements `CardProps` from game/types.ts with an optional extension set:
 *   className?   — let the parent size / position the scene wrapper
 *   style?       — inline overrides for the scene wrapper (e.g. translate for deal-in)
 *   onFlipEnd?   — fires when the CSS transition ends on the inner .card element
 *
 * The flip is a deliberate 3D rotateY:
 *   faceUp=false  →  shows the brass back  (rotateY 0deg, back is the "natural" face)
 *   faceUp=true   →  shows the ivory front (rotateY -180deg, revealing the front face)
 *
 * Both halves are backface-hidden; perspective is on the .scene wrapper.
 */

import React, { useRef } from 'react';
import type { Card as CardType, Suit } from '../../game/types';
import type { CardProps } from '../../game/types';
import styles from './Card.module.css';

/* ---------- helpers ------------------------------------------------------- */

/** Unicode suit glyph */
const SUIT_GLYPH: Record<Suit, string> = {
  spades:   '♠',
  hearts:   '♥',
  diamonds: '♦',
  clubs:    '♣',
};

/** Short rank label printed on the index */
function rankLabel(rank: CardType['rank']): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

/** True for the red suits */
function isRed(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

/* ---------- sub-components ------------------------------------------------ */

interface FrontProps {
  card: CardType;
}

function CardFront({ card }: FrontProps) {
  const glyph = SUIT_GLYPH[card.suit];
  const label = rankLabel(card.rank);
  const red = isRed(card.suit);
  const isCourt = card.rank >= 11 && card.rank <= 13; // J, Q, K

  return (
    <div
      className={`${styles.face} ${styles.front} ${red ? styles.red : styles.black}`}
      aria-label={`${label} of ${card.suit}`}
    >
      {/* Top-left index */}
      <div className={styles.index}>
        <span className={styles.indexRank}>{label}</span>
        <span className={styles.indexSuit}>{glyph}</span>
      </div>

      {/* Centre — court cards get a restrained brass monogram; pip cards get the suit glyph */}
      <div className={styles.centre}>
        {isCourt ? (
          <div className={styles.courtMonogram}>
            <span className={styles.courtLetter}>{label}</span>
            <span className={styles.courtSuit}>{glyph}</span>
          </div>
        ) : (
          <span className={styles.centrePip}>{glyph}</span>
        )}
      </div>

      {/* Bottom-right index (rotated 180°) */}
      <div className={`${styles.index} ${styles.indexBottom}`}>
        <span className={styles.indexRank}>{label}</span>
        <span className={styles.indexSuit}>{glyph}</span>
      </div>
    </div>
  );
}

/** The brass-engraved back panel — house monogram. */
function CardBack() {
  return (
    <div className={styles.back} aria-hidden="true">
      <div className={styles.backPanel}>
        <div className={styles.backBorder}>
          <div className={styles.backInner}>
            <div className={styles.monogram}>
              {/* The house monogram, alone — confident at arm's length. */}
              <span className={styles.monogramText}>RB</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- main component ------------------------------------------------ */

export interface CardComponentProps extends CardProps {
  /** Extra class on the outermost .scene wrapper — use this to size the card. */
  className?: string;
  /** Inline style on the .scene wrapper — useful for deal-in translate offsets. */
  style?: React.CSSProperties;
  /** Called when the flip transition ends. */
  onFlipEnd?: () => void;
}

export function Card({
  card,
  faceUp,
  state = 'default',
  className,
  style,
  onFlipEnd,
}: CardComponentProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  // Filters/opacity live on the .scene wrapper — applying them to .card would
  // flatten its preserve-3d space and break the flip's backface culling.
  const sceneClass = [
    styles.scene,
    state === 'dimmed'    ? styles.dimmed    : '',
    state === 'highlight' ? styles.highlight : '',
    className,
  ].filter(Boolean).join(' ');

  const cardClass = [
    styles.card,
    faceUp ? styles.cardFaceUp : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={sceneClass} style={style}>
      <div
        ref={cardRef}
        className={cardClass}
        onTransitionEnd={onFlipEnd}
      >
        {/* Front face — shown when faceUp */}
        {card ? (
          <CardFront card={card} />
        ) : (
          /* Placeholder face when card data not yet known */
          <div
            className={`${styles.face} ${styles.front} ${styles.facePlaceholder}`}
            aria-hidden="true"
          />
        )}

        {/* Back face — brass engraving */}
        <CardBack />
      </div>
    </div>
  );
}

export default Card;
