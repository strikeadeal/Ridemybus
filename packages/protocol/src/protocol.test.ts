import { describe, expect, it } from 'vitest';
import {
  CommandEnvelopeSchema,
  BusGameViewSchema,
  CreateRoomRequestSchema,
  PyramidCardViewSchema,
  PyramidGameViewSchema,
  PROTOCOL_VERSION,
  RoomErrorCodeSchema,
  RoomViewSchema,
} from './index';

const aceOfSpades = { id: 'AS', rank: 14 as const, suit: 'spades' as const };

function playingRoom(selfSeatId: string, cards: (typeof aceOfSpades | null)[], revealedCount: number) {
  return {
    protocolVersion: PROTOCOL_VERSION,
    roomCode: 'ABC234',
    revision: 4,
    status: 'active',
    selfSeatId,
    hostSeatId: 'seat-1',
    seats: [
      { id: 'seat-1', name: 'Alice', connected: true },
      { id: 'seat-2', name: 'Bob', connected: true },
    ],
    pause: { active: false, mode: 'grace', offlineSeatIds: [] },
    allowedActions: [],
    game: {
      phase: 'playing',
      activePlayerId: 'seat-1',
      activePlayerName: 'Alice',
      stage: 0,
      stageId: 'colour',
      cards,
      revealedCount,
      stageResult: null,
      ownHand: [],
    },
  };
}

function hiddenPyramidCard(row: number) {
  return { card: null, row, flipped: false, laidBy: [] };
}

function pyramidView() {
  return {
    phase: 'pyramid',
    players: [
      { id: 'seat-1', name: 'Alice' },
      { id: 'seat-2', name: 'Bob' },
    ],
    hands: { 'seat-1': [], 'seat-2': [] },
    pyramid: [
      Array.from({ length: 5 }, () => hiddenPyramidCard(0)),
      Array.from({ length: 4 }, () => hiddenPyramidCard(1)),
      Array.from({ length: 3 }, () => hiddenPyramidCard(2)),
      Array.from({ length: 2 }, () => hiddenPyramidCard(3)),
      [hiddenPyramidCard(4)],
    ],
    flipIndex: 0,
  };
}

