import type { Guess } from '@ridemybus/game-core';
import type { GameView } from '@ridemybus/protocol';
import type { AllowedAction } from '@ridemybus/protocol';

export interface GameUiActions {
  beginTurn?(): void;
  guess?(guess: Guess): void;
  advanceStage?(): void;
  flipPyramid?(): void;
  layDown?(pyramidCardId: string, playerId: string, cardId: string, targetId: string): void;
  nextPyramid?(): void;
  busGuess?(guess: Guess): void;
  busAdvance?(): void;
  playAgain?(): void;
  returnLobby?(): void;
  endRound?(): void;
}

export interface GameUiProps {
  view: GameView;
  actions: GameUiActions;
  controllablePlayerIds: readonly string[];
  disabledActions?: readonly AllowedAction[];
  utilityAction?: {
    label: 'End game' | 'End round' | 'Leave room';
    onActivate(): void;
    disabled?: boolean;
  };
  onOpenRules(): void;
}
