import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { DraftNotice } from '../../shared/types';
import { PageImages } from './PageImages';
import type { DraftSource } from './useDraft';

/** En tête d'un formulaire prérempli : ce qui a été dit ou photographié, et ce qu'il faut vérifier. */
export function PreparedPanel({
  prepared,
}: {
  prepared: (DraftSource & { notices: DraftNotice[] }) | undefined;
}) {
  const { t } = useI18n();
  if (!prepared) return null;
  const { text, pages, notices } = prepared;
  return (
    <section
      aria-labelledby="prepared"
      className="card space-y-4 border-teal-600 p-5 dark:border-teal-500 sm:p-6"
    >
      <div>
        <h2 id="prepared" className="flex items-center gap-2 font-semibold">
          <Sparkles className="h-5 w-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          {t('assistant.prepared')}
        </h2>
        <p className="mt-1 text-sm">{t('assistant.checkAll')}</p>
      </div>
      {text && (
        <div className="text-sm">
          <blockquote
            dir="auto"
            className="whitespace-pre-line break-words border-s-2 border-neutral-300 ps-3 text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
          >
            {text}
          </blockquote>
          <Link
            to="/assistant"
            state={{ text }}
            className="mt-2 inline-block rounded underline underline-offset-2"
          >
            {t('assistant.editText')}
          </Link>
        </div>
      )}
      {pages && <PageImages pages={pages} />}
      {notices.length > 0 && (
        <ul className="space-y-2">
          {notices.map((notice, index) => (
            <li key={index}>
              <Alert tone="warning">
                <Notice notice={notice} />
              </Alert>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Notice({ notice }: { notice: DraftNotice }) {
  const { t } = useI18n();
  const { quantity, day } = useAmounts();
  switch (notice.code) {
    case 'unit_unusable':
      return t('assistant.notice.unit', { name: notice.name, unit: notice.unit });
    case 'packaging_differs':
      return t('assistant.notice.packaging', {
        name: notice.name,
        unit: notice.unit,
        number: quantity(notice.said),
        total: quantity(notice.known),
      });
    case 'total_differs':
      return t('assistant.notice.total', {
        total: quantity(notice.said),
        amount: quantity(notice.known),
      });
    case 'duplicate':
    case 'duplicate_file':
      return (
        <>
          {t(notice.code === 'duplicate' ? 'assistant.notice.duplicate' : 'assistant.notice.file', {
            code: notice.label,
          })}{' '}
          {/* Nouvel onglet, pour ne pas perdre la saisie ; « opener » lui transmet la session */}
          <Link
            to={`/${notice.page}/${notice.id}`}
            target="_blank"
            rel="opener"
            className="font-medium underline underline-offset-2"
          >
            {t('assistant.notice.see', { code: notice.label })}
          </Link>
        </>
      );
    case 'future_date':
      return t('assistant.notice.date', { date: day(notice.date) });
    case 'sale_currency':
      return t('assistant.notice.currency', { currency: notice.currency });
    case 'centimes':
      return t('assistant.notice.centimes');
  }
}
