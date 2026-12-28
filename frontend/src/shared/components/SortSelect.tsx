import { useI18n } from '../i18n/I18nProvider';
import { FilterSelect } from './Filters';
import type { Option } from './ui/options';

/** Ordre d'une liste. Le premier choix est celui de l'API : il ne s'écrit pas dans l'adresse. */
export function SortSelect({
  value,
  onChange,
  options,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
  options: Option[];
}) {
  const { t } = useI18n();
  return (
    <FilterSelect
      label={t('profitability.sort')}
      value={value}
      onChange={onChange}
      options={options.map((option, index) => (index === 0 ? { ...option, value: '' } : option))}
    />
  );
}