describe('room protocol', () => {
  it('parses a versioned guess command', () => {
    expect(CommandEnvelopeSchema.parse({
      type: 'command',
      protocolVersion: PROTOCOL_VERSION,
      clientCommandId: 'cmd-1',
      expectedRevision: 4,
      action: { type: 'guess', guess: 'red' },
    }).action).toEqual({ type: 'guess', guess: 'red' });
  });

  it('rejects unknown command fields', () => {
    expect(() => CommandEnvelopeSchema.parse({
      type: 'command',
      protocolVersion: PROTOCOL_VERSION,
      clientCommandId: 'cmd-1',
      expectedRevision: 4,
      action: { type: 'bus_guess', guess: 'red', deck: ['AS'] },
    })).toThrow();
  });

  it('parses a bus guess command', () => {
    expect(CommandEnvelopeSchema.parse({
      type: 'command',
      protocolVersion: PROTOCOL_VERSION,
      clientCommandId: 'cmd-2',
      expectedRevision: 4,
      action: { type: 'bus_guess', guess: 'hearts' },
    }).action).toEqual({ type: 'bus_guess', guess: 'hearts' });
  });

  it('keeps hidden pyramid identifiers out of progression commands', () => {
    const envelope = {
      type: 'command', protocolVersion: PROTOCOL_VERSION,
      clientCommandId: 'cmd-pyramid', expectedRevision: 4,
    } as const;
    expect(CommandEnvelopeSchema.parse({ ...envelope, action: { type: 'flip_pyramid' } }).action)
      .toEqual({ type: 'flip_pyramid' });
    expect(CommandEnvelopeSchema.parse({ ...envelope, action: { type: 'next_pyramid' } }).action)
      .toEqual({ type: 'next_pyramid' });
    expect(() => CommandEnvelopeSchema.parse({
      ...envelope,
      action: { type: 'flip_pyramid', pyramidCardId: 'secret-card' },
    })).toThrow();
  });

  it('normalizes no input at the schema boundary', () => {
    expect(() => CreateRoomRequestSchema.parse({
      protocolVersion: PROTOCOL_VERSION,
      displayName: '   ',
    })).toThrow();
  });

  it('contains stable public error codes', () => {
    expect(RoomErrorCodeSchema.parse('ACTION_STALE')).toBe('ACTION_STALE');
    expect(RoomErrorCodeSchema.parse('CODE_IN_USE')).toBe('CODE_IN_USE');
  });

  it('rejects a secret card identity in an unflipped pyramid slot', () => {
    expect(() => PyramidCardViewSchema.parse({
      card: { id: 'AS', rank: 14, suit: 'spades' },
      row: 0,
      flipped: false,
      laidBy: [],
    })).toThrow();
  });

  it('rejects private lay-down details in an unflipped pyramid slot', () => {
    expect(() => PyramidCardViewSchema.parse({
      card: null,
      row: 0,
      flipped: false,
      laidBy: [{
        playerId: 'seat-1',
        card: { id: 'AS', rank: 14, suit: 'spades' },
        targetId: 'seat-2',
      }],
    })).toThrow();
  });

  it('rejects a card identity leaked to a playing spectator', () => {
    expect(() => RoomViewSchema.parse(playingRoom(
      'seat-2',
      [aceOfSpades, null, null, null],
      1,
    ))).toThrow();
  });

  it('rejects active-player cards that disagree with revealedCount', () => {
    expect(() => RoomViewSchema.parse(playingRoom(
      'seat-1',
      [aceOfSpades, null, null, null],
      2,
    ))).toThrow();
  });

  it('accepts owner and spectator cards consistent with revealedCount', () => {
    expect(RoomViewSchema.parse(playingRoom(
      'seat-1',
      [aceOfSpades, null, null, null],
      1,
    )).game?.phase).toBe('playing');
    expect(RoomViewSchema.parse(playingRoom(
      'seat-2',
      [null, null, null, null],
      1,
    )).game?.phase).toBe('playing');
  });

  it('rejects a pyramid view with no player hands', () => {
    expect(() => PyramidGameViewSchema.parse({
      ...pyramidView(),
      hands: {},
    })).toThrow();
  });

  it('rejects a pyramid view with a missing player hand', () => {
    expect(() => PyramidGameViewSchema.parse({
      ...pyramidView(),
      hands: { 'seat-1': [] },
    })).toThrow();
  });

  it('rejects a pyramid view with an extra player hand', () => {
    expect(() => PyramidGameViewSchema.parse({
      ...pyramidView(),
      hands: { 'seat-1': [], 'seat-2': [], 'seat-3': [] },
    })).toThrow();
  });

  it('rejects a pyramid view with the wrong row length', () => {
    const view = pyramidView();
    view.pyramid[0].pop();
    expect(() => PyramidGameViewSchema.parse(view)).toThrow();
  });

  it('accepts an exact pyramid snapshot with every player hand', () => {
    expect(PyramidGameViewSchema.parse(pyramidView()).phase).toBe('pyramid');
  });

  it('accepts a bus view mid-attempt', () => {
    expect(BusGameViewSchema.parse({
      phase: 'bus',
      rider: { id: 'seat-1', name: 'Alice' },
      stage: 1,
      stageId: 'highLow',
      revealed: [aceOfSpades],
      stageResult: null,
      drinks: 2,
    }).stageId).toBe('highLow');
  });

  it('rejects a bus view with more than four revealed cards', () => {
    expect(() => BusGameViewSchema.parse({
      phase: 'bus',
      rider: { id: 'seat-1', name: 'Alice' },
      stage: 3,
      stageId: 'suit',
      revealed: Array.from({ length: 5 }, () => aceOfSpades),
      stageResult: null,
      drinks: 0,
    })).toThrow();
  });
});
