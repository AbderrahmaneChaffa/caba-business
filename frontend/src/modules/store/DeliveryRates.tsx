import { useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { z } from 'zod';
import { storeApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { DecimalField, Field } from '../../shared/components/Field';
import { MultiSelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Store } from '../../shared/types';
import { parseDecimal, trimDecimal } from '../../shared/utils/decimal';
import { useStoreActions } from './useStore';

const toRows = (store: Store) =>
  store.rates.map(({ wilaya, fee, days_min, days_max }) => ({
    wilaya: String(wilaya),
    fee: trimDecimal(fee),
    days_min: days_min === null ? '' : String(days_min),
    days_max: days_max === null ? '' : String(days_max),
  }));

const NOTHING = { fee: '', days_min: '', days_max: '' };

/** Wilayas livrées et leur tarif. On les ajoute par groupe : 69 lignes à remplir une à une décourageraient. */
export function DeliveryRates({ store }: { store: Store }) {
  const { t } = useI18n();
  const names = useMarketNames();
  const { write } = useStoreActions();
  const [chosen, setChosen] = useState<string[]>([]);
  const [group, setGroup] = useState(NOTHING);

  const days = z
    .string()
    .refine(
      (value) => /^\d{0,2}$/.test(value.trim()) && Number(value) <= 60,
      t('zone.daysInvalid')
    );
  const schema = z.object({
    rates: z.array(
      z
        .object({
          wilaya: z.string(),
          fee: z.string().refine((value) => parseDecimal(value) !== null, t('validation.number')),
          days_min: days,
          days_max: days,
        })
        .refine(
          ({ days_min, days_max }) =>
            days_min === '' || days_max === '' || Number(days_max) >= Number(days_min),
          { path: ['days_max'], message: t('zone.daysOrder') }
        )
    ),
  });
  const { register, control, submit, reset, formError, formState } = useApiForm(schema, {
    rates: toRows(store),
  });
  const { errors, isSubmitting, isDirty } = formState;
  const rows = useFieldArray({ control, name: 'rates', keyName: 'key' });
  const known = new Set(rows.fields.map(({ wilaya }) => wilaya));
  const options = names.wilayaOptions.filter(({ value }) => !known.has(value));
  const groupFee = parseDecimal(group.fee);

  const add = () => {
    rows.append(
      [...chosen].sort((a, b) => Number(a) - Number(b)).map((wilaya) => ({ ...group, wilaya })),
      { shouldFocus: false }
    );
    setChosen([]);
    setGroup(NOTHING);
  };

  const onSubmit = submit(async ({ rates }) => {
    const { store: saved } = await write((id) =>
      storeApi.saveRates(
        id,
        rates.map((rate) => ({
          wilaya: Number(rate.wilaya),
          fee: parseDecimal(rate.fee),
          days_min: rate.days_min.trim() === '' ? null : Number(rate.days_min),
          days_max: rate.days_max.trim() === '' ? null : Number(rate.days_max),
        }))
      )
    );
    if (saved) reset({ rates: toRows(saved) });
    toast.success(t('common.saved'));
  });

  return (
    <div className="max-w-3xl space-y-6">
      {!store.delivery_enabled && <Alert tone="info">{t('zone.disabled')}</Alert>}
      <DetailSection id="rate-add" title={t('zone.add')}>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('zone.addHint')}</p>
        <MultiSelectField
          label={t('zone.wilayas')}
          value={chosen}
          source={names.source}
          options={options}
          onChange={({ target }) => setChosen(target.value)}
        />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
          <DecimalField
            label={t('zone.fee')}
            className="col-span-2 sm:col-span-1"
            value={group.fee}
            onChange={({ target }) => setGroup({ ...group, fee: target.value })}
          />
          <Field
            label={t('zone.daysMin')}
            inputMode="numeric"
            value={group.days_min}
            onChange={({ target }) => setGroup({ ...group, days_min: target.value })}
          />
          <Field
            label={t('zone.daysMax')}
            inputMode="numeric"
            value={group.days_max}
            onChange={({ target }) => setGroup({ ...group, days_max: target.value })}
          />
          <Button
            variant="outline"
            className="col-span-2 sm:col-span-1"
            disabled={chosen.length === 0 || groupFee === null}
            onClick={add}
          >
            {t('zone.addButton')}
          </Button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={options.length === 0}
          onClick={() => setChosen(options.map(({ value }) => value))}
        >
          {t('zone.chooseAll', { count: options.length })}
        </Button>
      </DetailSection>

      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-6">
        <DetailSection id="rate-list" title={t('zone.list', { count: rows.fields.length })}>
          {rows.fields.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('zone.empty')}</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {rows.fields.map((field, index) => {
                const name =
                  names.wilayaOptions.find(({ value }) => value === field.wilaya)?.label ??
                  field.wilaya;
                const problem =
                  errors.rates?.[index]?.fee?.message ??
                  errors.rates?.[index]?.days_min?.message ??
                  errors.rates?.[index]?.days_max?.message;
                const cell = (column: 'fee' | 'days_min' | 'days_max', label: string) => (
                  <label className="text-sm">
                    <span className="mb-1 block text-neutral-600 dark:text-neutral-400 sm:sr-only">
                      {label}
                    </span>
                    <input
                      className="input min-h-11"
                      dir="ltr"
                      inputMode={column === 'fee' ? 'decimal' : 'numeric'}
                      autoComplete="off"
                      aria-label={`${name} : ${label}`}
                      placeholder={label}
                      {...register(`rates.${index}.${column}`)}
                    />
                  </label>
                );
                return (
                  <li
                    key={field.key}
                    className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2 py-3 sm:grid-cols-[1.6fr_1fr_6rem_6rem_auto] sm:items-center"
                  >
                    <span className="col-span-4 font-medium sm:col-span-1">{name}</span>
                    {cell('fee', t('zone.fee'))}
                    {cell('days_min', t('zone.daysMin'))}
                    {cell('days_max', t('zone.daysMax'))}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('zone.remove', { name })}
                      onClick={() => rows.remove(index)}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    {problem && (
                      <p role="alert" className="form-field-error col-span-full">
                        {problem}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </DetailSection>
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          {t('common.save')}
        </Button>
      </form>
    </div>
  );
}
