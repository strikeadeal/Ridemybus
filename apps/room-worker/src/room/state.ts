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
}

export interface StoredRoom {
  schemaVersion: 1;
  protocolVersion: 1;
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
