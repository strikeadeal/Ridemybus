import type { OnlineRoute } from './routes';
import styles from './OnlineApp.module.css';

export interface OnlineAppProps {
  initialRoute: OnlineRoute;
  onExit: () => void;
}

export function OnlineApp({ initialRoute, onExit }: OnlineAppProps) {
  const title = initialRoute.kind === 'room'
    ? `Joining room ${initialRoute.roomCode}`
    : initialRoute.kind === 'create'
      ? 'Start an online game'
      : 'Join an online game';

  return (
    <main className={styles.root}>
      <p className={styles.eyebrow}>Remote table</p>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.copy}>
        {initialRoute.kind === 'room'
          ? 'Checking your invitation…'
          : 'Room setup arrives in the next step.'}
      </p>
      <button type="button" className={styles.backButton} onClick={onExit}>
        Back to home
      </button>
    </main>
  );
}
