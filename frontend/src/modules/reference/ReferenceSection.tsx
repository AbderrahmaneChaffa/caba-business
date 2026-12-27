import { useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus } from 'lucide-react';
import { z } from 'zod';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { EmptyState } from '../../shared/components/EmptyState';
import { DecimalField, Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField } from '../../shared/components/SelectField';
import { StatusBadge } from '../../shared/components/StatusFilter';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll, useMutations } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type {
  Currency,
  ExpenseCategory,
  PaymentMethod,
  ProductCategory,
  Unit,
} from '../../shared/types';
import {
  decimalOrNull,
  optionalNumber,
  optionalText,
  requiredText,
  textOrNull,
} from '../../shared/utils/forms';

interface Items {
  units: Unit;
  categories: ProductCategory;
  expenseCategories: ExpenseCategory;
  currencies: Currency;
  paymentMethods: PaymentMethod;
}

interface FieldConfig {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  max?: number;
  decimal?: boolean;
  uppercase?: boolean;
  options?: { value: string; label: string }[];
}

interface ReferenceSectionProps<R extends keyof Items> {
  resource: R;
  canManage: boolean;
  hint: string;
  addLabel: string;
  deleteHint?: string;
  nameOf: (item: Items[R]) => string;
  detailOf: (item: Items[R]) => string;
  fields: FieldConfig[];
  valuesOf: (item: Items[R] | undefined) => Record<string, string>;
}

/** Liste d'un référentiel : lignes communes en lecture seule, lignes de l'entreprise modifiables. */
export function ReferenceSection<R extends keyof Items>(props: ReferenceSectionProps<R>) {
  const { resource, canManage, hint, addLabel, deleteHint, nameOf, detailOf } = props;
  const { t } = useI18n();
  const query = useAll(resource);
  const { remove } = useMutations(resource);
  const [editing, setEditing] = useState<{ item: Items[R] | undefined } | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-neutral-600 dark:text-neutral-400">{hint}</p>
        {canManage && (
          <Button onClick={() => setEditing({ item: undefined })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {addLabel}
          </Button>
        )}
      </div>
      <QueryView query={query}>
        {(data) => {
          const items = data as Items[R][];
          if (items.length === 0) return <EmptyState title={t('reference.empty')} />;
          return (
            <ul className="card divide-y divide-neutral-200 dark:divide-neutral-800">
              {items.map((item) => {
                const shared = 'is_shared' in item && item.is_shared;
                const detail = detailOf(item);
                return (
                  <li
                    key={item.id}
                    className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="break-words font-medium">{nameOf(item)}</span>
                      {detail && (
                        <span className="block break-words text-sm text-neutral-600 dark:text-neutral-400">
                          {detail}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {'is_active' in item && !item.is_active && <StatusBadge active={false} />}
                      {shared ? (
                        <span className="badge-secondary">{t('reference.shared')}</span>
                      ) : (
                        canManage && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t('common.editItem', { name: nameOf(item) })}
                              onClick={() => setEditing({ item })}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <DeleteButton
                              compact
                              name={nameOf(item)}
                              {...(deleteHint && { consequence: deleteHint })}
                              onDelete={() => remove(item.id)}
                            />
                          </>
                        )
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          );
        }}
      </QueryView>
      {editing && <ReferenceForm {...props} item={editing.item} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ReferenceForm<R extends keyof Items>({
  resource,
  addLabel,
  fields,
  nameOf,
  valuesOf,
  item,
  onClose,
}: ReferenceSectionProps<R> & { item: Items[R] | undefined; onClose: () => void }) {
  const { t } = useI18n();
  const { save } = useMutations(resource);
  const canDeactivate = item !== undefined && 'is_active' in item;

  const schema: z.ZodType<Record<string, string | boolean>> = z.object({
    ...Object.fromEntries(
      fields.map(({ name, required, max, decimal }) => [
        name,
        decimal ? optionalNumber(t) : required ? requiredText(t, max) : optionalText(t, max),
      ])
    ),
    is_active: z.boolean(),
  });
  const { register, submit, formError, formState } = useApiForm(schema, {
    ...valuesOf(item),
    is_active: canDeactivate ? item.is_active : true,
  });
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    const payload = Object.fromEntries(
      fields.map(({ name, decimal, uppercase }) => {
        const text = String(values[name] ?? '');
        if (decimal) return [name, decimalOrNull(text)];
        return [name, textOrNull(uppercase ? text.toUpperCase() : text)];
      })
    );
    await save(item?.id, canDeactivate ? { ...payload, is_active: values.is_active } : payload);
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <Modal title={item ? nameOf(item) : addLabel} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        {fields.map(({ name, label, hint, decimal, options, uppercase }) => {
          const common = {
            label,
            hint,
            error: errors[name]?.message,
            ...register(name),
          };
          if (options) {
            return (
              <SelectField key={name} {...common}>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectField>
            );
          }
          if (decimal) return <DecimalField key={name} {...common} />;
          return (
            <Field key={name} className={uppercase ? '[&_input]:uppercase' : ''} {...common} />
          );
        })}
        {canDeactivate && <CheckboxField label={t('common.active')} {...register('is_active')} />}
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
