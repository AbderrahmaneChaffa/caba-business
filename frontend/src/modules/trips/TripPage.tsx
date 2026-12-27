import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { catalogApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { DetailSection, Details } from '../../shared/components/Details';
import { Documents } from '../../shared/components/Documents';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useItem, useMutations, useTripSummary } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { Trip, TripStatus } from '../../shared/types';
import { add, isNegative, isZero, subtract } from '../../shared/utils/decimal';
import { PurchaseList } from '../purchases/PurchaseList';
import { TripRates } from './TripRates';
import { TripStatusBadge } from './TripStatusBadge';
import { useTripText } from './useTripText';

export function TripPage() {
  const { id } = useParams();
  const query = useItem('trips', id);
  usePageTitle('module.trips');

  return <QueryView query={query}>{(trip) => <TripDetails trip={trip} />}</QueryView>;
}

function TripDetails({ trip }: { trip: Trip }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const text = useTripText();
  const canEdit = can('edit_trips');

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={trip.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{trip.code}</bdi>
            <TripStatusBadge status={trip.status} />
          </span>
        }
        back={{ to: '/trips', label: t('module.trips') }}
        actions={<TripActions trip={trip} />}
      />
      {trip.status === 'cancelled' && <Alert tone="warning">{t('trip.cancelledNotice')}</Alert>}

      <DetailSection id="trip-info" title={t('trip.info')}>
        <Details
          items={[
            { label: t('trip.destination'), value: text.destination(trip) },
            { label: t('trip.dates'), value: text.dates(trip) },
            { label: t('trip.departureCity'), value: trip.departure_city },
            {
              label: t('trip.currency'),
              value: trip.currency && `${trip.currency.code} · ${names.currency(trip.currency)}`,
            },
            { label: t('common.notes'), value: trip.notes, wide: true },
          ]}
        />
      </DetailSection>

      <TripBudget trip={trip} />
      {can('view_purchases') && (
        <PurchaseList by="trip_id" id={trip.id} canAdd={trip.status !== 'cancelled'} />
      )}
      {can('manage_exchange_rates', 'view_purchases', 'view_expenses') && <TripRates trip={trip} />}
      <Documents owner="trips" id={trip.id} canEdit={canEdit} defaultType="other" />
    </div>
  );
}

/** Libellé de l'action qui mène à un statut, depuis le statut actuel. */
const actionLabel = (from: TripStatus, to: TripStatus): MessageId =>
  to === 'completed'
    ? 'trip.action.complete'
    : to === 'planned'
      ? 'trip.action.restore'
      : from === 'completed'
        ? 'trip.action.reopen'
        : 'trip.action.start';

function TripActions({ trip }: { trip: Trip }) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const { act, remove } = useMutations('trips');
  const [busy, setBusy] = useState(false);

  const to = async (status: TripStatus) => {
    setBusy(true);
    await act((workspaceId) => catalogApi.setTripStatus(workspaceId, trip.id, status));
    setBusy(false);
  };

  return (
    <>
      {can('edit_trips') && (
        <>
          {trip.next_statuses
            .filter((status) => status !== 'cancelled')
            .map((status) => (
              <Button key={status} loading={busy} onClick={() => void to(status)}>
                {t(actionLabel(trip.status, status))}
              </Button>
            ))}
          <Button asChild variant="outline">
            <Link to={`/trips/${trip.id}/edit`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t('common.edit')}
            </Link>
          </Button>
          {trip.next_statuses.includes('cancelled') && (
            <ConfirmButton
              trigger={<Button variant="outline">{t('trip.action.cancel')}</Button>}
              question={t('trip.cancelQuestion', { name: trip.name })}
              consequence={t('trip.cancelHint')}
              confirmLabel={t('trip.action.cancel')}
              cancelLabel={t('common.keep')}
              onConfirm={() => to('cancelled')}
            />
          )}
        </>
      )}
      {can('delete_trips') && (
        <DeleteButton
          name={trip.name}
          onDelete={async () => {
            if (await remove(trip.id)) void navigate('/trips', { replace: true });
          }}
        />
      )}
    </>
  );
}

function TripBudget({ trip }: { trip: Trip }) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount } = useAmounts();
  const lines = trip.budgets ?? [];

  return (
    <DetailSection id="trip-budget" title={t('trip.budget')}>
      {isZero(trip.budget_amount) ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('trip.noBudget')}</p>
      ) : (
        <>
          <p className="text-2xl font-semibold tabular-nums">
            <bdi>{amount(trip.budget_amount)}</bdi>
          </p>
          <BudgetUse trip={trip} />
          {lines.length > 0 && (
            <dl className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {[
                ...lines.map((line) => ({
                  label: names.expenseCategory(line.category),
                  value: line.budgeted_amount,
                })),
                {
                  label: t('trip.budgetRest'),
                  value: subtract(
                    trip.budget_amount,
                    add(...lines.map((line) => line.budgeted_amount))
                  ),
                },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="min-w-0 break-words">{label}</dt>
                  <dd className="whitespace-nowrap tabular-nums">
                    <bdi>{amount(value)}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </DetailSection>
  );
}

/** Part du budget déjà engagée. Brouillons et annulations n'y comptent pas. */
function BudgetUse({ trip }: { trip: Trip }) {
  const { t } = useI18n();
  const { amount, rate } = useAmounts();
  const { data } = useTripSummary(trip.id);
  if (!data?.used_percent) return null;
  const exceeded = isNegative(data.remaining_dzd);

  return (
    <div className="space-y-2">
      <div
        role="progressbar"
        aria-label={t('trip.budgetUsed')}
        aria-valuenow={Math.min(100, Math.round(Number(data.used_percent)))}
        aria-valuetext={`${rate(data.used_percent)} %`}
        className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
      >
        <div
          className={`h-full rounded-full ${exceeded ? 'bg-loss-600' : 'bg-teal-600 dark:bg-teal-400'}`}
          style={{ width: `${Math.min(100, Number(data.used_percent))}%` }}
        />
      </div>
      <p className="flex flex-wrap justify-between gap-x-4 text-sm tabular-nums">
        <span>
          {t('trip.budgetSpent')} <bdi className="font-medium">{amount(data.spent_dzd)}</bdi>{' '}
          <bdi>({rate(data.used_percent)} %)</bdi>
        </span>
        <span className={exceeded ? 'font-medium text-loss-700 dark:text-loss-400' : ''}>
          {t(exceeded ? 'trip.budgetExceeded' : 'trip.budgetRemaining')}{' '}
          <bdi className="font-medium">{amount(data.remaining_dzd.replace('-', ''))}</bdi>
        </span>
      </p>
    </div>
  );
}
