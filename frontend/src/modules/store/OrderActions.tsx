import { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { ordersApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DateField } from '../../shared/components/DateField';
import { DecimalField, Field } from '../../shared/components/Field';
import { MENU_CONTENT, MENU_ITEM } from '../../shared/components/menuStyles';
import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { ReasonModal } from '../../shared/components/ReasonModal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll } from '../../shared/hooks/useCatalog';
import { useOptionBuilders } from '../../shared/hooks/useOptionBuilders';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MarketOrder, OrderStatus, PaymentMethod } from '../../shared/types';
import { isNegative, isZero, trimDecimal } from '../../shared/utils/decimal';
import {
  decimalOrNull,
  optionalText,
  positiveNumber,
  textOrNull,
  todayIn,
} from '../../shared/utils/forms';
import { useOrderActions } from './useOrders';

type Step = Exclude<OrderStatus, 'pending' | 'refunded' | 'refused' | 'cancelled'>;
const STEPS: Step[] = ['confirmed', 'preparing', 'ready', 'shipped', 'delivered'];

/** Étape suivante en un bouton, les autres dans un menu : un petit commerçant ne les suit pas toutes. */
export function OrderActions({ order }: { order: MarketOrder }) {
  const { t, isRTL } = useI18n();
  const { act } = useOrderActions(order.id);
  const [dialog, setDialog] = useState<'refused' | 'cancelled' | 'shipped' | 'delivered' | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const allowed = STEPS.filter((status) => order.next_statuses.includes(status));
  const [next, ...others] = allowed;
  const stop = (['refused', 'cancelled'] as const).find((status) =>
    order.next_statuses.includes(status)
  );
  const close = () => setDialog(null);

  const name = (status: Step) =>
    status === 'delivered' && order.fulfilment === 'pickup'
      ? t('orders.do.delivered.pickup')
      : t(`orders.do.${status}`);

  const change = async (status: OrderStatus, details: Record<string, unknown> = {}) => {
    setBusy(true);
    const isDone = await act((id) => ordersApi.setStatus(id, order.id, { status, ...details }));
    if (isDone) toast.success(t(status === 'confirmed' ? 'orders.done.confirmed' : 'orders.done'));
    setBusy(false);
  };
  const start = (status: Step) =>
    status === 'shipped' || status === 'delivered' ? setDialog(status) : void change(status);

  return (
    <>
      {stop && (
        <Button variant="outline" onClick={() => setDialog(stop)}>
          {t(stop === 'refused' ? 'orders.refuse' : 'orders.cancel')}
        </Button>
      )}
      {others.length > 0 && (
        <DropdownMenu.Root dir={isRTL ? 'rtl' : 'ltr'} modal={false}>
          <DropdownMenu.Trigger asChild>
            <Button variant="outline" disabled={busy}>
              {t('orders.other')}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className={MENU_CONTENT}>
              {others.map((status) => (
                <DropdownMenu.Item
                  key={status}
                  className={MENU_ITEM}
                  onSelect={() => start(status)}
                >
                  {name(status)}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
      {next && (
        <Button loading={busy} onClick={() => start(next)}>
          {name(next)}
        </Button>
      )}

      {(dialog === 'refused' || dialog === 'cancelled') && (
        <ReasonModal
          title={t(dialog === 'refused' ? 'orders.refuseItem' : 'orders.cancelItem', {
            code: order.number,
          })}
          hint={t(dialog === 'refused' ? 'orders.refuseHint' : 'orders.cancelHint')}
          confirmLabel={t(dialog === 'refused' ? 'orders.refuse' : 'orders.cancelItem', {
            code: order.number,
          })}
          onConfirm={(reason) => change(dialog, { reason })}
          onClose={close}
        />
      )}
      {dialog === 'shipped' && <ParcelForm order={order} isLeaving onClose={close} />}
      {dialog === 'delivered' && (
        <DeliveredForm order={order} title={name('delivered')} onClose={close} />
      )}
    </>
  );
}

export function EditParcel({ order }: { order: MarketOrder }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {t('orders.editParcel')}
      </Button>
      {open && <ParcelForm order={order} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Transporteur et numéro de colis, au départ ou après coup. */
function ParcelForm({
  order,
  isLeaving = false,
  onClose,
}: {
  order: MarketOrder;
  isLeaving?: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { write } = useOrderActions(order.id);
  const { register, submit, formError, formState } = useApiForm(
    z.object({ carrier: optionalText(t, 80), tracking_number: optionalText(t, 80) }),
    { carrier: order.carrier ?? '', tracking_number: order.tracking_number ?? '' }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async (values) => {
    const parcel = {
      carrier: textOrNull(values.carrier),
      tracking_number: textOrNull(values.tracking_number),
    };
    await write((id) =>
      isLeaving
        ? ordersApi.setStatus(id, order.id, { status: 'shipped', ...parcel })
        : ordersApi.saveParcel(id, order.id, parcel)
    );
    toast.success(t('orders.done'));
    onClose();
  });

  return (
    <Modal title={t(isLeaving ? 'orders.shipTitle' : 'orders.editParcel')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('orders.shipHint')}</p>
        <Field
          label={t('orders.carrier')}
          error={errors.carrier?.message}
          {...register('carrier')}
        />
        <Field
          label={t('orders.tracking')}
          dir="ltr"
          autoComplete="off"
          error={errors.tracking_number?.message}
          {...register('tracking_number')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t(isLeaving ? 'orders.do.shipped' : 'common.save')}
        </Button>
      </form>
    </Modal>
  );
}

interface DeliveredProps {
  order: MarketOrder;
  title: string;
  onClose: () => void;
}

/** Remise à l'acheteur. L'argent reçu au même moment s'enregistre ici, sans passer par la vente. */
function DeliveredForm(props: DeliveredProps) {
  const { t } = useI18n();
  const canPay = usePermissions()('manage_sale_payments');
  const methods = useAll('paymentMethods', canPay);
  const due = props.order.sale?.balance_due ?? '0';
  const asksPayment = canPay && !isZero(due) && !isNegative(due);

  return (
    <Modal title={t('orders.deliverTitle')} onClose={props.onClose}>
      {asksPayment ? (
        <QueryView query={methods}>
          {(items) => (
            <Form {...props} due={due} methods={items.filter(({ is_active }) => is_active)} />
          )}
        </QueryView>
      ) : (
        <Form {...props} due={null} methods={[]} />
      )}
    </Modal>
  );
}

function Form({
  order,
  title,
  due,
  methods,
  onClose,
}: DeliveredProps & { due: string | null; methods: PaymentMethod[] }) {
  const { t } = useI18n();
  const option = useOptionBuilders();
  const { write } = useOrderActions(order.id);
  const [isPaid, setPaid] = useState(due !== null);
  const today = todayIn(useWorkspace().currentWorkspace?.timezone);
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      amount: isPaid ? positiveNumber(t) : z.string(),
      payment_method_id: isPaid ? z.string().min(1, t('validation.required')) : z.string(),
      payment_date: z.string(),
    }),
    {
      amount: due === null ? '' : trimDecimal(due),
      payment_method_id: methods.find(({ type }) => type === 'cash')?.id ?? '',
      payment_date: today,
    }
  );
  const { errors, isSubmitting } = formState;
  const onSubmit = submit(async ({ amount, payment_method_id, payment_date }) => {
    await write((id) =>
      ordersApi.setStatus(id, order.id, {
        status: 'delivered',
        ...(isPaid && {
          payment: { amount: decimalOrNull(amount), payment_method_id, payment_date },
        }),
      })
    );
    toast.success(t('orders.done'));
    onClose();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      {due !== null && (
        <>
          <CheckboxField
            label={t('orders.received')}
            checked={isPaid}
            onChange={(event) => setPaid(event.target.checked)}
          />
          {isPaid ? (
            <>
              <DecimalField
                label={t('sale.receivedAmount')}
                error={errors.amount?.message}
                {...register('amount')}
              />
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <SelectField
                  label={t('purchase.method')}
                  error={errors.payment_method_id?.message}
                  options={[
                    { value: '', label: t('common.choose') },
                    ...methods.map(option.paymentMethod),
                  ]}
                  {...register('payment_method_id')}
                />
                <DateField
                  label={t('common.date')}
                  max={today}
                  error={errors.payment_date?.message}
                  {...register('payment_date')}
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('orders.later')}</p>
          )}
        </>
      )}
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" fullWidth loading={isSubmitting}>
        {title}
      </Button>
    </form>
  );
}
