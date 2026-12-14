/** Namaa (نماء) — entry point · Fajr Atif Alanazi, Northern Border University. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './index.css';
import App from './App';

declare const __NAMAA_BASE__: string;

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${__NAMAA_BASE__}sw.js`, { scope: __NAMAA_BASE__ }).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
