import { useMemo } from 'react';
import { useI18n } from '../i18n/I18nProvider';

const STANDARD = ['owner', 'admin', 'manager', 'accountant', 'staff'] as const;
type Standard = (typeof STANDARD)[number];
const isStandard = (name: string): name is Standard =>
  (STANDARD as readonly string[]).includes(name);

/** Les rôles communs sont traduits ; ceux d'une entreprise gardent le nom qu'elle leur a donné. */
export function useRoleNames() {
  const { t } = useI18n();
  return useMemo(
    () => ({
      name: (role: string) => (isStandard(role) ? t(`role.${role}`) : role),
      hint: (role: { name: string; description?: string | null }) =>
        isStandard(role.name) ? t(`role.${role.name}.hint`) : (role.description ?? ''),
    }),
    [t]
  );
}
