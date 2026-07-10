import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

// Self-hosted fonts (bundled for offline use — no CDN at play time).
import '@fontsource/im-fell-english-sc/400.css';
import '@fontsource/spectral/400.css';
import '@fontsource/spectral/500.css';
import '@fontsource/spectral/600.css';

import './styles/tokens.css';
import './styles/global.css';

import { App } from './App';
import { safeUpdateController } from './pwa/safeUpdate';

const updateServiceWorker = registerSW({
  immediate: true,
  onNeedRefresh() {
    safeUpdateController.setWaitingUpdate(() => updateServiceWorker(true));
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
