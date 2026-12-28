import axios from 'axios';

export interface ApiFailure {
  /** Code HTTP, ou 0 si le serveur n'a pas répondu. */
  status: number;
  code: string;
  /** Messages par champ (422), déjà traduits par l'API. */
  fields: Record<string, string>;
  /** Délai en secondes avant une nouvelle tentative (429). */
  retryAfter: number | null;
  /** Opération déjà enregistrée avec la même clé d'envoi (409 ALREADY_RECORDED). */
  record: { id: string; code: string } | null;
}

/**
 * Empêchement qui vient de l'appareil, pas de l'API : donnée demandée hors connexion et jamais gardée ici,
 * stockage ou cookies refusés par le navigateur.
 */
export class DeviceError extends Error {
  constructor(readonly code: 'OFFLINE' | 'STORAGE_REFUSED' | 'COOKIES_BLOCKED' = 'OFFLINE') {
    super(code);
    this.name = 'DeviceError';
  }
}

const NOTHING = { status: 0, fields: {}, retryAfter: null, record: null };

interface ErrorBody {
  errors?: Record<string, string[]>;
  error?: { code?: string; retry_after?: number; record?: { id: string; code: string } };
}

export function toApiFailure(error: unknown): ApiFailure {
  if (error instanceof DeviceError) return { ...NOTHING, code: error.code };
  if (!axios.isAxiosError<ErrorBody>(error)) return { ...NOTHING, code: 'UNKNOWN' };
  if (!error.response) return { ...NOTHING, code: 'NETWORK' };

  const { status, data } = error.response;
  const fields = Object.fromEntries(
    Object.entries(data?.errors ?? {}).flatMap(([field, [message]]) =>
      message ? [[field, message]] : []
    )
  );

  return {
    status,
    code: data?.error?.code ?? `HTTP_${status}`,
    fields,
    retryAfter: data?.error?.retry_after ?? null,
    record: data?.error?.record ?? null,
  };
}
