import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, type RoomView } from '@ridemybus/protocol';
import type { OnlineApi } from '../online/api';
import { canSendLobbyCommands, OnlineApp } from '../online/OnlineApp';
import { loadSession, saveSession } from '../online/sessionStore';
import { LobbyScreen } from './LobbyScreen';

const hostView = (overrides: Partial<RoomView> = {}): RoomView => ({
  protocolVersion: PROTOCOL_VERSION,
  roomCode: 'ABC234',
  revision: 0,
  status: 'lobby',
  selfSeatId: 'seat-host',
  hostSeatId: 'seat-host',
  seats: [
    { id: 'seat-host', name: 'Alice', connected: true },
    { id: 'seat-guest', name: 'Bob', connected: true },
  ],
  pause: { active: false, mode: 'grace', offlineSeatIds: [] },
  allowedActions: ['rename_self', 'remove_player', 'start_game'],
  game: null,
  ...overrides,
});

const response = { protocolVersion: PROTOCOL_VERSION, roomCode: 'ABC234', seatId: 'seat-host', reconnectToken: 'host-secret', view: hostView() };

function fakeApi(overrides: Partial<OnlineApi> = {}): OnlineApi {
  return {
    createRoom: vi.fn().mockResolvedValue(response),
    joinRoom: vi.fn().mockResolvedValue({ ...response, seatId: 'seat-guest', reconnectToken: 'guest-secret', view: hostView({ selfSeatId: 'seat-guest', allowedActions: ['rename_self'] }) }),
    requestSocketTicket: vi.fn().mockImplementation(() => new Promise(() => {})),
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('navigator', { ...window.navigator });
});

describe('online room setup', () => {
  it('creates a room, stores its credential, and shows the lobby code', async () => {
    const api = fakeApi();
    render(<OnlineApp api={api} initialRoute={{ kind: 'create' }} onExit={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/display name/i), 'Alice');
    await userEvent.click(screen.getByRole('button', { name: /create room/i }));
    expect(await screen.findByText('ABC234')).toBeInTheDocument();
    expect(loadSession('ABC234')?.reconnectToken).toBe('host-secret');
    expect(window.location.search).toBe('?room=ABC234');
    expect(screen.getByRole('button', { name: /start game/i })).toBeDisabled();
  });

  it('keeps the credential when leaving so the reserved seat can reconnect', async () => {
    const onExit = vi.fn();
    render(<OnlineApp api={fakeApi()} initialRoute={{ kind: 'create' }} onExit={onExit} />);
    await userEvent.type(screen.getByLabelText(/display name/i), 'Alice');
    await userEvent.click(screen.getByRole('button', { name: /create room/i }));
    await userEvent.click(await screen.findByRole('button', { name: /leave room/i }));
    expect(onExit).toHaveBeenCalledOnce();
    expect(loadSession('ABC234')?.reconnectToken).toBe('host-secret');
  });

  it('normalizes a manual room code and joins', async () => {
    const api = fakeApi();
    render(<OnlineApp api={api} initialRoute={{ kind: 'join' }} onExit={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/room code/i), 'ab-c 234');
    await userEvent.type(screen.getByLabelText(/display name/i), 'Bob');
    await userEvent.click(screen.getByRole('button', { name: /^join room$/i }));
    await waitFor(() => expect(api.joinRoom).toHaveBeenCalledWith('ABC234', 'Bob'));
  });

  it('uses an existing deep-link session before asking for a name', async () => {
    saveSession({ roomCode: 'ABC234', seatId: 'seat-host', reconnectToken: 'secret' });
    render(<OnlineApp api={fakeApi()} initialRoute={{ kind: 'room', roomCode: 'ABC234' }} onExit={vi.fn()} />);
    expect(screen.getByText(/connecting to abc234/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/display name/i)).not.toBeInTheDocument();
  });

  it('fixes the room code when a deep link has no saved session', () => {
    render(<OnlineApp api={fakeApi()} initialRoute={{ kind: 'room', roomCode: 'ABC234' }} onExit={vi.fn()} />);
    expect(screen.getByLabelText(/room code/i)).toHaveValue('ABC234');
    expect(screen.getByLabelText(/room code/i)).toBeDisabled();
  });

  it.each([
    ['NAME_TAKEN', 'That name is already in use in this room.'],
    ['ROOM_FULL', 'That room is already full.'],
    ['ROOM_LOCKED', 'That game has already started.'],
  ])('announces %s join errors', async (code, message) => {
    const api = fakeApi({ joinRoom: vi.fn().mockRejectedValue({ code }) });
    render(<OnlineApp api={api} initialRoute={{ kind: 'join' }} onExit={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/room code/i), 'ABC234');
    await userEvent.type(screen.getByLabelText(/display name/i), 'Bob');
    await userEvent.click(screen.getByRole('button', { name: /^join room$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});

describe('lobby', () => {
  it('blocks commands while reconnecting even when the last snapshot remains visible', () => {
    expect(canSendLobbyCommands({ status: 'reconnecting', view: hostView() })).toBe(false);
    expect(canSendLobbyCommands({ status: 'connected', view: hostView() })).toBe(true);
  });

  it('shows host controls only when allowed by the snapshot', () => {
    render(<LobbyScreen view={hostView({ selfSeatId: 'seat-guest', allowedActions: ['rename_self'] })} command={vi.fn()} onLeave={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /start game/i })).not.toBeInTheDocument();
    expect(screen.getByText('Host')).toBeInTheDocument();
  });

  it('disables starting until every player is connected', () => {
    const view = hostView({ seats: [{ id: 'seat-host', name: 'Alice', connected: true }, { id: 'seat-guest', name: 'Bob', connected: false }] });
    render(<LobbyScreen view={view} command={vi.fn()} onLeave={vi.fn()} />);
    expect(screen.getByRole('button', { name: /start game/i })).toBeDisabled();
    expect(screen.getByText('Offline')).toBeInTheDocument();
  });

  it('sends only snapshot-authorized lobby commands', async () => {
    const command = vi.fn();
    render(<LobbyScreen view={hostView()} command={command} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /remove bob/i }));
    await userEvent.click(screen.getByRole('button', { name: /start game/i }));
    fireEvent.change(screen.getByLabelText(/your display name/i), { target: { value: 'Alicia' } });
    await userEvent.click(screen.getByRole('button', { name: /save name/i }));
    expect(command).toHaveBeenNthCalledWith(1, { type: 'remove_player', seatId: 'seat-guest' });
    expect(command).toHaveBeenNthCalledWith(2, { type: 'start_game' });
    expect(command).toHaveBeenNthCalledWith(3, { type: 'rename_self', name: 'Alicia' });
  });

  it('falls back to copying the invite link when native sharing is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<LobbyScreen view={hostView()} command={vi.fn()} onLeave={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /share invite/i }));
    expect(writeText).toHaveBeenCalledWith('https://strikeadeal.github.io/Ridemybus/?room=ABC234');
    expect(screen.getByRole('status')).toHaveTextContent(/copied/i);
  });

  it('renders a six-player room and lets the current device leave', async () => {
    const onLeave = vi.fn();
    const seats = Array.from({ length: 6 }, (_, index) => ({ id: `seat-${index}`, name: `Player ${index + 1}`, connected: true }));
    render(<LobbyScreen view={hostView({ selfSeatId: 'seat-0', hostSeatId: 'seat-0', seats })} command={vi.fn()} onLeave={onLeave} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    await userEvent.click(screen.getByRole('button', { name: /leave room/i }));
    expect(onLeave).toHaveBeenCalledOnce();
  });
});
