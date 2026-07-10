import { useState, type FormEvent } from 'react';
import { DisplayNameSchema } from '@ridemybus/protocol';
import styles from './OnlineSetup.module.css';

interface Props {
  pending: boolean;
  error: string | null;
  onCreate(name: string): Promise<void>;
  onBack(): void;
}

export function CreateRoomScreen({ pending, error, onCreate, onBack }: Props) {
  const [name, setName] = useState('');
  const valid = DisplayNameSchema.safeParse(name).success;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && !pending) void onCreate(DisplayNameSchema.parse(name));
  }

  return <main className={styles.root}>
    <div className={styles.setupCard}>
      <p className={styles.eyebrow}>Open a remote table</p>
      <h1 className={styles.title}>Deal your friends in</h1>
      <p className={styles.copy}>Choose the name they’ll see. We’ll make the private room code.</p>
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.label} htmlFor="create-name">Display name</label>
        <input id="create-name" className={styles.input} value={name} maxLength={32} autoComplete="nickname" enterKeyHint="done" onChange={event => setName(event.target.value)} />
        <button className={styles.primary} disabled={!valid || pending} type="submit">{pending ? 'Creating room…' : 'Create room'}</button>
      </form>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.back} type="button" onClick={onBack}>Back to home</button>
    </div>
  </main>;
}
