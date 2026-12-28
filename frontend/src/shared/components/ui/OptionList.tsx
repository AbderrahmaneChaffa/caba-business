import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { clsx } from 'clsx';
import { Check, Loader2, Search } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { Button } from '../Button';
import { OptionLabel } from './OptionLabel';
import {
  fromItemValue,
  groupOptions,
  searchOptions,
  toItemValue,
  type Option,
  type OptionSource,
} from './options';
import { GROUP_TITLE, ITEM } from './styles';

/** En dessous, tout se voit d'un coup d'œil : la recherche ne ferait qu'encombrer. */
const SEARCH_FROM = 8;
/** Au-delà, la liste demande de préciser la recherche plutôt que d'afficher des milliers de lignes. */
const SHOWN = 200;

interface OptionListProps {
  label: string;
  options: Option[];
  selected: string[];
  onPick: (value: string) => void;
  multiple?: boolean;
  /** Lettre tapée sur le champ fermé, qui commence la recherche. */
  startWith?: string;
  source?: OptionSource | undefined;
  /** Ce qu'il faut savoir quand la liste est vide : où ajouter le premier fournisseur, par exemple. */
  emptyText?: string | undefined;
}

/** Contenu d'une liste avec recherche : clavier, chargement, échec et liste vide compris. */
export const OptionList = forwardRef<{ focus: () => void }, OptionListProps>(function OptionList(
  { label, options, selected, onPick, multiple = false, startWith = '', source, emptyText },
  ref
) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState(startWith);
  const [active, setActive] = useState(() => toItemValue(selected[0] ?? options[0]?.value ?? ''));
  const searchable = options.length > SEARCH_FROM || startWith !== '';

  useImperativeHandle(ref, () => ({ focus: () => (input.current ?? root.current)?.focus() }), []);

  const found = useMemo(() => searchOptions(options, search), [options, search]);
  const shown = useMemo(() => {
    const first = found.slice(0, SHOWN);
    const current = found.length > SHOWN && found.find(({ value }) => value === selected[0]);
    return current && !first.includes(current) ? [current, ...first] : first;
  }, [found, selected]);

  // Après une recherche, Entrée choisit la première possibilité
  const first = shown[0]?.value;
  useEffect(() => {
    if (search && first !== undefined) setActive(toItemValue(first));
  }, [search, first]);

  const waiting = source?.isPending && options.every(({ value }) => value === '');

  return (
    <Command
      ref={root}
      label={label}
      shouldFilter={false}
      value={active}
      onValueChange={setActive}
      className="flex min-h-0 flex-1 flex-col outline-none"
    >
      {searchable && (
        <div className="flex items-center gap-2 border-b border-neutral-200 px-3 dark:border-neutral-700">
          <Search className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />
          <Command.Input
            ref={input}
            value={search}
            onValueChange={setSearch}
            placeholder={t('select.search')}
            maxLength={100}
            className="h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-neutral-500 focus-visible:ring-0 focus-visible:ring-offset-0 dark:placeholder:text-neutral-400 sm:text-sm"
          />
        </div>
      )}
      <Command.List
        label={label}
        aria-multiselectable={multiple || undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 sm:max-h-72"
      >
        {waiting ? (
          <p
            role="status"
            className="flex items-center gap-2 px-2.5 py-3 text-sm text-neutral-600 dark:text-neutral-400"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('common.loading')}
          </p>
        ) : source?.isError ? (
          <div role="alert" className="space-y-2 px-2.5 py-3 text-sm">
            <p className="text-loss-600 dark:text-loss-400">{t('select.failed')}</p>
            <Button variant="outline" size="sm" onClick={() => void source.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : (
          shown.length === 0 && (
            <p role="status" className="px-2.5 py-3 text-sm text-neutral-600 dark:text-neutral-400">
              {search ? t('common.noResult') : (emptyText ?? t('select.empty'))}
            </p>
          )
        )}
        {groupOptions(shown).map(({ title, items }) => (
          <Command.Group
            key={title}
            heading={title ? <span className={GROUP_TITLE}>{title}</span> : undefined}
          >
            {items.map((option) => {
              const isSelected = selected.includes(option.value);
              return (
                <Command.Item
                  key={option.value}
                  value={toItemValue(option.value)}
                  disabled={option.disabled ?? false}
                  onSelect={(value) => onPick(fromItemValue(value))}
                  data-option={option.value}
                  aria-checked={isSelected}
                  className={clsx(
                    ITEM,
                    'data-[selected=true]:bg-neutral-100 dark:data-[selected=true]:bg-neutral-800'
                  )}
                >
                  {multiple && (
                    <span
                      aria-hidden="true"
                      className={clsx(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                        isSelected
                          ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-neutral-950'
                          : 'border-neutral-400 dark:border-neutral-500'
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                  )}
                  <OptionLabel option={option} />
                  {!multiple && isSelected && (
                    <Check
                      className="absolute end-2.5 h-4 w-4 text-teal-700 dark:text-teal-400"
                      aria-hidden="true"
                    />
                  )}
                </Command.Item>
              );
            })}
          </Command.Group>
        ))}
        {found.length > SHOWN && (
          <p className="px-2.5 py-2 text-xs text-neutral-600 dark:text-neutral-400">
            {t('select.more', { count: found.length - SHOWN })}
          </p>
        )}
      </Command.List>
    </Command>
  );
});
