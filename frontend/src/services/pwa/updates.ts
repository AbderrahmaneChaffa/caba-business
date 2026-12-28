/** Écart minimal entre deux recherches de nouvelle version : une requête légère, souvent sans contenu. */
const MIN_INTERVAL = 30_000;

/**
 * Le service worker télécharge toute l'application du commerçant, pour qu'elle s'ouvre hors connexion. Un
 * visiteur de Caba Market n'en a pas l'usage et paierait ces données : il ne l'installe pas.
 */
export function isJustShopping(container: ServiceWorkerContainer, path: string) {
  return container.controller === null && /^\/market(\/|$)/.test(path);
}

interface UpdateOptions {
  container: ServiceWorkerContainer;
  /** Une version plus récente est prête. */
  onAvailable: () => void;
  reload: () => void;
}

/**
 * Le service worker sert l'application depuis le cache du navigateur. Sans ce suivi, un onglet resté
 * ouvert garde indéfiniment la version avec laquelle il a été chargé.
 */
export function watchUpdates({ container, onAvailable, reload }: UpdateOptions) {
  const startedFromCache = container.controller !== null;
  let registration: ServiceWorkerRegistration | undefined;
  let lastCheck = Date.now();
  let applying = false;

  const activate = () => registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });

  const onInstalled = () => {
    if (!registration?.waiting) return;
    if (startedFromCache) onAvailable();
    // Rechargement forcé (Ctrl+F5) : la page est déjà à jour, il reste à remplacer le cache
    else if (registration.active) activate();
  };
  const follow = (worker: ServiceWorker | null) =>
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') onInstalled();
    });

  container
    .register('/sw.js')
    .then((value) => {
      registration = value;
      onInstalled();
      follow(value.installing);
      value.addEventListener('updatefound', () => follow(value.installing));
      // Un rechargement forcé contourne le service worker : le navigateur ne cherche pas sa mise à
      // jour, et l'ancienne version reviendrait au rechargement suivant
      if (!startedFromCache && value.active) return value.update();
    })
    .catch((error: unknown) => console.error('Service worker non enregistré :', error));

  container.addEventListener('controllerchange', () => {
    if (applying) reload();
    // Mise à jour lancée depuis un autre onglet : celui-ci décide lui-même quand se recharger
    else if (startedFromCache) onAvailable();
  });

  return {
    check: () => {
      if (!registration || Date.now() - lastCheck < MIN_INTERVAL) return;
      lastCheck = Date.now();
      registration.update().catch(() => undefined); // hors connexion : on réessaiera
    },
    apply: () => {
      applying = true;
      if (registration?.waiting) activate();
      else reload();
    },
  };
}
