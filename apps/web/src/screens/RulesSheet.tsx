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
              One shared 52-card deck per round — shuffled once at the start, not reshuffled between turns. Ace is high (14).
            </p>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Phase One — Building Hands</h3>
            <p className={styles.body}>
              Each player takes a turn answering the four stages in order. You keep all four cards as your hand — they carry into Phase Two.
            </p>
            <ol className={styles.ruleList}>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>1.</span>
                <p className={styles.ruleText}>
                  <strong>Red or Black</strong> — Guess the colour of the first card before it's flipped. Right: give 1 drink. Wrong: drink 1.
                </p>
              </li>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>2.</span>
                <p className={styles.ruleText}>
                  <strong>Higher or Lower</strong> — A second card is dealt. Guess whether it ranks higher or lower than the first. Right: give 1 drink. Wrong: drink 1.
                </p>
              </li>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>3.</span>
                <p className={styles.ruleText}>
                  <strong>Inside or Outside</strong> — A third card is dealt. Guess whether its rank falls strictly between your first two cards, or outside them. Right: give 1 drink. Wrong: drink 1.
                </p>
              </li>
              <li className={styles.ruleItem}>
                <span className={styles.ruleNum}>4.</span>
                <p className={styles.ruleText}>
                  <strong>Pick the Suit</strong> — A fourth card is dealt. Guess its suit. Right: give 1 drink. Wrong: drink 1.
                </p>
              </li>
            </ol>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Tie Rules</h3>
            <div className={styles.tieNote}>
              <p className={styles.tieText}>
                Higher or Lower — same rank as the previous card is a drink.
              </p>
            </div>
            <div className={styles.tieNote} style={{ marginTop: 'var(--space-2)' }}>
              <p className={styles.tieText}>
                Inside or Outside — landing exactly on either boundary card is a drink. Inside means strictly between.
              </p>
            </div>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Phase Two — The Pyramid</h3>
            <p className={styles.body}>
              15 cards arranged in a 5-4-3-2-1 pyramid, all face down. The base row (5 cards) is worth 1 drink each; the apex (1 card) is worth 5. Cards are flipped bottom to top, left to right.
            </p>
            <p className={styles.body}>
              When a card is flipped, anyone holding a card of the same rank can lay it down to assign that row's drinks to any other player. Multiple lay-downs on the same pyramid card are allowed — each is its own assignment.
            </p>
            <p className={styles.body}>
              Strategy: saving your matching cards costs you — whoever holds the most cards at the end of Phase Two rides the bus.
            </p>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Phase Three — Riding the Bus</h3>
            <p className={styles.body}>
              The player with the most cards remaining rides the bus. Ties are broken by the highest total rank, then seat order.
            </p>
            <p className={styles.body}>
              The rider answers the four calls in a row from a freshly shuffled deck:
            </p>
            <div className={styles.tieNote}>
              <p className={styles.tieText}>
                Red or Black · Higher or Lower · Inside or Outside · Pick the Suit
              </p>
            </div>
            <p className={styles.body} style={{ marginTop: 'var(--space-3)' }}>
              A wrong answer costs one drink and sends the rider back to question 1 with new cards. Clear all four in a row to get off the bus. When the deck runs low it reshuffles.
            </p>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>If Everyone Empties Their Hand</h3>
            <p className={styles.body}>
              If all players lay down every card during the pyramid, nobody rides the bus. The table cleared out — that's a win.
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
