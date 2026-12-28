import {
  FileScan,
  FileSearch,
  MessageCircleQuestion,
  Mic,
  Tags,
  type LucideIcon,
} from 'lucide-react';
import { FeatureBadge } from '../../shared/components/FeatureBadge';
import { useFeatures } from '../../shared/hooks/useFeatures';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AiFeatureId } from '../../shared/types';

const FEATURES: { id: AiFeatureId; icon: LucideIcon }[] = [
  { id: 'voice_entry', icon: Mic },
  { id: 'invoice_reading', icon: FileScan },
  { id: 'document_recognition', icon: FileSearch },
  { id: 'business_assistant', icon: MessageCircleQuestion },
  { id: 'price_suggestions', icon: Tags },
];

/** Fonctions d'intelligence artificielle prévues. Aucune ne s'ouvre d'ici : rien ne promet une action. */
export function PlannedFeatures({ paused }: { paused: boolean }) {
  const { t } = useI18n();
  const states = useFeatures();
  return (
    <section aria-labelledby="planned" className="card p-5 sm:p-6">
      <h2 id="planned" className="text-lg font-semibold">
        {t('soon.title')}
      </h2>
      <p className="mt-1.5 max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
        {t(paused ? 'soon.offIntro' : 'soon.intro')}
      </p>
      <ul className="mt-5 divide-y divide-neutral-200 dark:divide-neutral-800">
        {FEATURES.map(({ id, icon: Icon }) => (
          <li key={id} className="flex gap-4 py-4 last:pb-0">
            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium">
                {t(`soon.${id}`)}
                <FeatureBadge state={states[id] ?? 'coming_soon'} />
              </h3>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {t(`soon.${id}.text`)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
