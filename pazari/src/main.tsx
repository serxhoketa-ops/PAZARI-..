import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initStore } from './store/store';
import './index.css';

async function boot() {
  await initStore();

  // Regjistrimi i Service Worker (PWA — Android & iPhone)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void boot();
