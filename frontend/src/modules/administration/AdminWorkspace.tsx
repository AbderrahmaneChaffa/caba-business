import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { adminApi, queryKeys } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DetailSection, Details } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { SupportStatus } from '../../shared/components/SupportStatus';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminSubscription, AdminWorkspaceDetails } from '../../shared/types';
import { USAGE_KEYS } from '../../shared/types';
import { SUBSCRIPTION_BADGES, WORKSPACE_BADGES } from './adminLabels';
import { LogList } from './LogList';
import { SubscriptionModal } from './SubscriptionModal';

const DATE = { dateStyle: 'medium', timeStyle: 'short' } as const;

export function AdminWorkspace() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  usePageTitle('admin.workspace');
  const query = useQuery({
    queryKey: queryKeys.admin('workspace', id),
    queryFn: () => adminApi.workspace(id),
    staleTime: 0,
  });

  return (
    <QueryView query={query}>
      {(workspace) => (
        <div className="space-y-6">
          <PageHeader
            back={{ to: '/admin/workspaces', label: t('admin.workspaces') }}
            title={workspace.name}
            subtitle={
              <span className={WORKSPACE_BADGES[workspace.status]}>
                {t(`admin.workspaceStatus.${workspace.status}`)}
              </span>
            }
            actions={<StatusActions workspace={workspace} />}
          />
          <Information workspace={workspace} />
          <Usage usage={workspace.usage} />
          <Support workspace={workspace} />
          <Subscriptions workspace={workspace} />
          <Members members={workspace.members} />
          <section aria-labelledby="workspace-logs" className="card">
            <h2 id="workspace-logs" className="px-5 pt-5 font-semibold">
              {t('admin.recentEvents')}
            </h2>
            {workspace.logs.length === 0 ? (
              <p className="p-5 text-sm">{t('admin.noLog')}</p>
            ) : (
              <LogList logs={workspace.logs} label={t('admin.recentEvents')} />
            )}
          </section>
        </div>
      )}
    </QueryView>
  );
}

const STATUS_ACTIONS = {
  suspended: {
    label: 'admin.suspend',
    title: 'admin.suspendWorkspace',
    hint: 'admin.suspendWorkspaceHint',
    variant: 'destructive',
  },
  cancelled: {
    label: 'admin.deactivate',
    title: 'admin.deactivateWorkspace',
    hint: 'admin.deactivateWorkspaceHint',
    variant: 'destructive',
  },
  active: {
    label: 'admin.reactivate',
    title: 'admin.reactivateWorkspace',
    hint: 'admin.reactivateWorkspaceHint',
    variant: 'primary',
  },
} as const;

