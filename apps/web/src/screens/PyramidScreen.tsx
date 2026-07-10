/**
 * PyramidScreen — Phase Two.
 * An open table: everyone's hands are visible. Cards are flipped bottom→top.
 * Matching-rank holders can lay a card down to assign that row's drinks.
 */

import { useState } from 'react';
import type { Rank } from '@ridemybus/game-core';
import { rowDrinks, matchingHolders } from '@ridemybus/game-core';
import type { PyramidCardView, PyramidGameView } from '@ridemybus/protocol';
import type { GameUiProps } from '../game-ui/types';
import { Pyramid } from '../components/Pyramid/Pyramid';
import { Hand } from '../components/Hand/Hand';
import styles from './PyramidScreen.module.css';

export type PyramidScreenProps = GameUiProps & { view: PyramidGameView };

export function PyramidScreen({ view, actions, controllablePlayerIds, disabledActions = [], onOpenRules, utilityAction }: PyramidScreenProps) {
  // Track a pending lay-down: { playerId, cardId } waiting for a target selection
  const [pendingLay, setPendingLay] = useState<{ playerId: string; cardId: string } | null>(null);
  // Announce line for recent lay-downs
  const [announce, setAnnounce] = useState<string | null>(null);

  // Find the current pyramid card
  const { currentCard, currentRowIdx } = getCurrentPyramidCard(view);
  const isFlipped = currentCard?.flipped ?? false;

  // Who holds a matching rank?
  const matchRank = currentCard?.flipped ? currentCard.card.rank : null;
  const holderIds = matchRank != null ? matchingHolders(view.hands, matchRank as Rank) : [];
  const pyramidCardId = currentCard?.card?.id ?? `pyramid-${view.flipIndex}`;

  function handleCardTap(playerId: string, cardId: string) {
    // Open target picker
    setPendingLay({ playerId, cardId });
  }

  function handleTargetPick(targetId: string) {
    if (!pendingLay) return;
    actions.layDown?.(pyramidCardId, pendingLay.playerId, pendingLay.cardId, targetId);

    // Build announce line
    const sourcePlayer = view.players.find(p => p.id === pendingLay.playerId);
    const targetPlayer = view.players.find(p => p.id === targetId);
    const drinks = currentRowIdx != null ? rowDrinks(currentRowIdx) : 1;
    const drinkWord = drinks === 1 ? 'drink' : 'drinks';
    if (sourcePlayer && targetPlayer) {
      setAnnounce(`${sourcePlayer.name} gives ${drinks} ${drinkWord} to ${targetPlayer.name}`);
    }
    setPendingLay(null);
  }

  return (
    <div className={styles.root}>
      {/* Phase eyebrow */}
      <div className={styles.eyebrow}>
        <p className={styles.eyebrowText}>Phase Two — The Pyramid</p>
      </div>

      {/* Pyramid display */}
      <div className={styles.pyramidArea}>
        {view.pyramid.length > 0 && (
          <Pyramid pyramid={view.pyramid} flipIndex={view.flipIndex} />
        )}
      </div>

      {/* Current card action */}
      <div className={styles.actionArea}>
        {!isFlipped ? (
          <div className={styles.flipZone}>
            {currentCard && currentRowIdx != null && (
              <p className={styles.flipHint}>
                Worth {rowDrinks(currentRowIdx)} {rowDrinks(currentRowIdx) === 1 ? 'drink' : 'drinks'}
              </p>
            )}
            {actions.flipPyramid && <button
              type="button"
              className={styles.primaryBtn}
              onClick={actions.flipPyramid}
              disabled={disabledActions.includes('flip_pyramid')}
            >
              Flip this card
            </button>}
          </div>
        ) : (
          <div className={styles.flippedZone}>
            {holderIds.length === 0 ? (
              <p className={styles.noMatch}>No matches — nobody drinks.</p>
            ) : (
              <p className={styles.matchHint}>
                Tap a matching card to assign drinks
              </p>
            )}
            {announce && (
              <p className={styles.announce} role="status" aria-live="polite">
                {announce}
              </p>
            )}
            {actions.nextPyramid && <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                setAnnounce(null);
                actions.nextPyramid?.();
              }}
              disabled={disabledActions.includes('next_pyramid')}
            >
              Next card
            </button>}
          </div>
        )}
      </div>

      {/* Target picker overlay */}
      {pendingLay && (
        <div
          className={styles.targetBackdrop}
          onClick={() => setPendingLay(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Choose who drinks"
        >
          <div className={styles.targetSheet} onClick={e => e.stopPropagation()}>
            <p className={styles.targetTitle}>Who drinks?</p>
            <div className={styles.targetList}>
              {view.players
                .filter(p => p.id !== pendingLay.playerId)
                .map(target => (
                  <button
                    key={target.id}
                    type="button"
                    className={styles.targetBtn}
                    onClick={() => handleTargetPick(target.id)}
                  >
                    {target.name}
                  </button>
                ))}
            </div>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={() => setPendingLay(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* All players' hands (open table) */}
      <div className={styles.handsArea}>
        <p className={styles.handsLabel}>Hands</p>
        <div className={styles.handsList}>
          {view.players.map(player => (
            <Hand
              key={player.id}
              playerId={player.id}
              playerName={player.name}
              cards={view.hands[player.id] ?? []}
              matchRank={matchRank as Rank | null}
              onCardTap={
                isFlipped && holderIds.includes(player.id) && controllablePlayerIds.includes(player.id) && actions.layDown && !disabledActions.includes('lay_down')
                  ? handleCardTap
                  : undefined
              }
            />
          ))}
        </div>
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

/* ---------------------------------------------------------------------------
   Helper: locate the current pyramid card by flat flipIndex.
--------------------------------------------------------------------------- */
function getCurrentPyramidCard(view: PyramidGameView): {
  currentCard: PyramidCardView | null;
  currentRowIdx: number | null;
} {
  let remaining = view.flipIndex;
  for (let ri = 0; ri < view.pyramid.length; ri++) {
    const row = view.pyramid[ri];
    if (remaining < row.length) {
      return { currentCard: row[remaining], currentRowIdx: ri };
    }
    remaining -= row.length;
  }
  return { currentCard: null, currentRowIdx: null };
}
