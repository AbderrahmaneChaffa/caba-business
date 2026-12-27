import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { platformApi, queryKeys } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { SupportContact } from '../../shared/components/SupportContact';
import { SupportStatus } from '../../shared/components/SupportStatus';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useSupportAccesses } from '../../shared/hooks/useSupportAccesses';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { SupportAccess } from '../../shared/types';

const DATE = { dateStyle: 'medium', timeStyle: 'short' } as const;

/** Le commerçant décide seul si le support peut lire ses données. */
export function SupportSection() {
  const { t, formatDate } = useI18n();
  const query = useSupportAccesses(useWorkspaceId());

  return (
    <DetailSection id="settings-support" title={t('support.title')}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('support.text')}</p>
      <QueryView query={query}>
        {(accesses) => {
          const open = accesses.find(({ status }) => status === 'pending' || status === 'approved');
          const past = accesses.filter((access) => access !== open);
          return (
            <div className="space-y-5">
              {open ? <OpenAccess access={open} /> : <p>{t('support.none')}</p>}
              {past.length > 0 && (
                <details className="text-sm">
                  <summary className="min-h-10 cursor-pointer py-2 font-medium">
                    {t('support.history')}
                  </summary>
                  <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {past.map(({ id, reason, status, created_at }) => (
                      <li key={id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
                        <SupportStatus status={status} />
                        <span className="min-w-0 flex-1 basis-40 break-words">{reason}</span>
                        <time
                          dateTime={created_at}
                          className="text-neutral-600 dark:text-neutral-400"
                        >
                          {formatDate(created_at, DATE)}
                        </time>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          );
        }}
      </QueryView>
      <SupportContact className="text-sm text-neutral-600 dark:text-neutral-400" />
    </DetailSection>
  );
}

function OpenAccess({ access }: { access: SupportAccess }) {
  const { t, formatDate } = useI18n();
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const decide = useMutation({
    mutationFn: (status: 'approved' | 'refused' | 'closed') =>
      platformApi.decideSupport(workspaceId, access.id, status),
    onSuccess: (accesses, status) => {
      queryClient.setQueryData(queryKeys.business(workspaceId, 'support-accesses'), accesses);
      toast.success(t(`support.${status}Toast`));
    },
    onError: (error) => {
      toast.error(errorMessage(error));
      void queryClient.invalidateQueries({
        queryKey: queryKeys.business(workspaceId, 'support-accesses'),
      });
    },
  });
  const isPending = access.status === 'pending';
  const button = (
    status: 'approved' | 'refused' | 'closed',
    label: string,
    variant: 'primary' | 'outline' | 'destructive'
  ) => (
    <Button
      variant={variant}
      loading={decide.isPending && decide.variables === status}
      disabled={decide.isPending}
      onClick={() => decide.mutate(status)}
    >
      {label}
    </Button>
  );

  return (
    <div className="space-y-4 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-900/20">
      <p className="font-medium">
        {isPending
          ? t('support.request', { name: access.requested_by })
          : t('support.until', {
              name: access.requested_by,
              date: access.expires_at ? formatDate(access.expires_at, DATE) : '',
            })}
      </p>
      <p className="text-sm">
        <span className="text-neutral-600 dark:text-neutral-400">{t('support.reason')} : </span>
        <bdi className="break-words">{access.reason}</bdi>
      </p>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('support.readOnly')}</p>
      <div className="flex flex-wrap gap-3">
        {isPending ? (
          <>
            {button('approved', t('support.approve'), 'primary')}
            {button('refused', t('support.refuse'), 'outline')}
          </>
        ) : (
          button('closed', t('support.stop'), 'destructive')
        )}
      </div>
    </div>
  );
}
