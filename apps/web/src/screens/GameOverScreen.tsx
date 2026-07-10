/**
 * GameOverScreen — end state.
 * Full-screen statement with recap. Two options: play again or new roster.
 */

import type { GameState, GameAction } from '@ridemybus/game-core';
import styles from './GameOverScreen.module.css';

export interface GameOverScreenProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
}

export function GameOverScreen({ state, dispatch }: GameOverScreenProps) {
  const riderPlayer = state.players.find(p => p.id === state.busRiderId);
  const nobodyRode = state.busRiderId === null;

  return (
    <div className={`${styles.overlay} ${nobodyRode ? styles.cleared : styles.ridden}`}>
      <p className={styles.verdictWord}>
        {nobodyRode ? 'All clear.' : 'Ride complete.'}
      </p>

      <p className={styles.recap}>
        {nobodyRode
          ? 'Nobody rode the bus — the table cleared out.'
          : riderPlayer
            ? `${riderPlayer.name} rode the bus.`
            : 'The bus has been ridden.'}
      </p>

      <div className={styles.spacer} aria-hidden="true" />

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => dispatch({ type: 'PLAY_AGAIN' })}
        >
          Play again
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => dispatch({ type: 'RESET' })}
        >
          New roster
        </button>
      </div>
    </div>
  );
}
