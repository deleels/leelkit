import './styles/fonts.css';
import './styles/tokens.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyThemeToDom } from './state/preferences';
import { deleteOldEntries } from './state/old-entries';
import { keepFirstVisitForOffline } from './state/offline';
import { resolveAssetUrl } from './utils/assets';

applyThemeToDom();
deleteOldEntries();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(resolveAssetUrl('sw.js')).catch(() => {
    });
  });
  if (!navigator.serviceWorker.controller) keepFirstVisitForOffline();
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
