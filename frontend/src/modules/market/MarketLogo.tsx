import { clsx } from 'clsx';

/** Le « C » de Caba Business, porté par un sac de courses. */
export function MarketLogo({
  inverted = false,
  compact = false,
}: {
  inverted?: boolean;
  /** Sur un téléphone, le nom laisse la place au panier et au compte. */
  compact?: boolean;
}) {
  return (
    <span dir="ltr" className="inline-flex items-center gap-2">
      <svg viewBox="0 0 32 36" className="h-9 w-8 shrink-0" aria-hidden="true">
        <path
          d="M10.5 11V8.5a5.5 5.5 0 0 1 11 0V11"
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          className={inverted ? 'stroke-white' : 'stroke-navy-900 dark:stroke-white'}
        />
        <rect x="1" y="9" width="30" height="26" rx="6.5" className="fill-market-600" />
        <path
          d="M20.8 18a6.4 6.4 0 1 0 0 8.2"
          fill="none"
          stroke="#fff"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="21" cy="22.1" r="2.1" className="fill-navy-950" />
      </svg>
      <span
        className={clsx(
          'whitespace-nowrap text-lg font-bold tracking-tight',
          compact && 'sr-only min-[420px]:not-sr-only',
          inverted ? 'text-white' : 'text-navy-950 dark:text-white'
        )}
      >
        Caba{' '}
        <span className={inverted ? 'text-market-300' : 'text-market-700 dark:text-market-400'}>
          Market
        </span>
      </span>
    </span>
  );
}
