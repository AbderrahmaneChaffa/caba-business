import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { clsx } from 'clsx';
import { useProductOptions } from '../hooks/useCatalog';
import { useReferenceNames } from '../hooks/useReferenceNames';
import { useI18n } from '../i18n/I18nProvider';
import type { Product } from '../types';
import { FieldShell } from './FieldShell';

interface ProductPickerProps {
  label: string;
  value: Product | undefined;
  onChange: (product: Product) => void;
  error?: string | undefined;
}

/** Choix d'un produit parmi des milliers : on tape son nom, son code ou son code-barres. */
export function ProductPicker({ label, value, onChange, error }: ProductPickerProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const listId = useId();
  /** Texte tapé, tant que rien n'est choisi. Null : le champ montre le produit choisi. */
  const [text, setText] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const open = text !== null;
  const query = useProductOptions(search, open);
  const products = query.data ?? [];

  useEffect(() => {
    if (text === null || text.trim() === search) return;
    const timer = setTimeout(() => {
      setSearch(text.trim());
      setActive(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [text, search]);

  useEffect(() => {
    // jsdom n'implémente pas le défilement
    list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const choose = (product: Product) => {
    onChange(product);
    setText(null);
    setSearch('');
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return setText('');
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => Math.min(Math.max(index + step, 0), products.length - 1));
    } else if (event.key === 'Enter' && open) {
      // Sans quoi la touche enverrait le formulaire
      event.preventDefault();
      // Une liste qui ne correspond pas encore au texte tapé ne se valide pas
      const product = products[active];
      if (product && text.trim() === search && !query.isPlaceholderData) choose(product);
    } else if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setText(null);
    }
  };

  return (
    <FieldShell label={label} error={error}>
      {(control) => (
        <div className="relative">
          <input
            {...control}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && products[active] ? `${listId}-${active}` : undefined}
            autoComplete="off"
            maxLength={100}
            placeholder={t('product.pick')}
            value={text ?? (value ? `${names.product(value)} (${value.code})` : '')}
            onFocus={(event) => event.target.select()}
            onClick={() => !open && setText('')}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => setText(null)}
            onKeyDown={onKeyDown}
            className={clsx('input min-h-11', error && 'input-error')}
          />
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-label={label}
            hidden={!open}
            className="card absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto p-1 shadow-modal"
          >
            {products.map((product, index) => (
              <li
                key={product.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // Avant la perte du focus, qui referme la liste
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(product);
                }}
                onMouseEnter={() => setActive(index)}
                className={clsx(
                  'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-1.5',
                  index === active && 'bg-neutral-100 dark:bg-neutral-800'
                )}
              >
                <span className="min-w-0 break-words">{names.product(product)}</span>
                <bdi className="shrink-0 text-sm text-neutral-600 dark:text-neutral-400">
                  {product.code}
                </bdi>
              </li>
            ))}
            {open && products.length === 0 && (
              <li
                role="presentation"
                className="px-3 py-2.5 text-sm text-neutral-600 dark:text-neutral-400"
              >
                {t(query.isFetching ? 'common.loading' : 'common.noResult')}
              </li>
            )}
          </ul>
        </div>
      )}
    </FieldShell>
  );
}
