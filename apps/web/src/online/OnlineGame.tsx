import { useState } from 'react';
import type { AllowedAction, CommandAction, RoomView } from '@ridemybus/protocol';
import type { GameUiActions } from '../game-ui/types';
import { GameScreen } from '../screens/GameScreen';
import { PyramidScreen } from '../screens/PyramidScreen';
import { BusScreen } from '../screens/BusScreen';
import { GameOverScreen } from '../screens/GameOverScreen';
import { RulesSheet } from '../screens/RulesSheet';
import styles from './OnlineGame.module.css';

export interface OnlineGameProps {
  view: RoomView;
  command(action: CommandAction): void;
  onLeave(): void;
  pendingActions?: readonly AllowedAction[];
  connectionStatus?: 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'missing-session';
}

export function OnlineGame({ view, command, onLeave, pendingActions = [], connectionStatus = 'connected' }: OnlineGameProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  if (!view.game) return null;
  const allowed = new Set(view.allowedActions);
  const pending = new Set(pendingActions);
  const permitted = (action: AllowedAction) => allowed.has(action);
  const disabledActions = connectionStatus === 'connected'
    ? [...pending]
    : [...allowed];
  const actions: GameUiActions = {
    beginTurn: permitted('begin_turn') ? () => command({ type: 'begin_turn' }) : undefined,
    guess: permitted('guess') ? guess => command({ type: 'guess', guess }) : undefined,
    advanceStage: permitted('advance_stage') ? () => command({ type: 'advance_stage' }) : undefined,
    flipPyramid: permitted('flip_pyramid') ? () => command({ type: 'flip_pyramid' }) : undefined,
    layDown: permitted('lay_down') ? (pyramidCardId, playerId, cardId, targetId) => {
      if (playerId !== view.selfSeatId) return;
      command({ type: 'lay_down', pyramidCardId, cardId, targetId });
    } : undefined,
    nextPyramid: permitted('next_pyramid') ? () => command({ type: 'next_pyramid' }) : undefined,
    flipBus: permitted('flip_bus') ? busIndex => command({ type: 'flip_bus', busIndex }) : undefined,
    nextBus: permitted('next_bus') ? busIndex => command({ type: 'next_bus', busIndex }) : undefined,
    playAgain: permitted('play_again') ? () => command({ type: 'play_again' }) : undefined,
    returnLobby: permitted('return_lobby') ? () => command({ type: 'return_lobby' }) : undefined,
    endRound: permitted('end_round') ? () => command({ type: 'end_round' }) : undefined,
  };
  const isHost = view.selfSeatId === view.hostSeatId;
  const utilityAction = actions.endRound
    ? { label: 'End round' as const, onActivate: actions.endRound, disabled: disabledActions.includes('end_round') }
    : !isHost ? { label: 'Leave room' as const, onActivate: onLeave } : undefined;
  const common = {
    actions,
    disabledActions,
    controllablePlayerIds: allowed.has('lay_down') ? [view.selfSeatId] : [],
    utilityAction,
    onOpenRules: () => setRulesOpen(true),
  };

  let screen;
  switch (view.game.phase) {
    case 'handoff':
    case 'playing':
      screen = <GameScreen {...common} view={view.game} online />;
      break;
    case 'pyramid':
      screen = <PyramidScreen {...common} view={view.game} />;
      break;
    case 'bus':
      screen = <BusScreen {...common} view={view.game} />;
      break;
    case 'gameOver':
      screen = <GameOverScreen {...common} view={view.game} />;
      break;
  }

  const disconnected = connectionStatus !== 'connected';
  const blocked = view.pause.active && view.pause.mode === 'blocked';
  return <>
    {screen}
    {(disconnected || blocked) && (
      <div className={styles.connectionOverlay} role="status" aria-live="polite">
        <div className={styles.connectionCard}>
          <p className={styles.connectionTitle}>{blocked ? 'Game paused' : 'Reconnecting…'}</p>
          <p className={styles.connectionCopy}>
            {blocked ? 'Waiting for everyone to return to the table.' : 'Your latest table is still here. Actions resume once connected.'}
          </p>
          {actions.endRound && <button type="button" className={styles.endRound} disabled={disabledActions.includes('end_round')} onClick={actions.endRound}>End round</button>}
        </div>
      </div>
    )}
    {rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} />}
  </>;
}
