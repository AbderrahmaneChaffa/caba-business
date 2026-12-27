import axios from 'axios';

export interface ApiFailure {
  /** Code HTTP, ou 0 si le serveur n'a pas répondu. */
  status: number;
  code: string;
  /** Messages par champ (422), déjà traduits par l'API. */
  fields: Record<string, string>;
  /** Délai en secondes avant une nouvelle tentative (429). */
  retryAfter: number | null;
}

interface ErrorBody {
  errors?: Record<string, string[]>;
  error?: { code?: string; retry_after?: number };
}

export function toApiFailure(error: unknown): ApiFailure {
  if (!axios.isAxiosError<ErrorBody>(error)) {
    return { status: 0, code: 'UNKNOWN', fields: {}, retryAfter: null };
  }
  if (!error.response) {
    return { status: 0, code: 'NETWORK', fields: {}, retryAfter: null };
  }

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
  };
}
