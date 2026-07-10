import { describe, expect, it } from 'vitest';
import {
  consumeTicket,
  createRoomState,
  issueTicket,
  joinRoom,
  RoomDomainError,
} from '../src/room/membership';
import { recordProcessedCommand } from '../src/room/state';

describe('room membership', () => {
  const now = 1_000_000;

  it('creates one host and stores only the reconnect-token hash', async () => {
    const created = await createRoomState('ABC234', 'Alice', now);
    expect(created.room.hostSeatId).toBe(created.seat.id);
    expect(created.room.seats[0].reconnectTokenHash).not.toBe(created.reconnectToken);
    expect(JSON.stringify(created.room)).not.toContain(created.reconnectToken);
    expect(created.room.expiresAt).toBe(now + 86_400_000);
  });

  it('rejects duplicate names case-insensitively and a seventh seat', async () => {
    let room = (await createRoomState('ABC234', 'Alice', now)).room;
    await expect(joinRoom(room, ' alice ', now)).rejects.toMatchObject({ code: 'NAME_TAKEN' });
    for (const name of ['Bob', 'Cam', 'Dee', 'Eve', 'Fox']) {
      room = (await joinRoom(room, name, now)).room;
    }
    await expect(joinRoom(room, 'Gia', now)).rejects.toMatchObject({ code: 'ROOM_FULL' });
  });

  it('issues a 30-second one-use socket ticket', async () => {
    const created = await createRoomState('ABC234', 'Alice', now);
    const issued = await issueTicket(created.room, created.reconnectToken, now);
    const consumed = await consumeTicket(issued.room, issued.ticket, now + 29_999);
    expect(consumed).toMatchObject({ seatId: created.seat.id });
    await expect(consumeTicket(consumed.room, issued.ticket, now + 29_999))
      .rejects.toMatchObject({ code: 'INVALID_CREDENTIAL' });

    const expiring = await issueTicket(consumed.room, created.reconnectToken, now);
    await expect(consumeTicket(expiring.room, expiring.ticket, now + 30_000))
      .rejects.toMatchObject({ code: 'TICKET_EXPIRED' });
  });

  it('exposes an immutable pruned room when ticket credentials fail', async () => {
    const created = await createRoomState('ABC234', 'Alice', now);
    const expired = await issueTicket(created.room, created.reconnectToken, now);
    const input = expired.room;

    let persisted = input;
    try {
      await issueTicket(input, 'invalid-reconnect-token', now + 30_000);
    } catch (error) {
      expect(error).toBeInstanceOf(RoomDomainError);
      expect(error).toMatchObject({ code: 'INVALID_CREDENTIAL', room: { tickets: [] } });
      persisted = (error as RoomDomainError).room;
    }

    expect(persisted).not.toBe(input);
    expect(persisted.tickets).toEqual([]);
    expect(input.tickets).toHaveLength(1);

    await expect(consumeTicket(input, expired.ticket, now + 30_000)).rejects.toMatchObject({
      code: 'TICKET_EXPIRED',
      room: { tickets: [] },
    });
    expect(input.tickets).toHaveLength(1);
  });

  it('keeps at most 50 processed command IDs per seat', async () => {
    const created = await createRoomState('ABC234', 'Alice', now);
    const joined = await joinRoom(created.room, 'Bob', now);
    let room = joined.room;

    room = recordProcessedCommand(room, {
      seatId: joined.seat.id,
      clientCommandId: 'bob-1',
      processedAt: now,
    });
    for (let index = 1; index <= 51; index += 1) {
      room = recordProcessedCommand(room, {
        seatId: created.seat.id,
        clientCommandId: `alice-${index}`,
        processedAt: now + index,
      });
    }

    expect(room.processedCommands.filter((command) => command.seatId === created.seat.id))
      .toHaveLength(50);
    expect(room.processedCommands.map((command) => command.clientCommandId)).toContain('alice-2');
    expect(room.processedCommands.map((command) => command.clientCommandId)).not.toContain('alice-1');
    expect(room.processedCommands.map((command) => command.clientCommandId)).toContain('bob-1');
  });
});
