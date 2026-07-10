import { useState, type FormEvent } from 'react';
import { DisplayNameSchema, RoomCodeSchema } from '@ridemybus/protocol';
import styles from './OnlineSetup.module.css';

interface Props {
  fixedRoomCode?: string;
  pending: boolean;
  error: string | null;
  onJoin(code: string, name: string): Promise<void>;
  onBack(): void;
}

function cleanCode(value: string): string {
  return value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6);
}

export function JoinRoomScreen({ fixedRoomCode, pending, error, onJoin, onBack }: Props) {
  const [code, setCode] = useState(fixedRoomCode ?? '');
  const [name, setName] = useState('');
  const valid = RoomCodeSchema.safeParse(code).success && DisplayNameSchema.safeParse(name).success;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && !pending) void onJoin(RoomCodeSchema.parse(code), DisplayNameSchema.parse(name));
  }

  return <main className={styles.root}>
    <div className={styles.setupCard}>
      <p className={styles.eyebrow}>Take your seat</p>
      <h1 className={styles.title}>{fixedRoomCode ? 'You’ve been invited' : 'Join the table'}</h1>
      <p className={styles.copy}>Enter the room code and the name your friends will recognize.</p>
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.label} htmlFor="join-code">Room code</label>
        <input id="join-code" className={`${styles.input} ${styles.codeInput}`} value={code} disabled={Boolean(fixedRoomCode)} maxLength={10} autoCapitalize="characters" autoComplete="off" inputMode="text" onChange={event => setCode(cleanCode(event.target.value))} />
        <label className={styles.label} htmlFor="join-name">Display name</label>
        <input id="join-name" className={styles.input} value={name} maxLength={32} autoComplete="nickname" enterKeyHint="go" onChange={event => setName(event.target.value)} />
        <button className={styles.primary} disabled={!valid || pending} type="submit">{pending ? 'Joining room…' : 'Join room'}</button>
      </form>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.back} type="button" onClick={onBack}>Back to home</button>
    </div>
  </main>;
}
