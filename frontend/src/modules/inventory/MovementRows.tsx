import { Link } from 'react-router-dom';
import { Dotted } from '../../shared/components/Dotted';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePermissions, type Permission } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import { ADJUSTMENT_REASONS, RETURN_REASONS, type StockMovement } from '../../shared/types';
import { isNegative, isZero } from '../../shared/utils/decimal';
import { useQuantities } from './useQuantities';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';
/** Raisons choisies dans une liste ; les autres ont été écrites par quelqu'un. */
const REASON_LABELS: Record<string, MessageId | undefined> = Object.fromEntries<MessageId>([
  ...RETURN_REASONS.map((reason) => [reason, `return.reason.${reason}`] as const),
  ...Object.values(ADJUSTMENT_REASONS)
    .flat()
    .map((reason) => [reason, `adjust.reason.${reason}`] as const),
]);
/** Opérations qui ont leur page. Un retour s'ouvre dans la vente d'où il vient. */
const PAGES: Record<string, { path: string; permission: Permission } | undefined> = {
  purchase: { path: '/purchases', permission: 'view_purchases' },
  sale: { path: '/sales', permission: 'view_sales' },
  return: { path: '/sales', permission: 'view_sales' },
};

/** Entrées et sorties, la plus récente d'abord. */
export function MovementRows({
  movements,
  label,
  showProduct = false,
}: {
  movements: StockMovement[];
  label: string;
  showProduct?: boolean;
}) {
  return (
    <ul aria-label={label} className="divide-y divide-neutral-200 dark:divide-neutral-800">
      {movements.map((movement) => (
        <Row key={movement.id} movement={movement} showProduct={showProduct} />
      ))}
    </ul>
  );
}

function Row({ movement, showProduct }: { movement: StockMovement; showProduct: boolean }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, day } = useAmounts();
  const { of, change } = useQuantities();
  const { product, source, reason } = movement;
  const page = PAGES[source.type];
  const reasonId = reason && REASON_LABELS[reason];
  const unit = product.base_unit;
  const onlyCost = isZero(movement.quantity);

  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="break-words">
          <span className="font-medium">{t(`movement.type.${movement.type}`)}</span>
          {reason && ` · ${reasonId ? t(reasonId) : reason}`}
          {source.code && (
            <>
              {' · '}
              {page && can(page.permission) ? (
                <Link to={`${page.path}/${source.id}`} className="underline">
                  <bdi className="whitespace-nowrap">{source.code}</bdi>
                </Link>
              ) : (
                <bdi className="whitespace-nowrap">{source.code}</bdi>
              )}
            </>
          )}
        </p>
        {showProduct && (
          <p className="break-words">
            <Link to={`/inventory/${product.id}`} className="hover:underline">
              {names.product(product)}
            </Link>
            {movement.variant && ` · ${movement.variant.name}`}
          </p>
        )}
        <p className={`break-words ${muted}`}>
          <Dotted
            parts={[
              day(movement.moved_on),
              movement.warehouse.name,
              !showProduct && movement.variant?.name,
              movement.created_by,
            ]}
          />
        </p>
      </div>
      <p className="shrink-0 text-end tabular-nums">
        {!onlyCost && (
          <span
            className={`block whitespace-nowrap font-medium ${
              isNegative(movement.quantity) ? '' : 'text-profit-700 dark:text-profit-400'
            }`}
          >
            <bdi>{change(movement.quantity, unit)}</bdi>
          </span>
        )}
        {movement.total_cost_dzd !== undefined && (
          <span className={`block whitespace-nowrap ${onlyCost ? 'font-medium' : muted}`}>
            <bdi>{amount(movement.total_cost_dzd)}</bdi>
          </span>
        )}
        <span className={`block ${muted}`}>
          {t('movement.left', { amount: of(movement.quantity_after, unit) })}
        </span>
      </p>
    </li>
  );
}
