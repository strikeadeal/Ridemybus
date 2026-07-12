/**
 * BusScreen — Phase Three: Riding the Bus.
 * The rider answers the four calls in a row from a fresh deck.
 * A wrong answer costs one drink and restarts from question 1;
 * four straight correct answers get them off the bus.
 */

import { lazy, Suspense } from 'react';
import type { Guess } from '@ridemybus/game-core';
import { STAGE_LABEL } from '@ridemybus/game-core';
import type { BusGameView } from '@ridemybus/protocol';
import type { GameUiProps } from '../game-ui/types';
import { formatCard } from '../game-ui/formatCard';
import { StageTrack } from '../components/StageTrack/StageTrack';
import { GuessControls } from '../components/GuessControls/GuessControls';
import styles from './BusScreen.module.css';

const CardTable = lazy(() =>
  import('../components/CardTable/CardTable').then(m => ({ default: m.CardTable }))
);

export type BusScreenProps = GameUiProps & { view: BusGameView };

export function BusScreen({ view, actions, disabledActions = [], onOpenRules, utilityAction }: BusScreenProps) {
  const riderName = view.rider.name;
  const hasResult = view.stageResult !== null;
  const correct = view.stageResult?.correct ?? null;
  const failed = hasResult && correct === false;
  const isLastStage = view.stage === 3;
  const revealedCard = view.revealed[view.revealed.length - 1];
  const isRider = Boolean(actions.busGuess || actions.busAdvance);

  function handleGuess(value: Guess) {
    if (hasResult) return;
    actions.busGuess?.(value);
  }

  return (
    <div className={styles.root}>
      {/* Top bar */}
      <div className={styles.topBar}>
        <p className={styles.eyebrowText}>Phase Three — Riding the Bus</p>
        <h2 className={styles.riderName}>{riderName} rides the bus.</h2>
        <StageTrack stage={view.stage} failedAt={failed ? view.stage : null} />
        <p className={styles.drinkTally} aria-live="polite">
          {view.drinks === 0
            ? 'No drinks yet — keep it that way.'
            : `Drinks so far: ${view.drinks}`}
        </p>
      </div>

      {/* Card table — this attempt's cards */}
      <div className={styles.tableArea}>
        <Suspense fallback={<div className={styles.cardTableFallback} aria-label="Loading cards" />}>
          <CardTable
            cards={Array.from({ length: 4 }, (_, index) => view.revealed[index] ?? null)}
            revealedCount={view.revealed.length}
            stage={view.stage}
            pendingFlip={!hasResult}
            lastCorrect={correct}
          />
        </Suspense>
      </div>

      {/* Question or result */}
      <div className={styles.questionSection}>
        {!hasResult ? (
          <>
            <h2 className={styles.questionLabel}>{STAGE_LABEL[view.stageId]}</h2>
            {actions.busGuess
              ? <GuessControls stageId={view.stageId} onGuess={handleGuess} disabled={disabledActions.includes('bus_guess')} />
              : <p aria-live="polite">Waiting for {riderName} to call it.</p>}
          </>
        ) : (
          <div className={styles.resultBanner}>
            <p className={correct ? styles.resultCorrect : styles.resultWrong} aria-live="polite">
              {correct
                ? isLastStage
                  ? `That’s four in a row — ${isRider ? 'you’re' : `${riderName} is`} off the bus!`
                  : 'Correct.'
                : 'Wrong — drink one. Back to question 1.'}
            </p>
            {revealedCard && <p className={styles.resultCardName}>{formatCard(revealedCard)}</p>}
            {actions.busAdvance
              ? <button
                  type="button"
                  className={styles.advanceBtn}
                  onClick={actions.busAdvance}
                  disabled={disabledActions.includes('bus_advance')}
                >
                  {correct ? (isLastStage ? 'Step off the bus' : 'Next question') : 'Draw again'}
                </button>
              : <p aria-live="polite">Waiting for {riderName}.</p>}
          </div>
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
