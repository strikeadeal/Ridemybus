import { useState, lazy, Suspense } from 'react';
import type { GameState, GameAction, Suit, Guess } from '../game/types';
import { STAGE_ORDER, STAGE_LABEL } from '../game/types';
import { StageTrack } from '../components/StageTrack/StageTrack';
import { Choice } from '../components/Choice/Choice';
import styles from './GameScreen.module.css';

// CardTable is built in parallel; wrap in lazy so a missing module is a runtime
// issue (not a compile-time error). The orchestrator's final build will have it.
const CardTable = lazy(() =>
  import('../components/CardTable/CardTable').then(m => ({ default: m.CardTable }))
);

export interface GameScreenProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
  onOpenRules: () => void;
  onQuit: () => void;
}

export function GameScreen({ state, dispatch, onOpenRules, onQuit }: GameScreenProps) {
  if (state.phase === 'handoff') {
    return <HandoffView state={state} dispatch={dispatch} />;
  }
  // Key by stage so the per-stage "submitted" guard resets when a correct
  // guess advances to the next stage.
  return (
    <PlayingView
      key={state.stage}
      state={state}
      dispatch={dispatch}
      onOpenRules={onOpenRules}
      onQuit={onQuit}
    />
  );
}

/* ---- Handoff ---------------------------------------------------------------- */

interface HandoffViewProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
}

function HandoffView({ state, dispatch }: HandoffViewProps) {
  const player = state.players[state.activePlayer];
  const name = player ? player.name : 'Next player';

  return (
    <div className={styles.handoffRoot}>
      <div className={styles.handoffCard}>
        <p className={styles.handoffLabel}>Pass the phone to</p>
        <h2 className={styles.handoffName}>{name}</h2>
        <div className={styles.handoffDivider} aria-hidden="true" />
        <button
          type="button"
          className={styles.handoffBtn}
          onClick={() => dispatch({ type: 'BEGIN_TURN' })}
        >
          Deal me in
        </button>
      </div>
    </div>
  );
}

/* ---- Playing ---------------------------------------------------------------- */

interface PlayingViewProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
  onOpenRules: () => void;
  onQuit: () => void;
}

function PlayingView({ state, dispatch, onOpenRules, onQuit }: PlayingViewProps) {
  const [submitted, setSubmitted] = useState(false);
  const player = state.players[state.activePlayer];
  const name = player ? player.name : 'Player';
  const stageId = STAGE_ORDER[state.stage];
  const question = STAGE_LABEL[stageId];

  function handleGuess(value: Guess) {
    if (submitted) return;
    setSubmitted(true);
    dispatch({ type: 'GUESS', guess: value });
  }

  return (
    <div className={styles.root}>
      {/* Top bar */}
      <div className={styles.topBar}>
        <p className={styles.playerLabel}>Now playing</p>
        <p className={styles.playerName}>{name}</p>
        <StageTrack stage={state.stage} />
      </div>

      {/* Card table */}
      <div className={styles.tableArea}>
        <Suspense fallback={<div className={styles.cardTableFallback} aria-label="Loading cards" />}>
          <CardTable revealed={state.revealed} stage={state.stage} />
        </Suspense>
      </div>

      {/* Question */}
      <div className={styles.questionSection}>
        <h2 className={styles.questionLabel}>{question}</h2>
        <ChoiceButtons stageId={stageId} onGuess={handleGuess} disabled={submitted} />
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

/* ---- Choice buttons per stage ---------------------------------------------- */

interface ChoiceButtonsProps {
  stageId: typeof STAGE_ORDER[number];
  onGuess: (v: Guess) => void;
  disabled: boolean;
}

function ChoiceButtons({ stageId, onGuess, disabled }: ChoiceButtonsProps) {
  switch (stageId) {
    case 'colour':
      return (
        <div className={styles.choiceRow}>
          <Choice label="Red"   tone="red"   onClick={() => onGuess('red')}   disabled={disabled} />
          <Choice label="Black" tone="black" onClick={() => onGuess('black')} disabled={disabled} />
        </div>
      );

    case 'highLow':
      return (
        <div className={styles.choiceRow}>
          <Choice label="Higher" onClick={() => onGuess('higher')} disabled={disabled} />
          <Choice label="Lower"  onClick={() => onGuess('lower')}  disabled={disabled} />
        </div>
      );

    case 'insideOutside':
      return (
        <div className={styles.choiceRow}>
          <Choice label="Inside"  onClick={() => onGuess('inside')}  disabled={disabled} />
          <Choice label="Outside" onClick={() => onGuess('outside')} disabled={disabled} />
        </div>
      );

    case 'suit': {
      const suits: { value: Suit; label: string; tone: 'red' | 'black' }[] = [
        { value: 'spades',   label: '♠ Spades',   tone: 'black' },
        { value: 'hearts',   label: '♥ Hearts',   tone: 'red'   },
        { value: 'diamonds', label: '♦ Diamonds', tone: 'red'   },
        { value: 'clubs',    label: '♣ Clubs',    tone: 'black' },
      ];
      return (
        <div className={styles.suitGrid}>
          {suits.map(s => (
            <Choice
              key={s.value}
              label={s.label}
              tone={s.tone}
              onClick={() => onGuess(s.value)}
              disabled={disabled}
            />
          ))}
        </div>
      );
    }
  }
}
