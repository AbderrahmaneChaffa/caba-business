import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { queryClient } from './services/api';
import { marketInfoQuery } from './shared/hooks/useMarketInfo';
import { loadMessages, storedLocale } from './shared/i18n/catalog';
import './shared/styles/fonts/fonts.css';
import './shared/styles/index.css';

// Un service worker installé par une version antérieure du serveur de développement continuerait
// à servir d'anciens fichiers. En production, il est géré par PWAProvider.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) =>
      Promise.all(registrations.map((registration) => registration.unregister()))
    );
}

// Page d'une version remplacée sur le serveur : son fichier n'existe plus, la version actuelle le remplace.
// Une seule fois par minute, pour ne pas tourner en boucle si le fichier manque vraiment.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('reloaded-at') ?? 0);
  // Hors connexion, recharger ferait perdre la page
  if (!navigator.onLine || Date.now() - last < 60_000) return;
  sessionStorage.setItem('reloaded-at', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root absent de index.html');

// Caba Market s'ouvre souvent d'un lien partagé, sur un réseau mobile : ses pages et ses données partent
// ensemble, sans attendre le premier rendu
if (/^\/market(\/|$)/.test(window.location.pathname)) {
  import('./modules/market/MarketRoutes').catch(() => undefined); // redemandé, et signalé, au rendu
  void queryClient.prefetchQuery(marketInfoQuery);
}

void loadMessages(storedLocale()).then(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
);
