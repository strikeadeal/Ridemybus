import type { RoomView } from '@ridemybus/protocol';
import styles from './ConnectionOverlay.module.css';

export interface ConnectionOverlayProps {
  view: RoomView;
  connectionStatus: 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'missing-session';
  onEndRound?: () => void;
  endRoundDisabled?: boolean;
}

export function ConnectionOverlay({ view, connectionStatus, onEndRound, endRoundDisabled = false }: ConnectionOverlayProps) {
  if (connectionStatus !== 'connected') return <div className={styles.blocking} role="dialog" aria-modal="true"><p role="status">{view.pause.active ? 'Game paused. Reconnecting…' : 'Reconnecting…'}</p></div>;
  if (!view.pause.active) return null;
  if (view.pause.mode === 'grace') return <p className={styles.compact} role="status">Connection interrupted</p>;
  const names = view.seats.filter(seat => view.pause.offlineSeatIds.includes(seat.id)).map(seat => seat.name).join(', ');
  return <div className={styles.blocking} role="dialog" aria-modal="true">
    <div className={styles.card}><p>{names} {view.pause.offlineSeatIds.length === 1 ? 'is' : 'are'} offline</p>
      {onEndRound && <button type="button" disabled={endRoundDisabled} onClick={onEndRound}>End round</button>}</div>
  </div>;
}
