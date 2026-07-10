import { describe, expect, it } from 'vitest';
import {
  CommandEnvelopeSchema,
  CreateRoomRequestSchema,
  PyramidCardViewSchema,
  PROTOCOL_VERSION,
  RoomErrorCodeSchema,
} from './index';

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
      action: { type: 'flip_bus', busIndex: 0, deck: ['AS'] },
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
});
