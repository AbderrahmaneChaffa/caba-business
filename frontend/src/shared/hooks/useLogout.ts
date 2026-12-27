import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../services/auth/AuthContext';
import { useI18n } from '../i18n/I18nProvider';

/** Déconnexion avec compte rendu : l'utilisateur sait si le serveur a bien révoqué sa session. */
export function useLogout() {
  const { logout } = useAuth();
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);

  const leave = useCallback(async () => {
    setLeaving(true);
    const revoked = await logout();
    setLeaving(false);
    if (revoked) toast.success(t('user.loggedOut'));
    else toast.error(t('user.logoutUnconfirmed'), { duration: 8000 });
  }, [logout, t]);

  return { leaving, leave };
}
