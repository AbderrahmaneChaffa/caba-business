/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Racine de l'API. Par défaut « /api/v1 », sur la même origine. */
  readonly VITE_API_URL?: string;
  /** « true » affiche l'outil d'inspection des requêtes, en développement seulement. */
  readonly VITE_QUERY_DEVTOOLS?: string;
}

/** Textes d'une langue, préparés par messagesPlugin.ts. */
declare module 'virtual:messages/*' {
  import type { MessageId } from '@/shared/i18n/messages/fr';
  const messages: Record<MessageId, string>;
  export default messages;
}

/** Version et date de compilation, écrites par vite.config.ts. */
declare const __APP_VERSION__: string;
declare const __BUILT_AT__: string;
