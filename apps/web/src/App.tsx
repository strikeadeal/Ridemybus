import { useEffect, useState } from 'react';
import { LocalGameApp } from './local/LocalGameApp';
import { OnlineApp } from './online/OnlineApp';
import { roomRouteFromSearch, type OnlineRoute } from './online/routes';
import { safeUpdateController, type SafeUpdateController } from './pwa/safeUpdate';
import { HomeScreen } from './screens/HomeScreen';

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
}

export function App({ updateController = safeUpdateController }: AppProps = {}) {
  const [mode, setMode] = useState<AppMode>(initialMode);

  useEffect(() => {
    if (mode.kind === 'home') updateController.setSafe(true);
    if (mode.kind === 'online') updateController.setSafe(false);
  }, [mode.kind, updateController]);

  function returnHome() {
    if (window.location.search) {
      window.history.replaceState(null, '', `${import.meta.env.BASE_URL}`);
    }
    setMode({ kind: 'home' });
  }

  if (mode.kind === 'local') {
    return <LocalGameApp onExit={returnHome} onSafeUpdateChange={safe => updateController.setSafe(safe)} />;
  }
  if (mode.kind === 'online') {
    return <OnlineApp initialRoute={mode.route} onExit={returnHome} onSafeUpdateChange={safe => updateController.setSafe(safe)} />;
  }
  return <HomeScreen onLocal={() => setMode({ kind: 'local' })} onOnline={route => setMode({ kind: 'online', route })} />;
}
