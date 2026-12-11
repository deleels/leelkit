import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/noto-sans';
import './styles/tokens.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { bootPreferences } from './state/preferences';
import { isExtensionRuntime, resolveAssetUrl } from './utils/assets';

bootPreferences();

if (
  import.meta.env.PROD &&
  !isExtensionRuntime() &&
  typeof __BUILD_TARGET__ !== 'undefined' &&
  __BUILD_TARGET__ === 'web' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(resolveAssetUrl('sw.js')).catch(() => {
      // Service worker registration is best-effort
    });
  });
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
