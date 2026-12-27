import { useI18n } from '../../shared/i18n/I18nProvider';

/** Ordre d'une liste. Le premier choix est celui de l'API : il ne s'écrit pas dans l'adresse. */
export function SortSelect({
  value,
  onChange,
  options,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const { t } = useI18n();
  return (
    <select
      aria-label={t('profitability.sort')}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      className="input h-11 w-auto min-w-0 max-w-full py-0"
    >
      {options.map((option, index) => (
        <option key={option.value} value={index === 0 ? '' : option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
