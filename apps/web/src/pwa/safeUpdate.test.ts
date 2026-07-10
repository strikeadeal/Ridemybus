import { expect, it, vi } from 'vitest';
import { createSafeUpdateController } from './safeUpdate';

it('defers a waiting update until the current screen is safe', async () => {
  const applyUpdate = vi.fn().mockResolvedValue(undefined);
  const controller = createSafeUpdateController();

  controller.setSafe(false);
  controller.setWaitingUpdate(applyUpdate);
  expect(applyUpdate).not.toHaveBeenCalled();

  controller.setSafe(true);
  expect(applyUpdate).toHaveBeenCalledTimes(1);
});

it('applies an update immediately when it arrives on a safe screen', () => {
  const applyUpdate = vi.fn().mockResolvedValue(undefined);
  const controller = createSafeUpdateController();

  controller.setSafe(true);
  controller.setWaitingUpdate(applyUpdate);

  expect(applyUpdate).toHaveBeenCalledTimes(1);
});
