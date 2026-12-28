import { Link, useParams } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useBatches, useMovements, useProductStock } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ProductStock, StockBatch, Unit } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { MovementRows } from './MovementRows';
import { StockBadge } from './StockBadge';
import { StockButtons } from './StockButtons';
import { useQuantities } from './useQuantities';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Stock d'un produit : combien, où, et de quels arrivages. */
export function StockPage() {
  const { id } = useParams();
  const query = useProductStock(id);
  usePageTitle('module.inventory');
  return <QueryView query={query}>{(stock) => <Details stock={stock} />}</QueryView>;
}

function Details({ stock }: { stock: ProductStock }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, unitAmount } = useAmounts();
  const { of, packs } = useQuantities();
  const { product } = stock;
  const unit = product.base_unit;

  const figures = [
    {
      label: t('stock.onHand'),
      value: of(stock.on_hand, unit),
      detail: packs(stock.on_hand, product),
    },
    ...(isZero(stock.reserved)
      ? []
      : [
          {
            label: t('stock.reserved'),
            value: of(stock.reserved, unit),
            detail: packs(stock.reserved, product),
          },
        ]),
    ...(isZero(stock.in_transit)
      ? []
      : [
          {
            label: t('stock.inTransit'),
            value: of(stock.in_transit, unit),
            detail: packs(stock.in_transit, product),
          },
        ]),
    ...(stock.value_dzd === undefined
      ? []
      : [
          {
            label: t('stock.valueHere'),
            value: amount(stock.value_dzd),
            detail:
              stock.average_cost_dzd && `${unitAmount(stock.average_cost_dzd)} / ${unit.symbol}`,
          },
        ]),
    {
      label: t('stock.minimum'),
      value: isZero(stock.min_stock_level)
        ? t('stock.minimumNone')
        : of(stock.min_stock_level, unit),
      detail: null,
    },
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={names.product(product)}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{product.code}</bdi>
            <StockBadge state={stock.state} />
          </span>
        }
        back={{ to: '/inventory', label: t('module.inventory') }}
        actions={
          <>
            <StockButtons stock={stock} />
            {can('view_products') && (
              <Button asChild variant="outline">
                <Link to={`/products/${product.id}`}>{t('stock.productPage')}</Link>
              </Button>
            )}
          </>
        }
      />

      <dl className="card grid grid-cols-2 gap-x-6 gap-y-5 p-5 sm:p-6 md:grid-cols-4">
        {figures.map(({ label, value, detail }) => (
          <div key={label} className="min-w-0">
            <dt className={muted}>{label}</dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums">
              <bdi>{value}</bdi>
              {detail && (
                <span className={`block font-normal ${muted}`}>
                  <bdi>{detail}</bdi>
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      <DetailSection id="stock-places" title={t('stock.places')}>
        {stock.places.length === 0 ? (
          <p className={muted}>{t('stock.noPlace')}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {stock.places.map(({ warehouse, variant, on_hand, in_transit }) => (
              <li
                key={`${warehouse.id}-${variant?.id ?? ''}`}
                className="flex items-start justify-between gap-4 py-2.5"
              >
                <span className="min-w-0 break-words">
                  {warehouse.name}
                  {variant && ` · ${variant.name}`}
                </span>
                <span className="shrink-0 text-end tabular-nums">
                  <span className="block font-medium">
                    <bdi>{of(on_hand, unit)}</bdi>
                  </span>
                  {!isZero(in_transit) && (
                    <span className={`block ${muted}`}>
                      {t('stock.inTransitQuantity', { amount: of(in_transit, unit) })}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <Lots stock={stock} />
      <Latest stock={stock} />
    </div>
  );
}

function Lots({ stock: { product } }: { stock: ProductStock }) {
  const { t } = useI18n();
  const seesCosts = usePermissions()('manage_landed_costs');
  const query = useBatches({ product_id: product.id, per_page: 50 });
  return (
    <DetailSection id="stock-lots" title={t('stock.lots')}>
      {seesCosts && (
        <p className={muted}>
          {t(product.costing_method === 'WAC' ? 'stock.lotsHintAverage' : 'stock.lotsHint')}
        </p>
      )}
      <QueryView query={query}>
        {({ data }) =>
          data.length === 0 ? (
            <p className={muted}>{t('stock.noPlace')}</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.map((batch) => (
                <Lot key={batch.id} batch={batch} unit={product.base_unit} />
              ))}
            </ul>
          )
        }
      </QueryView>
    </DetailSection>
  );
}

function Lot({ batch, unit }: { batch: StockBatch; unit: Unit }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount, unitAmount, quantity, day } = useAmounts();
  const { of } = useQuantities();
  const { purchase, adjustment } = batch;

  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="break-words">
          <span className="font-medium">{day(batch.received_date)}</span>
          {' · '}
          {purchase ? (
            <>
              {can('view_purchases') ? (
                <Link to={`/purchases/${purchase.id}`} className="underline">
                  <bdi className="whitespace-nowrap">{purchase.code}</bdi>
                </Link>
              ) : (
                <bdi className="whitespace-nowrap">{purchase.code}</bdi>
              )}
              {', '}
              <bdi>{purchase.supplier}</bdi>
            </>
          ) : adjustment ? (
            t(`adjust.reason.${adjustment.reason}`)
          ) : (
            t('stock.openingLot')
          )}
        </p>
        <p className={`break-words ${muted}`}>
          <Dotted
            parts={[
              batch.warehouse.name,
              batch.variant?.name,
              batch.status === 'in_transit' && t('stock.inTransit'),
            ]}
          />
        </p>
      </div>
      <p className="shrink-0 text-end tabular-nums">
        <span className="block">
          {t('stock.lotOf', {
            amount: quantity(batch.quantity_remaining),
            total: of(batch.quantity_received, unit),
          })}
        </span>
        {batch.unit_cost_dzd !== undefined && batch.value_dzd !== undefined && (
          <span className={`block ${muted}`}>
            <bdi className="whitespace-nowrap">
              {unitAmount(batch.unit_cost_dzd)} / {unit.symbol}
            </bdi>
            <span className="block whitespace-nowrap">
              <bdi>{amount(batch.value_dzd)}</bdi>
            </span>
          </span>
        )}
      </p>
    </li>
  );
}

function Latest({ stock: { product } }: { stock: ProductStock }) {
  const { t } = useI18n();
  const query = useMovements({ product_id: product.id, per_page: 8 });
  return (
    <DetailSection id="stock-movements" title={t('stock.latest')}>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <p className={muted}>{t('movement.empty')}</p>
          ) : (
            <>
              <MovementRows movements={data} label={t('stock.latest')} />
              {meta.last_page > 1 && (
                <Link
                  to={`/inventory?tab=movements&product_id=${product.id}`}
                  className="text-sm underline"
                >
                  {t('stock.allMovements')}
                </Link>
              )}
            </>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
