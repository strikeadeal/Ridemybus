import { useEffect, useState } from 'react';
import { LocalGameApp } from './local/LocalGameApp';
import { OnlineApp } from './online/OnlineApp';
import { roomRouteFromSearch, type OnlineRoute } from './online/routes';
import { safeUpdateController, type SafeUpdateController } from './pwa/safeUpdate';
import { HomeScreen } from './screens/HomeScreen';
import { acceptWaitingUpdate, registerPwaUpdates } from './pwaUpdates';

/**
 * Orchestration shell. Holds the single source of game state and routes the
 * right screen by phase. The brass rail is a fixed, non-interactive frame that
 * sits over every screen — the table's edge, always present.
 */
type AppMode =
  | { kind: 'home' }
  | { kind: 'local' }
  | { kind: 'online'; route: OnlineRoute };

function initialMode(): AppMode {
  const route = roomRouteFromSearch(window.location.search);
  return route ? { kind: 'online', route } : { kind: 'home' };
}

export interface AppProps {
  updateController?: SafeUpdateController;
  registerUpdates?: (onNeedRefresh: () => void) => void;
  acceptUpdate?: () => Promise<void>;
}

export function App({ updateController = safeUpdateController, registerUpdates = registerPwaUpdates, acceptUpdate = acceptWaitingUpdate }: AppProps = {}) {
  const [mode, setMode] = useState<AppMode>(initialMode);
  const [safeForUpdate, setSafeForUpdate] = useState(mode.kind === 'home');
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => registerUpdates(() => setUpdateReady(true)), [registerUpdates]);

  useEffect(() => {
    if (mode.kind === 'home') { setSafeForUpdate(true); updateController.setSafe(true); }
    if (mode.kind === 'online') { setSafeForUpdate(false); updateController.setSafe(false); }
  }, [mode.kind, updateController]);

  function returnHome() {
    if (window.location.search) {
      window.history.replaceState(null, '', `${import.meta.env.BASE_URL}`);
    }
    setMode({ kind: 'home' });
  }

  const setSafe = (safe: boolean) => { setSafeForUpdate(safe); updateController.setSafe(safe); };
  let content;
  if (mode.kind === 'local') content = <LocalGameApp onExit={returnHome} onSafeUpdateChange={setSafe} />;
  else if (mode.kind === 'online') content = <OnlineApp initialRoute={mode.route} onExit={returnHome} onSafeUpdateChange={setSafe} />;
  else content = <HomeScreen onLocal={() => setMode({ kind: 'local' })} onOnline={route => setMode({ kind: 'online', route })} />;
  return <>{content}{updateReady && safeForUpdate && <div role="status">A new version is available. <button type="button" onClick={() => { setUpdateReady(false); void acceptUpdate(); }}>Update ready</button></div>}</>;
}
