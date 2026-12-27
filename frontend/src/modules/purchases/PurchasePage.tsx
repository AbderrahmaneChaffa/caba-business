import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Ban, Pencil, Plus } from 'lucide-react';
import { catalogApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { DetailSection, Details } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { Documents } from '../../shared/components/Documents';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useItem, useMutations } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { Purchase, PurchaseItem, PurchasePayment, PurchaseStatus } from '../../shared/types';
import { isNegative, isZero } from '../../shared/utils/decimal';
import { LandedCosts } from '../costs/LandedCosts';
import { ExpenseList } from '../expenses/ExpenseList';
import { useQuantities } from '../inventory/useQuantities';
import { PaymentForm } from './PaymentForm';
import { PurchaseBadges } from './PurchaseBadges';
import { remainingOf } from './purchaseMath';
import { ReceptionForm } from './ReceptionForm';
import { Receptions } from './Receptions';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

export function PurchasePage() {
  const { id } = useParams();
  const query = useItem('purchases', id);
  usePageTitle('module.purchases');

  return (
    <QueryView query={query}>{(purchase) => <PurchaseDetails purchase={purchase} />}</QueryView>
  );
}

function PurchaseDetails({ purchase }: { purchase: Purchase }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { day, rate } = useAmounts();
  const { supplier, trip, currency } = purchase;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={purchase.code}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {supplier.name}
            <PurchaseBadges purchase={purchase} />
          </span>
        }
        back={{ to: '/purchases', label: t('module.purchases') }}
        actions={<PurchaseActions purchase={purchase} />}
      />
      {purchase.status === 'draft' && <Alert tone="info">{t('purchase.draftNotice')}</Alert>}
      {purchase.status === 'cancelled' && (
        <Alert tone="warning">
          {t('purchase.cancelledBy', {
            name: purchase.cancelled_by ?? '—',
            label: purchase.cancel_reason ?? '—',
          })}
        </Alert>
      )}

      <DetailSection id="purchase-info" title={t('purchase.info')}>
        <Details
          items={[
            {
              label: t('purchase.supplier'),
              value: can('view_suppliers') ? (
                <Link to={`/suppliers/${supplier.id}`} className="underline">
                  {supplier.name}
                </Link>
              ) : (
                supplier.name
              ),
            },
            {
              label: t('trip.trip'),
              value:
                trip &&
                (can('view_trips') ? (
                  <Link to={`/trips/${trip.id}`} className="underline">
                    {trip.name}
                  </Link>
                ) : (
                  trip.name
                )),
            },
            { label: t('purchase.orderDate'), value: day(purchase.order_date) },
            purchase.received_date
              ? { label: t('purchase.receivedDate'), value: day(purchase.received_date) }
              : {
                  label: t('purchase.expectedDate'),
                  value: purchase.expected_date && day(purchase.expected_date),
                },
            {
              label: t('purchase.invoiceNumber'),
              value: purchase.supplier_invoice_number && (
                <bdi>{purchase.supplier_invoice_number}</bdi>
              ),
            },
            ...(currency.is_base
              ? []
              : [
                  {
                    label: t('purchase.frozenRate'),
                    value: (
                      <>
                        <bdi>
                          1 {currency.code} = {rate(purchase.exchange_rate)} {t('common.dzd')}
                        </bdi>
                        <span className={`block ${muted}`}>
                          {t(`purchase.origin.${purchase.rate_origin}`)}
                        </span>
                      </>
                    ),
                  },
                ]),
            { label: t('common.notes'), value: purchase.notes, wide: true },
          ]}
        />
      </DetailSection>

      <PurchaseLines purchase={purchase} />
      {purchase.status !== 'draft' && purchase.status !== 'cancelled' && (
        <Receptions purchase={purchase} />
      )}
      <PurchasePayments purchase={purchase} />
      {can('view_expenses') && (
        <ExpenseList by="purchase_id" id={purchase.id} canAdd={purchase.status !== 'cancelled'} />
      )}
      {can('manage_landed_costs') && <LandedCosts of="purchases" id={purchase.id} />}
      <Documents
        owner="purchases"
        id={purchase.id}
        canEdit={can('edit_purchases')}
        defaultType="invoice"
      />
    </div>
  );
}

