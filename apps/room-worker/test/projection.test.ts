import { describe, expect, it } from 'vitest';
import type { Card, GameState } from '@ridemybus/game-core';
import { PROTOCOL_VERSION } from '@ridemybus/protocol';
import { allowedActionsFor } from '../src/room/policy';
import { projectRoom } from '../src/room/projection';
import type { StoredRoom } from '../src/room/state';

const now = 1_000;
const aliceId = 'alice';
const bobId = 'bob';

const cards: Card[] = [
  { id: '2S', rank: 2, suit: 'spades' },
  { id: '3H', rank: 3, suit: 'hearts' },
  { id: '4D', rank: 4, suit: 'diamonds' },
  { id: '5C', rank: 5, suit: 'clubs' },
  { id: '6S', rank: 6, suit: 'spades' },
  { id: '7H', rank: 7, suit: 'hearts' },
  { id: '8D', rank: 8, suit: 'diamonds' },
  { id: '9C', rank: 9, suit: 'clubs' },
  { id: '10S', rank: 10, suit: 'spades' },
  { id: 'JH', rank: 11, suit: 'hearts' },
];

function game(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: 'playing',
    players: [
      { id: aliceId, name: 'Alice' },
      { id: bobId, name: 'Bob' },
    ],
    activePlayer: 1,
    deck: cards,
    dealCursor: 6,
    revealed: cards.slice(4, 6),
    stage: 1,
    stageResult: null,
    hands: { [aliceId]: cards.slice(0, 4) },
    pyramid: [],
    flipIndex: 0,
    busRiderId: null,
    busDeck: [],
    busCursor: 0,
    busRevealed: [],
    busStage: 0,
    busResult: null,
    busDrinks: 0,
    ...overrides,
  };
}

function room(overrides: Partial<StoredRoom> = {}): StoredRoom {
  return {
    schemaVersion: 1,
    protocolVersion: PROTOCOL_VERSION,
    code: 'ABC234',
    status: 'active',
    revision: 7,
    hostSeatId: aliceId,
    seats: [
      {
        id: aliceId,
        name: 'Alice',
        reconnectTokenHash: 'alice-secret',
        joinedAt: 1,
        socketId: 'socket-alice',
        offlineSince: null,
        pauseVisibleAt: null,
      },
      {
        id: bobId,
        name: 'Bob',
        reconnectTokenHash: 'bob-secret',
        joinedAt: 2,
        socketId: 'socket-bob',
        offlineSince: null,
        pauseVisibleAt: null,
      },
    ],
    game: game(),
    tickets: [{ tokenHash: 'ticket-secret', seatId: bobId, expiresAt: 2_000 }],
    processedCommands: [{ seatId: bobId, clientCommandId: 'cmd-secret', processedAt: 3 }],
    updatedAt: 4,
    expiresAt: 5_000,
    expiredAt: null,
    ...overrides,
  };
}

function pyramidRows(flipped = false): GameState['pyramid'] {
  return [5, 4, 3, 2, 1].map((size, row) => Array.from({ length: size }, (_, index) => ({
    card: cards[(row + index) % cards.length],
    row,
    flipped,
    laidBy: [],
  })));
}

