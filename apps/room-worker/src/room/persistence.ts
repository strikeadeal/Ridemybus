import type { StoredRoom } from './state';

export const ROOM_STORAGE_KEY = 'room:v1';
export const ROOM_TTL_MS = 86_400_000;
export const TOMBSTONE_TTL_MS = 7 * ROOM_TTL_MS;

export async function loadRoom(storage: DurableObjectStorage): Promise<StoredRoom | null> {
  return (await storage.get<StoredRoom>(ROOM_STORAGE_KEY)) ?? null;
}

export async function saveRoom(storage: DurableObjectStorage, room: StoredRoom): Promise<void> {
  await storage.put(ROOM_STORAGE_KEY, room);
}

export function renewRoomExpiry(room: StoredRoom, now: number): StoredRoom {
  return { ...room, updatedAt: now, expiresAt: now + ROOM_TTL_MS };
}
