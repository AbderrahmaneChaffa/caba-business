import { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { photosApi, toApiFailure } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { PictureInput } from '../../shared/components/PictureInput';
import { QueryView } from '../../shared/components/QueryView';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ProductPhoto } from '../../shared/types';
import { usePhotoActions, usePhotos } from './useStore';

const MAXIMUM = 8;

/** Photos d'un produit : ajout, ordre, suppression. La première est celle des listes. */
export function ProductPhotos({ productId, canEdit }: { productId: string; canEdit: boolean }) {
  const { t } = useI18n();
  const query = usePhotos(productId);
  const act = usePhotoActions(productId);
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState(false);

  const change = async (action: (workspaceId: string) => Promise<ProductPhoto[]>) => {
    setBusy(true);
    let done = true;
    try {
      await act(action);
    } catch (error) {
      toast.error(toApiFailure(error).fields.file ?? errorMessage(error), { duration: 8000 });
      done = false;
    }
    setBusy(false);
    return done;
  };
  const move = (photos: ProductPhoto[], from: number, to: number) => {
    const order = photos.map(({ id }) => id);
    order.splice(to, 0, ...order.splice(from, 1));
    return change((id) => photosApi.reorder(id, productId, order));
  };

  return (
    <QueryView query={query}>
      {(photos) => (
        <div className="space-y-4">
          {photos.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('photo.empty')}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {photos.map((photo, index) => {
                const name = t('photo.name', { number: index + 1 });
                return (
                  <li key={photo.id} className="overflow-hidden rounded-xl border">
                    <div className="relative aspect-square bg-neutral-100 dark:bg-neutral-800">
                      <img
                        src={photo.thumbnail}
                        alt={name}
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                      {index === 0 && (
                        <span className="badge-success absolute start-2 top-2">
                          {t('photo.main')}
                        </span>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex items-center justify-between px-1 py-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busy || index === 0}
                          aria-label={t('photo.before', { name })}
                          onClick={() => void move(photos, index, index - 1)}
                        >
                          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                        </Button>
                        <DeleteButton
                          compact
                          name={name}
                          onDelete={() => change((id) => photosApi.remove(id, productId, photo.id))}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busy || index === photos.length - 1}
                          aria-label={t('photo.after', { name })}
                          onClick={() => void move(photos, index, index + 1)}
                        >
                          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-3">
              <PictureInput
                multiple
                label={t('photo.add')}
                disabled={photos.length >= MAXIMUM}
                onPicture={(picture) => change((id) => photosApi.add(id, productId, picture))}
              />
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('photo.hint', { count: MAXIMUM })}
              </span>
            </div>
          )}
        </div>
      )}
    </QueryView>
  );
}
