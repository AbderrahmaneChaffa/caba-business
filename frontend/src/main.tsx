import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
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
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem('reloaded-at', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root absent de index.html');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
