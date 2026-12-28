import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { SortSelect } from '../../shared/components/SortSelect';
import { useListParams } from '../../shared/hooks/useListParams';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Shop } from '../../shared/types';
import { internationalPhone } from '../../shared/utils/phone';
import { DeliveryEstimate } from './DeliveryEstimate';
import { MarketView } from './MarketView';
import { OfferGrid, OfferSkeletons } from './OfferCard';
import { ReportButton } from './ReportButton';
import { ShopLogo } from './ShopCard';
import { useMarketTitle, useOffers, useShop } from './useMarket';

export function ShopPage() {
  const { slug = '' } = useParams();
  const query = useShop(slug);
  useMarketTitle(query.data?.name);
  return (
    <MarketView query={query} gone="market.shopGone">
      {(shop) => (
        <div className="space-y-8">
          <ShopHeader shop={shop} />
          <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
            <ShopOffers slug={shop.slug} />
            <ShopInfo shop={shop} />
          </div>
        </div>
      )}
    </MarketView>
  );
}

function ShopHeader({ shop }: { shop: Shop }) {
  const { wilaya } = useMarketNames();
  return (
    <header>
      {shop.banner && (
        <img
          src={shop.banner.url}
          alt=""
          className="aspect-[4/1] w-full rounded-2xl bg-neutral-100 object-cover dark:bg-neutral-800"
        />
      )}
      <div className={`flex items-end gap-4 ${shop.banner ? '-mt-8 px-4 sm:-mt-10 sm:px-6' : ''}`}>
        <ShopLogo logo={shop.logo} className="h-20 w-20 shadow-card sm:h-24 sm:w-24" />
      </div>
      <div className={shop.banner ? 'mt-3 px-4 sm:px-6' : 'mt-3'}>
        <h1
          dir="auto"
          className="break-words text-2xl font-bold tracking-tight sm:text-3xl rtl:text-right rtl:tracking-normal"
        >
          {shop.name}
        </h1>
        {shop.headline && (
          <p dir="auto" className="mt-1 text-neutral-700 dark:text-neutral-300 rtl:text-right">
            {shop.headline}
          </p>
        )}
        {shop.wilaya !== null && (
          <p className="mt-1 flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            {wilaya(shop.wilaya)}
          </p>
        )}
      </div>
    </header>
  );
}

const SORTS = ['newest', 'price', '-price', 'popular'] as const;

function ShopOffers({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const query = useOffers({ store: slug, search: get('product'), sort: get('sort'), page });

  return (
    <section aria-labelledby="shop-offers" className="min-w-0 space-y-6">
      <h2 id="shop-offers" className="text-xl font-bold">
        {t('market.shopProducts')}
      </h2>
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('market.searchInShop')}
          value={get('product') ?? ''}
          onSearch={(product) => set({ product })}
        />
        <SortSelect
          value={get('sort')}
          onChange={(sort) => set({ sort })}
          options={SORTS.map((value) => ({ value, label: t(`market.sort.${value}`) }))}
        />
      </div>
      {query.isPending ? (
        <OfferSkeletons count={4} />
      ) : (
        <QueryView query={query}>
          {({ data, meta }) => (
            <div className="space-y-8">
              {data.length === 0 ? (
                <p className="py-10 text-center text-neutral-600 dark:text-neutral-400">
                  {t(get('product') ? 'market.noResult' : 'market.shopEmpty')}
                </p>
              ) : (
                <OfferGrid offers={data} showShop={false} />
              )}
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </div>
          )}
        </QueryView>
      )}
    </section>
  );
}

function ShopInfo({ shop }: { shop: Shop }) {
  const { t } = useI18n();
  const { wilaya } = useMarketNames();
  const whatsapp = shop.whatsapp && internationalPhone(shop.whatsapp);
  const place = [shop.address, shop.commune, wilaya(shop.wilaya)].filter(Boolean).join(', ');
  const legal = [
    [t('store.legalName'), shop.legal_name],
    [t('store.registry'), shop.registry_number],
    [t('store.taxNumber'), shop.tax_number],
  ].filter(([, value]) => value);

  return (
    <aside className="space-y-8 text-sm dark:border-neutral-800 lg:border-s lg:ps-8">
      {shop.description && (
        <Block title={t('market.aboutShop')}>
          <p
            dir="auto"
            className="whitespace-pre-line break-words leading-relaxed text-neutral-700 dark:text-neutral-300"
          >
            {shop.description}
          </p>
        </Block>
      )}
      <Block title={t('market.delivery')}>
        <DeliveryEstimate
          delivery={shop}
          pickupWilaya={shop.wilaya}
          note={shop.delivery_note}
          pickupNote={shop.pickup_note}
        />
      </Block>
      <Block title={t('market.contact')}>
        <ul className="space-y-1">
          {shop.phone && (
            <Contact icon={<Phone className="h-4 w-4" />} href={`tel:${shop.phone}`}>
              <bdi dir="ltr">{shop.phone}</bdi>
            </Contact>
          )}
          {whatsapp && (
            <Contact
              icon={<MessageCircle className="h-4 w-4" />}
              href={`https://wa.me/${whatsapp}`}
              external
            >
              WhatsApp
            </Contact>
          )}
          {shop.email && (
            <Contact icon={<Mail className="h-4 w-4" />} href={`mailto:${shop.email}`}>
              {shop.email}
            </Contact>
          )}
          {place && (
            <li className="flex min-h-9 items-center gap-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />
              {place}
            </li>
          )}
        </ul>
      </Block>
      {legal.length > 0 && (
        <dl className="space-y-1 text-neutral-600 dark:text-neutral-400">
          {legal.map(([label, value]) => (
            <div key={label} className="flex flex-wrap gap-x-2">
              <dt>{label} :</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <ReportButton target={{ store: shop.slug }} />
    </aside>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Contact({
  icon,
  href,
  external = false,
  children,
}: {
  icon: ReactNode;
  href: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <a
        href={href}
        {...(external && { target: '_blank', rel: 'noreferrer' })}
        className="inline-flex min-h-9 max-w-full items-center gap-2.5 break-all rounded hover:underline"
      >
        <span className="shrink-0 text-neutral-500" aria-hidden="true">
          {icon}
        </span>
        {children}
      </a>
    </li>
  );
}
