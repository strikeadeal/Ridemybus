export type ApplyUpdate = () => Promise<void>;

export interface SafeUpdateController {
  setSafe(safe: boolean): void;
  setWaitingUpdate(applyUpdate: ApplyUpdate): void;
}

export function createSafeUpdateController(): SafeUpdateController {
  let safe = false;
  let waitingUpdate: ApplyUpdate | null = null;
  let applying = false;

  function applyWhenSafe() {
    if (!safe || !waitingUpdate || applying) return;
    const applyUpdate = waitingUpdate;
    waitingUpdate = null;
    applying = true;
    void applyUpdate().finally(() => {
      applying = false;
      applyWhenSafe();
    });
  }

  return {
    setSafe(nextSafe) {
      safe = nextSafe;
      applyWhenSafe();
    },
    setWaitingUpdate(applyUpdate) {
      waitingUpdate = applyUpdate;
      applyWhenSafe();
    },
  };
}

export const safeUpdateController = createSafeUpdateController();
