import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { queryClient } from '../services/api';
import { AUTH_STORAGE_KEY, useAuthStore } from '../store/authStore';
import { useWorkspaceStore } from '../store/workspaceStore';

/** Repart d'un navigateur vierge. */
export function resetBrowser() {
  localStorage.clear();
  sessionStorage.clear();
  queryClient.clear();
  useAuthStore.getState().clearSession();
  useWorkspaceStore.getState().setCurrentWorkspaceId(null);
  document.documentElement.lang = 'fr';
}

/** Ouvre l'application entière à l'adresse donnée. */
export function renderApp(path: string) {
  window.history.pushState(null, '', path);
  return { user: userEvent.setup(), ...render(<App />) };
}

export const openSession = (remember = false) =>
  useAuthStore.getState().setSession('jeton-de-test', remember);
export const storedSession = () => ({
  session: sessionStorage.getItem(AUTH_STORAGE_KEY),
  local: localStorage.getItem(AUTH_STORAGE_KEY),
});
export const currentPath = () => window.location.pathname;
