import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Card, Rank } from '@ridemybus/game-core';
import { PROTOCOL_VERSION, type CommandAction, type GameView, type PyramidGameView, type RoomView } from '@ridemybus/protocol';
import { OnlineGame } from './OnlineGame';

const card = (id: string, rank: Rank = 7, suit: Card['suit'] = 'hearts'): Card => ({ id, rank, suit });
const seats = [
  { id: 'alice', name: 'Alice', connected: true },
  { id: 'bob', name: 'Bob', connected: true },
];
function room(game: GameView, overrides: Partial<RoomView> = {}): RoomView {
  return {
    protocolVersion: PROTOCOL_VERSION, roomCode: 'ABC234', revision: 1, status: 'active',
    selfSeatId: 'alice', hostSeatId: 'alice', seats,
    pause: { active: false, mode: 'grace', offlineSeatIds: [] },
    allowedActions: [], game, ...overrides,
  };
}

describe('OnlineGame', () => {
  it('lets only the active owner guess and never renders their secret card for a spectator', async () => {
    const command = vi.fn<(action: CommandAction) => void>();
    const spectator = room({ phase: 'playing', activePlayerId: 'alice', activePlayerName: 'Alice', stage: 0, stageId: 'colour', cards: [null, null, null, null], revealedCount: 0, stageResult: null, ownHand: [] }, { selfSeatId: 'bob' });
    const owner = room({ phase: 'playing', activePlayerId: 'alice', activePlayerName: 'Alice', stage: 0, stageId: 'colour', cards: [null, null, null, null], revealedCount: 0, stageResult: null, ownHand: [card('secret', 14, 'spades')] }, { allowedActions: ['guess'] });
    const { rerender } = render(<OnlineGame view={spectator} command={command} onLeave={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Red' })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Ace of Spades');
    rerender(<OnlineGame view={owner} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Red' }));
    expect(command).toHaveBeenCalledWith({ type: 'guess', guess: 'red' });
  });

  it('renders online handoff copy and gates beginning and advancing a turn', async () => {
    const command = vi.fn();
    const handoff = room({ phase: 'handoff', activePlayerId: 'alice', activePlayerName: 'Alice', ownHand: [] }, { selfSeatId: 'bob' });
    const { rerender } = render(<OnlineGame view={handoff} command={command} onLeave={vi.fn()} />);
    expect(screen.getByText('Waiting for Alice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start my turn' })).not.toBeInTheDocument();
    rerender(<OnlineGame view={{ ...handoff, selfSeatId: 'alice', allowedActions: ['begin_turn'] }} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start my turn' }));
    expect(command).toHaveBeenCalledWith({ type: 'begin_turn' });

    const result = room({ phase: 'playing', activePlayerId: 'alice', activePlayerName: 'Alice', stage: 0, stageId: 'colour', cards: [card('shown'), null, null, null], revealedCount: 1, stageResult: { correct: true, drinks: 1 }, ownHand: [card('shown')] }, { allowedActions: ['advance_stage'] });
    rerender(<OnlineGame view={result} command={command} onLeave={vi.fn()} />);
    expect(screen.getByText(/Correct/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next stage' }));
    expect(command).toHaveBeenCalledWith({ type: 'advance_stage' });
  });

  it('keeps host and guest utility actions available during handoff', async () => {
    const command = vi.fn();
    const onLeave = vi.fn();
    const game: GameView = { phase: 'handoff', activePlayerId: 'alice', activePlayerName: 'Alice', ownHand: [] };
    const { rerender } = render(<OnlineGame view={room(game, { selfSeatId: 'bob' })} command={command} onLeave={onLeave} />);
    await userEvent.click(screen.getByRole('button', { name: 'Leave room' }));
    expect(onLeave).toHaveBeenCalledOnce();
    expect(command).not.toHaveBeenCalled();

    rerender(<OnlineGame view={room(game, { allowedActions: ['begin_turn', 'end_round'] })} command={command} onLeave={onLeave} />);
    await userEvent.click(screen.getByRole('button', { name: 'End round' }));
    expect(command).toHaveBeenCalledWith({ type: 'end_round' });
  });

  it('submits only the current player matching card and gives shared progression only to host', async () => {
    const command = vi.fn();
    const hidden = (row: number) => ({ card: null, row, flipped: false as const, laidBy: [] });
    const pyramid = [5, 4, 3, 2, 1].map((length, row) => Array.from({ length }, () => hidden(row))) as unknown as PyramidGameView['pyramid'];
    pyramid[0][0] = { card: card('pyramid-card'), row: 0, flipped: true, laidBy: [] };
    const view = room({ phase: 'pyramid', players: seats.map(({ id, name }) => ({ id, name })), hands: { alice: [card('alice-seven')], bob: [card('bob-seven')] }, pyramid, flipIndex: 0 }, { selfSeatId: 'bob', allowedActions: ['lay_down'] });
    render(<OnlineGame view={view} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /play my 7 of Hearts/i }));
    await userEvent.click(screen.getByRole('button', { name: /Alice/i }));
    expect(command).toHaveBeenCalledWith({ type: 'lay_down', pyramidCardId: 'pyramid-card', cardId: 'bob-seven', targetId: 'alice' });
    expect(screen.queryByRole('button', { name: /play Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next card' })).not.toBeInTheDocument();
  });

  it('lets the rider answer bus questions while others spectate', async () => {
    const command = vi.fn();
    const busGame: GameView = {
      phase: 'bus', rider: { id: 'bob', name: 'Bob' },
      stage: 0, stageId: 'colour', revealed: [], stageResult: null, drinks: 0,
    };
    const { rerender } = render(<OnlineGame view={room(busGame)} command={command} onLeave={vi.fn()} />);
    expect(screen.getByText('Waiting for Bob to call it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Red' })).not.toBeInTheDocument();

    rerender(<OnlineGame view={room(busGame, { selfSeatId: 'bob', allowedActions: ['bus_guess'] })} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Red' }));
    expect(command).toHaveBeenLastCalledWith({ type: 'bus_guess', guess: 'red' });

    const wrongResult: GameView = {
      ...busGame, revealed: [card('bus-one', 7, 'spades')], stageResult: { correct: false, drinks: 1 },
    };
    rerender(<OnlineGame view={room(wrongResult, { selfSeatId: 'bob', allowedActions: ['bus_advance'] })} command={command} onLeave={vi.fn()} />);
    expect(screen.getByText(/Back to question 1/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Draw again' }));
    expect(command).toHaveBeenLastCalledWith({ type: 'bus_advance' });
  });

  it('sends exact host pyramid and completion commands', async () => {
    const command = vi.fn();
    const hidden = (row: number) => ({ card: null, row, flipped: false as const, laidBy: [] });
    const pyramid = [5, 4, 3, 2, 1].map((length, row) => Array.from({ length }, () => hidden(row))) as unknown as PyramidGameView['pyramid'];
    const { rerender } = render(<OnlineGame view={room({ phase: 'pyramid', players: seats.map(({ id, name }) => ({ id, name })), hands: { alice: [], bob: [] }, pyramid, flipIndex: 0 }, { allowedActions: ['flip_pyramid'] })} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Flip this card' }));
    expect(command).toHaveBeenLastCalledWith({ type: 'flip_pyramid' });

    const flippedPyramid = pyramid.map(row => [...row]) as PyramidGameView['pyramid'];
    flippedPyramid[0][0] = { card: card('current'), row: 0, flipped: true, laidBy: [] };
    rerender(<OnlineGame view={room({ phase: 'pyramid', players: seats.map(({ id, name }) => ({ id, name })), hands: { alice: [], bob: [] }, pyramid: flippedPyramid, flipIndex: 0 }, { allowedActions: ['next_pyramid'] })} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(command).toHaveBeenLastCalledWith({ type: 'next_pyramid' });

    rerender(<OnlineGame view={room({ phase: 'gameOver', rider: { id: 'bob', name: 'Bob' }, nobodyRode: false, busDrinks: 2 }, { status: 'complete', allowedActions: ['play_again', 'return_lobby'] })} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Play again' }));
    await userEvent.click(screen.getByRole('button', { name: 'New roster' }));
    expect(command).toHaveBeenCalledWith({ type: 'play_again' });
    expect(command).toHaveBeenCalledWith({ type: 'return_lobby' });
  });

  it('keeps the retained snapshot visible but disables pending actions and overlays blocked pauses', () => {
    const view = room({ phase: 'playing', activePlayerId: 'alice', activePlayerName: 'Alice', stage: 0, stageId: 'colour', cards: [null, null, null, null], revealedCount: 0, stageResult: null, ownHand: [] }, { allowedActions: ['guess'], pause: { active: true, mode: 'blocked', offlineSeatIds: ['bob'] } });
    render(<OnlineGame view={view} command={vi.fn()} pendingActions={['guess']} connectionStatus="reconnecting" onLeave={vi.fn()} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Red' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(/paused/i);
  });
});
