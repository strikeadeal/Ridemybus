import type { RoomErrorCode } from '@ridemybus/protocol';

export function RoomErrorScreen({ code, onHome, onUpdate }: { code: RoomErrorCode; onHome(): void; onUpdate(): void }) {
  if (code === 'CLIENT_UPDATE_REQUIRED') return <main><h1>Update required</h1><p>This room uses a newer version of Ride the Bus.</p><button type="button" onClick={onUpdate}>Update app</button></main>;
  return <main><h1>Room expired</h1><p>This room is no longer available.</p><button type="button" onClick={onHome}>Home</button></main>;
}
