import { env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { RoomObject } from '../src/room/RoomObject';
import { createRoomState } from '../src/room/membership';
import type { StoredRoom } from '../src/room/state';

describe('room lifecycle alarms', () => {
  it('replaces expired sensitive room state with a seven-day tombstone', async () => {
    const code = 'TMB234';
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code)) as DurableObjectStub<RoomObject>;
    await runInDurableObject(stub, async (instance, state) => {
      const created = await createRoomState(code, 'Secret Name', Date.now() - 86_400_001);
      await state.storage.put('room:v1', { ...created.room, game: null, tickets: [{ tokenHash: 'secret-ticket', seatId: created.seat.id, expiresAt: Date.now() + 1_000 }] });
      await instance.alarm();
      const stored = await state.storage.get<StoredRoom>('room:v1');
      expect(stored).toMatchObject({ status: 'expired', game: null, tickets: [], processedCommands: [] });
      expect(JSON.stringify(stored)).not.toContain('Secret Name');
      expect(JSON.stringify(stored)).not.toContain('secret-ticket');
      expect(stored?.seats).toEqual([]);
      expect(await state.storage.getAlarm()).toBe((stored?.expiredAt ?? 0) + 7 * 86_400_000);
    });
  });
});
