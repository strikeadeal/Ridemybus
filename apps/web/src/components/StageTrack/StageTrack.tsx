import { STAGE_ORDER, STAGE_LABEL } from '@ridemybus/game-core';
import styles from './StageTrack.module.css';

export interface StageTrackProps {
  /** Current stage index (0–3). */
  stage: number;
  /** If the turn ended in failure, which stage it failed at. */
  failedAt?: number | null;
}

/** Short abbreviations for each stage pip. */
const PIP_ABBR: Record<string, string> = {
  colour:         'Col',
  highLow:        'H/L',
  insideOutside:  'I/O',
  suit:           'Suit',
};

export function StageTrack({ stage, failedAt = null }: StageTrackProps) {
  return (
    <div className={styles.root} aria-label={`Stage ${stage + 1} of 4: ${STAGE_LABEL[STAGE_ORDER[stage]]}`}>
      <div className={styles.pips} role="list">
        {STAGE_ORDER.map((id, idx) => {
          const isCleared = idx < stage && failedAt === null;
          const isCurrent = idx === stage;
          const isFailed  = failedAt !== null && idx === failedAt;

          const pipClass = [
            styles.pip,
            isCleared ? styles.pipCleared : '',
            isCurrent ? styles.pipCurrent : '',
            isFailed  ? styles.pipFailed  : '',
          ].filter(Boolean).join(' ');

          return (
            <div
              key={id}
              className={pipClass}
              role="listitem"
              aria-label={`${STAGE_LABEL[id]}${isCleared ? ' — cleared' : isCurrent ? ' — current' : isFailed ? ' — failed' : ''}`}
            >
              <span className={styles.pipLabel}>{PIP_ABBR[id]}</span>
            </div>
          );
        })}
      </div>
      <span className={styles.counter}>Stage {stage + 1} of 4</span>
    </div>
  );
}
