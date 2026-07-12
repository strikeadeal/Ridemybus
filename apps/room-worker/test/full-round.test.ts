import { SELF, env, runInDurableObject } from 'cloudflare:test';
import { buildDeck, type Card } from '@ridemybus/game-core';
import {
  PROTOCOL_VERSION,
  CreateRoomResponseSchema,
  JoinRoomResponseSchema,
  ServerMessageSchema,
  SocketTicketResponseSchema,
  type CommandAction,
  type RoomView,
  type ServerMessage,
} from '@ridemybus/protocol';
import { expect, it } from 'vitest';
import type { RoomObject } from '../src/room/RoomObject';
import type { StoredRoom } from '../src/room/state';

const origin = 'http://localhost:5173';
const headers = { 'content-type': 'application/json', origin };

interface SeatConnection {
  id: string;
  token: string;
  socket: WebSocket;
  messages: ServerMessage[];
  latest: RoomView;
}

class SixSeatRoomHarness {
  readonly seats: SeatConnection[] = [];
  readonly ownerCardIds = new Set<string>();
  readonly phaseOneSpectatorSnapshots: Array<{ receivingSeatId: string; payload: string }> = [];
  roomCode = '';
  initialRevision = 0;
  private commandNumber = 0;
  private readonly deck: Card[];

  private constructor(deck: Card[]) { this.deck = deck; }

