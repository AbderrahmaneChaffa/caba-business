import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { MAX_QUANTITY } from './useCart';

const STEP =
  'flex h-11 w-11 shrink-0 items-center justify-center text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-40 disabled:hover:bg-transparent dark:text-neutral-200 dark:hover:bg-neutral-800';

/** Quantité entière, au clavier ou d'un doigt. Un champ vidé reprend sa dernière valeur en le quittant. */
export function QuantityInput({
  name,
  value,
  onChange,
}: {
  /** Article concerné, pour qui écoute la page. */
  name: string;
  value: number;
  onChange: (quantity: number) => void;
}) {
  const { t } = useI18n();
  const [typed, setTyped] = useState<string | null>(null);
  const keep = () => {
    const quantity = Number(typed);
    if (typed !== null && quantity >= 1) onChange(Math.min(quantity, MAX_QUANTITY));
    setTyped(null);
  };

  return (
    <div
      dir="ltr"
      className="inline-flex items-center overflow-hidden rounded-lg border border-neutral-300 dark:border-neutral-600"
    >
      <button
        type="button"
        className={STEP}
        aria-label={t('cart.less', { name })}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <input
        inputMode="numeric"
        autoComplete="off"
        aria-label={t('cart.quantityOf', { name })}
        value={typed ?? String(value)}
        onChange={(event) => setTyped(event.target.value.replace(/\D/g, '').slice(0, 3))}
        onFocus={(event) => event.target.select()}
        onBlur={keep}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        className="h-11 w-12 bg-transparent text-center tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-market-500"
      />
      <button
        type="button"
        className={STEP}
        aria-label={t('cart.more', { name })}
        disabled={value >= MAX_QUANTITY}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
