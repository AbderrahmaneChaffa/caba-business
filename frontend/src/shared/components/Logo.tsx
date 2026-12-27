import { clsx } from 'clsx';

interface LogoProps {
  /** Fond sombre : le nom passe en blanc. */
  inverted?: boolean;
  className?: string;
}

export function Logo({ inverted = false, className }: LogoProps) {
  return (
    <span dir="ltr" className={clsx('inline-flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect
          width="32"
          height="32"
          rx="7"
          className={inverted ? 'fill-white/10' : 'fill-navy-950 dark:fill-white/10'}
        />
        <path
          d="M22.4 10.9A8 8 0 1 0 22.4 21.1"
          fill="none"
          stroke="#fff"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <circle cx="21.6" cy="16" r="2.6" className="fill-teal-400" />
      </svg>
      <span
        className={clsx(
          'whitespace-nowrap text-lg font-semibold tracking-tight',
          inverted ? 'text-white' : 'text-navy-950 dark:text-white'
        )}
      >
        Caba Business
      </span>
    </span>
  );
}
