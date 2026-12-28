import { Link, useParams } from 'react-router-dom';
import { DetailSection, Details } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { RecordActions } from '../../shared/components/RecordActions';
import { StatusBadge } from '../../shared/components/StatusFilter';
import { useAll, useItem } from '../../shared/hooks/useCatalog';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product, Unit } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { ProductStockCard } from '../inventory/ProductStockCard';
import { ProductPrices } from '../profitability/ProductPrices';
import { PriceHistory } from '../purchases/PriceHistory';
import { ProductSales } from '../sales/ProductSales';
import { ProductOnline } from '../store/ProductOnline';
import { ProductPhotos } from '../store/ProductPhotos';
import { CostPreviewCard } from './CostPreviewCard';

export function ProductPage() {
  const { id } = useParams();
  const product = useItem('products', id);
  const units = useAll('units');
  usePageTitle('module.products');

  return (
    <QueryView query={units}>
      {(allUnits) => (
        <QueryView query={product}>
          {(item) => <ProductDetails product={item} units={allUnits} />}
        </QueryView>
      )}
    </QueryView>
  );
}

function ProductDetails({ product, units }: { product: Product; units: Unit[] }) {
  const { t, formatNumber } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const variants = product.variants ?? [];
  const number = (value: string | null, unit: string) =>
    value !== null && (
      <bdi>
        {formatNumber(Number(value), { maximumFractionDigits: 6 })} {unit}
      </bdi>
    );
  const unitName = (id: string | null) => {
    const unit = units.find((candidate) => candidate.id === id);
    return unit && names.unit(unit);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={names.product(product)}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <bdi>{product.code}</bdi>
            <StatusBadge active={product.is_active} />
          </span>
        }
        back={{ to: '/products', label: t('module.products') }}
        actions={
          <RecordActions
            resource="products"
            id={product.id}
            name={names.product(product)}
            active={product.is_active}
          />
        }
      />

      <DetailSection id="product-info" title={t('product.info')}>
        <Details
          items={[
            { label: t('product.category'), value: product.category?.name },
            {
              label: t('product.supplier'),
              value:
                product.supplier &&
                (can('view_suppliers') ? (
                  <Link to={`/suppliers/${product.supplier.id}`} className="underline">
                    {product.supplier.name}
                  </Link>
                ) : (
                  product.supplier.name
                )),
            },
            {
              label: t('product.barcode'),
              value: product.barcode && <bdi>{product.barcode}</bdi>,
            },
            {
              label: t('product.origin'),
              value: product.origin_country && names.country(product.origin_country),
            },
            { label: t('product.nameFr'), value: product.name_fr },
            { label: t('product.nameAr'), value: product.name_ar && <bdi>{product.name_ar}</bdi> },
            { label: t('common.description'), value: product.description, wide: true },
          ]}
        />
      </DetailSection>

      <DetailSection id="product-photos" title={t('listing.photos')}>
        <ProductPhotos productId={product.id} canEdit={can('edit_products', 'manage_listings')} />
      </DetailSection>

      {can('manage_listings') && <ProductOnline productId={product.id} />}

      <DetailSection id="product-units" title={t('product.units')}>
        <Details
          items={[
            { label: t('product.baseUnit'), value: names.unit(product.base_unit) },
            {
              label: t('product.packagings'),
              value: product.packagings.length > 0 && (
                <ul>
                  {product.packagings.map(({ unit_id, unit, quantity }) => (
                    <li key={unit_id}>
                      1 {names.unit(unit)} ={' '}
                      {number(
                        quantity,
                        `${names.unit(product.base_unit)} (${product.base_unit.symbol})`
                      )}
                    </li>
                  ))}
                </ul>
              ),
            },
            { label: t('product.purchaseUnit'), value: unitName(product.purchase_unit_id) },
            { label: t('product.saleUnit'), value: unitName(product.sale_unit_id) },
            { label: t('product.weight'), value: number(product.weight, 'kg') },
            { label: t('product.volume'), value: number(product.volume, 'm³') },
          ]}
        />
      </DetailSection>

      <DetailSection id="product-stock" title={t('product.stock')}>
        {product.track_inventory ? (
          <>
            {can('view_inventory') && <ProductStockCard product={product} />}
            <Details
              items={[
                {
                  label: t('stock.minimum'),
                  value: isZero(product.min_stock_level)
                    ? t('stock.minimumNone')
                    : number(product.min_stock_level, product.base_unit.symbol),
                },
                ...(can('manage_landed_costs')
                  ? [
                      {
                        label: t('product.costing'),
                        value: t(`product.costing.${product.costing_method}`),
                      },
                    ]
                  : []),
              ]}
            />
          </>
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('stock.untracked')}</p>
        )}
      </DetailSection>

      {can('manage_exchange_rates', 'view_purchases', 'view_expenses') && (
        <CostPreviewCard key={product.packagings.length} product={product} units={units} />
      )}

      {can('manage_landed_costs') && can('manage_price_suggestions', 'manage_profitability') && (
        <ProductPrices product={product} units={units} />
      )}

      {can('view_purchases') && <PriceHistory product={product} />}
      {can('view_sales') && <ProductSales product={product} />}

      <DetailSection id="product-variants" title={t('product.variants')}>
        {variants.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('product.noVariant')}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {variants.map((variant) => (
              <li key={variant.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="break-words font-medium">{variant.name}</span>
                  <bdi className="block break-words text-sm text-neutral-600 dark:text-neutral-400">
                    {[variant.code, variant.barcode].filter(Boolean).join(' · ')}
                  </bdi>
                </span>
                <StatusBadge active={variant.is_active} />
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
    </div>
  );
}
