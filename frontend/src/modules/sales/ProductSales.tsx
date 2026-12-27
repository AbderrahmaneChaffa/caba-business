import { Link } from 'react-router-dom';
import { DetailSection } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useProductSales } from '../../shared/hooks/useSales';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product } from '../../shared/types';
import { useQuantities } from '../inventory/useQuantities';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** À qui, à quel prix et avec quel bénéfice ce produit s'est vendu dernièrement. */
export function ProductSales({ product }: { product: Product }) {
  const { t } = useI18n();
  const { unitAmount, amount, day } = useAmounts();
  const { of } = useQuantities();
  const query = useProductSales(product.id);
  const unit = product.base_unit;

  return (
    <DetailSection id="product-sales" title={t('product.sales')}>
      <QueryView query={query}>
        {(lines) =>
          lines.length === 0 ? (
            <p className={muted}>{t('product.noSales')}</p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {lines.map(({ id, sale, variant, ...line }) => (
                <li key={id} className="flex items-start justify-between gap-4 py-3">
                  <span className="min-w-0">
                    <Link
                      to={`/sales/${sale.id}`}
                      className="break-words font-medium hover:underline"
                    >
                      {sale.customer?.name ?? t('customer.walkIn')}
                    </Link>
                    <span className={`block ${muted}`}>
                      <Dotted
                        parts={[day(sale.sale_date), of(line.quantity_base, unit), variant?.name]}
                      />
                    </span>
                  </span>
                  <span className="text-end tabular-nums">
                    <span className="block whitespace-nowrap font-medium">
                      <bdi>
                        {unitAmount(line.price_per_base_unit)} / {unit.symbol}
                      </bdi>
                    </span>
                    {line.gross_profit !== undefined && (
                      <span className={`block ${muted}`}>
                        {t('sale.gain', { amount: amount(line.gross_profit) })}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </DetailSection>
  );
}
