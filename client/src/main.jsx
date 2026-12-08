import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

// Tipografías auto-hospedadas (sin CDN): funcionan offline y en la PWA instalada.
import '@fontsource-variable/newsreader';
import '@fontsource-variable/instrument-sans';

import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import './index.css';

const base = import.meta.env.BASE_URL || '/';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={base}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

// PWA: el registro es opcional por diseño. Si el navegador no lo soporta
// o el archivo no está, la app sigue funcionando igual.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`).catch((err) => {
      console.warn('[pwa] service worker no registrado:', err.message);
    });
  });
}
