import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileText, Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { DetailSection, Details } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { RecordActions } from '../../shared/components/RecordActions';
import { StatusBadge } from '../../shared/components/StatusFilter';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useItem, usePage } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Customer } from '../../shared/types';
import { isNegative, isZero } from '../../shared/utils/decimal';
import { SaleTable } from '../sales/SaleTable';
import { CustomerBalance } from './CustomerBalance';
import { CustomerForm } from './CustomerForm';
import { ReminderMenu } from './ReminderMenu';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

export function CustomerPage() {
  const { id } = useParams();
  const query = useItem('customers', id);
  usePageTitle('module.customers');

  return (
    <QueryView query={query}>{(customer) => <CustomerDetails customer={customer} />}</QueryView>
  );
}

function CustomerDetails({ customer }: { customer: Customer }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount, day } = useAmounts();
  const [editing, setEditing] = useState(false);
  const { phone, email, credit_limit: limit } = customer;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={customer.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{customer.code}</bdi>
            <StatusBadge active={customer.is_active} />
          </span>
        }
        back={{ to: '/customers', label: t('module.customers') }}
        actions={
          <>
            {can('view_reports') && (
              <Button asChild variant="outline">
                <Link to={`/reports/statement?customer=${customer.id}`}>
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  {t('customer.statement')}
                </Link>
              </Button>
            )}
            <RecordActions
              resource="customers"
              id={customer.id}
              name={customer.name}
              active={customer.is_active}
              onEdit={() => setEditing(true)}
            />
          </>
        }
      />

      <dl className="card grid gap-5 p-5 sm:grid-cols-3 sm:p-6">
        <div>
          <dt className={muted}>{t('customer.owes')}</dt>
          <dd className="text-xl font-semibold">
            <CustomerBalance balance={customer.balance} />
          </dd>
          {!isZero(customer.balance) && !isNegative(customer.balance) && (
            <dd className="mt-2">
              <ReminderMenu customer={customer} balance={customer.balance} />
            </dd>
          )}
        </div>
        <div>
          <dt className={muted}>{t('customer.salesTotal')}</dt>
          <dd className="text-xl font-semibold tabular-nums">
            <bdi>{amount(customer.sales_total)}</bdi>
          </dd>
        </div>
        <div>
          <dt className={muted}>{t('customer.lastSale')}</dt>
          <dd className="text-xl font-semibold">
            {customer.last_sale_date ? day(customer.last_sale_date) : '—'}
          </dd>
        </div>
      </dl>

      <DetailSection id="customer-info" title={t('customer.info')}>
        <Details
          items={[
            {
              label: t('common.phone'),
              value: phone && (
                <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="underline">
                  <bdi>{phone}</bdi>
                </a>
              ),
            },
            {
              label: t('auth.email'),
              value: email && (
                <a href={`mailto:${email}`} className="underline">
                  <bdi>{email}</bdi>
                </a>
              ),
            },
            { label: t('common.city'), value: customer.city },
            { label: t('common.address'), value: customer.address },
            {
              label: t('customer.creditLimit'),
              value: limit === null ? t('customer.noLimit') : <bdi>{amount(limit)}</bdi>,
            },
            { label: t('customer.taxId'), value: customer.tax_id && <bdi>{customer.tax_id}</bdi> },
            { label: t('common.notes'), value: customer.notes, wide: true },
          ]}
        />
      </DetailSection>

      {can('view_sales') && <CustomerSales customer={customer} />}
      {editing && <CustomerForm customer={customer} onClose={() => setEditing(false)} />}
    </div>
  );
}

function CustomerSales({ customer }: { customer: Customer }) {
  const { t } = useI18n();
  const can = usePermissions();
  const query = usePage('sales', { customer_id: customer.id });

  return (
    <DetailSection
      id="customer-sales"
      title={t('module.sales')}
      actions={
        customer.is_active &&
        can('create_sales') && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/sales/new?customer_id=${customer.id}`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('sale.new')}
            </Link>
          </Button>
        )
      }
    >
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            <p className={muted}>{t('sale.empty')}</p>
          ) : (
            <>
              <div className="-mx-5 sm:-mx-6">
                <SaleTable sales={items} showCustomer={false} />
              </div>
              {meta.last_page > 1 && (
                <Link to={`/sales?customer_id=${customer.id}`} className="text-sm underline">
                  {t('sale.all', { count: meta.total })}
                </Link>
              )}
            </>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
