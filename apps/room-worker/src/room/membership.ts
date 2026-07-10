import { PROTOCOL_VERSION, type RoomErrorCode } from '@ridemybus/protocol';
import { equalHashes, randomToken, sha256 } from './crypto';
import type { SeatState, StoredRoom } from './state';
import { ROOM_TTL_MS } from './persistence';

const TICKET_LIFETIME_MS = 30_000;
const MAX_SEATS = 6;

export class RoomDomainError extends Error {
  constructor(public readonly code: RoomErrorCode, public readonly room: StoredRoom) {
    super(code);
    this.name = 'RoomDomainError';
  }
}

function normalizedName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

function assertUsable(room: StoredRoom, now: number): void {
  if (room.status === 'expired' || now >= room.expiresAt) throw new RoomDomainError('ROOM_EXPIRED', room);
}

function pruneExpiredTickets(room: StoredRoom, now: number): StoredRoom {
  const tickets = room.tickets.filter((ticket) => ticket.expiresAt > now);
  return tickets.length === room.tickets.length ? room : { ...room, tickets, updatedAt: now };
}

async function newSeat(name: string, now: number): Promise<{ seat: SeatState; reconnectToken: string }> {
  const reconnectToken = randomToken();
  return {
    reconnectToken,
    seat: {
      id: randomToken(),
      name: name.trim(),
      reconnectTokenHash: await sha256(reconnectToken),
      joinedAt: now,
      socketId: null,
      offlineSince: null,
      pauseVisibleAt: null,
    },
  };
}

export async function createRoomState(code: string, hostName: string, now: number) {
  const created = await newSeat(hostName, now);
  const room: StoredRoom = {
    schemaVersion: 1,
    protocolVersion: PROTOCOL_VERSION,
    code,
    status: 'lobby',
    revision: 0,
    hostSeatId: created.seat.id,
    seats: [created.seat],
    game: null,
    tickets: [],
    processedCommands: [],
    updatedAt: now,
    expiresAt: now + ROOM_TTL_MS,
    expiredAt: null,
  };
  return { room, ...created };
}

export async function joinRoom(room: StoredRoom, name: string, now: number) {
  assertUsable(room, now);
  if (room.status !== 'lobby') throw new RoomDomainError('ROOM_LOCKED', room);
  if (room.seats.length >= MAX_SEATS) throw new RoomDomainError('ROOM_FULL', room);
  if (room.seats.some((seat) => normalizedName(seat.name) === normalizedName(name))) {
    throw new RoomDomainError('NAME_TAKEN', room);
  }
  const created = await newSeat(name, now);
  return { room: { ...room, seats: [...room.seats, created.seat], updatedAt: now }, ...created };
}

export function renameSeat(room: StoredRoom, seatId: string, name: string, now: number): StoredRoom {
  assertUsable(room, now);
  if (room.seats.some((seat) => seat.id !== seatId && normalizedName(seat.name) === normalizedName(name))) {
    throw new RoomDomainError('NAME_TAKEN', room);
  }
  if (!room.seats.some((seat) => seat.id === seatId)) throw new RoomDomainError('INVALID_CREDENTIAL', room);
  return { ...room, seats: room.seats.map((seat) => seat.id === seatId ? { ...seat, name: name.trim() } : seat), updatedAt: now };
}

export function removeSeat(room: StoredRoom, seatId: string, now: number): StoredRoom {
  assertUsable(room, now);
  if (seatId === room.hostSeatId) throw new RoomDomainError('ACTION_FORBIDDEN', room);
  if (!room.seats.some((seat) => seat.id === seatId)) throw new RoomDomainError('INVALID_CREDENTIAL', room);
  return {
    ...room,
    seats: room.seats.filter((seat) => seat.id !== seatId),
    tickets: room.tickets.filter((ticket) => ticket.seatId !== seatId),
    processedCommands: room.processedCommands.filter((command) => command.seatId !== seatId),
    updatedAt: now,
  };
}

export async function issueTicket(room: StoredRoom, reconnectToken: string, now: number) {
  const prunedRoom = pruneExpiredTickets(room, now);
  assertUsable(prunedRoom, now);
  const reconnectTokenHash = await sha256(reconnectToken);
  const seat = prunedRoom.seats.find((candidate) => equalHashes(candidate.reconnectTokenHash, reconnectTokenHash));
  if (!seat) throw new RoomDomainError('INVALID_CREDENTIAL', prunedRoom);
  const ticket = randomToken();
  const ticketState = { tokenHash: await sha256(ticket), seatId: seat.id, expiresAt: now + TICKET_LIFETIME_MS };
  return {
    ticket,
    room: { ...prunedRoom, tickets: [...prunedRoom.tickets, ticketState], updatedAt: now },
  };
}

export async function consumeTicket(room: StoredRoom, ticket: string, now: number) {
  const prunedRoom = pruneExpiredTickets(room, now);
  assertUsable(prunedRoom, now);
  const tokenHash = await sha256(ticket);
  const matched = room.tickets.find((item) => equalHashes(item.tokenHash, tokenHash));
  if (!matched) throw new RoomDomainError('INVALID_CREDENTIAL', prunedRoom);
  if (matched.expiresAt <= now) throw new RoomDomainError('TICKET_EXPIRED', prunedRoom);
  return {
    seatId: matched.seatId,
    room: { ...prunedRoom, tickets: prunedRoom.tickets.filter((item) => item !== matched), updatedAt: now },
  };
}

export function expireRoom(room: StoredRoom, now: number): StoredRoom {
  return {
    ...room,
    status: 'expired',
    seats: [],
    game: null,
    tickets: [],
    processedCommands: [],
    updatedAt: now,
    expiredAt: now,
  };
}
