import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { demo } from './services/api';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (!demo && (import.meta as ImportMeta & { env: { PROD: boolean } }).env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline shell unavailable'));
}