/** Libellé de l'action qui mène à un statut, depuis le statut actuel. */
const actionLabel = (from: PurchaseStatus, to: PurchaseStatus): MessageId =>
  to === 'received'
    ? 'purchase.action.receive'
    : to === 'draft'
      ? 'purchase.action.restore'
      : from === 'received' || from === 'partial'
        ? 'purchase.action.reopen'
        : 'purchase.action.order';

function PurchaseActions({ purchase }: { purchase: Purchase }) {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const { act, remove } = useMutations('purchases');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'receive' | 'cancel' | null>(null);

  const to = async (status: PurchaseStatus, details: Record<string, string> = {}) => {
    setBusy(true);
    await act((workspaceId) =>
      catalogApi.setPurchaseStatus(workspaceId, purchase.id, { status, ...details })
    );
    setBusy(false);
  };
  const isStocked = purchase.status === 'received' || purchase.status === 'partial';
  // Un brouillon passe par la commande avant la réception, sauf achat fait sur place
  const steps = purchase.next_statuses.filter(
    (status) =>
      status !== 'cancelled' && can(status === 'received' ? 'receive_purchases' : 'edit_purchases')
  );

  return (
    <>
      {steps.map((status, index) => {
        const label = t(actionLabel(purchase.status, status));
        // Rouvrir vide le stock de ce qui est arrivé : la question se pose d'abord
        return isStocked && status === 'ordered' ? (
          <ConfirmButton
            key={status}
            trigger={<Button variant="outline">{label}</Button>}
            question={t('purchase.reopenItem', { code: purchase.code })}
            consequence={t('reception.reopenHint')}
            confirmLabel={label}
            onConfirm={() => to(status)}
          />
        ) : (
          <Button
            key={status}
            variant={index === 0 ? 'primary' : 'outline'}
            loading={busy && status !== 'received'}
            onClick={() => (status === 'received' ? setDialog('receive') : void to(status))}
          >
            {label}
          </Button>
        );
      })}
      {can('edit_purchases') && purchase.is_editable && (
        <Button asChild variant="outline">
          <Link to={`/purchases/${purchase.id}/edit`}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t('common.edit')}
          </Link>
        </Button>
      )}
      {can('edit_purchases') &&
        purchase.status === 'ordered' &&
        purchase.next_statuses.includes('cancelled') && (
          <Button variant="outline" onClick={() => setDialog('cancel')}>
            {t('purchase.action.cancel')}
          </Button>
        )}
      {can('delete_purchases') && purchase.status === 'draft' && (
        <DeleteButton
          name={purchase.code}
          onDelete={async () => {
            if (await remove(purchase.id)) void navigate('/purchases', { replace: true });
          }}
        />
      )}
      {dialog === 'receive' && (
        <ReceptionForm purchase={purchase} onClose={() => setDialog(null)} />
      )}
      {dialog === 'cancel' && (
        <ReasonModal
          title={t('purchase.cancelItem', { code: purchase.code })}
          hint={t('purchase.cancelHint')}
          confirmLabel={t('purchase.action.cancel')}
          onConfirm={(reason) => to('cancelled', { reason })}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function PurchaseLines({ purchase }: { purchase: Purchase }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const code = purchase.currency.code;
  const items = purchase.items ?? [];
  const charges = [
    { label: t('purchase.discount_amount'), value: purchase.discount_amount, sign: '− ' },
    { label: t('purchase.shipping_cost'), value: purchase.shipping_cost, sign: '' },
    { label: t('purchase.tax_amount'), value: purchase.tax_amount, sign: '' },
    { label: t('purchase.other_charges'), value: purchase.other_charges, sign: '' },
  ].filter(({ value }) => !isZero(value));

  return (
    <DetailSection id="purchase-lines" title={t('purchase.lines')}>
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {items.map((item) => (
          <Line key={item.id} item={item} purchase={purchase} />
        ))}
      </ul>
      <dl className="space-y-1 border-t border-neutral-200 pt-4 tabular-nums dark:border-neutral-800">
        {charges.length > 0 &&
          [{ label: t('purchase.subtotal'), value: purchase.subtotal, sign: '' }, ...charges].map(
            ({ label, value, sign }) => (
              <div key={label} className={`flex justify-between gap-4 ${muted}`}>
                <dt>{label}</dt>
                <dd>
                  <bdi>
                    {sign}
                    {amount(value, code)}
                  </bdi>
                </dd>
              </div>
            )
          )}
        <div className="flex justify-between gap-4 pt-1 text-lg font-semibold">
          <dt>{t('purchase.total')}</dt>
          <dd className="text-end">
            <bdi className="block">{amount(purchase.total_amount, code)}</bdi>
            {!purchase.currency.is_base && (
              <bdi className={`block font-normal ${muted}`}>
                {amount(purchase.total_amount_dzd)}
              </bdi>
            )}
          </dd>
        </div>
      </dl>
    </DetailSection>
  );
}

function Line({ item, purchase }: { item: PurchaseItem; purchase: Purchase }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, unitAmount, quantity } = useAmounts();
  const { of } = useQuantities();
  const code = purchase.currency.code;
  const product = item.product;
  const label = product ? names.product(product) : '—';
  const symbol = product?.base_unit.symbol ?? '';
  const hasDiscount = !isZero(item.discount_amount);

  return (
    <li className="flex items-start justify-between gap-4 py-3">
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
          {hasDiscount && (
            <>
              {' · '}
              {t('purchase.discount')}{' '}
              <bdi>
                {isZero(item.discount_percentage)
                  ? amount(item.discount_amount, code)
                  : `${quantity(item.discount_percentage)} %`}
              </bdi>
            </>
          )}
        </p>
        <p className={muted}>
          <bdi>
            {unitAmount(item.cost_per_base_unit, code)} / {symbol}
          </bdi>
          {!purchase.currency.is_base && (
            <>
              {' · '}
              <bdi>
                {unitAmount(item.cost_per_base_unit_dzd)} / {symbol}
              </bdi>
            </>
          )}
          {!isZero(item.charges_share.replace('-', '')) && ` (${t('purchase.chargesIncluded')})`}
        </p>
        {product && purchase.status !== 'draft' && purchase.status !== 'cancelled' && (
          <Progress item={item} of={(value) => of(value, product.base_unit)} />
        )}
        {item.notes && <p className={`break-words ${muted}`}>{item.notes}</p>}
      </div>
      <bdi className="whitespace-nowrap font-medium tabular-nums">
        {amount(item.line_total, code)}
      </bdi>
    </li>
  );
}

/** Ce qui est arrivé d'une ligne, quand ce n'est pas toute la quantité commandée. */
function Progress({ item, of }: { item: PurchaseItem; of: (value: string) => string }) {
  const { t } = useI18n();
  const { quantity_received: received, quantity_missing: missing } = item;
  if (isZero(missing) && (isZero(received) || isZero(remainingOf(item)))) return null;
  return (
    <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
      <Dotted
        parts={[
          t('reception.received', { amount: of(received) }),
          !isZero(missing) && t('reception.missing', { amount: of(missing) }),
        ]}
      />
    </p>
  );
}

function PurchasePayments({ purchase }: { purchase: Purchase }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount } = useAmounts();
  const { act } = useMutations('purchases');
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState<PurchasePayment | null>(null);
  const code = purchase.currency.code;
  const engaged = purchase.status !== 'draft' && purchase.status !== 'cancelled';
  const canPay = can('manage_purchase_payments');
  const payments = purchase.payments ?? [];
  const gap = purchase.exchange_gap_dzd;

  return (
    <DetailSection
      id="purchase-payments"
      title={t('purchase.payments')}
      actions={
        canPay &&
        engaged &&
        !isZero(purchase.balance_due) && (
          <Button size="sm" variant="outline" onClick={() => setPaying(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('purchase.pay')}
          </Button>
        )
      }
    >
      {payments.length === 0 ? (
        <p className={muted}>
          {t(purchase.status === 'draft' ? 'purchase.payAfterOrder' : 'purchase.noPayment')}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {payments.map((payment) => (
            <Payment
              key={payment.id}
              payment={payment}
              currency={code}
              onCancel={canPay ? () => setCancelling(payment) : undefined}
            />
          ))}
        </ul>
      )}
      {engaged && (
        <dl className="grid gap-4 border-t border-neutral-200 pt-4 tabular-nums dark:border-neutral-800 sm:grid-cols-3">
          <div>
            <dt className={muted}>{t('purchase.paid')}</dt>
            <dd className="font-semibold">
              <bdi>{amount(purchase.paid_amount, code)}</bdi>
            </dd>
          </div>
          <div>
            <dt className={muted}>{t('purchase.remaining')}</dt>
            <dd className="font-semibold">
              <bdi>{amount(purchase.balance_due, code)}</bdi>
            </dd>
          </div>
          {!isZero(gap.replace('-', '')) && (
            <div>
              <dt className={muted}>{t('purchase.exchangeGap')}</dt>
              <dd>
                <bdi className="font-semibold">
                  {isNegative(gap) ? '' : '+'}
                  {amount(gap)}
                </bdi>
                <span className={`block ${muted}`}>{t('purchase.exchangeGapHint')}</span>
              </dd>
            </div>
          )}
        </dl>
      )}
      {paying && <PaymentForm purchase={purchase} onClose={() => setPaying(false)} />}
      {cancelling && (
        <ReasonModal
          title={t('purchase.cancelPayment')}
          hint={t('purchase.cancelPaymentHint')}
          confirmLabel={t('purchase.cancelPayment')}
          onConfirm={async (reason) => {
            const done = await act((workspaceId) =>
              catalogApi.cancelPurchasePayment(workspaceId, purchase.id, cancelling.id, reason)
            );
            if (done) toast.success(t('purchase.paymentCancelled'));
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </DetailSection>
  );
}

function Payment({
  payment,
  currency,
  onCancel,
}: {
  payment: PurchasePayment;
  currency: string;
  onCancel: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount, rate, day } = useAmounts();
  const cancelled = payment.cancelled_at !== null;
  const figure = cancelled ? 'line-through opacity-60' : '';

  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="break-words">
          {day(payment.payment_date)} · {names.paymentMethod(payment.method)}
        </p>
        {(payment.reference || payment.notes) && (
          <p className={`break-words ${muted}`}>
            {[payment.reference, payment.notes].filter(Boolean).join(' · ')}
          </p>
        )}
        {cancelled && (
          <p className={`mt-1 ${muted}`}>
            <span className="badge-destructive">{t('exchange.cancelled')}</span>{' '}
            {t('purchase.paymentCancelledBy', {
              name: payment.cancelled_by ?? '—',
              label: payment.cancel_reason ?? '—',
            })}
          </p>
        )}
      </div>
      <div className="flex items-start gap-1">
        <p className={`text-end tabular-nums ${figure}`}>
          <bdi className="block whitespace-nowrap font-medium">
            {amount(payment.amount, payment.currency.code)}
          </bdi>
          {payment.currency.code !== currency && (
            <span className={`block ${muted}`}>
              {t('purchase.settled')} <bdi>{amount(payment.settled_amount, currency)}</bdi>
            </span>
          )}
          {!payment.currency.is_base && (
            <span className={`block ${muted}`}>
              <bdi>{amount(payment.amount_dzd)}</bdi> <bdi>({rate(payment.exchange_rate)})</bdi>
            </span>
          )}
        </p>
        {onCancel && !cancelled && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('purchase.cancelPayment')}
            onClick={onCancel}
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  );
}
