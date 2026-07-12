/**
 * GuessControls — the answer buttons for the four call stages.
 * Shared by Phase One (GameScreen) and Phase Three (BusScreen).
 */

import type { Guess, StageId, Suit } from '@ridemybus/game-core';
import { Choice } from '../Choice/Choice';
import styles from './GuessControls.module.css';

export interface GuessControlsProps {
  stageId: StageId;
  onGuess: (v: Guess) => void;
  disabled: boolean;
}

export function GuessControls({ stageId, onGuess, disabled }: GuessControlsProps) {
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
