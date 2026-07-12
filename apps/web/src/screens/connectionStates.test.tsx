import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PROTOCOL_VERSION, type RoomView } from '@ridemybus/protocol';
import { ConnectionOverlay } from './ConnectionOverlay';
import { RoomErrorScreen } from './RoomErrorScreen';
import { isOnlineUpdateSafe } from '../online/OnlineApp';

const view = (mode: 'grace' | 'blocked'): RoomView => ({
  protocolVersion: PROTOCOL_VERSION, roomCode: 'ABC234', revision: 1, status: 'active', selfSeatId: 'alice', hostSeatId: 'alice',
  seats: [{ id: 'alice', name: 'Alice', connected: true }, { id: 'bob', name: 'Bob', connected: false }],
  pause: { active: true, mode, offlineSeatIds: ['bob'] }, allowedActions: ['end_round'], game: null,
});

it('moves from grace status to a named blocked overlay', () => {
  const { rerender } = render(<ConnectionOverlay view={view('grace')} connectionStatus="connected" />);
  expect(screen.getByRole('status')).toHaveTextContent('Connection interrupted');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  rerender(<ConnectionOverlay view={view('blocked')} connectionStatus="connected" />);
  expect(screen.getByRole('dialog')).toHaveTextContent('Bob is offline');
});

it('blocks over the retained view while reconnecting and clears afterward', () => {
  const stable = { ...view('grace'), pause: { active: false, mode: 'grace' as const, offlineSeatIds: [] } };
  const { rerender } = render(<ConnectionOverlay view={stable} connectionStatus="reconnecting" />);
  expect(screen.getByRole('dialog')).toHaveTextContent('Reconnecting…');
  rerender(<ConnectionOverlay view={stable} connectionStatus="connected" />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each([['ROOM_EXPIRED', 'Room expired'], ['CLIENT_UPDATE_REQUIRED', 'Update required']] as const)(
  'renders %s as a terminal state', (code, heading) => {
    render(<RoomErrorScreen code={code} onHome={() => undefined} onUpdate={() => undefined} />);
    expect(screen.getByRole('heading')).toHaveTextContent(heading);
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
  },
);

it('allows deferred updates only in online lobby and game-over states', () => {
  expect(isOnlineUpdateSafe({ ...view('grace'), status: 'lobby' })).toBe(true);
  expect(isOnlineUpdateSafe({ ...view('grace'), pause: { active: false, mode: 'grace', offlineSeatIds: [] }, game: { phase: 'gameOver', rider: null, nobodyRode: true, busDrinks: null } })).toBe(true);
  expect(isOnlineUpdateSafe(view('grace'))).toBe(false);
});