describe('projectRoom', () => {
  it('shows Phase One cards only to their owner and omits stored secrets', () => {
    const playingRoom = room();
    const aliceView = projectRoom(playingRoom, aliceId, now);
    const bobView = projectRoom(playingRoom, bobId, now);

    expect(aliceView.game?.phase).toBe('playing');
    if (aliceView.game?.phase !== 'playing' || bobView.game?.phase !== 'playing') {
      throw new Error('expected playing views');
    }

    expect(aliceView.game.ownHand).toEqual(cards.slice(0, 4));
    expect(aliceView.game.cards).toEqual([null, null, null, null]);
    expect(aliceView.game.revealedCount).toBe(2);
    expect(bobView.game.ownHand).toEqual(cards.slice(4, 6));
    expect(bobView.game.cards).toEqual([cards[4], cards[5], null, null]);

    const serialized = JSON.stringify(aliceView);
    for (const card of playingRoom.game!.revealed) expect(serialized).not.toContain(card.id);
    expect(serialized).not.toContain('dealCursor');
    expect(serialized).not.toContain('reconnectTokenHash');
    expect(serialized).not.toContain('ticket-secret');
  });

  it('shows all remaining hands when the pyramid starts and hides face-down cards', () => {
    const pyramidRoom = room({
      game: game({
        phase: 'pyramid',
        hands: { [aliceId]: cards.slice(0, 2), [bobId]: cards.slice(2, 4) },
        pyramid: pyramidRows(),
        flipIndex: 0,
      }),
    });

    const view = projectRoom(pyramidRoom, aliceId, now);
    expect(view.game?.phase).toBe('pyramid');
    if (view.game?.phase !== 'pyramid') throw new Error('expected pyramid');
    expect(view.game.hands[bobId]).toEqual(pyramidRoom.game!.hands[bobId]);
    expect(view.game.pyramid[0][0]).toEqual({ card: null, row: 0, flipped: false, laidBy: [] });
  });

  it('shows spectators the same bus attempt the rider sees, without the deck', () => {
    const busRoom = room({
      game: game({
        phase: 'bus',
        busRiderId: bobId,
        busDeck: cards,
        busCursor: 2,
        busRevealed: cards.slice(0, 2),
        busStage: 1,
        busResult: { correct: false, drinks: 1 },
        busDrinks: 2,
      }),
    });

    const spectatorView = projectRoom(busRoom, aliceId, now);
    expect(spectatorView.game?.phase).toBe('bus');
    if (spectatorView.game?.phase !== 'bus') throw new Error('expected bus');
    expect(spectatorView.game.rider).toEqual({ id: bobId, name: 'Bob' });
    expect(spectatorView.game.revealed).toEqual(cards.slice(0, 2));
    expect(spectatorView.game.stage).toBe(1);
    expect(spectatorView.game.stageId).toBe('highLow');
    expect(spectatorView.game.stageResult).toEqual({ correct: false, drinks: 1 });
    expect(spectatorView.game.drinks).toBe(2);
    expect(projectRoom(busRoom, bobId, now).game).toEqual(spectatorView.game);

    // Undealt bus cards never leave the worker
    const serialized = JSON.stringify(spectatorView);
    for (const card of cards.slice(2)) expect(serialized).not.toContain(`"${card.id}"`);
    expect(spectatorView.seats).toEqual([
      { id: aliceId, name: 'Alice', connected: true },
      { id: bobId, name: 'Bob', connected: true },
    ]);
  });

  it('reports the bus drink tally on the game-over view', () => {
    const overRoom = room({
      game: game({ phase: 'gameOver', busRiderId: bobId, busDrinks: 3 }),
    });
    const view = projectRoom(overRoom, aliceId, now);
    if (view.game?.phase !== 'gameOver') throw new Error('expected gameOver');
    expect(view.game.busDrinks).toBe(3);
    expect(view.game.nobodyRode).toBe(false);
  });

  it('projects grace and blocked pauses from offline seat timing', () => {
    const offlineRoom = room({
      seats: room().seats.map(seat => seat.id === bobId
        ? { ...seat, socketId: null, offlineSince: 900, pauseVisibleAt: 1_100 }
        : seat),
    });

    expect(projectRoom(offlineRoom, aliceId, now).pause).toEqual({
      active: true,
      mode: 'grace',
      offlineSeatIds: [bobId],
    });
    expect(projectRoom(offlineRoom, aliceId, 1_100).pause.mode).toBe('blocked');
  });
});

describe('allowedActionsFor', () => {
  it('gives Phase One controls only to the active player and according to progress', () => {
    const playingRoom = room();
    expect(allowedActionsFor(playingRoom, bobId)).toContain('guess');
    expect(allowedActionsFor(playingRoom, aliceId)).not.toContain('guess');
    expect(allowedActionsFor(playingRoom, aliceId)).toContain('end_round');

    const resolved = room({ game: game({ stageResult: { correct: true, drinks: 1 } }) });
    expect(allowedActionsFor(resolved, bobId)).toContain('advance_stage');
    expect(allowedActionsFor(resolved, bobId)).not.toContain('guess');
  });

  it('enforces lobby host and active-game pause permissions', () => {
    const lobby = room({ status: 'lobby', game: game({ phase: 'roster' }) });
    expect(allowedActionsFor(lobby, aliceId)).toEqual(['rename_self', 'remove_player', 'start_game']);
    expect(allowedActionsFor(lobby, bobId)).toEqual(['rename_self']);

    const paused = room({
      seats: room().seats.map(seat => seat.id === bobId
        ? { ...seat, socketId: null, offlineSince: 900, pauseVisibleAt: 1_100 }
        : seat),
    });
    expect(allowedActionsFor(paused, aliceId)).toEqual(['end_round']);
    expect(allowedActionsFor(paused, bobId)).toEqual([]);
  });

  it('gives pyramid controls to the host and matching holders', () => {
    const pyramidRoom = room({
      game: game({
        phase: 'pyramid',
        hands: { [aliceId]: [cards[0]], [bobId]: [cards[0]] },
        pyramid: pyramidRows(true),
      }),
    });
    expect(allowedActionsFor(pyramidRoom, aliceId)).toEqual(['lay_down', 'next_pyramid', 'end_round']);
    expect(allowedActionsFor(pyramidRoom, bobId)).toEqual(['lay_down']);
  });

  it('limits game-over controls to the host and requires everyone online to replay', () => {
    const complete = room({ status: 'complete', game: game({ phase: 'gameOver' }) });
    expect(allowedActionsFor(complete, aliceId)).toEqual(['play_again', 'return_lobby']);
    expect(allowedActionsFor(complete, bobId)).toEqual([]);

    const disconnected = room({
      status: 'complete',
      game: game({ phase: 'gameOver' }),
      seats: room().seats.map(seat => seat.id === bobId ? { ...seat, socketId: null } : seat),
    });
    expect(allowedActionsFor(disconnected, aliceId)).toEqual(['return_lobby']);
  });
});
