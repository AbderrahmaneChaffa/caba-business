import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { salesApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { DetailSection, Details } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useItem, useMutations } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Sale, SaleItem, SaleStatus } from '../../shared/types';
import { isNegative, isZero } from '../../shared/utils/decimal';
import { useQuantities } from '../inventory/useQuantities';
import { SaleDocuments } from '../invoices/SaleDocuments';
import { MarginText } from './MarginText';
import { MoneyForm } from './MoneyForm';
import { SaleBadges } from './SaleBadges';
import { SaleInfoForm } from './SaleInfoForm';
import { SalePayments } from './SalePayments';
import { SaleReturns } from './SaleReturns';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

export function SalePage() {
  const { id } = useParams();
  const query = useItem('sales', id);
  usePageTitle('module.sales');

  return <QueryView query={query}>{(sale) => <SaleDetails sale={sale} />}</QueryView>;
}

function SaleDetails({ sale }: { sale: Sale }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount, day } = useAmounts();
  const [paying, setPaying] = useState(false);
  const { customer } = sale;
  const canPay = can('manage_sale_payments');

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={sale.code}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {customer?.name ?? t('customer.walkIn')}
            <SaleBadges sale={sale} />
          </span>
        }
        back={{ to: '/sales', label: t('module.sales') }}
        actions={<SaleActions sale={sale} />}
      />
      {sale.market_order && (
        <Alert
          tone="info"
          action={
            can('view_market_orders') && (
              <Button asChild size="sm" variant="outline">
                <Link to={`/store/orders/${sale.market_order.id}`}>{t('sale.seeOrder')}</Link>
              </Button>
            )
          }
        >
          {t('sale.fromOrder', { code: sale.market_order.number })}
        </Alert>
      )}
      {sale.status === 'draft' && <Alert tone="info">{t('sale.draftNotice')}</Alert>}
      {sale.status === 'cancelled' && (
        <Alert tone="warning">
          {t('sale.cancelledBy', {
            name: sale.cancelled_by ?? '—',
            label: sale.cancel_reason ?? '—',
          })}
        </Alert>
      )}
      {sale.payment_status === 'refund_due' && (
        <Alert
          tone="warning"
          action={
            canPay && (
              <Button size="sm" variant="outline" onClick={() => setPaying(true)}>
                {t('sale.refund')}
              </Button>
            )
          }
        >
          {t('sale.refundDue', { amount: amount(sale.balance_due.replace('-', '')) })}
        </Alert>
      )}

      <DetailSection id="sale-info" title={t('sale.info')}>
        <Details
          items={[
            {
              label: t('customer.customer'),
              value: customer ? (
                <Link to={`/customers/${customer.id}`} className="underline">
                  {customer.name}
                </Link>
              ) : (
                t('customer.walkIn')
              ),
            },
            {
              label: t('common.phone'),
              value: customer?.phone && (
                <a href={`tel:${customer.phone.replace(/[^\d+]/g, '')}`} className="underline">
                  <bdi>{customer.phone}</bdi>
                </a>
              ),
            },
            { label: t('sale.date'), value: day(sale.sale_date) },
            { label: t('sale.dueDate'), value: sale.due_date && day(sale.due_date) },
            ...(sale.warehouse
              ? [{ label: t('stock.warehouse'), value: sale.warehouse.name }]
              : []),
            { label: t('common.notes'), value: sale.notes, wide: true },
          ]}
        />
      </DetailSection>

      <SaleLines sale={sale} />
      {sale.gross_profit !== undefined && <SaleProfit sale={sale} />}
      {(sale.status !== 'cancelled' || !!sale.payments?.length) && (
        <SalePayments sale={sale} onPay={() => setPaying(true)} />
      )}
      {sale.status !== 'cancelled' && <SaleDocuments sale={sale} />}
      {(sale.status === 'confirmed' || !!sale.returns?.length) && (
        <SaleReturns
          sale={sale}
          // Le remboursement suit le retour, s'il y a quelque chose à rendre
          onSaved={(saved) => canPay && isNegative(saved.balance_due) && setPaying(true)}
        />
      )}
      {paying && <MoneyForm sale={sale} onClose={() => setPaying(false)} />}
    </div>
  );
}

