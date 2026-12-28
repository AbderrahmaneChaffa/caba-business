import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions, type Permission } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { AssistantAnswer, AssistantStatus, PreparedDraft } from '../../shared/types';
import { Answer } from './Answer';
import { AssistantUsage } from './AssistantUsage';
import { DocumentEntry } from './DocumentEntry';
import { PlannedFeatures } from './PlannedFeatures';
import { TextEntry } from './TextEntry';
import { useAssistantStatus, useReading } from './useAssistant';
import { FORMS, useOpenDraft, type DraftSource } from './useDraft';

const MANUAL: { permission: Permission; to: string; label: MessageId }[] = [
  { permission: 'create_purchases', to: FORMS.purchase, label: 'purchase.new' },
  { permission: 'create_expenses', to: FORMS.expense, label: 'expense.new' },
  { permission: 'create_sales', to: FORMS.sale, label: 'sale.new' },
];

/** Dire, écrire ou photographier une opération : son formulaire s'ouvre, déjà rempli. */
export function Assistant() {
  const { t } = useI18n();
  const status = useAssistantStatus();
  usePageTitle('module.assistant');

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t('module.assistant')} subtitle={t('assistant.subtitle')} />
      <QueryView query={status}>{(state) => <Entries status={state} />}</QueryView>
    </div>
  );
}

function Entries({ status }: { status: AssistantStatus }) {
  const { t } = useI18n();
  const can = usePermissions();
  const openDraft = useOpenDraft();
  const [answer, setAnswer] = useState<Exclude<AssistantAnswer, PreparedDraft> | null>(null);
  const source = useRef<DraftSource>({});
  const reading = useReading((result) => {
    if ('draft' in result) openDraft(result, source.current);
    else setAnswer(result);
  });
  const read = (from: DraftSource, ask: Parameters<typeof reading.read>[0]) => {
    source.current = from;
    setAnswer(null);
    void reading.read(ask);
  };

  const { state, features, provider } = status;
  const available = state === 'available';
  const canWrite = can('use_ai_extraction') && features.text;
  const canDictate = can('use_voice_assistant') && features.voice;
  const mayRead = can('use_ai_extraction') && can('create_purchases', 'create_expenses');
  const isUsable = available && (canWrite || canDictate || (mayRead && features.document));
  const entry = { isReading: reading.isReading, onRead: read, onStop: reading.stop };

  return (
    <>
      {!available && <PlannedFeatures paused={state === 'disabled'} />}
      {available && !isUsable && <Alert tone="info">{t('assistant.notInPlan')}</Alert>}
      {isUsable && (
        <>
          {(canWrite || canDictate) && (
            <TextEntry {...entry} canWrite={canWrite} canDictate={canDictate} />
          )}
          {reading.error && <Alert tone="error">{reading.error}</Alert>}
          {answer && <Answer answer={answer} />}
          {mayRead && features.document && <DocumentEntry {...entry} />}
          <div className="space-y-1 text-sm text-neutral-600 dark:text-neutral-400">
            {mayRead && !features.document && <p>{t('assistant.photoNotInPlan')}</p>}
            {can('use_voice_assistant') && !features.voice && (
              <p>{t('assistant.voiceNotInPlan')}</p>
            )}
            <p>{t('assistant.privacy', { name: provider })}</p>
            {canDictate && <p>{t('assistant.privacyVoice')}</p>}
          </div>
        </>
      )}
      <ManualLinks />
      {state !== 'coming_soon' && can('view_ai_usage') && <AssistantUsage />}
    </>
  );
}

/** L'assistant n'est jamais le seul chemin : la saisie à la main reste à portée. */
function ManualLinks() {
  const { t } = useI18n();
  const can = usePermissions();
  const links = MANUAL.filter(({ permission }) => can(permission));
  if (links.length === 0) return null;
  return (
    <section aria-labelledby="manual" className="space-y-3">
      <h2 id="manual" className="font-semibold">
        {t('assistant.manual')}
      </h2>
      <div className="flex flex-wrap gap-3">
        {links.map(({ to, label }) => (
          <Button key={to} asChild variant="outline">
            <Link to={to}>{t(label)}</Link>
          </Button>
        ))}
      </div>
    </section>
  );
}
