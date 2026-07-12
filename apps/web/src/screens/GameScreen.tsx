import { lazy, Suspense } from 'react';
import type { Guess, Card } from '@ridemybus/game-core';
import { STAGE_ORDER, STAGE_LABEL } from '@ridemybus/game-core';
import type { HandoffGameView, PlayingGameView } from '@ridemybus/protocol';
import type { GameUiProps } from '../game-ui/types';
import { formatCard } from '../game-ui/formatCard';
import { StageTrack } from '../components/StageTrack/StageTrack';
import { GuessControls } from '../components/GuessControls/GuessControls';
import styles from './GameScreen.module.css';

// CardTable is built in parallel; wrap in lazy so a missing module is a runtime
// issue (not a compile-time error). The orchestrator's final build will have it.
const CardTable = lazy(() =>
  import('../components/CardTable/CardTable').then(m => ({ default: m.CardTable }))
);

export type GameScreenProps = GameUiProps & { view: HandoffGameView | PlayingGameView; online?: boolean };

export function GameScreen({ view, actions, disabledActions = [], onOpenRules, utilityAction, online = false }: GameScreenProps) {
  if (view.phase === 'handoff') {
    return <HandoffView view={view} onBegin={actions.beginTurn} beginDisabled={disabledActions.includes('begin_turn')} utilityAction={utilityAction} online={online} />;
  }
  return (
    <PlayingView
      view={view}
      actions={actions}
      disabledActions={disabledActions}
      onOpenRules={onOpenRules}
      utilityAction={utilityAction}
    />
  );
}

/* ---- Handoff ---------------------------------------------------------------- */

interface HandoffViewProps {
  view: HandoffGameView;
  onBegin?: () => void;
  online: boolean;
  beginDisabled: boolean;
  utilityAction?: GameUiProps['utilityAction'];
}

function UtilityButton({ utilityAction }: Pick<HandoffViewProps, 'utilityAction'>) {
  if (!utilityAction) return null;
  return <button type="button" className={styles.handoffUtility} disabled={utilityAction.disabled} onClick={utilityAction.onActivate}>{utilityAction.label}</button>;
}

function HandoffView({ view, onBegin, online, beginDisabled, utilityAction }: HandoffViewProps) {
  if (online && !onBegin) {
    return <div className={styles.handoffRoot}><div className={styles.handoffCard}>
      <p className={styles.handoffLabel}>Waiting for {view.activePlayerName}</p>
      <h2 className={styles.handoffName} aria-hidden="true">{view.activePlayerName}</h2>
      <UtilityButton utilityAction={utilityAction} />
    </div></div>;
  }
  return (
    <div className={styles.handoffRoot}>
      <div className={styles.handoffCard}>
        <p className={styles.handoffLabel}>{online ? 'Your turn' : 'Pass the phone to'}</p>
        <h2 className={styles.handoffName}>{view.activePlayerName}</h2>
        <div className={styles.handoffDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.handoffBtn}
          onClick={onBegin}
          disabled={!onBegin || beginDisabled}
        >
          {online ? 'Start my turn' : 'Deal me in'}
        </button>
        <UtilityButton utilityAction={utilityAction} />
      </div>
    </div>
  );
}

/* ---- Playing ---------------------------------------------------------------- */

interface PlayingViewProps {
  view: PlayingGameView;
  actions: GameUiProps['actions'];
  disabledActions: readonly import('@ridemybus/protocol').AllowedAction[];
  onOpenRules: () => void;
  utilityAction?: GameUiProps['utilityAction'];
}

function PlayingView({ view, actions, disabledActions, onOpenRules, utilityAction }: PlayingViewProps) {
  const stageId = STAGE_ORDER[view.stage];
  const question = STAGE_LABEL[stageId];
  const hasResult = view.stageResult !== null;

  function handleGuess(value: Guess) {
    if (hasResult) return;
    actions.guess?.(value);
  }

  const isLastStage = view.stage === 3;

  // When showing result, card at state.stage has just been revealed.
  // CardTable's `stage` prop is used to determine how many face-up slots to show,
  // so pass stage+1 when we have a result (the revealed card is now face-up).
  const lastCorrect = hasResult ? view.stageResult!.correct : null;

  return (
    <div className={styles.root}>
      {/* Top bar */}
      <div className={styles.topBar}>
        <p className={styles.playerLabel}>Now playing</p>
        <p className={styles.playerName}>{view.activePlayerName}</p>
        <StageTrack stage={view.stage} />
      </div>

      {/* Card table */}
      <div className={styles.tableArea}>
        <Suspense fallback={<div className={styles.cardTableFallback} aria-label="Loading cards" />}>
          <CardTable
            cards={view.cards}
            revealedCount={view.revealedCount}
            stage={view.stage}
            pendingFlip={!hasResult}
            lastCorrect={lastCorrect}
          />
        </Suspense>
      </div>

      {/* Question or result */}
      <div className={styles.questionSection}>
        {!hasResult ? (
          <>
            <h2 className={styles.questionLabel}>{question}</h2>
            {actions.guess
              ? <GuessControls stageId={stageId} onGuess={handleGuess} disabled={disabledActions.includes('guess')} />
              : <p aria-live="polite">Waiting for {view.activePlayerName} to guess.</p>}
          </>
        ) : (
          <ResultBanner
            correct={view.stageResult!.correct}
            drinks={view.stageResult!.drinks}
            revealedCard={view.cards[view.stage] ?? undefined}
            isLastStage={isLastStage}
            onAdvance={actions.advanceStage}
            advanceDisabled={disabledActions.includes('advance_stage')}
          />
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

/* ---- Result banner ---------------------------------------------------------- */

interface ResultBannerProps {
  correct: boolean;
  drinks: number;
  revealedCard: Card | undefined;
  isLastStage: boolean;
  onAdvance?: () => void;
  advanceDisabled: boolean;
}

function ResultBanner({ correct, drinks, revealedCard, isLastStage, onAdvance, advanceDisabled }: ResultBannerProps) {
  const drinkWord = drinks === 1 ? 'drink' : 'drinks';
  const cardName = revealedCard ? formatCard(revealedCard) : null;

  return (
    <div className={styles.resultBanner}>
      <p className={correct ? styles.resultCorrect : styles.resultWrong}>
        {correct
          ? `Correct — give ${drinks} ${drinkWord}`
          : `Wrong — drink ${drinks} ${drinkWord}`}
      </p>
      {cardName && (
        <p className={styles.resultCardName}>{cardName}</p>
      )}
      {onAdvance && <button
        type="button"
        className={styles.advanceBtn}
        onClick={onAdvance}
        disabled={advanceDisabled}
      >
        {isLastStage ? 'Lock in my hand' : 'Next stage'}
      </button>}
    </div>
  );
}

