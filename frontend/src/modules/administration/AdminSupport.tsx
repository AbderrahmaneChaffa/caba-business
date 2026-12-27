import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { DetailSection } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { SupportView } from '../../shared/types';
import { labelFor } from './adminLabels';

/** Données d'un commerçant, avec son accord et pour 24 heures. Aucune action n'est possible ici. */
export function AdminSupport() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  usePageTitle('support.title');
  const workspace = useQuery({
    queryKey: queryKeys.admin('workspace', id),
    queryFn: () => adminApi.workspace(id),
  });
  const query = useQuery({
    queryKey: queryKeys.admin('support', id),
    queryFn: () => adminApi.supportView(id),
    // Ces données ne restent pas en mémoire une fois la page quittée
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        back={{
          to: `/admin/workspaces/${id}`,
          label: workspace.data?.name ?? t('admin.workspace'),
        }}
        title={t('admin.supportView', { name: workspace.data?.name ?? '' })}
      />
      <QueryView query={query}>{(view) => <View view={view} />}</QueryView>
    </div>
  );
}

function View({ view }: { view: SupportView }) {
  const { t, formatDate } = useI18n();
  const { amount, day } = useAmounts();
  const { trips, purchases, expenses, activity } = view;
  const isEmpty = [trips, purchases, expenses, activity].every((list) => list.length === 0);

  return (
    <>
      <Alert tone="info">
        {t('admin.supportViewText', {
          date: formatDate(view.expires_at, { dateStyle: 'medium', timeStyle: 'short' }),
        })}
      </Alert>
      {isEmpty && <p>{t('admin.supportEmpty')}</p>}
      <List
        id="trips"
        title={t('module.trips')}
        rows={trips.map(({ code, name, status, date }) => ({
          key: code,
          title: name,
          code,
          status: labelFor(t, 'trip.status', status),
          date: date && day(date),
        }))}
      />
      <List
        id="purchases"
        title={t('module.purchases')}
        rows={purchases.map(({ code, status, date, total_dzd }) => ({
          key: code,
          title: code,
          status: labelFor(t, 'purchase.status', status),
          date: date && day(date),
          amount: amount(total_dzd),
        }))}
      />
      <List
        id="expenses"
        title={t('module.expenses')}
        rows={expenses.map(({ code, name, status, date, total_dzd, allocation_issue }) => ({
          key: code,
          title: name ?? code,
          code,
          status: labelFor(t, 'expense.status', status),
          date: date && day(date),
          amount: amount(total_dzd),
          extra: allocation_issue && (
            <span className="badge-warning">{t('expense.toAllocate')}</span>
          ),
        }))}
      />
      <List
        id="activity"
        title={t('team.activity')}
        rows={activity.map(({ id, event, type, user, at }) => ({
          key: id,
          title: `${t(`activity.${event}`)} : ${labelFor(t, 'activity.type', type)}`,
          status: user ?? t('activity.system'),
          date: formatDate(at, { dateStyle: 'medium', timeStyle: 'short' }),
        }))}
      />
    </>
  );
}

interface Row {
  key: string;
  title: string;
  code?: string;
  status: string;
  date: string | null;
  amount?: string;
  extra?: ReactNode;
}

function List({ id, title, rows }: { id: string; title: string; rows: Row[] }) {
  const { t } = useI18n();
  if (rows.length === 0) return null;
  return (
    <DetailSection
      id={`support-${id}`}
      title={title}
      actions={
        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('admin.lastOnes')}
        </span>
      }
    >
      <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
            <span className="min-w-0 flex-1 basis-48 break-words">
              <span className="font-medium">{row.title}</span>
              {row.code && row.code !== row.title && (
                <bdi className="ms-2 text-neutral-600 dark:text-neutral-400">{row.code}</bdi>
              )}
              <span className="block text-neutral-600 dark:text-neutral-400">
                {row.status}
                {row.date && `, ${row.date}`}
              </span>
            </span>
            {row.extra}
            {row.amount && <bdi className="font-medium tabular-nums">{row.amount}</bdi>}
          </li>
        ))}
      </ul>
    </DetailSection>
  );
}
