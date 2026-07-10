import { useEffect, useState } from 'react';
import type { OnlineRoute } from '../online/routes';
import { RulesSheet } from './RulesSheet';
import styles from './HomeScreen.module.css';

export interface HomeScreenProps {
  onLocal: () => void;
  onOnline: (route: OnlineRoute) => void;
}

export function HomeScreen({ onLocal, onOnline }: HomeScreenProps) {
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.backgroundColor = 'var(--mahogany)';
    document.body.style.backgroundColor = 'var(--mahogany)';
  }, []);

  return <>
    <main className={styles.root}>
      <header className={styles.header}>
        <p className={styles.kicker}>The late-night card game</p>
        <h1 className={styles.title}>Ride the Bus</h1>
        <p className={styles.subtitle}>One deck. Separate phones. Same table.</p>
      </header>

      <div className={styles.actions} aria-label="Choose how to play">
        <button type="button" className={styles.primaryButton} onClick={() => onOnline({ kind: 'create' })}>
          <span>Play online</span>
          <small>Start a room for friends</small>
        </button>
        <button type="button" className={styles.secondaryButton} onClick={() => onOnline({ kind: 'join' })}>
          Join with code
        </button>
        <div className={styles.divider}><span>or share one phone</span></div>
        <button type="button" className={styles.localButton} onClick={onLocal}>
          Play locally
        </button>
      </div>

      <button type="button" className={styles.rulesButton} onClick={() => setRulesOpen(true)}>
        House rules
      </button>
    </main>
    {rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} />}
  </>;
}
