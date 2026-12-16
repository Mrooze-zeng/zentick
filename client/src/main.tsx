import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { isTauriApp } from './services/desktopBridge';
import './index.css';

// Register Service Worker in Web / PWA mode (skip inside Tauri desktop/mobile shell)
if (!isTauriApp() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
