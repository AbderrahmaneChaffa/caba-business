import { useI18n } from '../i18n/I18nProvider';

export function StatusFilter({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <select
      aria-label={t('common.status')}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      className="input h-11 w-auto py-0"
    >
      <option value="">{t('common.allStatuses')}</option>
      <option value="1">{t('common.active')}</option>
      <option value="0">{t('common.inactive')}</option>
    </select>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  const { t } = useI18n();
  return (
    <span className={active ? 'badge-success' : 'badge-secondary'}>
      {t(active ? 'common.active' : 'common.inactive')}
    </span>
  );
}
