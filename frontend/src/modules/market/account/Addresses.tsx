import { useState } from 'react';
import toast from 'react-hot-toast';
import { MapPin, Pencil, Plus } from 'lucide-react';
import { z } from 'zod';
import { marketAccountApi } from '../../../services/api';
import { useAuth } from '../../../services/auth/AuthContext';
import { Alert } from '../../../shared/components/Alert';
import { Button } from '../../../shared/components/Button';
import { CheckboxField } from '../../../shared/components/CheckboxField';
import { DeleteButton } from '../../../shared/components/DeleteButton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { Field } from '../../../shared/components/Field';
import { Modal } from '../../../shared/components/Modal';
import { QueryView } from '../../../shared/components/QueryView';
import { ComboboxField } from '../../../shared/components/SelectField';
import { useApiForm } from '../../../shared/hooks/useApiForm';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { SavedAddress } from '../../../shared/types';
import { optionalText, phoneNumber, requiredText, textOrNull } from '../../../shared/utils/forms';
import { MAX_ADDRESSES, useAccountCache, useAddresses } from './useAccount';
import { useWilaya } from '../useWilaya';

/** Adresses de livraison. L'habituelle remplit la commande d'avance. */
export function Addresses() {
  const { t } = useI18n();
  const query = useAddresses();
  const { refreshAddresses } = useAccountCache();
  const [edited, setEdited] = useState<SavedAddress | 'new' | null>(null);

  return (
    <QueryView query={query}>
      {(addresses) => (
        <div className="space-y-6">
          {addresses.length === 0 ? (
            <EmptyState title={t('account.noAddress')}>{t('account.noAddressHint')}</EmptyState>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {addresses.map((address) => (
                <Card
                  key={address.id}
                  address={address}
                  onEdit={() => setEdited(address)}
                  onDelete={async () => {
                    await marketAccountApi.deleteAddress(address.id);
                    await refreshAddresses();
                    toast.success(t('account.addressDeleted'));
                  }}
                />
              ))}
            </ul>
          )}
          {addresses.length < MAX_ADDRESSES ? (
            <Button variant="market" onClick={() => setEdited('new')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('account.addAddress')}
            </Button>
          ) : (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('account.fullAddresses', { count: MAX_ADDRESSES })}
            </p>
          )}
          {edited && (
            <Modal
              title={t(edited === 'new' ? 'account.addAddress' : 'account.editAddress')}
              onClose={() => setEdited(null)}
            >
              <AddressForm
                address={edited === 'new' ? null : edited}
                isFirst={addresses.length === 0}
                onDone={() => setEdited(null)}
              />
            </Modal>
          )}
        </div>
      )}
    </QueryView>
  );
}

function Card({
  address,
  onEdit,
  onDelete,
}: {
  address: SavedAddress;
  onEdit: () => void;
  onDelete: () => Promise<unknown>;
}) {
  const { t } = useI18n();
  const names = useMarketNames();
  const name = address.label ?? address.address;

  return (
    <li className="flex flex-col rounded-xl border p-4 dark:border-neutral-800">
      <div className="flex flex-wrap items-center gap-2">
        <MapPin
          className="h-4 w-4 shrink-0 text-market-600 dark:text-market-400"
          aria-hidden="true"
        />
        {address.label && (
          <h2 dir="auto" className="break-words font-semibold">
            {address.label}
          </h2>
        )}
        {address.is_default && <span className="badge-secondary">{t('account.usual')}</span>}
      </div>
      <div dir="auto" className="mt-2 flex-1 space-y-0.5 break-words text-sm rtl:text-right">
        <p className="font-medium">{address.contact_name}</p>
        <p>{address.address}</p>
        <p>{[address.commune, names.wilaya(address.wilaya)].filter(Boolean).join(', ')}</p>
        <p>
          <bdi dir="ltr">{address.contact_phone}</bdi>
        </p>
      </div>
      <div className="-mb-2 -me-2 mt-2 flex justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('account.editAddressOf', { name })}
          onClick={onEdit}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </Button>
        <DeleteButton compact name={name} onDelete={onDelete} />
      </div>
    </li>
  );
}

function AddressForm({
  address,
  isFirst,
  onDone,
}: {
  address: SavedAddress | null;
  isFirst: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const names = useMarketNames();
  const { wilaya } = useWilaya();
  const { setAddresses } = useAccountCache();
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      label: optionalText(t, 40),
      contact_name: requiredText(t, 120),
      contact_phone: phoneNumber(t),
      wilaya: requiredText(t),
      commune: optionalText(t, 80),
      address: requiredText(t, 255),
      is_default: z.boolean(),
    }),
    {
      label: address?.label ?? '',
      contact_name: address?.contact_name ?? user?.name ?? '',
      contact_phone: address?.contact_phone ?? user?.phone ?? '',
      wilaya: address ? String(address.wilaya) : wilaya,
      commune: address?.commune ?? '',
      address: address?.address ?? '',
      is_default: address?.is_default ?? isFirst,
    }
  );
  const { errors, isSubmitting } = formState;
  // La première est l'adresse habituelle, et le reste jusqu'à ce qu'une autre la remplace
  const isUsual = isFirst || (address?.is_default ?? false);

  const onSubmit = submit(async (values) => {
    const saved = await marketAccountApi.saveAddress(address?.id ?? null, {
      ...values,
      label: textOrNull(values.label),
      commune: textOrNull(values.commune),
      wilaya: Number(values.wilaya),
    });
    setAddresses(saved);
    toast.success(t('account.addressSaved'));
    onDone();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      <Field
        label={t('account.label')}
        hint={t('account.labelHint')}
        autoComplete="off"
        error={errors.label?.message}
        {...register('label')}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field
          label={t('checkout.name')}
          autoComplete="name"
          error={errors.contact_name?.message}
          {...register('contact_name')}
        />
        <Field
          label={t('checkout.phone')}
          type="tel"
          dir="ltr"
          autoComplete="tel"
          error={errors.contact_phone?.message}
          {...register('contact_phone')}
        />
        <ComboboxField
          label={t('checkout.wilaya')}
          source={names.source}
          options={names.wilayaOptions}
          placeholder={t('market.chooseWilaya')}
          error={errors.wilaya?.message}
          {...register('wilaya')}
        />
        <Field
          label={t('checkout.commune')}
          autoComplete="address-level2"
          error={errors.commune?.message}
          {...register('commune')}
        />
      </div>
      <Field
        label={t('checkout.address')}
        autoComplete="street-address"
        hint={t('checkout.addressHint')}
        error={errors.address?.message}
        {...register('address')}
      />
      {!isUsual && <CheckboxField label={t('account.makeUsual')} {...register('is_default')} />}
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" variant="market" fullWidth loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
