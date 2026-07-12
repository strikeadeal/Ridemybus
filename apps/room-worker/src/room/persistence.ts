import { PROTOCOL_VERSION } from '@ridemybus/protocol';
import type { StoredRoom } from './state';

export const ROOM_STORAGE_KEY = 'room:v1';
export const ROOM_TTL_MS = 86_400_000;
export const TOMBSTONE_TTL_MS = 7 * ROOM_TTL_MS;

export async function loadRoom(storage: DurableObjectStorage): Promise<StoredRoom | null> {
  const room = await storage.get<StoredRoom>(ROOM_STORAGE_KEY);
  // Rooms persisted by an older protocol are unreadable by this code — treat
  // them as gone (rooms expire within 24h anyway).
  if (!room || room.protocolVersion !== PROTOCOL_VERSION) return null;
  return room;
}

export async function saveRoom(storage: DurableObjectStorage, room: StoredRoom): Promise<void> {
  await storage.put(ROOM_STORAGE_KEY, room);
}

export function renewRoomExpiry(room: StoredRoom, now: number): StoredRoom {
  return { ...room, updatedAt: now, expiresAt: now + ROOM_TTL_MS };
}
