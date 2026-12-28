import { clsx } from 'clsx';
import { ImageIcon } from 'lucide-react';
import type { Picture } from '../types';

/** Vignette carrée, décorative : le nom est écrit à côté. */
export function Thumbnail({
  picture,
  className = 'h-14 w-14',
}: {
  picture: Picture | null;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-800',
        className
      )}
    >
      {picture ? (
        <img
          src={picture.thumbnail}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        <ImageIcon className="h-5 w-5 text-neutral-400" aria-hidden="true" />
      )}
    </span>
  );
}
