import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ChevronRight } from 'lucide-react';
import { isCustomer } from '../../routes/home';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useLogout } from '../../shared/hooks/useLogout';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ServerUnreachable } from '../../shared/components/ServerUnreachable';
import LoadingScreen from '../../shared/components/LoadingScreen';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { nameField } from './schemas';

export function WorkspaceSelect() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const roles = useRoleNames();
  const { user } = useAuth();
  const { leaving, leave } = useLogout();
  const { workspaces, isLoading, error, retry, switchWorkspace, createWorkspace } = useWorkspace();
  usePageTitle('workspace.selectTitle');

  const { register, submit, formError, formState } = useApiForm(z.object({ name: nameField(t) }), {
    name: '',
  });
  const onCreate = submit(async ({ name }) => {
    await createWorkspace(name);
    navigate('/dashboard');
  });

  if (isLoading) return <LoadingScreen />;
  if (error) return <ServerUnreachable error={error} onRetry={retry} />;

  return (
    <>
      <AuthHeading title={t('workspace.selectTitle')}>
        {workspaces.length === 0 && t('workspace.emptyText')}
      </AuthHeading>

      {workspaces.length > 0 && (
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {workspaces.map((workspace) => (
            <li key={workspace.id}>
              <button
                type="button"
                onClick={() => {
                  switchWorkspace(workspace.id);
                  navigate('/dashboard');
                }}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-start transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
              >
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate font-medium rtl:text-right">
                    {workspace.name}
                  </span>
                  <span className="text-sm text-neutral-500 dark:text-neutral-400">
                    {workspace.role && roles.name(workspace.role)}
                  </span>
                </span>
                {workspace.status === 'trial' && (
                  <span className="badge-secondary">{t('workspace.trial')}</span>
                )}
                <ChevronRight
                  className="h-4 w-4 text-neutral-400 rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(event) => void onCreate(event)} noValidate className="mt-8 space-y-4">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('workspace.createLabel')}
          autoComplete="organization"
          error={formState.errors.name?.message}
          {...register('name')}
        />
        <Button
          type="submit"
          variant={workspaces.length > 0 ? 'outline' : 'primary'}
          loading={formState.isSubmitting}
        >
          {t('workspace.create')}
        </Button>
      </form>

      {isCustomer(user) && (
        <p className="mt-8 text-sm">
          <Link to="/market/account" className={LINK_CLASS}>
            {t('account.backToMarket')}
          </Link>
        </p>
      )}
      <button
        type="button"
        onClick={() => void leave()}
        disabled={leaving}
        className={`${LINK_CLASS} mt-8 py-2 text-sm`}
      >
        {t('user.logout')}
      </button>
    </>
  );
}
