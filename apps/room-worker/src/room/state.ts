import type { GameState } from '@ridemybus/game-core';

export interface SeatState {
  id: string;
  name: string;
  reconnectTokenHash: string;
  joinedAt: number;
  socketId: string | null;
  offlineSince: number | null;
  pauseVisibleAt: number | null;
}

export interface TicketState {
  tokenHash: string;
  seatId: string;
  expiresAt: number;
}

export interface ProcessedCommand {
  seatId: string;
  clientCommandId: string;
  processedAt: number;
  ok?: boolean;
  revision?: number;
  code?: import('@ridemybus/protocol').RoomErrorCode;
}

export interface StoredRoom {
  schemaVersion: 1;
  protocolVersion: typeof import('@ridemybus/protocol').PROTOCOL_VERSION;
  code: string;
  status: 'lobby' | 'active' | 'complete' | 'expired';
  revision: number;
  hostSeatId: string;
  seats: SeatState[];
  game: GameState | null;
  tickets: TicketState[];
  processedCommands: ProcessedCommand[];
  updatedAt: number;
  expiresAt: number;
  expiredAt: number | null;
}

const MAX_PROCESSED_COMMANDS_PER_SEAT = 50;

export function recordProcessedCommand(room: StoredRoom, command: ProcessedCommand): StoredRoom {
  const retainedForSeat = room.processedCommands
    .filter((processed) => processed.seatId === command.seatId)
    .slice(-(MAX_PROCESSED_COMMANDS_PER_SEAT - 1));
  const otherSeats = room.processedCommands.filter((processed) => processed.seatId !== command.seatId);
  return { ...room, processedCommands: [...otherSeats, ...retainedForSeat, command] };
}
