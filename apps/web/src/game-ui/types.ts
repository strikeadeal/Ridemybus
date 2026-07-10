import type { Guess } from '@ridemybus/game-core';
import type { GameView } from '@ridemybus/protocol';

export interface GameUiActions {
  beginTurn?(): void;
  guess?(guess: Guess): void;
  advanceStage?(): void;
  flipPyramid?(pyramidCardId: string): void;
  layDown?(pyramidCardId: string, playerId: string, cardId: string, targetId: string): void;
  nextPyramid?(pyramidCardId: string): void;
  flipBus?(busIndex: number): void;
  nextBus?(busIndex: number): void;
  playAgain?(): void;
  returnLobby?(): void;
  endRound?(): void;
}

export interface GameUiProps {
  view: GameView;
  actions: GameUiActions;
  controllablePlayerIds: readonly string[];
  utilityAction?: {
    label: 'End game' | 'End round' | 'Leave room';
    onActivate(): void;
  };
  onOpenRules(): void;
}
