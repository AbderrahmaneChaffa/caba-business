import { useState } from 'react';
import { Flag } from 'lucide-react';
import toast from 'react-hot-toast';
import { marketApi } from '../../services/api';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { REPORT_REASONS } from '../../shared/types';
import { textOrNull } from '../../shared/utils/forms';
import { ProblemModal } from './ProblemModal';

/** Signale à l'administration une annonce ou une boutique, avec ou sans compte. */
export function ReportButton({ target }: { target: { listing: string } | { store: string } }) {
  const { t } = useI18n();
  const [isOpen, setOpen] = useState(false);
  const label = t('listing' in target ? 'report.listing' : 'report.store');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded text-sm text-neutral-600 hover:underline dark:text-neutral-400"
      >
        <Flag className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
      {isOpen && (
        <ProblemModal
          title={label}
          hint={t('report.hint')}
          reasons={REPORT_REASONS}
          labels={{
            reason: t('report.reason'),
            message: t('report.details'),
            messageNeeded: t('report.detailsNeeded'),
          }}
          needsMessage={false}
          onSend={async ({ reason, message }) => {
            await marketApi.report(target, { reason, message: textOrNull(message) });
            toast.success(t('report.sent'));
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
