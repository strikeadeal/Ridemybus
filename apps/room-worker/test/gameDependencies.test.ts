import { initialState, type GameDependencies } from '@ridemybus/game-core';
import { PROTOCOL_VERSION, type CommandEnvelope } from '@ridemybus/protocol';
import { describe, expect, it, vi } from 'vitest';
import { applyRoomCommandWithWorkerDependencies } from '../src/room/gameDependencies';
import type { StoredRoom } from '../src/room/state';

function room(): StoredRoom {
  return {
    schemaVersion: 1,
    protocolVersion: PROTOCOL_VERSION,
    code: 'ABC234',
    status: 'lobby',
    revision: 0,
    hostSeatId: 'host',
    seats: [
      { id: 'host', name: 'Alice', reconnectTokenHash: 'host-hash', joinedAt: 0, socketId: 'host-socket', offlineSince: null, pauseVisibleAt: null },
      { id: 'guest', name: 'Bob', reconnectTokenHash: 'guest-hash', joinedAt: 0, socketId: 'guest-socket', offlineSince: null, pauseVisibleAt: null },
    ],
    game: initialState,
    tickets: [],
    processedCommands: [],
    updatedAt: 0,
    expiresAt: 86_400_000,
    expiredAt: null,
  };
}

const start: CommandEnvelope = {
  type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: 'start', expectedRevision: 0, action: { type: 'start_game' },
};

describe('production game dependencies', () => {
  it('uses the secure Worker dependency path by default without calling Math.random', () => {
    const insecureRandom = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('insecure RNG used'); });

    const result = applyRoomCommandWithWorkerDependencies(room(), 'host', start, 1_000);

    expect(result.ok).toBe(true);
    expect(insecureRandom).not.toHaveBeenCalled();
  });

  it('preserves deterministic dependency injection for tests', () => {
    const dependencies: GameDependencies = {
      createPlayerId: vi.fn(() => 'fixed-player'),
      createDeck: vi.fn(() => []),
    };

    applyRoomCommandWithWorkerDependencies(room(), 'host', start, 1_000, dependencies);

    expect(dependencies.createDeck).toHaveBeenCalledOnce();
  });
});
