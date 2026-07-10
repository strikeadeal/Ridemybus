/**
 * GameOverScreen — end state.
 * Full-screen statement with recap. Two options: play again or new roster.
 */

import type { GameOverGameView } from '@ridemybus/protocol';
import type { GameUiProps } from '../game-ui/types';
import styles from './GameOverScreen.module.css';

export type GameOverScreenProps = GameUiProps & { view: GameOverGameView };

export function GameOverScreen({ view, actions }: GameOverScreenProps) {
  const riderPlayer = view.rider;
  const nobodyRode = view.nobodyRode;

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
          onClick={actions.playAgain}
          disabled={!actions.playAgain}
        >
          Play again
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={actions.returnLobby}
          disabled={!actions.returnLobby}
        >
          New roster
        </button>
      </div>
    </div>
  );
}
