import './styles/fonts.css';
import './styles/tokens.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { bootPreferences } from './state/preferences';
import { keepFirstVisitForOffline } from './state/offline';
import { resolveAssetUrl } from './utils/assets';

bootPreferences();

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
