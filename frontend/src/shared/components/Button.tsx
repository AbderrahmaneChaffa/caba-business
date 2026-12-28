import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-navy-900 text-white hover:bg-navy-800 focus-visible:ring-navy-500 dark:bg-teal-400 dark:text-navy-950 dark:hover:bg-teal-300 in-market:bg-market-700 in-market:hover:bg-market-800 in-market:focus-visible:ring-market-500 dark:in-market:bg-market-400 dark:in-market:hover:bg-market-300',
  accent: 'bg-teal-400 text-navy-950 hover:bg-teal-300 focus-visible:ring-teal-300',
  /** Action principale des pages publiques de Caba Market. */
  market:
    'bg-market-700 text-white hover:bg-market-800 focus-visible:ring-market-500 dark:bg-market-400 dark:text-navy-950 dark:hover:bg-market-300',
  secondary:
    'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 focus-visible:ring-neutral-500 dark:bg-neutral-800 dark:text-neutral-50 dark:hover:bg-neutral-700',
  outline:
    'border border-neutral-300 bg-transparent hover:bg-neutral-100 focus-visible:ring-neutral-500 dark:border-neutral-600 dark:hover:bg-neutral-800',
  ghost:
    'bg-transparent hover:bg-neutral-100 focus-visible:ring-neutral-500 dark:hover:bg-neutral-800',
  destructive: 'bg-loss-600 text-white hover:bg-loss-700 focus-visible:ring-loss-500',
  success: 'bg-profit-700 text-white hover:bg-profit-800 focus-visible:ring-profit-500',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'min-h-11 px-4 py-2.5 text-sm',
  lg: 'min-h-12 px-6 py-3 text-base',
  icon: 'h-10 w-10 p-0',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  loading?: boolean;
  fullWidth?: boolean;
  /** Applique le style du bouton à l'enfant unique (un lien, par exemple). */
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    asChild = false,
    type = 'button',
    disabled,
    className,
    ...props
  },
  ref
) {
  const classes = twMerge(
    clsx(
      'inline-flex gap-2 justify-center items-center font-medium rounded-lg transition-colors duration-200 select-none',
      'focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 focus-visible:outline-none disabled:pointer-events-none',
      VARIANTS[variant],
      SIZES[size],
      fullWidth && 'w-full',
      className
    )
  );

  if (asChild) {
    return (
      <Slot ref={ref} className={classes} {...props}>
        {children}
      </Slot>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={classes}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});