  static async create({ deck = buildDeck() }: { deck?: Card[] } = {}) {
    const harness = new SixSeatRoomHarness(deck);
    const createdResponse = await SELF.fetch('https://rooms.test/rooms', {
      method: 'POST', headers, body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: 'Player 1' }),
    });
    const created = CreateRoomResponseSchema.parse(await createdResponse.json());
    harness.roomCode = created.roomCode;
    const credentials = [{ id: created.seatId, token: created.reconnectToken }];
    for (let index = 2; index <= 6; index += 1) {
      const response = await SELF.fetch(`https://rooms.test/rooms/${created.roomCode}/join`, {
        method: 'POST', headers, body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: `Player ${index}` }),
      });
      const joined = JoinRoomResponseSchema.parse(await response.json());
      credentials.push({ id: joined.seatId, token: joined.reconnectToken });
    }
    for (const credential of credentials) await harness.connect(credential);
    await harness.waitUntil(() => harness.seats.every(seat => seat.latest.seats.every(item => item.connected)));
    harness.initialRevision = harness.latestViews[0].revision;
    return harness;
  }

  private async connect(credential: { id: string; token: string }) {
    const ticketResponse = await SELF.fetch(`https://rooms.test/rooms/${this.roomCode}/socket-ticket`, {
      method: 'POST', headers: { origin, authorization: `Bearer ${credential.token}` },
    });
    const ticket = SocketTicketResponseSchema.parse(await ticketResponse.json()).ticket;
    const response = await SELF.fetch(`https://rooms.test/rooms/${this.roomCode}/socket?ticket=${encodeURIComponent(ticket)}`, {
      headers: { origin, upgrade: 'websocket' },
    });
    expect(response.status).toBe(101);
    const socket = response.webSocket!;
    socket.accept();
    const seat = { ...credential, socket, messages: [], latest: undefined as unknown as RoomView };
    socket.addEventListener('message', event => {
      const message = ServerMessageSchema.parse(JSON.parse(String(event.data)));
      seat.messages.push(message);
      if (message.type === 'snapshot') {
        seat.latest = message.view;
        if ((message.view.game?.phase === 'handoff' || message.view.game?.phase === 'playing')
          && message.view.game.activePlayerId !== message.view.selfSeatId) {
          this.phaseOneSpectatorSnapshots.push({
            receivingSeatId: message.view.selfSeatId,
            payload: JSON.stringify(message.view),
          });
        }
      }
    });
    this.seats.push(seat);
    await this.waitUntil(() => Boolean(seat.latest));
  }

  get latestViews() { return this.seats.map(seat => seat.latest); }
  get receivedRoomCodes() { return this.latestViews.map(view => view.roomCode); }

  async getAuthoritativeState(): Promise<StoredRoom> {
    const stub = env.ROOMS.get(env.ROOMS.idFromName(this.roomCode)) as DurableObjectStub<RoomObject>;
    return runInDurableObject(stub, async (_instance, state) => {
      const room = await state.storage.get<StoredRoom>('room:v1');
      if (!room) throw new Error('room state missing');
      return room;
    });
  }

  async start() {
    await this.command(0, { type: 'start_game' });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(this.roomCode)) as DurableObjectStub<RoomObject>;
    await runInDurableObject(stub, async (_instance, state) => {
      const room = await state.storage.get<StoredRoom>('room:v1');
      if (!room?.game) throw new Error('started game state missing');
      await state.storage.put('room:v1', { ...room, game: { ...room.game, deck: this.deck } });
    });
  }

  async completeSequentialPhaseOne() {
    for (let seatIndex = 0; seatIndex < this.seats.length; seatIndex += 1) {
      await this.command(seatIndex, { type: 'begin_turn' });
      const guesses = ['red', 'higher', 'inside', 'spades'] as const;
      for (const guess of guesses) {
        await this.command(seatIndex, { type: 'guess', guess });
        const owner = this.seats[seatIndex].latest;
        if (owner.game?.phase !== 'playing') throw new Error('owner is not playing');
        const revealed = owner.game.cards[owner.game.revealedCount - 1];
        if (!revealed) throw new Error('owner card missing');
        this.ownerCardIds.add(revealed.id);
        await this.command(seatIndex, { type: 'advance_stage' });
      }
    }
  }

  async completePyramid() {
    for (let index = 0; index < 15; index += 1) {
      await this.command(0, { type: 'flip_pyramid' });
      await this.command(0, { type: 'next_pyramid' });
    }
  }

  async setBusDeck(deck: Card[]) {
    const stub = env.ROOMS.get(env.ROOMS.idFromName(this.roomCode)) as DurableObjectStub<RoomObject>;
    await runInDurableObject(stub, async (_instance, state) => {
      const room = await state.storage.get<StoredRoom>('room:v1');
      if (room?.game?.phase !== 'bus') throw new Error('bus state missing');
      await state.storage.put('room:v1', { ...room, game: { ...room.game, busDeck: deck, busCursor: 0 } });
    });
  }

  async completeBus() {
    await this.setBusDeck(buildDeck()); // ordered: 2S, 3S, 4S, 5S, 6S, ...
    const view = this.latestViews[0];
    if (view.game?.phase !== 'bus') throw new Error('not in bus phase');
    const riderId = view.game.rider.id;
    const riderIndex = this.seats.findIndex(seat => seat.id === riderId);
    expect(riderIndex).toBeGreaterThan(0); // the rider drives the bus, not the host

    // One wrong answer: drink and restart from question 1 (burns 2S)
    await this.command(riderIndex, { type: 'bus_guess', guess: 'red' });
    await this.command(riderIndex, { type: 'bus_advance' });
    // Then four straight: 3S black, 4S higher, 5S outside 3..4, 6S spades
    for (const guess of ['black', 'higher', 'outside', 'spades'] as const) {
      await this.command(riderIndex, { type: 'bus_guess', guess });
      await this.command(riderIndex, { type: 'bus_advance' });
    }
  }

  expectNoPhaseOneLeaks() {
    expect(this.ownerCardIds.size).toBe(24);
    expect(this.phaseOneSpectatorSnapshots.length).toBeGreaterThan(24 * 5);
    const ownerCardsBySeat = new Map(this.seats.map((seat, index) => [
      seat.id,
      this.deck.slice(index * 4, index * 4 + 4).map(card => card.id),
    ]));
    for (const { receivingSeatId, payload } of this.phaseOneSpectatorSnapshots) {
      for (const [ownerSeatId, cardIds] of ownerCardsBySeat) {
        if (ownerSeatId === receivingSeatId) continue;
        for (const cardId of cardIds) expect(payload).not.toContain(`\"id\":\"${cardId}\"`);
      }
    }
  }

  async command(seatIndex: number, action: CommandAction) {
    const expectedRevision = this.seats[seatIndex].latest.revision;
    const clientCommandId = `cmd-${++this.commandNumber}`;
    this.seats[seatIndex].socket.send(JSON.stringify({
      type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId, expectedRevision, action,
    }));
    await this.waitUntil(() => this.seats[seatIndex].messages.some(message =>
      message.type === 'ack' && message.clientCommandId === clientCommandId));
    const revision = expectedRevision + 1;
    await this.waitUntil(() => this.seats.every(seat => seat.latest.revision === revision));
    expect(this.latestViews.every(view => view.revision === revision)).toBe(true);
  }

  private async waitUntil(predicate: () => boolean, timeoutMs = 5_000) {
    const deadline = Date.now() + timeoutMs;
    while (!predicate()) {
      if (Date.now() >= deadline) throw new Error('timed out waiting for room messages');
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  async close() {
    for (const seat of this.seats) seat.socket.close(1000, 'test complete');
    // Let the Durable Object flush its socket_closed telemetry before vitest
    // tears down the worker RPC, or the run flakes with
    // "EnvironmentTeardownError: Closing rpc while onUserConsoleLog was pending".
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

it('completes one authoritative six-seat round', async () => {
  const harness = await SixSeatRoomHarness.create({ deck: buildDeck() });
  try {
    await harness.start();
    await harness.completeSequentialPhaseOne();
    await harness.completePyramid();
    await harness.completeBus();

    expect(harness.latestViews.map(view => view.revision).every(
      revision => revision === harness.latestViews[0].revision,
    )).toBe(true);
    const authoritativeState = await harness.getAuthoritativeState();
    expect(authoritativeState.game?.dealCursor).toBe(39); // 24 hand + 15 pyramid; bus has its own deck
    expect(authoritativeState.game?.busRiderId).not.toBeNull();
    expect(authoritativeState.game?.busDrinks).toBe(1);
    expect(harness.latestViews.every(view => view.game?.phase === 'gameOver')).toBe(true);
    harness.expectNoPhaseOneLeaks();
  } finally { await harness.close(); }
});
