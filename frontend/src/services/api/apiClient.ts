import axios, { type AxiosInstance } from 'axios';
import { useAuthStore } from '../../store/authStore';

export const API_BASE_URL: string = import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: { Accept: 'application/json' },
  timeout: 30_000,
});

/**
 * Clé d'envoi d'une création. L'API n'enregistre qu'une fois la même : si la réponse s'est perdue, renvoyer la
 * demande redonne la première opération au lieu d'en créer une seconde.
 */
export const sentOnce = (key: string | undefined) =>
  key ? { headers: { 'Idempotency-Key': key } } : {};

/**
 * Session affichée par cette page, ou « new ». L'API n'accepte le cookie de session qu'avec cet en-tête, qu'un
 * autre site ne peut pas envoyer, et seulement s'il désigne la même session.
 */
export const SESSION_HEADER = 'X-Session';

apiClient.interceptors.request.use((config) => {
  // « false » : garde celle que la demande désigne déjà
  config.headers.set(SESSION_HEADER, useAuthStore.getState().sessionId ?? 'new', false);
  config.headers.set('Accept-Language', document.documentElement.lang || 'fr');
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    // Quand un fichier était demandé, l'explication du refus arrive elle aussi en fichier
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      error.response.data = await error.response.data
        .text()
        .then((text) => JSON.parse(text) as unknown)
        .catch(() => null);
    }
    // Session expirée ou révoquée. L'API n'a pas de mécanisme de renouvellement : la session est
    // fermée et RequireAuth renvoie vers la connexion.
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const { sessionId, clearSession } = useAuthStore.getState();
      if (sessionId && error.config?.headers.get(SESSION_HEADER) === sessionId) clearSession();
    }
    return Promise.reject(error);
  }
);
