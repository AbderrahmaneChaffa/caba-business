import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../shared/components/Alert';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { PREVIEW_AMOUNT, useAllocationPreview } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ALLOCATION_METHODS, type AllocationLine, type AllocationMethod } from '../../shared/types';
import {
  add,
  divide,
  isNegative,
  multiply,
  parseDecimal,
  subtract,
} from '../../shared/utils/decimal';
import type { AllocationValue } from './allocation';

interface AllocationFieldsProps {
  scope: { trip_id: string; purchase_id: string };
  /** Montant et devise de la dépense ; null tant que le montant n'est pas un nombre. */
  amount: string | null;
  currency: string;
  value: AllocationValue;
  onChange: (value: AllocationValue) => void;
  error: string | undefined;
}

/** Méthode de répartition, et part que chaque produit porterait. */
export function AllocationFields({
  scope,
  amount,
  currency,
  value,
  onChange,
  error,
}: AllocationFieldsProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const format = useAmounts();
  const names = useReferenceNames();
  const tableId = useId();
  const { method, parts } = value;
  const preview = useAllocationPreview(scope, method);
  const typed = (preview.data?.items ?? []).map(
    ({ purchase_item_id }) => parseDecimal(parts[purchase_item_id] ?? '') ?? '0'
  );
  const rest = amount && subtract(amount, add('0', ...typed));

  const name = (line: AllocationLine) =>
    names.product(line.product) + (line.variant ? ` · ${line.variant}` : '');

  return (
    <div className="space-y-4">
      <SelectField
        label={t('expense.method')}
        hint={t(`expense.methodHint.${method}`)}
        error={error}
        value={method}
        onChange={(event) => onChange({ ...value, method: event.target.value as AllocationMethod })}
      >
        {ALLOCATION_METHODS.map((option) => (
          <option key={option} value={option}>
            {t(`expense.method.${option}`)}
          </option>
        ))}
      </SelectField>

      {method !== 'none' && (
        <QueryView query={preview}>
          {({ issue, products, items }) =>
            items.length === 0 ? (
              <Alert tone="info">{t('expense.issue.no_purchase')}</Alert>
            ) : (
              <>
                {(issue === 'missing_weight' || issue === 'missing_volume') && (
                  <Alert tone="warning">
                    {t(`expense.issue.${issue}`)} <strong>{products.join(', ')}</strong>
                  </Alert>
                )}
                <table className="table" aria-labelledby={tableId}>
                  <caption id={tableId} className="caption-top pb-2 text-start text-sm font-medium">
                    {t('expense.shares')}
                  </caption>
                  <tbody>
                    {items.map((line) => (
                      <tr
                        key={line.purchase_item_id}
                        className="border-t border-neutral-200 dark:border-neutral-800"
                      >
                        <th scope="row" className="py-2.5 pe-3 text-start font-normal">
                          <span className="break-words">{name(line)}</span>
                          <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                            <bdi>{line.purchase.code}</bdi> ·{' '}
                            <bdi>
                              {format.quantity(line.quantity_base)} {line.base_unit}
                            </bdi>
                          </span>
                        </th>
                        <td className="w-36 py-2.5 text-end align-top tabular-nums sm:w-44">
                          {method === 'manual' ? (
                            <input
                              className="input min-h-11 text-end"
                              inputMode="decimal"
                              autoComplete="off"
                              dir="ltr"
                              aria-label={t('expense.partOf', { name: name(line) })}
                              value={parts[line.purchase_item_id] ?? ''}
                              onChange={(event) =>
                                onChange({
                                  ...value,
                                  parts: { ...parts, [line.purchase_item_id]: event.target.value },
                                })
                              }
                            />
                          ) : line.amount ? (
                            <>
                              {amount && (
                                <bdi className="block whitespace-nowrap font-medium">
                                  {format.amount(
                                    divide(multiply(line.amount, amount), PREVIEW_AMOUNT, 2),
                                    currency
                                  )}
                                </bdi>
                              )}
                              <bdi className="block text-sm text-neutral-600 dark:text-neutral-400">
                                {format.rate(
                                  divide(multiply(line.amount, '100'), PREVIEW_AMOUNT, 2)
                                )}{' '}
                                %
                              </bdi>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {method === 'manual' && rest && (
                  <p
                    role="status"
                    className={`flex justify-between gap-4 font-medium tabular-nums ${
                      isNegative(rest) ? 'text-loss-700 dark:text-loss-400' : ''
                    }`}
                  >
                    {t(isNegative(rest) ? 'expense.partsOver' : 'expense.partsLeft')}
                    <bdi>{format.amount(rest.replace('-', ''), currency)}</bdi>
                  </p>
                )}
                {issue?.startsWith('missing') && can('edit_products') && (
                  <Link to="/products" className="text-sm underline">
                    {t('expense.completeProducts')}
                  </Link>
                )}
              </>
            )
          }
        </QueryView>
      )}
    </div>
  );
}
