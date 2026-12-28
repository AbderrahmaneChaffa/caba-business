import { useId, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { useI18n } from '../i18n/I18nProvider';
import { Combobox } from './ui/Combobox';
import { DateInput } from './ui/DateInput';
import type { Option, OptionSource } from './ui/options';
import { Select } from './ui/Select';

/** Un filtre prend la place de son texte ; actif, il se voit. */
const look = (active: boolean) =>
  clsx(
    'w-auto min-w-0 max-w-full',
    active && 'border-teal-600 bg-teal-50 dark:border-teal-500 dark:bg-teal-950/50'
  );

interface FilterProps {
  label: string;
  /** Texte du choix qui ne filtre rien. Absent : le filtre a toujours une valeur. */
  all?: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}

const withAll = (all: string | undefined, options: Option[]) =>
  all === undefined ? options : [{ value: '', label: all }, ...options];

/** Filtre à choix courts : statut, type, période. */
export function FilterSelect({
  label,
  all,
  value = '',
  options,
  onChange,
  className,
  disabled,
}: FilterProps) {
  return (
    <Select
      aria-label={label}
      value={value}
      disabled={disabled}
      options={withAll(all, options)}
      onChange={(event) => onChange(event.target.value)}
      className={clsx(look(all !== undefined && value !== ''), className)}
    />
  );
}

/** Filtre sur une liste longue ou venue de l'API : fournisseur, voyage, client. */
export function FilterCombobox({
  label,
  all,
  value = '',
  options,
  onChange,
  className,
  disabled,
  source,
}: FilterProps & { source?: OptionSource }) {
  return (
    <Combobox
      label={label}
      aria-label={label}
      value={value}
      disabled={disabled}
      source={source}
      options={withAll(all, options)}
      onChange={(event) => onChange(event.target.value)}
      className={clsx(look(all !== undefined && value !== ''), className)}
    />
  );
}

interface DateFilterProps {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  min?: string | undefined;
  max?: string | undefined;
}

/** Borne d'une période, avec son libellé sur la même ligne. */
export function DateFilter({ label, value = '', onChange, min, max }: DateFilterProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor={id}>{label}</label>
      <DateInput
        id={id}
        label={label}
        value={value}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value)}
        className={clsx('w-40', value !== '' && look(true))}
      />
    </div>
  );
}

/** « Du … au … » : chaque date borne le calendrier de l'autre. */
export function DateRangeFilter({
  from,
  to,
  onChange,
  labels,
}: {
  from: string | undefined;
  to: string | undefined;
  onChange: (change: { from?: string; to?: string }) => void;
  labels?: { from: string; to: string };
}): ReactNode {
  const { t } = useI18n();
  return (
    <>
      <DateFilter
        label={labels?.from ?? t('common.from')}
        value={from}
        max={to}
        onChange={(value) => onChange({ from: value })}
      />
      <DateFilter
        label={labels?.to ?? t('common.to')}
        value={to}
        min={from}
        onChange={(value) => onChange({ to: value })}
      />
    </>
  );
}

/** Au-delà, une liste sans recherche oblige à la parcourir. */
const LONG_LIST = 8;

/** Filtre dont la longueur dépend de l'espace : trois dépôts chez l'un, quarante fournisseurs chez l'autre. */
export function Filter(props: FilterProps) {
  return props.options.length > LONG_LIST ? (
    <FilterCombobox {...props} />
  ) : (
    <FilterSelect {...props} />
  );
}
