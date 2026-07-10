import { registerSW } from 'virtual:pwa-register';

let update: ((reloadPage?: boolean) => Promise<void>) | undefined;
let waitingListener: (() => void) | undefined;

export function registerPwaUpdates(onNeedRefresh: () => void): void {
  waitingListener = onNeedRefresh;
  update = registerSW({ immediate: true, onNeedRefresh: () => waitingListener?.() });
}

export async function acceptWaitingUpdate(): Promise<void> {
  await update?.(true);
}
