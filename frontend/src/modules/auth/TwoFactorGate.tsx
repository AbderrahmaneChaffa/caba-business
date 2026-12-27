import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Link } from 'react-router-dom';
import { Logo } from '../../shared/components/Logo';
import { LanguageSwitcher } from '../../shared/components/LanguageSwitcher';
import { useLogout } from '../../shared/hooks/useLogout';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { TwoFactorSetup } from './TwoFactorSetup';

/** Première entrée d'un SuperAdmin : l'administration reste fermée tant que son compte n'est pas protégé. */
export function TwoFactorGate() {
  const { t } = useI18n();
  const { workspaces } = useWorkspace();
  const { leaving, leave } = useLogout();
  usePageTitle('admin.gateTitle');
  return (
    <div className="min-h-screen bg-white dark:bg-neutral-950">
      <header className="flex h-16 items-center justify-between px-4 sm:px-8">
        <Logo />
        <LanguageSwitcher />
      </header>
      <main className="mx-auto max-w-md px-4 pb-16 pt-6 sm:pt-12">
        <AuthHeading title={t('admin.gateTitle')}>{t('admin.gateText')}</AuthHeading>
        <TwoFactorSetup />
        <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {workspaces.length > 0 && (
            <Link to="/workspace/select" className={`${LINK_CLASS} py-2`}>
              {t('admin.toWorkspaces')}
            </Link>
          )}
          <button
            type="button"
            className={`${LINK_CLASS} py-2`}
            onClick={() => void leave()}
            disabled={leaving}
          >
            {t('user.logout')}
          </button>
        </div>
      </main>
    </div>
  );
}