function SaleActions({ sale }: { sale: Sale }) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const { act, remove } = useMutations('sales');
  const [dialog, setDialog] = useState<'edit' | 'cancel' | null>(null);
  const [busy, setBusy] = useState(false);
  const canEdit = can('edit_sales');

  const to = async (status: SaleStatus, details: Record<string, string> = {}) => {
    setBusy(true);
    await act((workspaceId) => salesApi.setStatus(workspaceId, sale.id, { status, ...details }));
    setBusy(false);
  };

  return (
    <>
      {canEdit && sale.status === 'draft' && (
        <Button asChild>
          <Link to={`/sales/${sale.id}/edit`}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t('sale.resume')}
          </Link>
        </Button>
      )}
      {canEdit && sale.status === 'confirmed' && (
        <>
          <Button
            variant="outline"
            aria-label={t('sale.editInfo')}
            onClick={() => setDialog('edit')}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t('common.edit')}
          </Button>
          {/* Une vente née d'une commande en ligne suit son état */}
          {sale.source !== 'market' && (
            <>
              <ConfirmButton
                trigger={
                  <Button variant="outline" loading={busy}>
                    {t('sale.reopen')}
                  </Button>
                }
                question={t('sale.reopenItem', { code: sale.code })}
                consequence={t('sale.reopenHint')}
                confirmLabel={t('sale.reopen')}
                onConfirm={() => to('draft')}
              />
              <Button variant="outline" onClick={() => setDialog('cancel')}>
                {t('sale.cancel')}
              </Button>
            </>
          )}
        </>
      )}
      {canEdit && sale.status === 'cancelled' && sale.source !== 'market' && (
        <Button variant="outline" loading={busy} onClick={() => void to('draft')}>
          {t('purchase.action.restore')}
        </Button>
      )}
      {can('delete_sales') && sale.status === 'draft' && (
        <DeleteButton
          name={sale.code}
          onDelete={async () => {
            if (await remove(sale.id)) void navigate('/sales', { replace: true });
          }}
        />
      )}
      {dialog === 'edit' && <SaleInfoForm sale={sale} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && (
        <ReasonModal
          title={t('sale.cancelItem', { code: sale.code })}
          hint={t('sale.cancelHint')}
          confirmLabel={t('sale.cancel')}
          onConfirm={(reason) => to('cancelled', { reason })}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function SaleLines({ sale }: { sale: Sale }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const charges = [
    { label: t('sale.discount_amount'), value: sale.discount_amount, sign: '− ' },
    { label: t('sale.shipping_cost'), value: sale.shipping_cost, sign: '' },
    { label: t('sale.tax_amount'), value: sale.tax_amount, sign: '' },
  ].filter(({ value }) => !isZero(value));
  const rows = charges.length
    ? [{ label: t('purchase.subtotal'), value: sale.subtotal, sign: '' }, ...charges]
    : [];

  return (
    <DetailSection id="sale-lines" title={t('purchase.lines')}>
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {(sale.items ?? []).map((item) => (
          <Line key={item.id} item={item} />
        ))}
      </ul>
      <dl className="space-y-1 border-t border-neutral-200 pt-4 tabular-nums dark:border-neutral-800">
        {rows.map(({ label, value, sign }) => (
          <div key={label} className={`flex justify-between gap-4 ${muted}`}>
            <dt>{label}</dt>
            <dd>
              <bdi>
                {sign}
                {amount(value)}
              </bdi>
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 pt-1 text-lg font-semibold">
          <dt>{t('purchase.total')}</dt>
          <dd>
            <bdi>{amount(sale.total_amount)}</bdi>
          </dd>
        </div>
        {!isZero(sale.returned_amount) && (
          <div className={`flex justify-between gap-4 ${muted}`}>
            <dt>{t('return.title')}</dt>
            <dd>
              <bdi>− {amount(sale.returned_amount)}</bdi>
            </dd>
          </div>
        )}
      </dl>
    </DetailSection>
  );
}

function Line({ item }: { item: SaleItem }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, unitAmount, quantity } = useAmounts();
  const { of } = useQuantities();
  const { product, lots = [] } = item;
  const label = product ? names.product(product) : '—';
  const symbol = product?.base_unit.symbol ?? '';

  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words font-medium">
            {can('view_products') ? (
              <Link to={`/products/${item.product_id}`} className="hover:underline">
                {label}
              </Link>
            ) : (
              label
            )}
            {item.variant && ` · ${item.variant.name}`}
          </p>
          <p className={muted}>
            <bdi>
              {quantity(item.quantity)} {item.unit.symbol}
              {item.unit_id !== product?.base_unit_id &&
                ` = ${quantity(item.quantity_base)} ${symbol}`}
            </bdi>
            {' · '}
            <bdi>
              {unitAmount(item.price_per_base_unit)} / {symbol}
            </bdi>
            {!isZero(item.discount_amount) && (
              <>
                {' · '}
                {t('purchase.discount')}{' '}
                <bdi>
                  {isZero(item.discount_percentage)
                    ? amount(item.discount_amount)
                    : `${quantity(item.discount_percentage)} %`}
                </bdi>
              </>
            )}
          </p>
          {product && !isZero(item.quantity_returned) && (
            <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
              {t('return.returned', { amount: of(item.quantity_returned, product.base_unit) })}
            </p>
          )}
          {item.notes && <p className={`break-words ${muted}`}>{item.notes}</p>}
        </div>
        <bdi className="whitespace-nowrap font-medium tabular-nums">{amount(item.line_total)}</bdi>
      </div>
      {item.gross_profit !== undefined && item.unit_cost_dzd !== undefined && (
        <div className="mt-1.5 text-sm">
          <MarginText
            margin={{
              gross_profit: item.gross_profit,
              margin_percentage: item.margin_percentage ?? null,
              markup_percentage: item.markup_percentage ?? null,
            }}
            note={!isZero(item.quantity_returned) && t('sale.beforeReturns')}
          />
          <p className={muted}>
            {t('profit.unitCost', { amount: `${unitAmount(item.unit_cost_dzd)} / ${symbol}` })}
          </p>
          {product && lots.length > 0 && (
            <details className="mt-1">
              <summary className="w-fit cursor-pointer rounded font-medium text-neutral-700 hover:underline dark:text-neutral-300">
                {t('profit.lots')} ({lots.length})
              </summary>
              <ul className={`mt-1.5 space-y-1 ${muted}`}>
                {lots.map((lot, index) => (
                  <li key={index}>
                    {t('profit.lot', {
                      amount: of(lot.quantity, product.base_unit),
                      spent: unitAmount(lot.unit_cost_dzd),
                    })}
                    {lot.purchase && (
                      <>
                        {' · '}
                        {can('view_purchases') ? (
                          <Link to={`/purchases/${lot.purchase.id}`} className="underline">
                            <bdi>{lot.purchase.code}</bdi>
                          </Link>
                        ) : (
                          <bdi>{lot.purchase.code}</bdi>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </li>
  );
}

/** Visible seulement par qui voit les coûts de revient. */
function SaleProfit({ sale }: { sale: Sale }) {
  const { t, formatNumber } = useI18n();
  const { amount } = useAmounts();
  const percent = (value: string | null | undefined) =>
    value == null ? '—' : `${formatNumber(Number(value), { maximumFractionDigits: 2 })} %`;
  const profit = sale.gross_profit ?? '0';
  const isLoss = isNegative(profit);

  return (
    <DetailSection id="sale-profit" title={t('profit.title')}>
      <p
        className={`text-2xl font-semibold tabular-nums ${
          isLoss ? 'text-loss-700 dark:text-loss-400' : 'text-profit-700 dark:text-profit-400'
        }`}
      >
        <bdi>{amount(profit)}</bdi>
      </p>
      <Details
        items={[
          {
            label: t(isZero(sale.returned_amount) ? 'profit.revenue' : 'profit.revenueNet'),
            value: <bdi>{amount(sale.revenue ?? '0')}</bdi>,
          },
          { label: t('profit.cost'), value: <bdi>{amount(sale.cost_of_goods ?? '0')}</bdi> },
          { label: t('profit.margin'), value: <bdi>{percent(sale.margin_percentage)}</bdi> },
          { label: t('profit.markup'), value: <bdi>{percent(sale.markup_percentage)}</bdi> },
        ]}
      />
      <p className={muted}>{t('profit.excluded')}</p>
    </DetailSection>
  );
}
