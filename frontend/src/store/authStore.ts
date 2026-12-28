import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

/**
 * Jeton d'accès Sanctum (« Bearer »), seul mécanisme d'authentification exposé par l'API.
 *
 * Un script injecté dans la page pourrait lire ce jeton, où qu'il soit stocké en JavaScript.
 * L'exposition est donc réduite au minimum : sessionStorage par défaut (effacé à la fermeture
 * de l'onglet, jeton de 12 h) ; localStorage seulement si l'utilisateur coche « Se souvenir de
 * moi ». Dans ce second cas seulement, l'appareil garde aussi les listes nécessaires à une saisie sans
 * connexion (services/offline/kept.ts), effacées dès que le jeton change.
 */
interface AuthState {
  token: string | null;
  remember: boolean;
  /** Déconnexion demandée : la personne suivante ne doit pas arriver sur la page de la précédente. */
  leftByChoice: boolean;
  setSession: (token: string, remember: boolean) => void;
  clearSession: (byChoice?: boolean) => void;
}

export const AUTH_STORAGE_KEY = 'caba-auth';

const sessionAwareStorage: StateStorage = {
  getItem: (key) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem: (key, value) => {
    const { state } = JSON.parse(value) as { state: Pick<AuthState, 'token' | 'remember'> };
    const [target, other] = state.remember
      ? [localStorage, sessionStorage]
      : [sessionStorage, localStorage];
    other.removeItem(key);
    if (state.token) target.setItem(key, value);
    else target.removeItem(key);
  },
  removeItem: (key) => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      remember: false,
      leftByChoice: false,
      setSession: (token, remember) => set({ token, remember, leftByChoice: false }),
      clearSession: (byChoice = false) =>
        set({ token: null, remember: false, leftByChoice: byChoice }),
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => sessionAwareStorage),
      partialize: ({ token, remember }) => ({ token, remember }),
      // Version 1 : l'ancien format (access_token, refresh_token) n'a jamais été utilisable
      version: 1,
      migrate: () => ({ token: null, remember: false }),
    }
  )
);

// Une déconnexion dans un onglet ferme aussi les autres
window.addEventListener('storage', (event) => {
  if (event.key === AUTH_STORAGE_KEY && !event.newValue && useAuthStore.getState().remember) {
    useAuthStore.getState().clearSession();
  }
});
