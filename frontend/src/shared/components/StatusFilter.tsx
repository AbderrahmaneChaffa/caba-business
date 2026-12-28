import { useI18n } from '../i18n/I18nProvider';
import { FilterSelect } from './Filters';

export function StatusFilter({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <FilterSelect
      label={t('common.status')}
      all={t('common.allStatuses')}
      value={value}
      onChange={onChange}
      options={[
        { value: '1', label: t('common.active') },
        { value: '0', label: t('common.inactive') },
      ]}
    />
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
