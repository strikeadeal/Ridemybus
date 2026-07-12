import { STAGE_ORDER, type GameState } from '@ridemybus/game-core';
import { GameViewSchema, type GameView } from '@ridemybus/protocol';

export function projectLocalGame(state: GameState): GameView {
  const activePlayer = state.players[state.activePlayer];

  switch (state.phase) {
    case 'roster':
      throw new Error('Roster state has no game view.');
    case 'handoff':
      return GameViewSchema.parse({
        phase: 'handoff',
        activePlayerId: activePlayer?.id ?? 'local-player',
        activePlayerName: activePlayer?.name ?? 'Next player',
        ownHand: state.hands[activePlayer?.id ?? ''] ?? [],
      });
    case 'playing':
      return GameViewSchema.parse({
        phase: 'playing',
        activePlayerId: activePlayer?.id ?? 'local-player',
        activePlayerName: activePlayer?.name ?? 'Player',
        stage: state.stage,
        stageId: STAGE_ORDER[state.stage],
        cards: Array.from({ length: 4 }, (_, index) => state.revealed[index] ?? null),
        revealedCount: state.revealed.length,
        stageResult: state.stageResult,
        ownHand: state.revealed,
      });
    case 'pyramid':
      return GameViewSchema.parse({
        phase: 'pyramid',
        players: state.players,
        hands: state.hands,
        pyramid: state.pyramid.map(row => row.map(item => item.flipped
          ? { ...item, card: item.card }
          : { card: null, row: item.row, flipped: false, laidBy: [] })),
        flipIndex: state.flipIndex,
      });
    case 'bus': {
      const rider = state.players.find(player => player.id === state.busRiderId);
      if (!rider) throw new Error('Bus state requires a rider.');
      return GameViewSchema.parse({
        phase: 'bus',
        rider,
        stage: state.busStage,
        stageId: STAGE_ORDER[state.busStage],
        revealed: state.busRevealed,
        stageResult: state.busResult,
        drinks: state.busDrinks,
      });
    }
    case 'gameOver': {
      const rider = state.players.find(player => player.id === state.busRiderId) ?? null;
      return GameViewSchema.parse({
        phase: 'gameOver',
        rider,
        nobodyRode: rider === null,
        busDrinks: rider === null ? null : state.busDrinks,
      });
    }
  }
}
