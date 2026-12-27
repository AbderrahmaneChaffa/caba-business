import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useAll, useItem, usePage } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { usePriceAdvice, useProfitOverview } from '../../shared/hooks/useProfitability';
import { useProductStock } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { AssistantAnswer, AssistantQuestion, PreparedDraft } from '../../shared/types';
import { CustomerBalance } from '../customers/CustomerBalance';
import { ProductStockCard } from '../inventory/ProductStockCard';
import { Money } from '../../shared/components/Money';
import { ProductPrices } from '../profitability/ProductPrices';
import { TripProfitCard } from '../profitability/TripProfitCard';
import { Candidates } from './Candidates';

/** Suite donnée à une phrase qui n'ouvre pas de formulaire. */
export function Answer({ answer }: { answer: Exclude<AssistantAnswer, PreparedDraft> }) {
  const { t } = useI18n();
  if (answer.kind === 'other') return <Alert tone="info">{t('assistant.notUnderstood')}</Alert>;
  if (!answer.allowed)
    return (
      <Alert tone="warning">
        {t(answer.kind === 'question' ? 'assistant.mayNotSee' : 'assistant.mayNotRecord')}
      </Alert>
    );
  if ('subject' in answer) return <About question={answer} />;
  return answer.topic === 'profit' ? <Profit {...answer} /> : <Expenses {...answer} />;
}

const SUBJECTS: Record<Subject['topic'], MessageId> = {
  customer_balance: 'assistant.whichCustomer',
  product_stock: 'assistant.whichProduct',
  product_price: 'assistant.whichProduct',
  trip_result: 'assistant.whichTrip',
};
type Subject = Extract<AssistantQuestion, { subject: unknown }>;

/** Chiffres d'une fiche. Le modèle a seulement dit de quoi parlait la question. */
function About({ question: { topic, subject } }: { question: Subject }) {
  const { t } = useI18n();
  const [id, setId] = useState(subject.match?.id);

  if (id === undefined)
    return (
      <Alert tone="info">
        <div className="space-y-2">
          <p>
            {subject.heard && subject.candidates.length === 0
              ? t('assistant.noneLike', { name: subject.heard })
              : t(SUBJECTS[topic])}
          </p>
          {subject.candidates.length > 0 && (
            <Candidates items={subject.candidates} onPick={setId} />
          )}
        </div>
      </Alert>
    );
  switch (topic) {
    case 'customer_balance':
      return <Balance id={id} />;
    case 'product_stock':
      return <Stock id={id} />;
    case 'product_price':
      return <Price id={id} />;
    case 'trip_result':
      return (
        <div className="space-y-3">
          <TripProfitCard tripId={id} />
          <See to={`/trips/${id}`} />
        </div>
      );
  }
}

function See({ to }: { to: string }) {
  const { t } = useI18n();
  return (
    <Button asChild variant="outline" size="sm">
      <Link to={to}>{t('assistant.seeDetails')}</Link>
    </Button>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{label}</p>
      <p className="text-xl font-semibold">{children}</p>
    </div>
  );
}

function Balance({ id }: { id: string }) {
  const { t } = useI18n();
  const { day } = useAmounts();
  const query = useItem('customers', id);
  return (
    <QueryView query={query}>
      {({ name, balance, last_sale_date }) => (
        <DetailSection id="answer" title={name} actions={<See to={`/customers/${id}`} />}>
          <Figure label={t('assistant.balance')}>
            <CustomerBalance balance={balance} />
          </Figure>
          {last_sale_date && (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('assistant.lastSale', { date: day(last_sale_date) })}
            </p>
          )}
        </DetailSection>
      )}
    </QueryView>
  );
}

function Stock({ id }: { id: string }) {
  const query = useProductStock(id);
  return (
    <QueryView query={query}>
      {({ product }) => (
        <DetailSection id="answer" title={product.name}>
          <ProductStockCard product={product} />
        </DetailSection>
      )}
    </QueryView>
  );
}

function Price({ id }: { id: string }) {
  const { t } = useI18n();
  const { unitAmount } = useAmounts();
  const mayOpen = usePermissions()('manage_price_suggestions', 'manage_profitability');
  const advice = usePriceAdvice(id, '');
  const units = useAll('units');
  if (!mayOpen) return <Alert tone="warning">{t('assistant.mayNotSee')}</Alert>;
  return (
    <QueryView query={advice}>
      {({ product, costs }) => (
        <div className="space-y-3">
          <DetailSection id="answer" title={product.name}>
            <Figure label={t('assistant.lastCost')}>
              {costs.latest ? (
                <bdi>
                  {unitAmount(costs.latest.unit_cost_dzd)} / {product.base_unit.symbol}
                </bdi>
              ) : (
                t('common.notSpecified')
              )}
            </Figure>
          </DetailSection>
          <ProductPrices product={product} units={units.data ?? []} />
        </div>
      )}
    </QueryView>
  );
}

type Period = { from: string; to: string };

function Profit({ from, to }: Period) {
  const { t } = useI18n();
  const query = useProfitOverview({ from, to }, true);
  return (
    <PeriodAnswer
      title={t('assistant.profit')}
      from={from}
      to={to}
      page="/profitability?period=custom&"
    >
      <QueryView query={query}>
        {({ total }) => (
          <div className="grid gap-4 sm:grid-cols-2">
            <Figure label={t('profitability.net')}>
              <Money value={total.net_profit} />
            </Figure>
            <Figure label={t('profitability.revenue')}>
              <Money value={total.revenue} />
            </Figure>
          </div>
        )}
      </QueryView>
    </PeriodAnswer>
  );
}

function Expenses({ from, to }: Period) {
  const { t } = useI18n();
  const query = usePage('expenses', { from, to, per_page: 1 });
  return (
    <PeriodAnswer title={t('module.expenses')} from={from} to={to} page="/expenses?">
      <QueryView query={query}>
        {({ totals }) => (
          <Figure label={t('expense.approvedTotal')}>
            <Money value={totals?.total_dzd ?? '0'} />
          </Figure>
        )}
      </QueryView>
    </PeriodAnswer>
  );
}

function PeriodAnswer({
  title,
  from,
  to,
  page,
  children,
}: Period & { title: string; page: string; children: ReactNode }) {
  const { t } = useI18n();
  const { day } = useAmounts();
  return (
    <DetailSection id="answer" title={title} actions={<See to={`${page}from=${from}&to=${to}`} />}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('assistant.period', { date: day(from), label: day(to) })}
      </p>
      {children}
    </DetailSection>
  );
}
