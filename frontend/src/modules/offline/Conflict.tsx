import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { catalogApi, queryKeys, toApiFailure } from '../../services/api';
import { useOffline } from '../../services/offline/OfflineContext';
import { RESOURCES } from '../../services/offline/send';
import type { OfflineDraft } from '../../services/offline/store';
import { Button } from '../../shared/components/Button';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useAll, useSupplierOptions, useTripOptions } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { Expense, Purchase } from '../../shared/types';
import { uuid } from '../../shared/utils/uuid';
import { differences, draftFacts, recordFacts, type Field, type Names } from './differences';

const LABELS: Record<Field, MessageId> = {
  supplier: 'purchase.supplier',
  category: 'expense.category',
  date: 'common.date',
  expected: 'purchase.expectedDate',
  amount: 'expense.amount',
  line: 'offline.line',
  charges: 'purchase.charges',
  trip: 'trip.trip',
  purchase: 'expense.purchase',
  vendor: 'expense.vendor',
  reference: 'purchase.invoiceNumber',
  estimated: 'expense.isEstimated',
  notes: 'common.notes',
};

interface ConflictProps {
  draft: OfflineDraft;
  record: { id: string; code: string };
  onOpen: () => void;
}

/** Même saisie enregistrée avec un autre contenu : celle du serveur compte, la personne voit l'écart et choisit. */
export function Conflict({ draft, record, onOpen }: ConflictProps) {
  const { t } = useI18n();
  const { day } = useAmounts();
  const reference = useReferenceNames();
  const titleId = useId();
  const { keep, drop, sync } = useOffline();
  const suppliers = useSupplierOptions();
  const trips = useTripOptions();
  const categories = useAll('expenseCategories', draft.kind === 'expense');
  const currencies = useAll('currencies');
  const resource = RESOURCES[draft.kind];
  const query = useQuery({
    queryKey: queryKeys.business(draft.workspaceId, resource, 'item', record.id),
    queryFn: (): Promise<Purchase | Expense> =>
      catalogApi[resource].get(draft.workspaceId, record.id),
  });
  const isDeleted = query.error ? toApiFailure(query.error).status === 404 : false;

  const names: Names = {
    supplier: (id) => suppliers.data?.find((item) => item.id === id)?.name ?? '',
    trip: (id) => trips.data?.find((item) => item.id === id)?.name ?? '',
    category: (id) => {
      const category = categories.data?.find((item) => item.id === id);
      return category ? reference.expenseCategory(category) : '';
    },
    currency: (id) => currencies.data?.find((item) => item.id === id)?.code ?? '',
    label: (field) => t(LABELS[field]),
    day,
    yes: t('common.yes'),
    no: t('common.no'),
  };

  const saveBoth = async () => {
    await keep({ ...draft, id: uuid(), state: 'waiting', problem: undefined, record: undefined });
    await drop(draft.id);
    await sync();
  };

  const table = (saved: Purchase | Expense) => {
    const rows = differences(recordFacts(saved, names), draftFacts(draft, names));
    if (rows.length === 0) return <p className="text-sm">{t('offline.conflictSame')}</p>;
    return (
      <div className="overflow-x-auto">
        <table className="table" aria-labelledby={titleId}>
          <thead>
            <tr>
              <th scope="col">{t('offline.field')}</th>
              <th scope="col">{t('offline.onServer')}</th>
              <th scope="col">{t('offline.onDevice')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, server, device }) => (
              <tr key={label}>
                <th scope="row" className="font-normal">
                  {label}
                </th>
                <td className="font-medium">{server || '—'}</td>
                <td>{device || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <p id={titleId} className="text-sm">
        {t(isDeleted ? 'offline.conflictDeleted' : 'offline.conflictText', { code: record.code })}
      </p>
      {!isDeleted && <QueryView query={query}>{table}</QueryView>}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void drop(draft.id)}>
          {t(isDeleted ? 'common.delete' : 'offline.keepServer')}
        </Button>
        <Button variant="outline" onClick={() => void saveBoth()}>
          {t('offline.keepBoth')}
        </Button>
        {!isDeleted && (
          <Button asChild variant="ghost">
            <Link to={`/${resource}/${record.id}`} onClick={onOpen}>
              {t('offline.openRecord', { code: record.code })}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
