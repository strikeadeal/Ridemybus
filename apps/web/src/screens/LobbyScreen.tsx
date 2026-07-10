import { useEffect, useState, type FormEvent } from 'react';
import { DisplayNameSchema, type CommandAction, type RoomView } from '@ridemybus/protocol';
import styles from './LobbyScreen.module.css';

const inviteUrl = (code: string) => `https://strikeadeal.github.io/Ridemybus/?room=${code}`;

interface Props {
  view: RoomView;
  command(action: CommandAction): void;
  onLeave(): void;
  commandsEnabled?: boolean;
}

export function LobbyScreen({ view, command, onLeave, commandsEnabled = true }: Props) {
  const allowed = new Set(view.allowedActions);
  const self = view.seats.find(seat => seat.id === view.selfSeatId);
  const [name, setName] = useState(self?.name ?? '');
  const [shareStatus, setShareStatus] = useState('');
  const allConnected = view.seats.every(seat => seat.connected);

  useEffect(() => { setName(self?.name ?? ''); }, [self?.name]);

  async function share() {
    const url = inviteUrl(view.roomCode);
    try {
      if (navigator.share) {
        await navigator.share({ title: `Ride the Bus room ${view.roomCode}`, text: `Join my Ride the Bus room: ${view.roomCode}`, url });
        setShareStatus('Invite shared');
        return;
      }
    } catch { /* A cancelled or unavailable share sheet falls through to copy. */ }
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus('Invite link copied');
    } catch { setShareStatus(`Copy this link: ${url}`); }
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    const parsed = DisplayNameSchema.safeParse(name);
    if (commandsEnabled && parsed.success && parsed.data !== self?.name && allowed.has('rename_self')) command({ type: 'rename_self', name: parsed.data });
  }

  return <main className={styles.root}>
    <section className={styles.table} aria-labelledby="lobby-title">
      <header className={styles.header}>
        <p className={styles.eyebrow}>Waiting room</p>
        <h1 className={styles.title} id="lobby-title">Room</h1>
        <div className={styles.code} aria-label={`Room code ${view.roomCode}`}><span>{view.roomCode}</span></div>
        <button className={styles.share} type="button" onClick={() => void share()}>Share invite</button>
        <p className={styles.shareStatus} role="status" aria-live="polite">{shareStatus}</p>
      </header>

      <div className={styles.rosterHeader}><h2>Players</h2><span>{view.seats.length} / 6</span></div>
      <ul className={styles.roster}>
        {view.seats.map(seat => <li className={styles.player} key={seat.id}>
          <span className={seat.connected ? styles.onlineDot : styles.offlineDot} aria-hidden="true" />
          <span className={styles.playerName}>{seat.name}{seat.id === view.selfSeatId && <small> You</small>}</span>
          {seat.id === view.hostSeatId && <span className={styles.hostBadge}>Host</span>}
          <span className={styles.presence}>{seat.connected ? 'Online' : 'Offline'}</span>
          {allowed.has('remove_player') && seat.id !== view.selfSeatId && <button className={styles.remove} type="button" disabled={!commandsEnabled} aria-label={`Remove ${seat.name}`} onClick={() => command({ type: 'remove_player', seatId: seat.id })}>Remove</button>}
        </li>)}
      </ul>

      {allowed.has('rename_self') && <form className={styles.rename} onSubmit={rename}>
        <label htmlFor="lobby-name">Your display name</label>
        <div><input id="lobby-name" maxLength={32} value={name} disabled={!commandsEnabled} onChange={event => setName(event.target.value)} /><button type="submit" disabled={!commandsEnabled || !DisplayNameSchema.safeParse(name).success || name.trim() === self?.name}>Save name</button></div>
      </form>}

      {allowed.has('start_game') && <>
        <button className={styles.start} type="button" disabled={!commandsEnabled || !allConnected || view.seats.length < 2 || view.seats.length > 6} onClick={() => command({ type: 'start_game' })}>Start game</button>
        {(!allConnected || view.seats.length < 2) && <p className={styles.hint}>Everyone must be online and at least two players must join.</p>}
      </>}
      <button className={styles.leave} type="button" onClick={onLeave}>Leave room</button>
    </section>
  </main>;
}
