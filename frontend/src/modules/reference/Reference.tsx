import { PageHeader } from '../../shared/components/PageHeader';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PAYMENT_METHOD_TYPES, UNIT_TYPES, type Unit } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import { ReferenceSection } from './ReferenceSection';

/** Unités, catégories et devises : listes communes, complétées par chaque entreprise. */
export function Reference() {
  const { t, formatNumber } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  usePageTitle('module.reference');

  const unitDetail = (unit: Unit) => {
    if (unit.base_factor === null) return t('unit.perProduct');
    const factor = formatNumber(Number(unit.base_factor), { maximumFractionDigits: 8 });
    return Number(unit.base_factor) === 1
      ? t(`unit.type.${unit.type}`)
      : `1 ${unit.symbol} = ${factor} ${t(`unit.reference.${unit.type}`)}`;
  };

  const sections = [
    {
      id: 'units',
      label: t('reference.units'),
      visible: true,
      content: (
        <ReferenceSection
          resource="units"
          canManage={can('manage_units')}
          hint={t('reference.unitsHint')}
          addLabel={t('reference.addUnit')}
          nameOf={(unit) => `${names.unit(unit)} (${unit.symbol})`}
          detailOf={unitDetail}
          fields={[
            { name: 'name', label: t('common.name'), required: true, max: 100 },
            { name: 'symbol', label: t('unit.symbol'), required: true, max: 20 },
            {
              name: 'type',
              label: t('unit.type'),
              options: UNIT_TYPES.map((type) => ({ value: type, label: t(`unit.type.${type}`) })),
            },
            {
              name: 'base_factor',
              label: t('unit.factor'),
              hint: t('unit.factorHint'),
              decimal: true,
            },
          ]}
          valuesOf={(unit) => ({
            name: unit?.name ?? '',
            symbol: unit?.symbol ?? '',
            type: unit?.type ?? 'count',
            base_factor: trimDecimal(unit?.base_factor ?? null),
          })}
        />
      ),
    },
    {
      id: 'categories',
      label: t('reference.categories'),
      visible: can('view_products'),
      content: (
        <ReferenceSection
          resource="categories"
          canManage={can('edit_products')}
          hint={t('reference.categoriesHint')}
          addLabel={t('reference.addCategory')}
          deleteHint={t('reference.categoryDeleteHint')}
          nameOf={({ name }) => name}
          detailOf={({ description, products_count }) =>
            [t('reference.productCount', { count: products_count ?? 0 }), description]
              .filter(Boolean)
              .join(' · ')
          }
          fields={[
            { name: 'name', label: t('common.name'), required: true, max: 150 },
            { name: 'description', label: t('common.description'), max: 1000 },
          ]}
          valuesOf={(category) => ({
            name: category?.name ?? '',
            description: category?.description ?? '',
          })}
        />
      ),
    },
    {
      id: 'expense-categories',
      label: t('reference.expenseCategories'),
      visible: can('view_expenses', 'manage_expense_categories'),
      content: (
        <ReferenceSection
          resource="expenseCategories"
          canManage={can('manage_expense_categories')}
          hint={t('reference.expenseCategoriesHint')}
          addLabel={t('reference.addCategory')}
          nameOf={names.expenseCategory}
          detailOf={({ is_shared, description }) => (is_shared ? '' : (description ?? ''))}
          fields={[
            { name: 'name', label: t('common.name'), required: true, max: 150 },
            { name: 'description', label: t('common.description'), max: 1000 },
          ]}
          valuesOf={(category) => ({
            name: category?.name ?? '',
            description: category?.description ?? '',
          })}
        />
      ),
    },
    {
      id: 'currencies',
      label: t('reference.currencies'),
      visible: true,
      content: (
        <ReferenceSection
          resource="currencies"
          canManage={can('manage_currencies')}
          hint={t('reference.currenciesHint')}
          addLabel={t('reference.addCurrency')}
          nameOf={(currency) => `${currency.code} · ${names.currency(currency)}`}
          detailOf={({ is_base }) => (is_base ? t('reference.baseCurrency') : '')}
          fields={[
            {
              name: 'code',
              label: t('reference.currencyCode'),
              hint: t('reference.currencyCodeHint'),
              required: true,
              max: 3,
              uppercase: true,
            },
            { name: 'name', label: t('common.name'), required: true, max: 100 },
          ]}
          valuesOf={(currency) => ({ code: currency?.code ?? '', name: currency?.name ?? '' })}
        />
      ),
    },
    {
      id: 'payment-methods',
      label: t('reference.paymentMethods'),
      visible: can('view_purchases', 'manage_purchase_payments'),
      content: (
        <ReferenceSection
          resource="paymentMethods"
          canManage={can('manage_purchase_payments')}
          hint={t('reference.paymentMethodsHint')}
          addLabel={t('reference.addPaymentMethod')}
          nameOf={names.paymentMethod}
          detailOf={({ is_shared, type }) => (is_shared ? '' : t(`paymentMethod.type.${type}`))}
          fields={[
            { name: 'name', label: t('common.name'), required: true, max: 100 },
            {
              name: 'type',
              label: t('unit.type'),
              options: PAYMENT_METHOD_TYPES.map((type) => ({
                value: type,
                label: t(`paymentMethod.type.${type}`),
              })),
            },
          ]}
          valuesOf={(method) => ({ name: method?.name ?? '', type: method?.type ?? 'cash' })}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.reference')} subtitle={t('reference.subtitle')} />
      <SectionTabs label={t('module.reference')} sections={sections} />
    </div>
  );
}
