import { Link, useParams } from 'react-router-dom';
import { Mail, MessageCircle, Phone, Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { DetailSection, Details } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { RecordActions } from '../../shared/components/RecordActions';
import { StatusBadge } from '../../shared/components/StatusFilter';
import { useItem, usePage } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Supplier, SupplierContact } from '../../shared/types';
import { PurchaseList } from '../purchases/PurchaseList';

export function SupplierPage() {
  const { id } = useParams();
  const query = useItem('suppliers', id);
  usePageTitle('module.suppliers');

  return (
    <QueryView query={query}>{(supplier) => <SupplierDetails supplier={supplier} />}</QueryView>
  );
}

const phoneLink = (number: string) => (
  <a href={`tel:${number.replace(/[^\d+]/g, '')}`} className="underline">
    <bdi>{number}</bdi>
  </a>
);
const emailLink = (email: string) => (
  <a href={`mailto:${email}`} className="underline">
    <bdi>{email}</bdi>
  </a>
);

function SupplierDetails({ supplier }: { supplier: Supplier }) {
  const { t, formatNumber } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const currency = supplier.preferred_currency;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={supplier.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{supplier.code}</bdi>
            <StatusBadge active={supplier.is_active} />
          </span>
        }
        back={{ to: '/suppliers', label: t('module.suppliers') }}
        actions={
          <RecordActions
            resource="suppliers"
            id={supplier.id}
            name={supplier.name}
            active={supplier.is_active}
          />
        }
      />

      <DetailSection id="supplier-contacts" title={t('supplier.contacts')}>
        {supplier.contacts.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('supplier.noContact')}
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {supplier.contacts.map((contact) => (
              <ContactCard key={contact.id} contact={contact} />
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection id="supplier-info" title={t('supplier.info')}>
        <Details
          items={[
            { label: t('supplier.tradeName'), value: supplier.trade_name },
            { label: t('supplier.taxId'), value: supplier.tax_id && <bdi>{supplier.tax_id}</bdi> },
            {
              label: t('supplier.place'),
              value: [supplier.city, supplier.country && names.country(supplier.country)]
                .filter(Boolean)
                .join(', '),
            },
            { label: t('common.phone'), value: supplier.phone && phoneLink(supplier.phone) },
            { label: t('auth.email'), value: supplier.email && emailLink(supplier.email) },
            {
              label: t('supplier.website'),
              value: supplier.website && (
                <a
                  href={supplier.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  <bdi>{supplier.website}</bdi>
                </a>
              ),
            },
            { label: t('common.address'), value: supplier.address, wide: true },
          ]}
        />
      </DetailSection>

      <DetailSection id="supplier-terms" title={t('supplier.terms')}>
        <Details
          items={[
            {
              label: t('common.currency'),
              value: currency && `${currency.code} · ${names.currency(currency)}`,
            },
            {
              label: t('supplier.creditLimit'),
              value: supplier.credit_limit !== null && (
                <bdi>
                  {formatNumber(Number(supplier.credit_limit), { maximumFractionDigits: 6 })}{' '}
                  {currency?.code}
                </bdi>
              ),
            },
            { label: t('supplier.paymentTerms'), value: supplier.payment_terms, wide: true },
            { label: t('common.notes'), value: supplier.notes, wide: true },
          ]}
        />
      </DetailSection>

      {can('view_purchases') && (
        <PurchaseList by="supplier_id" id={supplier.id} canAdd={supplier.is_active} />
      )}
      {can('view_products') && <SupplierProducts supplier={supplier} />}
    </div>
  );
}

function ContactCard({ contact }: { contact: SupplierContact }) {
  const { t } = useI18n();
  // WhatsApp n'ouvre une conversation qu'avec l'indicatif du pays
  const international = contact.whatsapp
    ?.trim()
    .match(/^(?:\+|00)(.*)$/)?.[1]
    ?.replace(/\D/g, '');
  const phones = [contact.phone, contact.mobile].filter((phone) => phone !== null);

  return (
    <li className="min-w-0 rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
      <p className="flex flex-wrap items-center gap-2">
        <strong className="break-words font-medium">{contact.name}</strong>
        {contact.is_primary && (
          <span className="badge-secondary">{t('supplier.primaryContact')}</span>
        )}
      </p>
      {contact.position && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{contact.position}</p>
      )}
      <ul className="mt-3 space-y-2 break-words text-sm">
        {phones.map((phone) => (
          <li key={phone} className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0" aria-label={t('common.phone')} />
            {phoneLink(phone)}
          </li>
        ))}
        {contact.whatsapp && (
          <li className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 shrink-0" aria-label="WhatsApp" />
            {international ? (
              <a
                href={`https://wa.me/${international}`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                <bdi>{contact.whatsapp}</bdi>
              </a>
            ) : (
              <bdi>{contact.whatsapp}</bdi>
            )}
          </li>
        )}
        {contact.email && (
          <li className="flex min-w-0 items-center gap-2">
            <Mail className="h-4 w-4 shrink-0" aria-label={t('auth.email')} />
            <span className="min-w-0 break-all">{emailLink(contact.email)}</span>
          </li>
        )}
      </ul>
    </li>
  );
}

function SupplierProducts({ supplier }: { supplier: Supplier }) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const query = usePage('products', { supplier_id: supplier.id });

  return (
    <DetailSection
      id="supplier-products"
      title={t('supplier.products')}
      actions={
        can('create_products') && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/products/new?supplier_id=${supplier.id}`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('product.new')}
            </Link>
          </Button>
        )
      }
    >
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('supplier.noProduct')}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {items.map((product) => (
                  <li
                    key={product.id}
                    className="flex min-h-11 items-center justify-between gap-3 py-2"
                  >
                    <Link to={`/products/${product.id}`} className="break-words hover:underline">
                      {names.product(product)}
                    </Link>
                    <bdi className="text-sm text-neutral-600 dark:text-neutral-400">
                      {product.code}
                    </bdi>
                  </li>
                ))}
              </ul>
              {meta.last_page > 1 && (
                <Link to={`/products?supplier_id=${supplier.id}`} className="text-sm underline">
                  {t('supplier.allProducts', { count: meta.total })}
                </Link>
              )}
            </>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
