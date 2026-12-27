import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { profitabilityApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { DetailSection } from '../../shared/components/Details';
import { DecimalField } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField } from '../../shared/components/SelectField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useAll } from '../../shared/hooks/useCatalog';
import { useDebounced } from '../../shared/hooks/useDebounced';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { usePriceActions, usePriceAdvice } from '../../shared/hooks/useProfitability';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import {
  COST_BASES,
  PRICE_ROUNDINGS,
  type CostBasis,
  type PriceAdvice,
  type PriceRounding,
  type Unit,
} from '../../shared/types';
import { isZero, multiply, parseDecimal, trimDecimal } from '../../shared/utils/decimal';
import { decimalOrNull, positiveNumber } from '../../shared/utils/forms';
import { useQuantities } from '../inventory/useQuantities';
import { MarginText } from '../sales/MarginText';
import { marginOf } from '../sales/saleMath';
import { PriceTimeline } from './PriceTimeline';
import { costIn, marginIn } from './priceRules';
import { useShares } from '../../shared/hooks/useShares';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Du coût d'une pièce au prix décidé, pour un produit ou une de ses variantes. */
export function PricePage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const variantId = params.get('variant') ?? '';
  const units = useAll('units');
  usePageTitle('price.title');

  return (
    <QueryView query={units}>
      {(all) => (
        <Pricing key={`${id}|${variantId}`} productId={id} variantId={variantId} units={all} />
      )}
    </QueryView>
  );
}

/** Ce qui est essayé à l'écran. Vide : la proposition de l'API. */
interface Trial {
  basis: CostBasis | '';
  cost: string;
  margin: string | null;
  rounding: PriceRounding | '';
}

interface PricingProps {
  productId: string;
  variantId: string;
  units: Unit[];
}

function Pricing({ productId, variantId, units }: PricingProps) {
  const [trial, setTrial] = useState<Trial>({ basis: '', cost: '', margin: null, rounding: '' });
  const settled = useDebounced(trial);
  const cost = settled.basis === 'custom' ? costIn(settled.cost) : null;
  const query = usePriceAdvice(productId, variantId, {
    // Un coût incomplet n'est pas encore une question
    basis: settled.basis === 'custom' && cost === null ? undefined : settled.basis || undefined,
    unit_cost: cost ?? undefined,
    margin: (settled.margin !== null && marginIn(settled.margin)) || undefined,
    rounding: settled.rounding || undefined,
  });

  return (
    <QueryView query={query}>
      {(advice) => (
        <Desk
          advice={advice}
          variantId={variantId}
          units={units}
          trial={trial}
          onTrial={(changes) => setTrial((current) => ({ ...current, ...changes }))}
          isStale={query.isPlaceholderData || settled !== trial}
        />
      )}
    </QueryView>
  );
}

interface DeskProps {
  advice: PriceAdvice;
  variantId: string;
  units: Unit[];
  trial: Trial;
  onTrial: (changes: Partial<Trial>) => void;
  isStale: boolean;
}

