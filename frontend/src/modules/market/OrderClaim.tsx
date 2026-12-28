import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { marketApi, queryKeys } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { CaseBadge, CaseThread } from '../../shared/components/CaseThread';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { CLAIM_REASONS, type Claim, type TrackedOrder } from '../../shared/types';
import { ProblemModal } from './ProblemModal';

/** Commande et clé de son lien : elle prouve que la personne est l'acheteur. */
interface Tracked {
  order: TrackedOrder;
  orderKey: string;
}

/** Chaque écriture rend la commande : la page affichée est aussitôt à jour. */
function useTracked({ order, orderKey }: Tracked) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.market('order', order.number, orderKey);
  return async (write: Promise<TrackedOrder>) => {
    try {
      queryClient.setQueryData(queryKey, await write);
    } catch (error) {
      // Close entre-temps par Caba Market, par exemple : la page le montre
      void queryClient.invalidateQueries({ queryKey });
      throw error;
    }
  };
}

export function OpenClaim({ order, orderKey }: Tracked) {
  const { t } = useI18n();
  const [isOpen, setOpen] = useState(false);
  const save = useTracked({ order, orderKey });

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t('claim.open')}
      </Button>
      {isOpen && (
        <ProblemModal
          title={t('claim.open')}
          hint={t('claim.openHint')}
          reasons={CLAIM_REASONS}
          labels={{
            reason: t('case.reasonLabel'),
            message: t('claim.describe'),
            messageNeeded: t('claim.describe'),
          }}
          needsMessage
          onSend={async (claim) => {
            await save(marketApi.openClaim(order.number, orderKey, claim));
            toast.success(t('claim.opened'));
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** La réclamation de l'acheteur, et ce que la boutique et Caba Market y ont répondu. */
export function OrderClaim({ order, orderKey, claim }: Tracked & { claim: Claim }) {
  const { t } = useI18n();
  const errorMessage = useErrorMessage();
  const save = useTracked({ order, orderKey });
  const settle = async () => {
    try {
      await save(marketApi.settleClaim(order.number, orderKey));
      toast.success(t('claim.settled'));
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
  };

  return (
    <section aria-labelledby="claim" className="rounded-xl border p-5 dark:border-neutral-800">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="claim" className="text-lg font-bold">
          {t('claim.title')}
        </h2>
        <CaseBadge status={claim.status} />
        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          {t(`case.reason.${claim.reason}`)}
        </span>
      </div>
      <CaseThread
        claim={claim}
        viewer="buyer"
        onReply={(message) => save(marketApi.answerClaim(order.number, orderKey, message))}
      />
      {claim.status === 'open' && (
        <div className="mt-4 border-t pt-4 dark:border-neutral-800">
          <ConfirmButton
            trigger={<Button variant="outline">{t('claim.settle')}</Button>}
            question={t('claim.settleQuestion')}
            consequence={t('claim.settleHint')}
            confirmLabel={t('claim.settle')}
            cancelLabel={t('claim.keepOpen')}
            onConfirm={settle}
            variant="market"
          />
        </div>
      )}
    </section>
  );
}
