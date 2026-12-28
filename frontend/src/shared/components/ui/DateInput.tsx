import { forwardRef, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { CalendarDays } from 'lucide-react';
import { useIsPhone } from '../../hooks/useMediaQuery';
import { useI18n } from '../../i18n/I18nProvider';
import { displayDate, parseFullDate, parseTypedDate } from '../../utils/dates';
import { todayIn } from '../../utils/forms';
import { Button } from '../Button';
import { Popup } from './Popup';
import { useControl, type ControlHandle, type ControlProps } from './useControl';

const Calendar = lazy(() => import('./Calendar'));

export interface DateInputProps extends ControlProps {
  /** Nom du champ, dit avec le bouton du calendrier et affiché en titre sur téléphone. */
  label: string;
  /** Bornes du calendrier, au format de l'API. La règle elle-même reste vérifiée par l'API. */
  min?: string | number | undefined;
  max?: string | number | undefined;
  id?: string | undefined;
  className?: string | undefined;
  invalid?: boolean | undefined;
  /** Prévenu quand le texte tapé n'est pas une date. */
  onProblem?: ((problem: boolean) => void) | undefined;
  'aria-label'?: string | undefined;
  'aria-describedby'?: string | undefined;
}

/**
 * Date tapée au clavier (28/12/2026, 28122026, 28/12) ou choisie dans un calendrier. Le formulaire reçoit toujours
 * AAAA-MM-JJ, comme avec un champ natif ; un texte qui n'est pas une date vaut « vide ».
 */
export const DateInput = forwardRef<ControlHandle, DateInputProps>(function DateInput(
  { label, min, max, id, className, invalid, onProblem, disabled, ...props },
  ref
) {
  const { t } = useI18n();
  const isPhone = useIsPhone();
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  /** Texte en cours de frappe. Null : le champ montre la date enregistrée. */
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const { value, change, blur } = useControl(ref, props, '', () => input.current?.focus());
  const today = todayIn(undefined);
  const shown = text ?? displayDate(value);

  const report = (next: boolean) => {
    setProblem(next);
    onProblem?.(next);
  };
  // Une date posée par le formulaire remplace un texte refusé
  useEffect(() => {
    if (!problem || value === '') return;
    setText(null);
    setProblem(false);
    onProblem?.(false);
  }, [problem, value, onProblem]);

  const set = (next: string) => {
    if (next !== value) change(next);
  };
  const type = (typed: string) => {
    const date = parseFullDate(typed);
    setText(date ? null : typed);
    report(false);
    if (date || typed.trim() === '') set(date ?? '');
  };
  /** Saisie terminée : une date abrégée est complétée, un texte incompréhensible est signalé. */
  const finish = () => {
    if (text === null) return;
    const date = parseTypedDate(text, today);
    const isWrong = !date && text.trim() !== '';
    if (!isWrong) setText(null);
    report(isWrong);
    set(date ?? '');
  };
  const pick = (date: string) => {
    setText(null);
    report(false);
    set(date);
    setOpen(false);
  };
  const bound = (limit: string | number | undefined) => (limit ? String(limit) : undefined);
  const latest = bound(max);
  const earliest = bound(min);

  return (
    <Popup
      open={open}
      onOpenChange={setOpen}
      title={label}
      returnFocus={() => button.current?.focus()}
      anchor={
        <div
          className={clsx(
            'input flex h-11 items-center py-0 pe-0 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20',
            (invalid || problem) && 'input-error',
            disabled && 'opacity-50',
            className
          )}
        >
          <input
            ref={input}
            id={id}
            type="text"
            // Sur téléphone, toucher le champ ouvre le calendrier plutôt que le clavier
            inputMode={isPhone ? 'none' : 'numeric'}
            onClick={() => isPhone && !disabled && setOpen(true)}
            dir="ltr"
            autoComplete="off"
            maxLength={10}
            placeholder={t('date.placeholder')}
            value={shown}
            disabled={disabled}
            onChange={(event) => type(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') finish();
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                finish();
                setOpen(true);
              }
            }}
            onBlur={() => {
              finish();
              blur();
            }}
            aria-label={props['aria-label']}
            aria-describedby={props['aria-describedby']}
            aria-invalid={invalid || problem || undefined}
            className="h-full w-full min-w-0 bg-transparent tabular-nums outline-none placeholder:text-neutral-400 focus-visible:ring-0 focus-visible:ring-offset-0 dark:placeholder:text-neutral-500 rtl:text-end"
          />
          <button
            ref={button}
            type="button"
            disabled={disabled}
            onClick={() => setOpen(true)}
            aria-label={t('date.open', { name: label })}
            className="inline-flex h-full w-10 shrink-0 items-center justify-center rounded-e-lg text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
          >
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      }
    >
      {/* Même place pendant le premier chargement : le panneau ne saute pas */}
      <div className="min-h-80 min-w-[17rem]">
        <Suspense fallback={null}>
          <Calendar value={value} onPick={pick} min={earliest} max={latest} today={today} />
        </Suspense>
      </div>
      <div className="flex justify-between gap-2 border-t border-neutral-200 p-1.5 dark:border-neutral-700">
        <Button variant="ghost" size="sm" disabled={value === ''} onClick={() => pick('')}>
          {t('date.clear')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={(!!latest && today > latest) || (!!earliest && today < earliest)}
          onClick={() => pick(today)}
        >
          {t('date.today')}
        </Button>
      </div>
    </Popup>
  );
});
