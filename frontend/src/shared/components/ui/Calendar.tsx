import { DayPicker, type DropdownProps } from 'react-day-picker';
import { arDZ } from 'react-day-picker/locale/ar-DZ';
import { enGB } from 'react-day-picker/locale/en-GB';
import { fr } from 'react-day-picker/locale/fr';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { fromDay, toDay } from '../../utils/dates';
import { Select } from './Select';

const LOCALES = { fr, en: enGB, ar: arDZ };
/** Années proposées de part et d'autre, quand rien ne borne la date. */
const YEARS_BACK = 10;
const YEARS_AHEAD = 5;

interface CalendarProps {
  value: string;
  onPick: (date: string) => void;
  min?: string | undefined;
  max?: string | undefined;
  today: string;
}

function CalendarDropdown({ options = [], value, onChange, ...props }: DropdownProps) {
  return (
    <Select
      aria-label={props['aria-label']}
      value={String(value)}
      disabled={props.disabled}
      options={options.map((option) => ({
        value: String(option.value),
        label: option.label,
        disabled: option.disabled,
      }))}
      // Le calendrier attend l'événement d'une liste native, dont il ne lit que la valeur
      onChange={({ target }) =>
        onChange?.({ target } as unknown as React.ChangeEvent<HTMLSelectElement>)
      }
      className="h-9 w-auto min-w-0 border-transparent bg-transparent px-2 font-medium capitalize hover:bg-neutral-100 dark:border-transparent dark:bg-transparent dark:hover:bg-neutral-800"
    />
  );
}

const NAV_BUTTON =
  'inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 aria-disabled:pointer-events-none aria-disabled:opacity-30 sm:h-9 sm:w-9 dark:text-neutral-300 dark:hover:bg-neutral-800';

/** Mois affiché en grille. Chargé à la première ouverture seulement : voir `DateInput`. */
export default function Calendar({ value, onPick, min, max, today }: CalendarProps) {
  const { locale, isRTL } = useI18n();
  const selected = toDay(value);
  const now = toDay(today) ?? new Date();
  const first = toDay(min);
  const last = toDay(max);
  const disabled = [...(first ? [{ before: first }] : []), ...(last ? [{ after: last }] : [])];

  return (
    <DayPicker
      mode="single"
      required
      autoFocus
      selected={selected}
      onSelect={(day) => onPick(fromDay(day))}
      defaultMonth={selected ?? (last && last < now ? last : first && first > now ? first : now)}
      today={now}
      startMonth={first ?? new Date(now.getFullYear() - YEARS_BACK, 0)}
      endMonth={last ?? new Date(now.getFullYear() + YEARS_AHEAD, 11)}
      disabled={disabled}
      dir={isRTL ? 'rtl' : 'ltr'}
      locale={LOCALES[locale]}
      // La semaine de travail algérienne commence le dimanche
      weekStartsOn={0}
      captionLayout="dropdown"
      showOutsideDays
      className="p-3"
      classNames={{
        months: 'relative',
        nav: 'pointer-events-none absolute inset-x-0 top-0 flex justify-between [&>button]:pointer-events-auto',
        button_previous: NAV_BUTTON,
        button_next: NAV_BUTTON,
        month_caption: 'flex h-11 items-center justify-center sm:h-9',
        dropdowns: 'flex items-center gap-0.5',
        month_grid: 'mx-auto mt-2 border-collapse',
        weekday: 'h-8 w-11 text-xs font-medium text-neutral-500 sm:w-9 dark:text-neutral-400',
        day: 'p-0 text-center',
        day_button:
          'inline-flex h-11 w-11 items-center justify-center rounded-lg text-sm hover:bg-neutral-100 disabled:pointer-events-none sm:h-9 sm:w-9 dark:hover:bg-neutral-800',
        today: 'font-bold text-teal-800 dark:text-teal-300',
        outside: 'text-neutral-400 dark:text-neutral-500',
        disabled: 'opacity-35',
        selected:
          '[&>button]:bg-navy-900 [&>button]:font-semibold [&>button]:text-white [&>button]:hover:bg-navy-800 dark:[&>button]:bg-teal-400 dark:[&>button]:text-navy-950 dark:[&>button]:hover:bg-teal-300',
      }}
      components={{
        Dropdown: CalendarDropdown,
        Chevron: ({ orientation }) => {
          const Icon =
            orientation === 'left'
              ? ChevronLeft
              : orientation === 'right'
                ? ChevronRight
                : ChevronDown;
          return <Icon className="h-4 w-4" aria-hidden="true" />;
        },
      }}
    />
  );
}
