import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';

import { useListParams } from '../../shared/hooks/useListParams';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useActivity, useMembers } from './useTeam';
import { ComboboxField } from '../../shared/components/SelectField';

const EVENT_BADGES = {
  created: 'badge-success',
  updated: 'badge-secondary',
  deleted: 'badge-destructive',
  exported: 'badge-secondary',
};

/** Qui a créé, modifié ou supprimé quoi. */
export function ActivityLog() {
  const { t, formatDate } = useI18n();
  const canSeeTeam = usePermissions()('view_users');
  const { get, set, page } = useListParams();
  const member = get('member');
  const query = useActivity(page, member);
  const { data: team } = useMembers(canSeeTeam);

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('activity.hint')}</p>
      {team && (
        <ComboboxField
          label={t('activity.who')}
          className="max-w-xs"
          value={member ?? ''}
          options={[
            { value: '', label: t('activity.everyone') },
            ...team.members.map(({ user }) => ({
              value: user.id,
              label: user.name,
              hint: user.email,
            })),
          ]}
          onChange={({ target }) => set({ member: target.value })}
        />
      )}
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState title={t('activity.empty')} />
          ) : (
            <>
              <ul
                aria-label={t('team.activity')}
                className="card divide-y divide-neutral-200 dark:divide-neutral-800"
              >
                {data.map(({ id, event, type, label, user, at }) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 sm:px-5"
                  >
                    <span className={EVENT_BADGES[event]}>{t(`activity.${event}`)}</span>
                    <span className="min-w-0 flex-1 basis-40 break-words">
                      {t(`activity.type.${type}`)}
                      {label && (
                        <>
                          {' '}
                          <bdi className="font-medium">{label}</bdi>
                        </>
                      )}
                    </span>
                    <span className="text-sm text-neutral-600 dark:text-neutral-400">
                      {user?.name ?? t('activity.system')},{' '}
                      <time dateTime={at}>
                        {formatDate(at, { dateStyle: 'medium', timeStyle: 'short' })}
                      </time>
                    </span>
                  </li>
                ))}
              </ul>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
