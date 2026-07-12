import { describe, expect, it } from 'vitest';
import type { Card, GameDependencies, GameState } from '@ridemybus/game-core';
import { PROTOCOL_VERSION, type CommandEnvelope } from '@ridemybus/protocol';
import { applyRoomCommand } from '../src/room/commands';
import type { StoredRoom } from '../src/room/state';

const now = 10_000;
const aliceId = 'alice';
const bobId = 'bob';
const spectatorId = 'spectator';
const cards: Card[] = [
  { id: '2S', rank: 2, suit: 'spades' }, { id: '2H', rank: 2, suit: 'hearts' },
  { id: '3S', rank: 3, suit: 'spades' }, { id: '4H', rank: 4, suit: 'hearts' },
  { id: '5D', rank: 5, suit: 'diamonds' }, { id: '6C', rank: 6, suit: 'clubs' },
  { id: '7S', rank: 7, suit: 'spades' }, { id: '8H', rank: 8, suit: 'hearts' },
  { id: '9D', rank: 9, suit: 'diamonds' }, { id: '10C', rank: 10, suit: 'clubs' },
  { id: 'JS', rank: 11, suit: 'spades' }, { id: 'QH', rank: 12, suit: 'hearts' },
  { id: 'KD', rank: 13, suit: 'diamonds' }, { id: 'AC', rank: 14, suit: 'clubs' },
];
const deps: GameDependencies = { createPlayerId: () => 'unused', createDeck: () => cards };

function game(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: 'playing', players: [{ id: aliceId, name: 'Alice' }, { id: bobId, name: 'Bob' }],
    activePlayer: 0, deck: cards, dealCursor: 0, revealed: [], stage: 0, stageResult: null,
    hands: {}, pyramid: [], flipIndex: 0, busRiderId: null, busDeck: [], busCursor: 0,
    busRevealed: [], busStage: 0, busResult: null, busDrinks: 0,
    ...overrides,
  };
}

function room(overrides: Partial<StoredRoom> = {}): StoredRoom {
  const seat = (id: string, name: string, joinedAt: number) => ({ id, name, joinedAt,
    reconnectTokenHash: `${id}-hash`, socketId: `${id}-socket`, offlineSince: null, pauseVisibleAt: null });
  return {
    schemaVersion: 1, protocolVersion: PROTOCOL_VERSION, code: 'ABC234', status: 'active', revision: 7,
    hostSeatId: aliceId, seats: [seat(aliceId, 'Alice', 1), seat(bobId, 'Bob', 2), seat(spectatorId, 'Spectator', 3)],
    game: game(), tickets: [], processedCommands: [], updatedAt: 1, expiresAt: 2, expiredAt: null,
    ...overrides,
  };
}

function command(clientCommandId: string, action: CommandEnvelope['action'], expectedRevision = 7): CommandEnvelope {
  return { type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId, expectedRevision, action };
}

const guessCommand = command('guess-1', { type: 'guess', guess: 'red' });
const pyramid = [[{ card: cards[0], row: 0, flipped: true, laidBy: [] }]];
const pyramidRoom = room({ game: game({ phase: 'pyramid', hands: { [aliceId]: [cards[1]], [bobId]: [cards[1]] }, pyramid }) });
const aliceLay = command('alice-lay', { type: 'lay_down', pyramidCardId: '2S', cardId: '2H', targetId: bobId });
const bobLay = command('bob-lay', { type: 'lay_down', pyramidCardId: '2S', cardId: '2H', targetId: aliceId });
const nextPyramid = command('next', { type: 'next_pyramid' });

