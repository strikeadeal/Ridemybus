import styles from './RulesSheet.module.css';

export interface RulesSheetProps {
  onClose: () => void;
}

export function RulesSheet({ onClose }: RulesSheetProps) {
  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="House rules"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={styles.sheet}>
        <div className={styles.handle} aria-hidden="true" />

        <div className={styles.scrollArea}>
          <h2 className={styles.sheetTitle}>House Rules</h2>

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>The Deck</h3>
            <p className={styles.body}>
              Standard 52-card deck, no jokers. The deck is shuffled fresh at the start of each player's turn.
              Ace is high.
            </p>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>The Four Stages</h3>
            <ol className={styles.ruleList}>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>1.</span>
                <p className={styles.ruleText}>
                  <strong>Red or Black</strong> — Guess the colour of the first card before it's flipped.
                </p>
              </li>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>2.</span>
                <p className={styles.ruleText}>
                  <strong>Higher or Lower</strong> — A second card is dealt. Guess whether it's higher or lower than the first.
                </p>
              </li>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>3.</span>
                <p className={styles.ruleText}>
                  <strong>Inside or Outside</strong> — A third card is dealt. Guess whether its rank falls strictly between the first two cards, or outside them.
                </p>
              </li>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>4.</span>
                <p className={styles.ruleText}>
                  <strong>Pick the Suit</strong> — A fourth card is dealt. Guess its suit. Get it right and you ride the bus.
                </p>
              </li>
            </ol>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Tie Rules</h3>
            <div className={styles.tieNote}>
              <p className={styles.tieText}>
                Higher or Lower — same rank is a drink.
              </p>
            </div>
            <div className={styles.tieNote} style={{ marginTop: 'var(--space-2)' }}>
              <p className={styles.tieText}>
                Inside or Outside — landing on either card is a drink. Inside means strictly between.
              </p>
            </div>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Drinking</h3>
            <p className={styles.body}>
              Miss any stage and you drink. The screen will tell you what happened and what you owe.
              Pass the phone and the next player takes their turn.
            </p>
          </div>
        </div>

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
          >
            Back to the table
          </button>
        </footer>
      </div>
    </div>
  );
}
