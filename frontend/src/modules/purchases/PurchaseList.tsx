import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePage } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PurchaseBadges } from './PurchaseBadges';

interface PurchaseListProps {
  /** Fiche dont on montre les achats. */
  by: 'supplier_id' | 'trip_id';
  id: string;
  /** Faux pour un voyage annulé ou un fournisseur archivé. */
  canAdd: boolean;
}

/** Derniers achats d'un fournisseur ou d'un voyage, dans sa fiche. */
export function PurchaseList({ by, id, canAdd }: PurchaseListProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount, day } = useAmounts();
  const query = usePage('purchases', { [by]: id, per_page: 5 });

  return (
    <DetailSection
      id="purchases"
      title={t('module.purchases')}
      actions={
        canAdd &&
        can('create_purchases') && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/purchases/new?${by}=${id}`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('purchase.new')}
            </Link>
          </Button>
        )
      }
    >
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('purchase.empty')}</p>
          ) : (
            <>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {items.map((purchase) => (
                  <li key={purchase.id} className="flex items-start justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <Link
                        to={`/purchases/${purchase.id}`}
                        className="break-words font-medium hover:underline"
                      >
                        {by === 'trip_id' ? purchase.supplier.name : purchase.code}
                      </Link>
                      <span className="mb-1.5 block text-sm text-neutral-600 dark:text-neutral-400">
                        {by === 'trip_id' && (
                          <>
                            <bdi>{purchase.code}</bdi> ·{' '}
                          </>
                        )}
                        {day(purchase.order_date)}
                      </span>
                      <PurchaseBadges purchase={purchase} />
                    </span>
                    <span className="text-end tabular-nums">
                      <bdi className="block whitespace-nowrap font-medium">
                        {amount(purchase.total_amount, purchase.currency.code)}
                      </bdi>
                      {!purchase.currency.is_base && (
                        <bdi className="block whitespace-nowrap text-sm text-neutral-600 dark:text-neutral-400">
                          {amount(purchase.total_amount_dzd)}
                        </bdi>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {meta.last_page > 1 && (
                <Link to={`/purchases?${by}=${id}`} className="text-sm underline">
                  {t('purchase.all', { count: meta.total })}
                </Link>
              )}
            </>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