describe('applyRoomCommand', () => {
  it('rejects a spectator guess without changing revision', () => {
    const result = applyRoomCommand(room(), spectatorId, guessCommand, deps, now);
    expect(result).toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });
    expect(result.room.revision).toBe(room().revision);
  });

  it('returns the first outcome for a duplicate command id', () => {
    const first = applyRoomCommand(room(), aliceId, guessCommand, deps, now);
    if (!first.ok) throw new Error('first command must pass');
    const second = applyRoomCommand(first.room, aliceId, guessCommand, deps, now + 1);
    expect(second).toMatchObject({ ok: true, duplicate: true, revision: first.revision });
  });

  it('does not reconsider a previously rejected command id', () => {
    const first = applyRoomCommand(room(), spectatorId, guessCommand, deps, now);
    expect(first).toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });
    const second = applyRoomCommand(first.room, spectatorId, guessCommand, deps, now + 1);
    expect(second).toMatchObject({ ok: false, duplicate: true, code: 'ACTION_FORBIDDEN' });
  });

  it('accepts two valid lay-downs based on the same global revision', () => {
    const first = applyRoomCommand(pyramidRoom, aliceId, aliceLay, deps, now);
    if (!first.ok) throw new Error('Alice lay must pass');
    const second = applyRoomCommand(first.room, bobId, bobLay, deps, now + 1);
    expect(second.ok).toBe(true);
  });

  it('rejects a lay-down processed after the host advances', () => {
    const advanced = applyRoomCommand(pyramidRoom, aliceId, nextPyramid, deps, now);
    if (!advanced.ok) throw new Error('advance must pass');
    expect(applyRoomCommand(advanced.room, aliceId, aliceLay, deps, now + 1))
      .toMatchObject({ ok: false, code: 'ACTION_STALE' });
  });

  it('rejects pyramid progression when the authoritative cursor is out of range', () => {
    const exhausted = room({ game: game({
      phase: 'pyramid', pyramid, flipIndex: 1,
      hands: { [aliceId]: [], [bobId]: [] },
    }) });
    expect(applyRoomCommand(exhausted, aliceId, command('past-end', { type: 'next_pyramid' }), deps, now))
      .toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });
  });

  it('rejects assigning pyramid drinks to the acting player', () => {
    const selfTarget = { ...aliceLay, action: { ...aliceLay.action, targetId: aliceId } } as CommandEnvelope;
    expect(applyRoomCommand(pyramidRoom, aliceId, selfTarget, deps, now))
      .toMatchObject({ ok: false, code: 'ACTION_INVALID' });
  });

  it('rejects strict-protocol violations without treating them as parsed commands', () => {
    const malformed = { ...guessCommand, clientCommandId: 'bad', extra: true } as CommandEnvelope;
    const result = applyRoomCommand(room(), aliceId, malformed, deps, now);
    expect(result).toMatchObject({ ok: false, code: 'INVALID_MESSAGE', duplicate: false });
    expect(result.room.processedCommands).toHaveLength(0);
  });

  it('starts with the locked seat roster and injected deck, then supports round transitions', () => {
    const lobby = room({ status: 'lobby', game: null, seats: room().seats.slice(0, 2) });
    const started = applyRoomCommand(lobby, aliceId, command('start', { type: 'start_game' }), deps, now);
    if (!started.ok) throw new Error('start must pass');
    expect(started.room).toMatchObject({ status: 'active', revision: 8, updatedAt: now, expiresAt: now + 86_400_000 });
    expect(started.room.game?.players).toEqual([{ id: aliceId, name: 'Alice' }, { id: bobId, name: 'Bob' }]);
    expect(started.room.game?.deck).toBe(cards);

    const ended = applyRoomCommand(started.room, aliceId, command('end', { type: 'end_round' }, 8), deps, now + 1);
    if (!ended.ok) throw new Error('end must pass');
    expect(ended.room).toMatchObject({ status: 'lobby', game: null });
  });

  it('retains the locked roster on play again and unlocks it on return to lobby', () => {
    const complete = room({ status: 'complete', game: game({ phase: 'gameOver' }), seats: room().seats.slice(0, 2) });
    const replay = applyRoomCommand(complete, aliceId, command('replay', { type: 'play_again' }), deps, now);
    if (!replay.ok) throw new Error('replay must pass');
    expect(replay.room.status).toBe('active');
    expect(replay.room.game?.players.map(player => player.id)).toEqual([aliceId, bobId]);

    const returned = applyRoomCommand(complete, aliceId, command('lobby', { type: 'return_lobby' }), deps, now);
    if (!returned.ok) throw new Error('return must pass');
    expect(returned.room).toMatchObject({ status: 'lobby', game: null });
  });

  it('keeps only 50 complete outcomes per seat and never increments revision for rejection', () => {
    let current = room();
    for (let index = 0; index < 51; index += 1) {
      const rejected = applyRoomCommand(current, spectatorId, command(`forbidden-${index}`, { type: 'guess', guess: 'red' }), deps, now + index);
      expect(rejected.ok).toBe(false);
      current = rejected.room;
    }
    expect(current.revision).toBe(7);
    const records = current.processedCommands.filter(record => record.seatId === spectatorId);
    expect(records).toHaveLength(50);
    expect(records[0]).toMatchObject({ clientCommandId: 'forbidden-1', ok: false, code: 'ACTION_FORBIDDEN' });
  });

  it('rejects a guess that does not belong to the current stage', () => {
    const invalidGuess = command('wrong-kind', { type: 'guess', guess: 'higher' });
    expect(applyRoomCommand(room(), aliceId, invalidGuess, deps, now))
      .toMatchObject({ ok: false, code: 'ACTION_INVALID' });
  });

  it('lets the rider answer bus questions but not the host or spectators', () => {
    const busRoom = room({ game: game({ phase: 'bus', busRiderId: bobId, busDeck: cards }) });
    const busGuess = command('bus-guess', { type: 'bus_guess', guess: 'black' });

    expect(applyRoomCommand(busRoom, aliceId, busGuess, deps, now)) // host
      .toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });
    expect(applyRoomCommand(busRoom, spectatorId, busGuess, deps, now))
      .toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });

    const guessed = applyRoomCommand(busRoom, bobId, busGuess, deps, now);
    if (!guessed.ok) throw new Error('rider guess must pass');
    expect(guessed.room.game?.busResult).toEqual({ correct: true, drinks: 0 }); // 2S is black
  });

  it('rejects a bus guess that does not belong to the current question', () => {
    const busRoom = room({ game: game({ phase: 'bus', busRiderId: bobId, busDeck: cards, busStage: 1 }) });
    expect(applyRoomCommand(busRoom, bobId, command('bus-wrong-kind', { type: 'bus_guess', guess: 'red' }), deps, now))
      .toMatchObject({ ok: false, code: 'ACTION_INVALID' });
  });

  it('rejects a second bus guess while the result is pending', () => {
    const busRoom = room({ game: game({
      phase: 'bus', busRiderId: bobId, busDeck: cards, busCursor: 1,
      busRevealed: [cards[0]], busResult: { correct: true, drinks: 0 },
    }) });
    expect(applyRoomCommand(busRoom, bobId, command('bus-pending', { type: 'bus_guess', guess: 'red' }), deps, now))
      .toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' }); // policy only allows bus_advance now
  });

  it('removes credentials belonging to a removed lobby player', () => {
    const lobby = room({
      status: 'lobby', game: null, seats: room().seats.slice(0, 2),
      tickets: [{ seatId: bobId, tokenHash: 'bob-ticket', expiresAt: now + 100 }],
      processedCommands: [{ seatId: bobId, clientCommandId: 'bob-old', processedAt: 1 }],
    });
    const result = applyRoomCommand(lobby, aliceId, command('remove', { type: 'remove_player', seatId: bobId }), deps, now);
    if (!result.ok) throw new Error('remove must pass');
    expect(result.room.tickets).toEqual([]);
    expect(result.room.processedCommands.some(record => record.seatId === bobId)).toBe(false);
  });
});
