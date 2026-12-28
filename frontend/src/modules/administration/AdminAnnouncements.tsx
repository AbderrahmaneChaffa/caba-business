import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { EmptyState } from '../../shared/components/EmptyState';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { SelectField, TextareaField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminAnnouncement } from '../../shared/types';
import { optionalText, requiredText, textOrNull } from '../../shared/utils/forms';
import { DateTimeField } from '../../shared/components/DateField';

const DATE = { dateStyle: 'medium', timeStyle: 'short' } as const;
const STATE_BADGES: Record<AdminAnnouncement['state'], string> = {
  current: 'badge-success',
  scheduled: 'badge-primary',
  ended: 'badge-secondary',
};

export function AdminAnnouncements() {
  const { t, formatDate } = useI18n();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [editing, setEditing] = useState<AdminAnnouncement | 'new' | null>(null);
  usePageTitle('admin.announcements');
  const query = useQuery({
    queryKey: queryKeys.admin('announcements'),
    queryFn: adminApi.announcements,
    staleTime: 0,
  });

  const remove = async (id: string) => {
    try {
      await adminApi.removeAnnouncement(id);
      toast.success(t('admin.announcementDeleted'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin('announcements') });
  };
  const add = (
    <Button onClick={() => setEditing('new')}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('admin.newAnnouncement')}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('admin.announcements')}
        subtitle={t('admin.announcementsText')}
        actions={add}
      />
      <QueryView query={query}>
        {(announcements) =>
          announcements.length === 0 ? (
            <EmptyState title={t('admin.noAnnouncement')} />
          ) : (
            <ul className="space-y-4">
              {announcements.map((item) => (
                <li key={item.id} className="card flex flex-wrap items-start gap-4 p-5">
                  <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                    <p className="flex flex-wrap gap-2">
                      <span className={STATE_BADGES[item.state]}>
                        {t(`admin.state.${item.state}`)}
                      </span>
                      {item.level === 'warning' && (
                        <span className="badge-warning">{t('admin.level.warning')}</span>
                      )}
                    </p>
                    <h2 className="break-words font-semibold">{item.title.fr}</h2>
                    <p className="whitespace-pre-line break-words text-sm">{item.body.fr}</p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      {t('admin.showFrom')} {formatDate(item.starts_at, DATE)}
                      {item.ends_at &&
                        ` · ${t('admin.showUntil')} ${formatDate(item.ends_at, DATE)}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEditing(item)}>
                      {t('common.edit')}
                      <span className="sr-only">{item.title.fr}</span>
                    </Button>
                    <DeleteButton
                      compact
                      name={item.title.fr}
                      consequence={t('admin.deleteAnnouncementText')}
                      onDelete={() => remove(item.id)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      {editing && (
        <AnnouncementModal
          announcement={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** Valeur d'un champ date et heure, dans le fuseau de l'appareil. */
const localInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function AnnouncementModal({
  announcement,
  onClose,
}: {
  announcement: AdminAnnouncement | undefined;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { register, submit, formError, formState } = useApiForm(
    z
      .object({
        level: z.enum(['info', 'warning']),
        title: z.object({
          fr: requiredText(t, 120),
          ar: optionalText(t, 120),
          en: optionalText(t, 120),
        }),
        body: z.object({
          fr: requiredText(t, 1000),
          ar: optionalText(t, 1000),
          en: optionalText(t, 1000),
        }),
        starts_at: z.string().min(1, t('validation.required')),
        ends_at: z.string(),
      })
      .refine(({ starts_at, ends_at }) => !ends_at || ends_at > starts_at, {
        path: ['ends_at'],
        message: t('admin.endBeforeStart'),
      }),
    {
      level: announcement?.level ?? 'info',
      title: {
        fr: announcement?.title.fr ?? '',
        ar: announcement?.title.ar ?? '',
        en: announcement?.title.en ?? '',
      },
      body: {
        fr: announcement?.body.fr ?? '',
        ar: announcement?.body.ar ?? '',
        en: announcement?.body.en ?? '',
      },
      starts_at: localInput(announcement ? new Date(announcement.starts_at) : new Date()),
      ends_at: announcement?.ends_at ? localInput(new Date(announcement.ends_at)) : '',
    }
  );
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async ({ level, title, body, starts_at, ends_at }) => {
    await adminApi.saveAnnouncement(announcement?.id, {
      level,
      title: { fr: title.fr, ar: textOrNull(title.ar), en: textOrNull(title.en) },
      body: { fr: body.fr, ar: textOrNull(body.ar), en: textOrNull(body.en) },
      starts_at: new Date(starts_at).toISOString(),
      ends_at: ends_at ? new Date(ends_at).toISOString() : null,
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin('announcements') });
    toast.success(t('admin.announcementSaved'));
    onClose();
  });

  return (
    <Modal
      title={t(announcement ? 'admin.editAnnouncement' : 'admin.newAnnouncement')}
      onClose={onClose}
    >
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('admin.titleFr')}
          error={errors.title?.fr?.message}
          {...register('title.fr')}
        />
        <TextareaField
          label={t('admin.bodyFr')}
          error={errors.body?.fr?.message}
          {...register('body.fr')}
        />
        <Field
          label={t('admin.titleAr')}
          hint={t('admin.translationHint')}
          dir="rtl"
          error={errors.title?.ar?.message}
          {...register('title.ar')}
        />
        <TextareaField
          label={t('admin.bodyAr')}
          dir="rtl"
          error={errors.body?.ar?.message}
          {...register('body.ar')}
        />
        <Field
          label={t('admin.titleEn')}
          hint={t('admin.translationHint')}
          dir="ltr"
          error={errors.title?.en?.message}
          {...register('title.en')}
        />
        <TextareaField
          label={t('admin.bodyEn')}
          dir="ltr"
          error={errors.body?.en?.message}
          {...register('body.en')}
        />
        <SelectField
          label={t('admin.level')}
          error={errors.level?.message}
          options={(['info', 'warning'] as const).map((level) => ({
            value: level,
            label: t(`admin.level.${level}`),
          }))}
          {...register('level')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateTimeField
            label={t('admin.showFrom')}
            error={errors.starts_at?.message}
            {...register('starts_at')}
          />
          <DateTimeField
            label={t('admin.showUntil')}
            hint={t('admin.showUntilHint')}
            error={errors.ends_at?.message}
            {...register('ends_at')}
          />
        </div>
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
