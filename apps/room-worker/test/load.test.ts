import { SELF, env, runInDurableObject } from 'cloudflare:test';
import {
  PROTOCOL_VERSION,
  CreateRoomResponseSchema,
  JoinRoomResponseSchema,
  ServerMessageSchema,
  SocketTicketResponseSchema,
  type RoomView,
} from '@ridemybus/protocol';
import { expect, it } from 'vitest';
import type { RoomObject } from '../src/room/RoomObject';

const origin = 'http://localhost:5173';

class LoadRoomHarness {
  roomCode = '';
  initialRevision = 0;
  readonly sockets: WebSocket[] = [];
  readonly views: RoomView[] = [];
  private readonly latestBySeat = new Map<string, RoomView>();
  private hostSeatId = '';

  static async create(index: number) {
    const room = new LoadRoomHarness();
    const requestHeaders = {
      'content-type': 'application/json', origin, 'cf-connecting-ip': `192.0.2.${index + 1}`,
    };
    const createdResponse = await SELF.fetch('https://rooms.test/rooms', {
      method: 'POST', headers: requestHeaders,
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: `R${index} Player 1` }),
    });
    expect(createdResponse.status).toBe(201);
    const created = CreateRoomResponseSchema.parse(await createdResponse.json());
    room.roomCode = created.roomCode;
    room.hostSeatId = created.seatId;
    const credentials = [{ seatId: created.seatId, token: created.reconnectToken }];
    for (let seat = 2; seat <= 6; seat += 1) {
      const joinedResponse = await SELF.fetch(`https://rooms.test/rooms/${room.roomCode}/join`, {
        method: 'POST', headers: requestHeaders,
        body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, displayName: `R${index} Player ${seat}` }),
      });
      expect(joinedResponse.status).toBe(201);
      const joined = JoinRoomResponseSchema.parse(await joinedResponse.json());
      credentials.push({ seatId: joined.seatId, token: joined.reconnectToken });
    }
    for (const credential of credentials) await room.connect(credential.seatId, credential.token);
    await room.waitUntil(() => room.latestViews.every(view => view.seats.every(seat => seat.connected)));
    room.initialRevision = room.latestViews[0].revision;
    return room;
  }

  get latestViews() { return [...this.latestBySeat.values()]; }
  get receivedRoomCodes() { return this.views.map(view => view.roomCode); }

  private async connect(seatId: string, token: string) {
    const ticketResponse = await SELF.fetch(`https://rooms.test/rooms/${this.roomCode}/socket-ticket`, {
      method: 'POST', headers: { origin, authorization: `Bearer ${token}` },
    });
    const ticket = SocketTicketResponseSchema.parse(await ticketResponse.json()).ticket;
    const response = await SELF.fetch(`https://rooms.test/rooms/${this.roomCode}/socket?ticket=${ticket}`, {
      headers: { origin, upgrade: 'websocket' },
    });
    expect(response.status).toBe(101);
    const socket = response.webSocket!;
    socket.accept();
    socket.addEventListener('message', event => {
      const message = ServerMessageSchema.parse(JSON.parse(String(event.data)));
      if (message.type === 'snapshot') {
        this.views.push(message.view);
        this.latestBySeat.set(seatId, message.view);
      }
    });
    this.sockets.push(socket);
    await this.waitUntil(() => this.latestBySeat.has(seatId));
  }

  async start() {
    const hostSocket = this.sockets[0];
    hostSocket.send(JSON.stringify({
      type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId: `start-${this.roomCode}`,
      expectedRevision: this.initialRevision, action: { type: 'start_game' },
    }));
    await this.waitUntil(() => this.latestViews.length === 6
      && this.latestViews.every(view => view.revision === this.initialRevision + 1));
  }

  assertIsolated() {
    expect(this.latestViews).toHaveLength(6);
    expect(this.receivedRoomCodes.length).toBeGreaterThanOrEqual(6);
    expect(this.receivedRoomCodes.every(code => code === this.roomCode)).toBe(true);
    expect(this.latestViews.every(view => view.selfSeatId
      && view.seats.some(seat => seat.id === view.selfSeatId))).toBe(true);
  }

  async close() {
    const closed = this.sockets.map(socket => new Promise<void>(resolve => {
      if (socket.readyState === WebSocket.CLOSED) return resolve();
      socket.addEventListener('close', () => resolve(), { once: true });
      socket.close(1000, 'load test complete');
    }));
    await Promise.all(closed);
    const stub = env.ROOMS.get(env.ROOMS.idFromName(this.roomCode)) as DurableObjectStub<RoomObject>;
    await runInDurableObject(stub, async (_instance, state) => { await state.storage.get('room:v1'); });
  }

  private async waitUntil(predicate: () => boolean, timeoutMs = 10_000) {
    const deadline = Date.now() + timeoutMs;
    while (!predicate()) {
      if (Date.now() >= deadline) throw new Error(`timed out waiting for room ${this.roomCode}`);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
}

it('isolates 20 rooms and 120 sockets', async () => {
  const rooms = await Promise.all(Array.from({ length: 20 }, (_, index) => LoadRoomHarness.create(index)));
  try {
    const startedAt = performance.now();
    await Promise.all(rooms.map(room => room.start()));
    const durationMs = performance.now() - startedAt;
    console.info(`local 20-room command duration: ${durationMs.toFixed(1)}ms`);
    expect(durationMs).toBeLessThan(1_000);
    expect(new Set(rooms.map(room => room.roomCode)).size).toBe(20);
    for (const room of rooms) {
      room.assertIsolated();
      expect(room.latestViews.every(view => view.revision === room.initialRevision + 1)).toBe(true);
    }
  } finally {
    await Promise.all(rooms.map(room => room.close()));
  }
}, 30_000);
