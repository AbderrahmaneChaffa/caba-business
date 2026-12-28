import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CircleCheck, CircleX } from 'lucide-react';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DetailSection, Details } from '../../shared/components/Details';
import { FeatureBadge } from '../../shared/components/FeatureBadge';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useFeatures } from '../../shared/hooks/useFeatures';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { SERVICES, type FeatureId, type FeatureState, type SystemState } from '../../shared/types';

const DATE = { dateStyle: 'medium', timeStyle: 'medium' } as const;

export function AdminSystem() {
  const { t } = useI18n();
  usePageTitle('admin.system');
  const query = useQuery({
    queryKey: queryKeys.admin('system'),
    queryFn: adminApi.system,
    staleTime: 0,
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.system')} />
      <QueryView query={query}>
        {(state) => (
          <>
            {state.debug && <Alert tone="warning">{t('admin.debugOn')}</Alert>}
            {state.problems.includes('disk') && <Alert tone="warning">{t('admin.diskLow')}</Alert>}
            <Services services={state.services} />
            <Backups backups={state.backups} isLate={state.problems.includes('backup')} />
            <AssistantState assistant={state.assistant} />
            <AnnouncedFeatures />
            <Capacity state={state} />
            <FailedJobs jobs={state.failed_jobs} />
            <Errors errors={state.errors} />
          </>
        )}
      </QueryView>
    </div>
  );
}

function Services({ services }: { services: SystemState['services'] }) {
  const { t, formatNumber } = useI18n();
  return (
    <DetailSection id="system-services" title={t('admin.services')}>
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {SERVICES.map((name) => {
          const { ok, ms } = services[name];
          const Icon = ok ? CircleCheck : CircleX;
          return (
            <li key={name} className="flex items-center gap-3 py-2">
              <Icon
                aria-hidden="true"
                className={`h-5 w-5 shrink-0 ${ok ? 'text-profit-700 dark:text-profit-400' : 'text-loss-600 dark:text-loss-400'}`}
              />
              <span className="flex-1">{t(`admin.service.${name}`)}</span>
              <span className={ok ? 'text-sm' : 'text-sm font-semibold'}>
                {t(ok ? 'admin.serviceOk' : 'admin.serviceDown')}
                {ms !== null && (
                  <bdi className="ms-2 text-neutral-600 dark:text-neutral-400">
                    {formatNumber(ms)} ms
                  </bdi>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </DetailSection>
  );
}

function Backups({ backups, isLate }: { backups: SystemState['backups']; isLate: boolean }) {
  const { t, formatDate, formatNumber } = useI18n();
  const day = (at: string | null) => (at ? formatDate(at, DATE) : t('admin.backupNever'));
  return (
    <DetailSection id="system-backups" title={t('admin.backups')}>
      {isLate && <Alert tone="warning">{t('admin.backupLate')}</Alert>}
      {backups === null ? (
        <p className="text-sm">{t('admin.backupNone')}</p>
      ) : (
        <Details
          items={[
            { label: t('admin.backupLast'), value: day(backups.success) },
            { label: t('admin.backupFull'), value: day(backups.full) },
            { label: t('admin.backupCheck'), value: day(backups.check) },
            ...(backups.size_kb !== null
              ? [
                  {
                    label: t('admin.backupSize'),
                    value: t('admin.megabytes', {
                      count: formatNumber(Math.ceil(backups.size_kb / 1024)),
                    }),
                  },
                ]
              : []),
            ...(backups.failure
              ? [{ label: t('admin.backupFailure'), value: day(backups.failure) }]
              : []),
          ]}
        />
      )}
    </DetailSection>
  );
}

function AssistantState({ assistant }: { assistant: SystemState['assistant'] }) {
  const { t, formatNumber } = useI18n();
  const { configured, month, day, day_failed, last_error } = assistant;
  return (
    <DetailSection id="system-assistant" title={t('admin.assistant')}>
      <Details
        items={[
          {
            label: t('admin.assistantState'),
            value: t(configured ? 'admin.assistantReady' : 'admin.assistantNoKey'),
          },
          { label: t('admin.assistantMonth'), value: formatNumber(month) },
          {
            label: t('admin.assistantDay'),
            value: `${formatNumber(day)}${day_failed > 0 ? `, ${t('admin.assistantFailed', { count: day_failed })}` : ''}`,
          },
          ...(last_error
            ? [{ label: t('admin.assistantError'), value: <bdi>{last_error}</bdi> }]
            : []),
        ]}
      />
    </DetailSection>
  );
}

/** Ce que voient les commerçants : ouvert, en pause ou à venir. */
function AnnouncedFeatures() {
  const { t } = useI18n();
  const features = Object.entries(useFeatures()) as [FeatureId, FeatureState][];
  if (features.length === 0) return null;
  return (
    <DetailSection id="system-features" title={t('admin.features')}>
      <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {features.map(([id, state]) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            {t(`soon.${id}`)}
            <FeatureBadge state={state} />
          </li>
        ))}
      </ul>
    </DetailSection>
  );
}

function Capacity({ state }: { state: SystemState }) {
  const { t, formatNumber } = useI18n();
  const { migrations, versions } = state;
  return (
    <DetailSection id="system-capacity" title={t('admin.capacity')}>
      <Details
        items={[
          {
            label: t('admin.databaseSize'),
            value: t('admin.megabytes', { count: formatNumber(state.database_mb) }),
          },
          {
            label: t('admin.documentsSize'),
            value: t('admin.megabytes', { count: formatNumber(state.documents_mb) }),
          },
          {
            label: t('admin.diskFree'),
            value: t('admin.gigabytes', { count: formatNumber(state.disk_free_gb) }),
          },
          {
            label: t('admin.pendingJobs'),
            value: state.queue.pending !== null && formatNumber(state.queue.pending),
          },
          {
            label: t('admin.migrations'),
            value: (
              <>
                {t('admin.migrationsDone', { count: migrations.applied })}
                {migrations.pending > 0 && (
                  <strong className="block">
                    {t('admin.migrationsPending', { count: migrations.pending })}
                  </strong>
                )}
              </>
            ),
          },
          {
            label: t('admin.versions'),
            value: (
              <bdi>
                Laravel {versions.laravel}, PHP {versions.php}
              </bdi>
            ),
          },
          { label: t('admin.environment'), value: <bdi>{state.environment}</bdi> },
        ]}
      />
    </DetailSection>
  );
}

function FailedJobs({ jobs }: { jobs: SystemState['failed_jobs'] }) {
  const { t, formatDate } = useI18n();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState<string | null>(null);
  const retry = async (id: string) => {
    setBusy(id);
    try {
      queryClient.setQueryData(queryKeys.admin('system'), await adminApi.retryJob(id));
      toast.success(t('admin.retried'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
    setBusy(null);
  };

  return (
    <DetailSection id="system-jobs" title={t('admin.failedJobsTitle')}>
      {jobs.length === 0 ? (
        <p className="text-sm">{t('admin.noFailedJob')}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {jobs.map(({ id, name, error, at }) => (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
              <span className="min-w-0 flex-1 basis-56">
                <bdi className="block break-all font-medium">{name}</bdi>
                <bdi className="block break-all text-neutral-600 dark:text-neutral-400">
                  {error}
                </bdi>
                <time dateTime={at} className="text-neutral-600 dark:text-neutral-400">
                  {formatDate(at, DATE)}
                </time>
              </span>
              <Button
                variant="outline"
                loading={busy === id}
                disabled={busy !== null}
                onClick={() => void retry(id)}
              >
                {t('admin.retry')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}

function Errors({ errors }: { errors: SystemState['errors'] }) {
  const { t, formatDate } = useI18n();
  return (
    <DetailSection id="system-errors" title={t('admin.lastErrors')}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('admin.lastErrorsText')}</p>
      {errors.length === 0 ? (
        <p className="text-sm">{t('admin.noError')}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {errors.map(({ id, details, at }) => (
            <li key={id} className="py-3 text-sm">
              <span dir="ltr" className="block break-all text-start">
                <span className="block font-medium">{details?.class}</span>
                <span className="block font-mono text-xs">{details?.where}</span>
                <span className="block font-mono text-xs">{details?.route}</span>
              </span>
              <time dateTime={at} className="text-neutral-600 dark:text-neutral-400">
                {formatDate(at, DATE)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}
