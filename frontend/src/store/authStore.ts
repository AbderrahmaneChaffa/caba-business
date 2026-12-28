import { create } from 'zustand';

/**
 * Session ouverte sur ce navigateur.
 *
 * Le jeton d'accès est dans un cookie HttpOnly : aucun script ne peut le lire, même injecté dans la page.
 * L'API pose à côté un repère lisible, sans valeur secrète : le numéro de la session, puis « 1 » si la
 * personne a coché « Se souvenir de moi ». Les deux cookies s'effacent à la fermeture du navigateur, sauf
 * dans ce cas ; l'appareil garde alors aussi les listes nécessaires à une saisie sans connexion
 * (services/offline/kept.ts), effacées dès que la session change.
 */
interface AuthState {
  sessionId: string | null;
  remember: boolean;
  /** Déconnexion demandée : la personne suivante ne doit pas arriver sur la page de la précédente. */
  leftByChoice: boolean;
  /** Prend la session que l'API vient d'ouvrir. Renvoie false si le navigateur refuse les cookies. */
  openSession: () => boolean;
  clearSession: (byChoice?: boolean) => void;
}

const MARKER = 'caba_session_id';

function readMarker(): Pick<AuthState, 'sessionId' | 'remember'> {
  const value = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${MARKER}=`))
    ?.slice(MARKER.length + 1);
  const [sessionId, remember] = value?.split('.') ?? [];
  return { sessionId: sessionId || null, remember: remember === '1' };
}

export const useAuthStore = create<AuthState>()((set) => ({
  ...readMarker(),
  leftByChoice: false,
  openSession: () => {
    const marker = readMarker();
    set({ ...marker, leftByChoice: false });
    return marker.sessionId !== null;
  },
  clearSession: (byChoice = false) => {
    document.cookie = `${MARKER}=; Path=/; Max-Age=0; SameSite=Strict`;
    set({ sessionId: null, remember: false, leftByChoice: byChoice });
  },
}));

// Jusqu'à la version 0.19, le jeton était gardé ici
for (const storage of [localStorage, sessionStorage]) storage.removeItem('caba-auth');

/** Les onglets partagent la session : au retour sur celui-ci, une autre a pu s'ouvrir ou se fermer. */
function followOtherTabs() {
  const { sessionId } = useAuthStore.getState();
  const current = readMarker().sessionId;
  if (document.visibilityState !== 'visible' || current === sessionId) return;
  // Page d'un autre compte : tout ce qu'elle montre est périmé
  if (sessionId && current) window.location.reload();
  else if (current) useAuthStore.getState().openSession();
  else useAuthStore.getState().clearSession();
}
window.addEventListener('focus', followOtherTabs);
document.addEventListener('visibilitychange', followOtherTabs);
