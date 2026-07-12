import { useEffect, useReducer, useState } from 'react';
import { initialState } from '@ridemybus/game-core';
import type { GameUiActions } from '../game-ui/types';
import { projectLocalGame } from '../game-ui/localProjection';
import { browserGameReducer } from './browserGameReducer';
import { RosterScreen } from '../screens/RosterScreen';
import { GameScreen } from '../screens/GameScreen';
import { PyramidScreen } from '../screens/PyramidScreen';
import { BusScreen } from '../screens/BusScreen';
import { GameOverScreen } from '../screens/GameOverScreen';
import { RulesSheet } from '../screens/RulesSheet';

export interface LocalGameAppProps {
  onExit?: () => void;
  onSafeUpdateChange?: (safe: boolean) => void;
}

export function LocalGameApp({ onExit, onSafeUpdateChange }: LocalGameAppProps) {
  const [state, dispatch] = useReducer(browserGameReducer, initialState);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    const onFelt = state.phase === 'playing' || state.phase === 'pyramid' || state.phase === 'bus';
    const colour = onFelt ? 'var(--felt-deep)' : 'var(--mahogany)';
    document.documentElement.style.backgroundColor = colour;
    document.body.style.backgroundColor = colour;
  }, [state.phase]);

  useEffect(() => {
    onSafeUpdateChange?.(state.phase === 'roster' || state.phase === 'gameOver');
    return () => onSafeUpdateChange?.(false);
  }, [onSafeUpdateChange, state.phase]);

  const actions: GameUiActions = {
    beginTurn: () => dispatch({ type: 'BEGIN_TURN' }),
    guess: guess => dispatch({ type: 'GUESS', guess }),
    advanceStage: () => dispatch({ type: 'ADVANCE_STAGE' }),
    flipPyramid: () => dispatch({ type: 'FLIP_PYRAMID' }),
    layDown: (_pyramidCardId, playerId, cardId, targetId) => dispatch({
      type: 'LAY_DOWN', playerId, cardId, targetId,
    }),
    nextPyramid: () => dispatch({ type: 'NEXT_PYRAMID' }),
    busGuess: guess => dispatch({ type: 'BUS_GUESS', guess }),
    busAdvance: () => dispatch({ type: 'BUS_ADVANCE' }),
    playAgain: () => dispatch({ type: 'PLAY_AGAIN' }),
    returnLobby: () => dispatch({ type: 'RESET' }),
    endRound: () => dispatch({ type: 'RESET' }),
  };
  const controllablePlayerIds = state.players.map(player => player.id);
  const utilityAction = {
    label: 'End game' as const,
    onActivate: () => {
      if (window.confirm('End this game and return home?')) onExit?.();
    },
  };
  const openRules = () => setRulesOpen(true);

  return <>
    {state.phase === 'roster' && (
      <RosterScreen state={state} dispatch={dispatch} onOpenRules={openRules} onExit={onExit} />
    )}
    {state.phase !== 'roster' && (() => {
      const view = projectLocalGame(state);
      switch (view.phase) {
        case 'handoff':
        case 'playing':
          return <GameScreen view={view} actions={actions} controllablePlayerIds={controllablePlayerIds} utilityAction={utilityAction} onOpenRules={openRules} />;
        case 'pyramid':
          return <PyramidScreen view={view} actions={actions} controllablePlayerIds={controllablePlayerIds} utilityAction={utilityAction} onOpenRules={openRules} />;
        case 'bus':
          return <BusScreen view={view} actions={actions} controllablePlayerIds={controllablePlayerIds} utilityAction={utilityAction} onOpenRules={openRules} />;
        case 'gameOver':
          return <GameOverScreen view={view} actions={actions} controllablePlayerIds={controllablePlayerIds} onOpenRules={openRules} />;
      }
    })()}
    {rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} />}
  </>;
}
