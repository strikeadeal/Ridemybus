import type { RoomErrorCode } from '@ridemybus/protocol';

export interface TelemetryEvent {
  event: 'room_created' | 'room_joined' | 'command_accepted' | 'command_rejected' | 'socket_opened' | 'socket_closed' | 'room_expired' | 'worker_error';
  roomHash?: string; revision?: number; latencyMs?: number; code?: RoomErrorCode; seatCount?: number; connectionCount?: number;
}

export function emitTelemetry(event: TelemetryEvent): void {
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), ...event }));
}

export async function roomHash(code: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash).slice(0, 6), byte => byte.toString(16).padStart(2, '0')).join('');
}
