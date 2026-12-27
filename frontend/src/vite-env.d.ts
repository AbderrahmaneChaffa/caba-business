/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Racine de l'API. Par défaut « /api/v1 », sur la même origine. */
  readonly VITE_API_URL?: string;
  /** « true » affiche l'outil d'inspection des requêtes, en développement seulement. */
  readonly VITE_QUERY_DEVTOOLS?: string;
}
