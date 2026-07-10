import { useState, useRef } from 'react';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  type GameState,
  type GameAction,
} from '@ridemybus/game-core';
import styles from './RosterScreen.module.css';

export interface RosterScreenProps {
  state: GameState;
  dispatch: (a: GameAction) => void;
  onOpenRules: () => void;
  onExit?: () => void;
}

export function RosterScreen({ state, dispatch, onOpenRules, onExit }: RosterScreenProps) {
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function handleAdd() {
    const name = inputValue.trim();
    if (!name || state.players.length >= MAX_PLAYERS) return;
    dispatch({ type: 'ADD_PLAYER', name });
    setInputValue('');
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      handleAdd();
    }
  }

  const canAdd = state.players.length < MAX_PLAYERS;
  const canStart = state.players.length >= MIN_PLAYERS && state.players.length <= MAX_PLAYERS;

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <h1 className={styles.title}>Ride the Bus</h1>
        <p className={styles.subtitle}>Who's playing tonight?</p>
      </header>

      <div className={styles.addRow}>
        <input
          ref={inputRef}
          type="text"
          className={styles.nameInput}
          placeholder="Player name"
          value={inputValue}
          onChange={e => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={32}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          disabled={!canAdd}
          aria-label="Player name"
        />
        <button
          type="button"
          className={styles.addBtn}
          onClick={handleAdd}
          disabled={!canAdd || inputValue.trim().length === 0}
          aria-label="Add player"
        >
          Add
        </button>
      </div>

      {state.players.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyText}>Add 2–6 players to deal the first hand.</p>
        </div>
      ) : (
        <ul className={styles.playerList} aria-label="Players">
          {state.players.map(player => (
            <li key={player.id} className={styles.playerRow}>
              <span className={styles.playerName}>{player.name}</span>
              <button
                type="button"
                className={styles.removeBtn}
                onClick={() => dispatch({ type: 'REMOVE_PLAYER', id: player.id })}
                aria-label={`Remove ${player.name}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.startBtn}
          onClick={() => dispatch({ type: 'START_GAME' })}
          disabled={!canStart}
        >
          Deal the first hand
        </button>
        <button
          type="button"
          className={styles.rulesBtn}
          onClick={onOpenRules}
        >
          House rules
        </button>
        {onExit && <button type="button" className={styles.rulesBtn} onClick={onExit}>
          Back to home
        </button>}
      </footer>
    </div>
  );
}
