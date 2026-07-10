import type { OnlineRoute } from './routes';
import { useOnlineRoom } from './useOnlineRoom';
import styles from './OnlineApp.module.css';

export interface OnlineAppProps {
  initialRoute: OnlineRoute;
  onExit: () => void;
}

export function OnlineApp({ initialRoute, onExit }: OnlineAppProps) {
  if (initialRoute.kind === 'room') {
    return <ConnectedRoom roomCode={initialRoute.roomCode} onExit={onExit} />;
  }
  const title = initialRoute.kind === 'create'
      ? 'Start an online game'
      : 'Join an online game';

  return (
    <main className={styles.root}>
      <p className={styles.eyebrow}>Remote table</p>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.copy}>
        Room setup arrives in the next step.
      </p>
      <button type="button" className={styles.backButton} onClick={onExit}>
        Back to home
      </button>
    </main>
  );
}

function ConnectedRoom({ roomCode, onExit }: { roomCode: string; onExit: () => void }) {
  const room = useOnlineRoom(roomCode);
  return (
    <main className={styles.root}>
      <p className={styles.eyebrow}>Remote table</p>
      <h1 className={styles.title}>Joining room {roomCode}</h1>
      <p className={styles.copy} aria-live="polite">
        {room.status === 'connected'
          ? `Connected${room.view ? ` · revision ${room.view.revision}` : ''}`
          : room.status === 'missing-session'
            ? 'This invitation needs your name before you can join.'
            : 'Reconnecting to the table…'}
      </p>
      {room.error && <p role="alert">Connection problem: {room.error}</p>}
      {(room.status === 'reconnecting' || room.error) && (
        <button type="button" className={styles.backButton} onClick={room.retry}>Retry now</button>
      )}
      <button type="button" className={styles.backButton} onClick={onExit}>Back to home</button>
    </main>
  );
}
