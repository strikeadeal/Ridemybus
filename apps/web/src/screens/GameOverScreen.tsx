/**
 * GameOverScreen — end state.
 * Full-screen statement with recap. Two options: play again or new roster.
 */

import type { GameOverGameView } from '@ridemybus/protocol';
import type { GameUiProps } from '../game-ui/types';
import styles from './GameOverScreen.module.css';

export type GameOverScreenProps = GameUiProps & { view: GameOverGameView };

export function GameOverScreen({ view, actions, disabledActions = [], utilityAction }: GameOverScreenProps) {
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
            ? view.busDrinks === 0
              ? `${riderPlayer.name} escaped the bus without a single drink.`
              : `${riderPlayer.name} escaped the bus after ${view.busDrinks} ${view.busDrinks === 1 ? 'drink' : 'drinks'}.`
            : 'The bus has been ridden.'}
      </p>

      <div className={styles.spacer} aria-hidden="true" />

      <div className={styles.actions}>
        {actions.playAgain && <button
          type="button"
          className={styles.primaryBtn}
          onClick={actions.playAgain}
          disabled={disabledActions.includes('play_again')}
        >
          Play again
        </button>}
        {actions.returnLobby && <button
          type="button"
          className={styles.secondaryBtn}
          onClick={actions.returnLobby}
          disabled={disabledActions.includes('return_lobby')}
        >
          New roster
        </button>}
        {utilityAction && <button type="button" className={styles.secondaryBtn} disabled={utilityAction.disabled} onClick={utilityAction.onActivate}>{utilityAction.label}</button>}
      </div>
    </div>
  );
}
