import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { queryClient } from '../services/api';
import { useAuthStore } from '../store/authStore';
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

export const openSession = (remember = false) => {
  document.cookie = `caba_session_id=41.${remember ? 1 : 0}; Path=/`;
  useAuthStore.getState().openSession();
};
/** Repère de la session, seule chose qu'un script peut en lire. */
export const storedSession = () => /caba_session_id=([^;]*)/.exec(document.cookie)?.[1] ?? null;
export const currentPath = () => window.location.pathname;
