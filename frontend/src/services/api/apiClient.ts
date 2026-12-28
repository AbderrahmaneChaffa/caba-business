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

apiClient.interceptors.request.use((config) => {
  const { token } = useAuthStore.getState();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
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
    // Jeton expiré ou révoqué. L'API n'a pas de mécanisme de renouvellement : la session est
    // fermée et RequireAuth renvoie vers la connexion.
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const sent = error.config?.headers?.Authorization;
      const { token, clearSession } = useAuthStore.getState();
      if (token && sent === `Bearer ${token}`) clearSession();
    }
    return Promise.reject(error);
  }
);
