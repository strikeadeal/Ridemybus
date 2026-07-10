import { LocalGameApp } from './local/LocalGameApp';

/**
 * Orchestration shell. Holds the single source of game state and routes the
 * right screen by phase. The brass rail is a fixed, non-interactive frame that
 * sits over every screen — the table's edge, always present.
 */
export function App() {
  return <LocalGameApp />;
}
