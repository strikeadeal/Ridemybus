/**
 * PyramidScreen — Phase Two.
 * An open table: everyone's hands are visible. Cards are flipped bottom→top.
 * Matching-rank holders can lay a card down to assign that row's drinks.
 */

import { useState } from 'react';
import type { GameState, GameAction, Rank } from '@ridemybus/game-core';
import { rowDrinks, matchingHolders } from '@ridemybus/game-core';
import { Pyramid } from '../components/Pyramid/Pyramid';
import { Hand } from '../components/Hand/Hand';
import styles from './PyramidScreen.module.css';

export interface PyramidScreenProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
  onOpenRules: () => void;
  onQuit: () => void;
}

export function PyramidScreen({ state, dispatch, onOpenRules, onQuit }: PyramidScreenProps) {
  // Track a pending lay-down: { playerId, cardId } waiting for a target selection
  const [pendingLay, setPendingLay] = useState<{ playerId: string; cardId: string } | null>(null);
  // Announce line for recent lay-downs
  const [announce, setAnnounce] = useState<string | null>(null);

  // Find the current pyramid card
  const { currentCard, currentRowIdx } = getCurrentPyramidCard(state);
  const isFlipped = currentCard?.flipped ?? false;

  // Who holds a matching rank?
  const matchRank = (isFlipped && currentCard) ? currentCard.card.rank : null;
  const holderIds = matchRank != null ? matchingHolders(state.hands, matchRank as Rank) : [];

  function handleCardTap(playerId: string, cardId: string) {
    // Open target picker
    setPendingLay({ playerId, cardId });
  }

  function handleTargetPick(targetId: string) {
    if (!pendingLay) return;
    dispatch({
      type: 'LAY_DOWN',
      playerId: pendingLay.playerId,
      cardId: pendingLay.cardId,
      targetId,
    });

    // Build announce line
    const sourcePlayer = state.players.find(p => p.id === pendingLay.playerId);
    const targetPlayer = state.players.find(p => p.id === targetId);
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
        {state.pyramid.length > 0 && (
          <Pyramid pyramid={state.pyramid} flipIndex={state.flipIndex} />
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
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => dispatch({ type: 'FLIP_PYRAMID' })}
            >
              Flip this card
            </button>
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
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                setAnnounce(null);
                dispatch({ type: 'NEXT_PYRAMID' });
              }}
            >
              Next card
            </button>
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
              {state.players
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
          {state.players.map(player => (
            <Hand
              key={player.id}
              playerId={player.id}
              playerName={player.name}
              cards={state.hands[player.id] ?? []}
              matchRank={matchRank as Rank | null}
              onCardTap={
                isFlipped && holderIds.includes(player.id)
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
        <button type="button" className={`${styles.utilBtn} ${styles.quitBtn}`} onClick={onQuit}>
          End game
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Helper: locate the current pyramid card by flat flipIndex.
--------------------------------------------------------------------------- */
function getCurrentPyramidCard(state: GameState): {
  currentCard: import('@ridemybus/game-core').PyramidCard | null;
  currentRowIdx: number | null;
} {
  let remaining = state.flipIndex;
  for (let ri = 0; ri < state.pyramid.length; ri++) {
    const row = state.pyramid[ri];
    if (remaining < row.length) {
      return { currentCard: row[remaining], currentRowIdx: ri };
    }
    remaining -= row.length;
  }
  return { currentCard: null, currentRowIdx: null };
}
