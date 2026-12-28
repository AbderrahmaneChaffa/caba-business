import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { clsx } from 'clsx';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { SizedPicture } from '../../shared/types';

/** Photos d'une annonce : une grande, les autres en vignettes. */
export function Gallery({ images, title }: { images: SizedPicture[]; title: string }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const image = images[index] ?? images[0];
  const go = (step: number) => setIndex((index + step + images.length) % images.length);

  if (!image) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-2xl bg-neutral-100 dark:bg-neutral-800">
        <ImageIcon className="h-12 w-12 text-neutral-400" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-neutral-100 dark:bg-neutral-800">
        <img
          key={image.url}
          src={image.url}
          width={image.width}
          height={image.height}
          alt={images.length > 1 ? `${title} (${t('photo.name', { number: index + 1 })})` : title}
          className="h-full w-full object-contain"
        />
        {images.length > 1 && (
          <>
            <Arrow
              label={t('market.previousPhoto')}
              onClick={() => go(-1)}
              className="start-3"
              icon={<ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />}
            />
            <Arrow
              label={t('market.nextPhoto')}
              onClick={() => go(1)}
              className="end-3"
              icon={<ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />}
            />
          </>
        )}
      </div>
      {images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto p-1">
          {images.map((item, position) => (
            <li key={item.url} className="shrink-0">
              <button
                type="button"
                aria-label={t('photo.name', { number: position + 1 })}
                aria-pressed={position === index}
                onClick={() => setIndex(position)}
                className={clsx(
                  'block h-16 w-16 overflow-hidden rounded-lg border-2 sm:h-20 sm:w-20',
                  position === index
                    ? 'border-market-600'
                    : 'border-transparent opacity-70 hover:opacity-100'
                )}
              >
                <img src={item.thumbnail} alt="" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Arrow({
  label,
  icon,
  className,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  className: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-950 shadow-card hover:bg-white ${className}`}
    >
      {icon}
    </button>
  );
}
