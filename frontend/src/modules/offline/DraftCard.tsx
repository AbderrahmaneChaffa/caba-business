import { Link, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { Pencil } from 'lucide-react';
import { useOffline } from '../../services/offline/OfflineContext';
import { RESOURCES } from '../../services/offline/send';
import type { DraftState, OfflineDraft } from '../../services/offline/store';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useCodeMessage } from '../../shared/hooks/useErrorMessage';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Conflict } from './Conflict';

const BADGES: Record<DraftState, string> = {
  waiting: 'badge-primary',
  refused: 'badge-warning',
  conflict: 'badge-warning',
  sent: 'badge-success',
};

export function DraftCard({ draft }: { draft: OfflineDraft }) {
  const { t } = useI18n();
  const { amount, day } = useAmounts();
  const codeMessage = useCodeMessage();
  const { drop } = useOffline();
  const { workspaces, currentWorkspace, switchWorkspace } = useWorkspace();
  const navigate = useNavigate();
  const { kind, state, title, problem, record } = draft;
  const workspace = workspaces.find(({ id }) => id === draft.workspaceId);
  const isElsewhere = workspace?.id !== currentWorkspace?.id;
  const name = `${t(`offline.kind.${kind}`)} · ${title}`;

  /** La fiche et le formulaire s'ouvrent dans l'espace de la saisie. */
  const openWorkspace = () => {
    if (isElsewhere) switchWorkspace(draft.workspaceId);
  };

  return (
    <li className="card space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <p className="break-words font-medium">{name}</p>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {day(draft.date)}
            {workspace && isElsewhere && (
              <> · {t('offline.inWorkspace', { workspace: workspace.name })}</>
            )}
          </p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          {draft.amount && (
            <bdi className="font-medium tabular-nums">{amount(draft.amount, draft.currency)}</bdi>
          )}
          <span className={BADGES[state]}>{t(`offline.state.${state}`)}</span>
        </div>
      </div>

      {!workspace && state !== 'sent' && (
        <p className="dark:text-loss-300 text-sm text-loss-700">{t('offline.workspaceLeft')}</p>
      )}
      {state === 'refused' && problem && (
        <p className="dark:text-loss-300 text-sm text-loss-700">
          {t('offline.refusedBecause', { label: problem.message ?? codeMessage(problem.code) })}
        </p>
      )}
      {state === 'conflict' && record && workspace && (
        <Conflict draft={draft} record={record} onOpen={openWorkspace} />
      )}
      {state === 'sent' && draft.files.length > 0 && (
        <p className="text-sm">{t('offline.filesWaiting', { count: draft.files.length })}</p>
      )}
      {state === 'sent' && problem && (
        <p className="dark:text-loss-300 text-sm text-loss-700">
          {t('offline.fileRefused', { label: problem.message ?? codeMessage(problem.code) })}
        </p>
      )}
      {state === 'sent' && record && workspace && (
        <Link
          to={`/${RESOURCES[kind]}/${record.id}`}
          onClick={openWorkspace}
          className="inline-block rounded text-sm font-medium underline underline-offset-2 hover:no-underline"
        >
          {t('offline.openRecord', { code: record.code })}
        </Link>
      )}

      {(state === 'waiting' || state === 'refused') && (
        <div className={clsx('flex flex-wrap gap-3', !workspace && 'justify-end')}>
          {workspace && (
            <Button
              variant="outline"
              onClick={() => {
                openWorkspace();
                void navigate(`/${RESOURCES[kind]}/new`, { state: { offline: draft.id } });
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t(state === 'refused' ? 'offline.correct' : 'common.edit')}
            </Button>
          )}
          <DeleteButton
            name={name}
            consequence={t('offline.deleteHint')}
            onDelete={() => drop(draft.id)}
          />
        </div>
      )}
    </li>
  );
}
