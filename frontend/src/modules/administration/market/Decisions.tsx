import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '../../../shared/components/Button';
import { ConfirmButton } from '../../../shared/components/ConfirmButton';
import { ReasonModal } from '../../../shared/components/ReasonModal';
import { useErrorMessage } from '../../../shared/hooks/useErrorMessage';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { MessageId } from '../../../shared/i18n/messages/fr';

export interface Decision<S extends string> {
  /** États où cette décision a un sens. */
  from: readonly S[];
  label: MessageId;
  title: MessageId;
  hint: MessageId;
  /** « grants » : accorde, sans motif. « returns » : rend ce qui avait été retiré. « takes » : retire. */
  kind: 'grants' | 'returns' | 'takes';
}

interface DecisionsProps<A extends string, S extends string> {
  /** Boutique ou annonce concernée. */
  name: string;
  status: S;
  choices: Record<A, Decision<S>>;
  onDecide: (action: A, reason?: string) => Promise<unknown>;
}

/** Décisions de l'administration. Le commerçant lit le motif de chaque retrait. */
export function Decisions<A extends string, S extends string>({
  name,
  status,
  choices,
  onDecide,
}: DecisionsProps<A, S>) {
  const { t } = useI18n();
  const errorMessage = useErrorMessage();
  const [asked, setAsked] = useState<A | null>(null);
  const possible = (Object.keys(choices) as A[]).filter((action) =>
    choices[action].from.includes(status)
  );
  const decide = async (action: A, reason?: string) => {
    await onDecide(action, reason);
    toast.success(t('admin.statusSaved'));
  };
  const grant = async (action: A) => {
    try {
      await decide(action);
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
  };
  const choice = asked && choices[asked];

  return (
    <>
      {possible.map((action) => {
        const { kind, label, title, hint } = choices[action];
        return kind === 'grants' ? (
          <ConfirmButton
            key={action}
            trigger={<Button>{t(label)}</Button>}
            question={t(title, { name })}
            consequence={t(hint)}
            confirmLabel={t(label)}
            variant="primary"
            onConfirm={() => grant(action)}
          />
        ) : (
          <Button
            key={action}
            variant={kind === 'returns' ? 'primary' : 'outline'}
            onClick={() => setAsked(action)}
          >
            {t(label)}
          </Button>
        );
      })}
      {asked && choice && (
        <ReasonModal
          title={t(choice.title, { name })}
          hint={t(choice.hint)}
          confirmLabel={t(choice.label)}
          variant={choice.kind === 'returns' ? 'primary' : 'destructive'}
          onConfirm={(reason) => decide(asked, reason)}
          onClose={() => setAsked(null)}
        />
      )}
    </>
  );
}
