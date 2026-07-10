import { RoomCodeSchema } from '@ridemybus/protocol';

export interface SavedRoomSession {
  roomCode: string;
  seatId: string;
  reconnectToken: string;
}

const key = (roomCode: string) => `ride-the-bus:room:${RoomCodeSchema.parse(roomCode.toUpperCase())}`;

export function saveSession(session: SavedRoomSession): void {
  const normalized = { ...session, roomCode: RoomCodeSchema.parse(session.roomCode.toUpperCase()) };
  window.localStorage.setItem(key(normalized.roomCode), JSON.stringify(normalized));
}

export function loadSession(roomCode: string): SavedRoomSession | null {
  try {
    const value = window.localStorage.getItem(key(roomCode));
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<SavedRoomSession>;
    if (typeof parsed.seatId !== 'string' || typeof parsed.reconnectToken !== 'string') return null;
    return { roomCode: RoomCodeSchema.parse(roomCode.toUpperCase()), seatId: parsed.seatId, reconnectToken: parsed.reconnectToken };
  } catch { return null; }
}

export function removeSession(roomCode: string): void {
  try { window.localStorage.removeItem(key(roomCode)); } catch { /* invalid room has nothing to remove */ }
}
