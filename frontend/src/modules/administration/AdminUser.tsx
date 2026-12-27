import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { DetailSection, Details } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { AdminUserDetails } from '../../shared/types';
import { LogList } from './LogList';
import { UserBadges } from './UserBadges';

const DATE = { dateStyle: 'medium', timeStyle: 'short' } as const;

export function AdminUser() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  usePageTitle('admin.user');
  const query = useQuery({
    queryKey: queryKeys.admin('user', id),
    queryFn: () => adminApi.user(id),
    staleTime: 0,
  });

  return (
    <QueryView query={query}>
      {(user) => (
        <div className="space-y-6">
          <PageHeader
            back={{ to: '/admin/users', label: t('admin.users') }}
            title={user.name}
            subtitle={
              <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <bdi className="break-all">{user.email}</bdi>
                <UserBadges user={user} />
              </span>
            }
          />
          {user.is_super_admin ? (
            <Alert tone="info">{t('admin.adminNote')}</Alert>
          ) : (
            <Actions user={user} />
          )}
          <Information user={user} />
          <Memberships user={user} />
          <section aria-labelledby="user-logs" className="card">
            <h2 id="user-logs" className="px-5 pt-5 font-semibold">
              {t('admin.recentEvents')}
            </h2>
            {user.logs.length === 0 ? (
              <p className="p-5 text-sm">{t('admin.noLog')}</p>
            ) : (
              <LogList logs={user.logs} label={t('admin.recentEvents')} />
            )}
          </section>
        </div>
      )}
    </QueryView>
  );
}

function Actions({ user }: { user: AdminUserDetails }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [asking, setAsking] = useState<'status' | 'two-factor' | null>(null);
  const [busy, setBusy] = useState<'verification' | 'password' | null>(null);

  /** Chaque action renvoie la fiche à jour. */
  const apply = async (action: Promise<AdminUserDetails>, done: MessageId) => {
    queryClient.setQueryData(queryKeys.admin('user', user.id), await action);
    toast.success(t(done));
  };
  const run = (action: Promise<AdminUserDetails>, done: MessageId) =>
    apply(action, done).catch((error: unknown) => {
      toast.error(errorMessage(error));
    });
  const send = async (kind: 'verification' | 'password') => {
    setBusy(kind);
    await (kind === 'verification'
      ? run(adminApi.sendVerification(user.id), 'admin.verificationSent')
      : run(adminApi.sendPasswordLink(user.id), 'admin.passwordSent'));
    setBusy(null);
  };

  return (
    <div className="flex flex-wrap gap-3">
      <Button
        variant={user.is_active ? 'destructive' : 'primary'}
        onClick={() => setAsking('status')}
      >
        {t(user.is_active ? 'admin.suspend' : 'admin.reactivate')}
      </Button>
      {!user.email_verified_at && (
        <Button
          variant="outline"
          loading={busy === 'verification'}
          onClick={() => void send('verification')}
        >
          {t('admin.sendVerification')}
        </Button>
      )}
      <Button variant="outline" loading={busy === 'password'} onClick={() => void send('password')}>
        {t('admin.sendPassword')}
      </Button>
      {user.sessions > 0 && (
        <ConfirmButton
          trigger={<Button variant="outline">{t('admin.closeSessions')}</Button>}
          question={t('admin.closeSessionsQuestion', { name: user.name })}
          consequence={t('admin.closeSessionsText')}
          confirmLabel={t('admin.closeSessions')}
          onConfirm={() => run(adminApi.closeSessions(user.id), 'admin.sessionsClosed')}
        />
      )}
      {user.two_factor_enabled && (
        <Button variant="outline" onClick={() => setAsking('two-factor')}>
          {t('admin.resetTwoFactor')}
        </Button>
      )}

      {asking === 'status' && (
        <ReasonModal
          title={t(user.is_active ? 'admin.suspendUser' : 'admin.reactivateUser', {
            name: user.name,
          })}
          hint={t(user.is_active ? 'admin.suspendUserHint' : 'admin.reactivateUserHint')}
          confirmLabel={t(user.is_active ? 'admin.suspend' : 'admin.reactivate')}
          variant={user.is_active ? 'destructive' : 'primary'}
          onConfirm={(reason) =>
            apply(adminApi.setUserActive(user.id, !user.is_active, reason), 'admin.statusSaved')
          }
          onClose={() => setAsking(null)}
        />
      )}
      {asking === 'two-factor' && (
        <ReasonModal
          title={t('admin.resetTwoFactor')}
          hint={t('admin.resetTwoFactorHint')}
          confirmLabel={t('admin.resetTwoFactor')}
          onConfirm={(reason) =>
            apply(adminApi.resetTwoFactor(user.id, reason), 'admin.twoFactorReset')
          }
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}

function Information({ user }: { user: AdminUserDetails }) {
  const { t, formatDate, formatNumber } = useI18n();
  return (
    <DetailSection id="user-info" title={t('profile.info')}>
      <Details
        items={[
          { label: t('admin.createdAt'), value: formatDate(user.created_at, DATE) },
          {
            label: t('admin.lastLogin'),
            value: user.last_login_at ? formatDate(user.last_login_at, DATE) : t('admin.never'),
          },
          { label: t('profile.phone'), value: user.phone && <bdi>{user.phone}</bdi> },
          { label: t('admin.sessions'), value: formatNumber(user.sessions) },
          {
            label: t('twoFactor.title'),
            value: t(user.two_factor_enabled ? 'twoFactor.on' : 'twoFactor.off'),
          },
        ]}
      />
    </DetailSection>
  );
}

function Memberships({ user }: { user: AdminUserDetails }) {
  const { t } = useI18n();
  const roles = useRoleNames();
  return (
    <DetailSection id="user-workspaces" title={t('admin.memberOf')}>
      {user.workspaces.length === 0 ? (
        <p className="text-sm">{t('admin.noWorkspace')}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {user.workspaces.map(({ id, name, role, status }) => (
            <li key={id} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
              <Link to={`/admin/workspaces/${id}`} className="break-words font-medium underline">
                {name}
              </Link>
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                {role && roles.name(role)}
                {status !== 'active' && ` (${t('team.suspended')})`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}