function StatusActions({ workspace }: { workspace: AdminWorkspaceDetails }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<keyof typeof STATUS_ACTIONS | null>(null);
  const isOpen = workspace.status === 'active' || workspace.status === 'trial';
  const action = asking && STATUS_ACTIONS[asking];

  return (
    <>
      {(isOpen ? (['suspended', 'cancelled'] as const) : (['active'] as const)).map((status) => (
        <Button
          key={status}
          variant={status === 'active' ? 'primary' : 'outline'}
          onClick={() => setAsking(status)}
        >
          {t(STATUS_ACTIONS[status].label)}
        </Button>
      ))}
      {asking && action && (
        <ReasonModal
          title={t(action.title, { name: workspace.name })}
          hint={t(action.hint)}
          confirmLabel={t(action.label)}
          variant={action.variant}
          onConfirm={async (reason) => {
            const next = await adminApi.setWorkspaceStatus(workspace.id, asking, reason);
            queryClient.setQueryData(queryKeys.admin('workspace', workspace.id), next);
            toast.success(t('admin.statusSaved'));
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}

function Information({ workspace }: { workspace: AdminWorkspaceDetails }) {
  const { t, formatDate } = useI18n();
  const { owner } = workspace;
  return (
    <DetailSection id="workspace-info" title={t('profile.info')}>
      <Details
        items={[
          {
            label: t('admin.owner'),
            value: owner && (
              <>
                <Link to={`/admin/users/${owner.id}`} className="underline">
                  {owner.name}
                </Link>
                <bdi className="block break-all text-sm">{owner.email}</bdi>
              </>
            ),
          },
          { label: t('admin.plan'), value: workspace.plan?.name ?? t('admin.noPlan') },
          { label: t('admin.createdAt'), value: formatDate(workspace.created_at, DATE) },
          {
            label: t('admin.lastActivity'),
            value: workspace.last_activity_at
              ? formatDate(workspace.last_activity_at, DATE)
              : t('admin.never'),
          },
        ]}
      />
    </DetailSection>
  );
}

function Usage({ usage }: { usage: AdminWorkspaceDetails['usage'] }) {
  const { t, formatNumber } = useI18n();
  return (
    <DetailSection id="workspace-usage" title={t('admin.usage')}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('admin.usageText')}</p>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {USAGE_KEYS.map((key) => {
          const { used, maximum } = usage[key];
          const share = maximum ? Math.min(1, used / maximum) : null;
          return (
            <div key={key}>
              <dt className="text-sm text-neutral-600 dark:text-neutral-400">
                {t(`admin.usage.${key}`)}
              </dt>
              <dd className="mt-0.5 font-medium tabular-nums">
                {maximum === null
                  ? formatNumber(used)
                  : t('admin.usageOf', {
                      count: formatNumber(used),
                      total: formatNumber(maximum),
                    })}
                {share !== null && (
                  <span
                    aria-hidden="true"
                    className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700"
                  >
                    <span
                      style={{ width: `${share * 100}%` }}
                      className={`block h-full rounded-full ${
                        share >= 1
                          ? 'bg-amber-600 dark:bg-amber-400'
                          : 'bg-teal-600 dark:bg-teal-400'
                      }`}
                    />
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </DetailSection>
  );
}

function Support({ workspace }: { workspace: AdminWorkspaceDetails }) {
  const { t, formatDate } = useI18n();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [asking, setAsking] = useState(false);
  const [closing, setClosing] = useState(false);
  const open = workspace.support.find(
    ({ status }) => status === 'pending' || status === 'approved'
  );
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.admin('workspace', workspace.id) });
  const close = async () => {
    setClosing(true);
    try {
      await adminApi.closeSupport(workspace.id);
      toast.success(t('admin.supportClosed'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
    await refresh();
    setClosing(false);
  };

  return (
    <DetailSection id="workspace-support" title={t('support.title')}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('admin.supportText')}</p>
      {workspace.support.length > 0 && (
        <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
          {workspace.support.map((access) => (
            <li key={access.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
              <SupportStatus status={access.status} />
              <span className="min-w-0 flex-1 basis-48 break-words">{access.reason}</span>
              <span className="text-neutral-600 dark:text-neutral-400">
                {access.requested_by},{' '}
                <time dateTime={access.created_at}>{formatDate(access.created_at, DATE)}</time>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        {open?.status === 'approved' && (
          <Button asChild>
            <Link to={`/admin/workspaces/${workspace.id}/support`}>{t('admin.supportRead')}</Link>
          </Button>
        )}
        {open ? (
          <Button variant="outline" loading={closing} onClick={() => void close()}>
            {t(open.status === 'approved' ? 'admin.supportClose' : 'admin.supportCancel')}
          </Button>
        ) : (
          <Button variant="outline" onClick={() => setAsking(true)}>
            {t('admin.supportAsk')}
          </Button>
        )}
      </div>
      {asking && (
        <ReasonModal
          title={t('admin.supportAsk')}
          hint={t('admin.supportAskHint')}
          confirmLabel={t('admin.supportSend')}
          variant="primary"
          minLength={10}
          onConfirm={async (reason) => {
            await adminApi.requestSupport(workspace.id, reason);
            await refresh();
            toast.success(t('admin.supportSent'));
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </DetailSection>
  );
}

function Subscriptions({ workspace }: { workspace: AdminWorkspaceDetails }) {
  const { t, formatDate } = useI18n();
  const [editing, setEditing] = useState<AdminSubscription | null>(null);
  return (
    <DetailSection id="workspace-subscriptions" title={t('admin.subscriptions')}>
      {workspace.subscriptions.length === 0 ? (
        <p className="text-sm">{t('admin.noPlan')}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {workspace.subscriptions.map((subscription) => (
            <li key={subscription.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-0 flex-1 basis-48">
                <span className="font-medium">{subscription.plan.name}</span>{' '}
                <span className={SUBSCRIPTION_BADGES[subscription.status]}>
                  {t(`admin.subscriptionStatus.${subscription.status}`)}
                </span>
                <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                  {t(`admin.cycle.${subscription.billing_cycle}`)}
                  {subscription.ends_at &&
                    `, ${t('admin.endsAt')} : ${formatDate(subscription.ends_at, { dateStyle: 'medium' })}`}
                </span>
              </span>
              <Button variant="outline" onClick={() => setEditing(subscription)}>
                {t('common.edit')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <SubscriptionModal subscription={editing} onClose={() => setEditing(null)} />}
    </DetailSection>
  );
}

function Members({ members }: { members: AdminWorkspaceDetails['members'] }) {
  const { t } = useI18n();
  const roles = useRoleNames();
  return (
    <DetailSection id="workspace-members" title={t('admin.members')}>
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {members.map(({ id, name, email, role, status }) => (
          <li
            key={id}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
          >
            <span className="min-w-0">
              <Link to={`/admin/users/${id}`} className="break-words font-medium underline">
                {name}
              </Link>
              <bdi className="block break-all text-sm text-neutral-600 dark:text-neutral-400">
                {email}
              </bdi>
            </span>
            <span className="text-sm text-neutral-600 dark:text-neutral-400">
              {role && roles.name(role)}
              {status !== 'active' && ` (${t('team.suspended')})`}
            </span>
          </li>
        ))}
      </ul>
    </DetailSection>
  );
}
