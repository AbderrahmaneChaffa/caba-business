/** Styles partagés par les listes, les listes avec recherche et les dates : elles se ressemblent toutes. */
export const TRIGGER =
  'input group flex h-11 items-center gap-2 py-0 text-start data-[state=open]:border-teal-500 data-[state=open]:ring-2 data-[state=open]:ring-teal-500/20';

export const TRIGGER_ERROR = 'input-error data-[state=open]:border-loss-500';

export const PANEL =
  'z-50 overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-50';

export const ITEM =
  'relative flex min-h-11 cursor-pointer select-none items-center gap-2.5 rounded-lg py-1.5 pe-9 ps-2.5 text-sm outline-none sm:min-h-9 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50';

export const GROUP_TITLE =
  'px-2.5 pb-1 pt-2.5 text-xs font-medium text-neutral-500 dark:text-neutral-400';
