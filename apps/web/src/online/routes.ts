import { RoomCodeSchema } from '@ridemybus/protocol';

export type OnlineRoute =
  | { kind: 'create' }
  | { kind: 'join' }
  | { kind: 'room'; roomCode: string };

export function roomRouteFromSearch(search: string): OnlineRoute | null {
  const rawRoomCode = new URLSearchParams(search).get('room');
  if (!rawRoomCode) return null;
  const roomCode = rawRoomCode.trim().toUpperCase();
  return RoomCodeSchema.safeParse(roomCode).success
    ? { kind: 'room', roomCode }
    : { kind: 'join' };
}