function Desk({ advice, variantId, units, trial, onTrial, isStale }: DeskProps) {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const [, setParams] = useSearchParams();
  const { product, costs } = advice;
  const variants = (product.variants ?? []).filter(
    ({ id, is_active }) => is_active || id === variantId
  );
  const canDecide = can('manage_price_suggestions');
  const unitById = (id: string) => units.find((unit) => unit.id === id);

  const basis = trial.basis || (costs.latest || costs.average ? advice.basis : 'custom');
  const cost = basis === 'custom' ? costIn(trial.cost) : (costs[basis]?.unit_cost_dzd ?? null);
  const margin = trial.margin ?? trimDecimal(advice.settings.target_margin);
  const rounding = trial.rounding || advice.settings.rounding;

  const run = usePriceActions();
  const { register, setValue, watch, submit, formError, formState } = useApiForm(
    z.object({
      prices: z.array(
        z.object({ unit_id: z.string(), price: z.union([z.literal(''), positiveNumber(t)]) })
      ),
    }),
    { prices: advice.units.map(({ unit_id, price }) => ({ unit_id, price: trimDecimal(price) })) }
  );
  const typed = watch('prices');
  const onSubmit = submit(async ({ prices }) => {
    await run((workspaceId) =>
      profitabilityApi.savePrices(workspaceId, product.id, {
        variant_id: variantId || null,
        // Gardés avec le prix : l'historique dira pourquoi il a été choisi
        unit_cost: cost,
        margin: marginIn(margin),
        rounding,
        prices: prices.map(({ unit_id, price }) => ({ unit_id, price: decimalOrNull(price) })),
      })
    );
    toast.success(t('price.saved'));
  });

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={names.product(product)}
        subtitle={
          can('view_products') ? (
            <Link to={`/products/${product.id}`} className="underline">
              <bdi>{product.code}</bdi>
            </Link>
          ) : (
            <bdi>{product.code}</bdi>
          )
        }
        back={{ to: '/profitability?tab=prices', label: t('price.title') }}
      />
      {variants.length > 0 && (
        <SelectField
          label={t('price.article')}
          className="max-w-sm"
          value={variantId}
          onChange={(event) =>
            setParams(event.target.value ? { variant: event.target.value } : {}, { replace: true })
          }
        >
          <option value="">{t('price.allVariants')}</option>
          {variants.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      )}

      <CostChoice advice={advice} basis={basis} typed={trial.cost} onTrial={onTrial} />

      <DetailSection id="price-advised" title={t('price.advised')}>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <DecimalField
            label={t('price.margin')}
            value={margin}
            onChange={(event) => onTrial({ margin: event.target.value })}
            error={marginIn(margin) === null ? t('price.marginRule') : undefined}
          />
          <SelectField
            label={t('price.rounding')}
            value={rounding}
            onChange={(event) => onTrial({ rounding: event.target.value as PriceRounding })}
          >
            {PRICE_ROUNDINGS.map((value) => (
              <option key={value} value={value}>
                {t(`price.rounding.${value}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {cost === null ? (
          <p className={muted}>{t('price.typeCost')}</p>
        ) : (
          <Tiers
            tiers={advice.tiers}
            unitById={unitById}
            isStale={isStale}
            onUse={
              canDecide
                ? (prices) =>
                    advice.units.forEach(({ unit_id }, index) => {
                      const found = prices.find((price) => price.unit_id === unit_id);
                      if (found)
                        setValue(`prices.${index}.price`, trimDecimal(found.price), {
                          shouldValidate: true,
                        });
                    })
                : undefined
            }
          />
        )}
        <p className={muted}>{t('price.advisedHint')}</p>
      </DetailSection>

      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <DetailSection id="price-yours" title={t('price.yours')}>
          {variantId && advice.units.every(({ price }) => price === null) && (
            <p className={muted}>{t('price.variantHint')}</p>
          )}
          {canDecide && <p className={muted}>{t('price.yoursHint')}</p>}
          {formError && <Alert tone="error">{formError}</Alert>}
          <ul className="grid items-start gap-5 sm:grid-cols-2">
            {advice.units.map((row, index) => {
              const unit = unitById(row.unit_id);
              const price = canDecide ? parseDecimal(typed[index]?.price ?? '') : row.price;
              const label = t('price.per', {
                unit: unit ? names.unit(unit).toLocaleLowerCase() : '',
              });
              return (
                <li key={row.unit_id} className="space-y-1.5 text-sm">
                  {canDecide ? (
                    <DecimalField
                      label={label}
                      error={formState.errors.prices?.[index]?.price?.message}
                      {...register(`prices.${index}.price`)}
                    />
                  ) : (
                    <Fixed label={label} price={row.price} />
                  )}
                  {price !== null && !isZero(price) && cost !== null && (
                    <MarginText margin={marginOf(price, multiply(cost, row.factor))} />
                  )}
                  {row.set_at && <SetBy at={row.set_at} by={row.set_by} />}
                </li>
              );
            })}
          </ul>
          {canDecide && (
            <Button type="submit" loading={formState.isSubmitting}>
              {t('price.save')}
            </Button>
          )}
        </DetailSection>
      </form>

      <PriceTimeline history={advice.history} />
    </div>
  );
}

function Fixed({ label, price }: { label: string; price: string | null }) {
  const { t } = useI18n();
  const { unitAmount } = useAmounts();
  return (
    <p>
      <span className={`block ${muted}`}>{label}</span>
      <span className="text-lg font-semibold tabular-nums">
        {price === null ? t('price.none') : <bdi>{unitAmount(price)}</bdi>}
      </span>
    </p>
  );
}

function SetBy({ at, by }: { at: string; by: string | null }) {
  const { t, formatDate } = useI18n();
  return (
    <p className="text-neutral-600 dark:text-neutral-400">
      {t('price.setBy', { date: formatDate(at, { dateStyle: 'medium' }), name: by ?? '—' })}
    </p>
  );
}

/** Le dernier arrivage dit ce que coûtera le prochain ; la moyenne, ce qu'ont coûté les pièces à vendre. */
function CostChoice({
  advice: { costs, product },
  basis,
  typed,
  onTrial,
}: {
  advice: PriceAdvice;
  basis: CostBasis;
  typed: string;
  onTrial: DeskProps['onTrial'];
}) {
  const { t } = useI18n();
  const { unitAmount, day } = useAmounts();
  const { of } = useQuantities();
  const { latest, average } = costs;
  const about = {
    latest: latest && t('price.latestOf', { code: latest.purchase.code, date: day(latest.on) }),
    average: average && t('price.averageOf', { amount: of(average.quantity, product.base_unit) }),
    custom: t('price.customHint'),
  };
  const choices = COST_BASES.filter((id) => id === 'custom' || costs[id]);

  return (
    <DetailSection id="price-cost" title={t('price.costTitle')}>
      {!latest && !average && <p className={muted}>{t('price.noArrival')}</p>}
      {choices.length > 1 && (
        <fieldset className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <legend className="sr-only">{t('price.costTitle')}</legend>
          {choices.map((id) => (
            <div key={id}>
              <CheckboxField
                type="radio"
                name="cost-basis"
                label={t(`price.basis.${id}`)}
                checked={basis === id}
                onChange={() => onTrial({ basis: id })}
              />
              <p className="ps-7">
                {id !== 'custom' && (
                  <bdi className="block text-lg font-semibold tabular-nums">
                    {unitAmount(costs[id]?.unit_cost_dzd ?? '0')}
                  </bdi>
                )}
                <span className={muted}>{about[id]}</span>
              </p>
            </div>
          ))}
        </fieldset>
      )}
      {basis === 'custom' && (
        <DecimalField
          label={t('price.customCost')}
          className="max-w-xs"
          value={typed}
          onChange={(event) => onTrial({ basis: 'custom', cost: event.target.value })}
          error={typed.trim() && costIn(typed) === null ? t('validation.number') : undefined}
        />
      )}
      {basis === 'latest' && latest?.is_estimated && (
        <Alert tone="warning">{t('price.estimatedHint')}</Alert>
      )}
    </DetailSection>
  );
}

type Tier = PriceAdvice['tiers'][number];

function Tiers({
  tiers,
  unitById,
  isStale,
  onUse,
}: {
  tiers: Tier[];
  unitById: (id: string) => Unit | undefined;
  isStale: boolean;
  /** Absent : ce membre consulte les prix sans les décider. */
  onUse: ((prices: Tier['prices']) => void) | undefined;
}) {
  const { t } = useI18n();
  const { amount, unitAmount } = useAmounts();
  const share = useShares();

  return (
    <ul
      aria-busy={isStale}
      className={`divide-y divide-neutral-200 dark:divide-neutral-800 ${isStale ? 'opacity-60' : ''}`}
    >
      {tiers.map(({ margin, is_target, prices }) => (
        <li
          key={margin}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
        >
          <p className="flex w-28 items-center gap-2 font-medium">
            <bdi className="tabular-nums">{share(margin)}</bdi>
            {is_target && <span className="badge-primary">{t('price.target')}</span>}
          </p>
          <ul className="min-w-0 flex-1 basis-64 space-y-1">
            {prices.map((price) => (
              <li key={price.unit_id}>
                <bdi className="font-semibold tabular-nums">
                  {unitAmount(price.price)} / {unitById(price.unit_id)?.symbol}
                </bdi>
                <span className={`block ${muted}`}>
                  {price.margin_percentage !== null &&
                    price.markup_percentage !== null &&
                    t('price.gain', {
                      amount: amount(price.gross_profit),
                      rate: share(price.margin_percentage),
                      gap: share(price.markup_percentage),
                    })}
                </span>
              </li>
            ))}
          </ul>
          {onUse && (
            <Button
              size="sm"
              variant="outline"
              disabled={isStale}
              aria-label={t('price.useOf', { rate: share(margin) })}
              onClick={() => onUse(prices)}
            >
              {t('price.use')}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
