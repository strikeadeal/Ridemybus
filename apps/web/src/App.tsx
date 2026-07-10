import { useEffect, useReducer, useState } from 'react';
import { initialState } from '@ridemybus/game-core';
import { browserGameReducer } from './local/browserGameReducer';
import { RosterScreen } from './screens/RosterScreen';
import { GameScreen } from './screens/GameScreen';
import { PyramidScreen } from './screens/PyramidScreen';
import { BusScreen } from './screens/BusScreen';
import { GameOverScreen } from './screens/GameOverScreen';
import { RulesSheet } from './screens/RulesSheet';

/**
 * Orchestration shell. Holds the single source of game state and routes the
 * right screen by phase. The brass rail is a fixed, non-interactive frame that
 * sits over every screen — the table's edge, always present.
 */
export function App() {
  const [state, dispatch] = useReducer(browserGameReducer, initialState);
  const [rulesOpen, setRulesOpen] = useState(false);

  const openRules = () => setRulesOpen(true);
  const closeRules = () => setRulesOpen(false);
  const quit = () => dispatch({ type: 'RESET' });

  // iOS standalone paints the safe-area strips (behind the notch / home
  // indicator) with the root background colour, not the fixed content. Match
  // it to the current surface so those strips never read as a stray bar.
  useEffect(() => {
    const onFelt =
      state.phase === 'playing' ||
      state.phase === 'pyramid' ||
      state.phase === 'bus';
    const colour = onFelt ? 'var(--felt-deep)' : 'var(--mahogany)';
    document.documentElement.style.backgroundColor = colour;
    document.body.style.backgroundColor = colour;
  }, [state.phase]);

  return (
    <>
      {state.phase === 'roster' && (
        <RosterScreen state={state} dispatch={dispatch} onOpenRules={openRules} />
      )}

      {(state.phase === 'handoff' || state.phase === 'playing') && (
        <GameScreen
          state={state}
          dispatch={dispatch}
          onOpenRules={openRules}
          onQuit={quit}
        />
      )}

      {state.phase === 'pyramid' && (
        <PyramidScreen
          state={state}
          dispatch={dispatch}
          onOpenRules={openRules}
          onQuit={quit}
        />
      )}

      {state.phase === 'bus' && (
        <BusScreen
          state={state}
          dispatch={dispatch}
          onOpenRules={openRules}
          onQuit={quit}
        />
      )}

      {state.phase === 'gameOver' && (
        <GameOverScreen
          state={state}
          dispatch={dispatch}
        />
      )}

      {rulesOpen && <RulesSheet onClose={closeRules} />}
    </>
  );
}
