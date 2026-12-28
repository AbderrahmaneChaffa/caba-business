import { ImageIcon } from 'lucide-react';
import { clsx } from 'clsx';
import { storeApi } from '../../services/api';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { DetailSection } from '../../shared/components/Details';
import { PictureInput } from '../../shared/components/PictureInput';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Store } from '../../shared/types';
import { useStoreActions } from './useStore';

const SHAPES = { logo: 'h-24 w-24', banner: 'aspect-[4/1] w-full' } as const;

/** Logo et bannière, enregistrés dès qu'ils sont choisis. */
export function StoreImages({ store }: { store: Store }) {
  const { t } = useI18n();
  const { act } = useStoreActions();

  return (
    <DetailSection id="store-images" title={t('store.images')}>
      <div className="space-y-6">
        {(['logo', 'banner'] as const).map((image) => {
          const picture = store[image];
          const name = t(`store.${image}`);
          return (
            <div key={image} className="space-y-3">
              <h3 className="text-sm font-medium">{name}</h3>
              <div
                className={clsx(
                  SHAPES[image],
                  'flex items-center justify-center overflow-hidden rounded-xl border bg-neutral-50 dark:bg-neutral-900',
                  !picture && 'border-dashed'
                )}
              >
                {picture ? (
                  <img
                    src={image === 'logo' ? picture.thumbnail : picture.url}
                    alt={name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageIcon className="h-6 w-6 text-neutral-400" aria-hidden="true" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <PictureInput
                  label={t(picture ? 'store.replaceImage' : 'store.addImage', { name })}
                  onPicture={(file) => act((id) => storeApi.sendImage(id, image, file))}
                />
                {picture && (
                  <DeleteButton
                    compact
                    name={name}
                    onDelete={() => act((id) => storeApi.removeImage(id, image))}
                  />
                )}
                <span className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t(`store.${image}Hint`)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </DetailSection>
  );
}
