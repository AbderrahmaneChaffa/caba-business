import toast from 'react-hot-toast';
import { z } from 'zod';
import { useApiForm } from '../hooks/useApiForm';
import { useI18n } from '../i18n/I18nProvider';
import type { CaseAuthor, CaseStatus, Claim } from '../types';
import { requiredText } from '../utils/forms';
import { Alert } from './Alert';
import { Button } from './Button';
import { TextareaField } from './SelectField';

const BADGES = {
  open: 'badge-warning',
  resolved: 'badge-success',
  dismissed: 'badge-secondary',
} satisfies Record<CaseStatus, string>;

export function CaseBadge({ status }: { status: CaseStatus }) {
  const { t } = useI18n();
  return <span className={BADGES[status]}>{t(`case.status.${status}`)}</span>;
}

interface CaseThreadProps {
  claim: Pick<Claim, 'messages' | 'status' | 'closed_by' | 'decision'>;
  /** Qui lit : ses propres messages s'affichent « Vous ». */
  viewer: CaseAuthor;
  /** Absent : le membre peut lire sans répondre. */
  onReply?: ((message: string) => Promise<unknown>) | undefined;
  hint?: string;
}

/** Échange d'une réclamation, entre l'acheteur, la boutique et Caba Market. */
export function CaseThread({ claim, viewer, onReply, hint }: CaseThreadProps) {
  const { t, formatDate } = useI18n();
  return (
    <div className="space-y-5">
      <ol aria-label={t('case.thread')} className="space-y-4">
        {claim.messages.map(({ author, body, at }, index) => (
          <li key={index} className="text-sm">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <strong className="font-semibold">
                {t(author === viewer ? 'case.author.you' : `case.author.${author}`)}
              </strong>
              <time dateTime={at} className="text-neutral-600 dark:text-neutral-400">
                {formatDate(at, { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </p>
            <p
              dir="auto"
              className="mt-0.5 max-w-prose whitespace-pre-line break-words rtl:text-right"
            >
              {body}
            </p>
          </li>
        ))}
      </ol>
      {claim.status !== 'open' && <Outcome claim={claim} viewer={viewer} />}
      {claim.status === 'open' && onReply && (
        <ReplyForm onReply={onReply} {...(hint && { hint })} />
      )}
    </div>
  );
}

function Outcome({ claim, viewer }: Pick<CaseThreadProps, 'claim' | 'viewer'>) {
  const { t } = useI18n();
  if (claim.closed_by === 'buyer')
    return (
      <Alert tone="success">
        {t(viewer === 'buyer' ? 'claim.settled' : 'case.settledByBuyer')}
      </Alert>
    );
  return (
    <Alert tone={claim.status === 'resolved' ? 'success' : 'info'}>
      <strong className="font-semibold">
        {t('case.author.platform')} · {t(`case.status.${claim.status}`)}
      </strong>
      <p dir="auto" className="whitespace-pre-line break-words rtl:text-right">
        {claim.decision}
      </p>
    </Alert>
  );
}

function ReplyForm({
  onReply,
  hint,
}: Required<Pick<CaseThreadProps, 'onReply'>> & { hint?: string }) {
  const { t } = useI18n();
  const { register, submit, formError, formState, reset } = useApiForm(
    z.object({ message: requiredText(t, 1000) }),
    { message: '' }
  );
  const onSubmit = submit(async ({ message }) => {
    await onReply?.(message);
    reset();
    toast.success(t('case.sent'));
  });
  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="max-w-prose space-y-3">
      <TextareaField
        label={t('case.answer')}
        hint={hint}
        error={formState.errors.message?.message}
        {...register('message')}
      />
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" variant="outline" loading={formState.isSubmitting}>
        {t('case.send')}
      </Button>
    </form>
  );
}
