import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

const TONES = {
  error: {
    icon: CircleAlert,
    classes:
      'border-loss-200 bg-loss-50 text-loss-800 dark:border-loss-900 dark:bg-loss-900/30 dark:text-loss-100',
  },
  warning: {
    icon: TriangleAlert,
    classes:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-900/30 dark:text-amber-100',
  },
  success: {
    icon: CircleCheck,
    classes:
      'border-profit-200 bg-profit-50 text-profit-800 dark:border-profit-900 dark:bg-profit-900/30 dark:text-profit-100',
  },
  info: {
    icon: Info,
    classes:
      'border-navy-200 bg-navy-50 text-navy-800 dark:border-navy-800 dark:bg-navy-900/50 dark:text-navy-100',
  },
};

interface AlertProps {
  tone: keyof typeof TONES;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Alert({ tone, children, action, className }: AlertProps) {
  const { icon: Icon, classes } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={clsx(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-4 py-3 text-sm',
        classes,
        className
      )}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-48">{children}</div>
      {action}
    </div>
  );
}
