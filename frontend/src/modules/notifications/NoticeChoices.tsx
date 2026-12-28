import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { notificationsApi, queryKeys } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Button } from '../../shared/components/Button';
import { QueryView } from '../../shared/components/QueryView';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useNoticeChoices } from '../../shared/hooks/useNotifications';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { NoticeChoice } from '../../shared/types';

const CHANNELS = ['app', 'email'] as const;

/** Seuls les événements que le rôle du membre lui permet de connaître sont proposés. */
export function NoticeChoices() {
  const query = useNoticeChoices();
  return <QueryView query={query}>{(choices) => <Choices saved={choices} />}</QueryView>;
}

function Choices({ saved }: { saved: NoticeChoice[] }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [choices, setChoices] = useState(saved);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      queryClient.setQueryData(
        queryKeys.business(workspaceId, 'notifications', 'choices'),
        await notificationsApi.saveChoices(workspaceId, choices)
      );
      toast.success(t('common.saved'));
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
    setSaving(false);
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('notice.choicesHint', { email: user?.email ?? '' })}
      </p>
      <div className="card overflow-hidden">
        <table className="table">
          <thead className="table-header">
            <tr>
              <th scope="col" className="table-head">
                {t('notice.event')}
              </th>
              {CHANNELS.map((channel) => (
                <th key={channel} scope="col" className="table-head text-center">
                  {t(`notice.channel.${channel}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {choices.map((choice) => (
              <tr key={choice.event} className="table-row last:border-0">
                <th scope="row" className="table-data text-start font-normal">
                  {t(`notice.event.${choice.event}`)}
                  {!choice.email_possible && (
                    <span className="mt-0.5 block text-sm text-neutral-600 dark:text-neutral-400">
                      {t('notice.ownEmail')}
                    </span>
                  )}
                </th>
                {CHANNELS.map((channel) => (
                  <td key={channel} className="table-data text-center">
                    {channel === 'email' && !choice.email_possible ? (
                      '—'
                    ) : (
                      <label className="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          aria-label={`${t(`notice.event.${choice.event}`)} : ${t(`notice.channel.${channel}`)}`}
                          checked={choice[channel]}
                          onChange={(event) =>
                            setChoices((current) =>
                              current.map((other) =>
                                other.event === choice.event
                                  ? { ...other, [channel]: event.target.checked }
                                  : other
                              )
                            )
                          }
                          className="h-4 w-4 accent-teal-700 dark:accent-teal-400"
                        />
                      </label>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="submit" loading={saving}>
        {t('common.save')}
      </Button>
    </form>
  );
}
