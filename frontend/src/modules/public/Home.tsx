import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  Boxes,
  Calculator,
  Mic,
  Receipt,
  ShoppingBag,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { homeLabel, homeOf } from '../../routes/home';
import { useAuth } from '../../services/auth/AuthContext';
import { Button } from '../../shared/components/Button';
import { FeatureBadge } from '../../shared/components/FeatureBadge';
import { useFeatures } from '../../shared/hooks/useFeatures';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { FeatureId } from '../../shared/types';
import { CostCalculator } from './CostCalculator';
import { Pricing } from './Pricing';

const PROBLEMS: [MessageId, MessageId][] = [
  ['problem.rates', 'problem.ratesText'],
  ['problem.fees', 'problem.feesText'],
  ['problem.notes', 'problem.notesText'],
];

const FEATURES: { icon: LucideIcon; title: MessageId; text: MessageId; feature?: FeatureId }[] = [
  { icon: ShoppingBag, title: 'features.purchases', text: 'features.purchasesText' },
  { icon: Calculator, title: 'features.cost', text: 'features.costText' },
  { icon: Receipt, title: 'features.expenses', text: 'features.expensesText' },
  { icon: ArrowLeftRight, title: 'features.currency', text: 'features.currencyText' },
  { icon: TrendingUp, title: 'features.margins', text: 'features.marginsText' },
  { icon: Boxes, title: 'features.stock', text: 'features.stockText' },
  {
    icon: Mic,
    title: 'features.assistant',
    text: 'features.assistantText',
    feature: 'business_assistant',
  },
];

const STEPS: [MessageId, MessageId][] = [
  ['how.step1', 'how.step1Text'],
  ['how.step2', 'how.step2Text'],
  ['how.step3', 'how.step3Text'],
  ['how.step4', 'how.step4Text'],
];

const CONTAINER = 'mx-auto max-w-6xl px-4 sm:px-6';
const HEADING =
  'text-balance text-3xl font-semibold tracking-tight rtl:tracking-normal sm:text-4xl';
const MUTED = 'text-neutral-600 dark:text-neutral-400';

/** Page d'accueil publique. */
export function Home() {
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const states = useFeatures();
  const { hash, key } = useLocation();
  usePageTitle();

  // Les liens d'ancre du menu passent par le routeur, qui ne fait pas défiler la page
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, key]);

  const cta = isAuthenticated
    ? { to: homeOf(user), label: t(homeLabel(user)) }
    : { to: '/register', label: t('landing.cta') };

  return (
    <>
      <section id="accueil" className="scroll-mt-16 bg-navy-950 text-white">
        <div
          className={`${CONTAINER} grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16`}
        >
          <div>
            <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl rtl:leading-snug rtl:tracking-normal">
              {t('landing.title')}
            </h1>
            <p className="mt-6 max-w-xl text-lg text-navy-100">{t('landing.subtitle')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="accent" size="lg">
                <Link to={cta.to}>{cta.label}</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="lg"
                className="text-white hover:bg-white/10 dark:hover:bg-white/10"
              >
                <Link to="/#fonctionnalites">{t('landing.secondaryCta')}</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-navy-300">{t('landing.ctaNote')}</p>
          </div>
          <CostCalculator />
        </div>
      </section>

      <section
        className={`${CONTAINER} grid gap-10 py-16 sm:py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-16`}
      >
        <h2 className={HEADING}>{t('problem.title')}</h2>
        <dl className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {PROBLEMS.map(([title, text]) => (
            <div key={title} className="py-6 first:pt-0 last:pb-0">
              <dt className="text-lg font-semibold">{t(title)}</dt>
              <dd className={`mt-1.5 max-w-prose ${MUTED}`}>{t(text)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="fonctionnalites" className="scroll-mt-16 bg-neutral-50 dark:bg-neutral-900/50">
        <div className={`${CONTAINER} py-16 sm:py-24`}>
          <h2 className={HEADING}>{t('features.title')}</h2>
          <p className={`mt-4 max-w-2xl ${MUTED}`}>{t('features.subtitle')}</p>
          <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text, feature }) => (
              <li key={title}>
                <Icon
                  className="h-6 w-6 text-teal-700 dark:text-teal-400"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h3 className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-semibold">
                  {t(title)}{' '}
                  {feature && states[feature] === 'coming_soon' && (
                    <FeatureBadge state="coming_soon" />
                  )}
                </h3>
                <p className={`mt-1.5 ${MUTED}`}>{t(text)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={`${CONTAINER} py-16 sm:py-24`}>
        <h2 className={HEADING}>{t('how.title')}</h2>
        <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="border-t-2 border-navy-900 pt-5 dark:border-teal-400">
              <span className="text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {index + 1}
              </span>
              <h3 className="mt-1 text-lg font-semibold">{t(title)}</h3>
              <p className={`mt-1.5 ${MUTED}`}>{t(text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="tarifs"
        className="scroll-mt-16 border-t border-neutral-200 dark:border-neutral-800"
      >
        <div className={`${CONTAINER} py-16 sm:py-24`}>
          <h2 className={HEADING}>{t('pricing.title')}</h2>
          <p className={`mt-4 max-w-2xl ${MUTED}`}>{t('pricing.subtitle')}</p>
          <Pricing />
        </div>
      </section>

      <section className="bg-teal-50 dark:bg-teal-950">
        <div
          className={`${CONTAINER} flex flex-wrap items-center justify-between gap-8 py-14 sm:py-16`}
        >
          <div>
            <h2 className={`max-w-xl ${HEADING}`}>{t('final.title')}</h2>
            <p className={`mt-3 ${MUTED}`}>{t('final.text')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to={cta.to}>{cta.label}</Link>
            </Button>
            {!isAuthenticated && (
              <Button asChild size="lg" variant="outline">
                <Link to="/login">{t('login.submit')}</Link>
              </Button>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
