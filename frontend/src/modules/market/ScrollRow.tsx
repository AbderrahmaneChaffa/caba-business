import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useI18n } from '../../shared/i18n/I18nProvider';

/** Rangée qui défile. Au doigt, elle se pousse ; à la souris, un bouton montre qu'il y a une suite. */
export function ScrollRow({ children }: { children: ReactNode }) {
  const { t, isRTL } = useI18n();
  const row = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const check = () =>
      setHasMore(element.scrollWidth - element.clientWidth - Math.abs(element.scrollLeft) > 8);
    check();
    element.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      element.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [children]);

  return (
    <div className="relative flex min-w-0">
      <div
        ref={row}
        className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {hasMore && (
        <button
          type="button"
          // Les liens se parcourent déjà au clavier : ce bouton ne sert qu'à la souris
          tabIndex={-1}
          aria-hidden="true"
          title={t('common.next')}
          onClick={() =>
            row.current?.scrollBy({
              left: (isRTL ? -1 : 1) * row.current.clientWidth * 0.7,
              behavior: 'smooth',
            })
          }
          className="absolute inset-y-0 end-0 hidden items-center bg-gradient-to-l from-white from-60% pe-2 ps-8 dark:from-neutral-950 rtl:bg-gradient-to-r [@media(hover:hover)]:flex"
        >
          <ChevronRight className="h-5 w-5 rtl:rotate-180" />
        </button>
      )}
    </div>
  );
}
