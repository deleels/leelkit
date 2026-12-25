import './styles/fonts.css';
import './styles/tokens.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyThemeToDom } from './state/preferences';
import { isExtensionRuntime, resolveAssetUrl } from './utils/assets';

applyThemeToDom();

if (
  import.meta.env.PROD &&
  !isExtensionRuntime() &&
  typeof __BUILD_TARGET__ !== 'undefined' &&
  __BUILD_TARGET__ === 'web' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(resolveAssetUrl('sw.js')).catch(() => {
    });
  });
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
