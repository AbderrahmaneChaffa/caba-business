import { useState } from 'react';
import { clsx } from 'clsx';
import { ArrowDown, ArrowUp, Pencil, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { adminMarketApi } from '../../../services/api';
import { Alert } from '../../../shared/components/Alert';
import { Button } from '../../../shared/components/Button';
import { CheckboxField } from '../../../shared/components/CheckboxField';
import { DeleteButton } from '../../../shared/components/DeleteButton';
import { Field } from '../../../shared/components/Field';
import { Modal } from '../../../shared/components/Modal';
import { QueryView } from '../../../shared/components/QueryView';
import { useApiForm } from '../../../shared/hooks/useApiForm';
import { useErrorMessage } from '../../../shared/hooks/useErrorMessage';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminCategory } from '../../../shared/types';
import { requiredText } from '../../../shared/utils/forms';
import { CATEGORY_ICONS, categoryIcon } from '../../market/categoryIcons';
import { useMarketItem, useMarketWrite } from '../adminQueries';

const KEY = ['categories'];

/** Catégories de la vitrine. Une catégorie utilisée se masque, elle ne se supprime pas. */
export function Categories() {
  const { t } = useI18n();
  const query = useMarketItem(KEY, adminMarketApi.categories);
  const [edited, setEdited] = useState<AdminCategory | 'new' | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
          {t('adminMarket.categoriesText')}
        </p>
        <Button onClick={() => setEdited('new')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('adminMarket.newCategory')}
        </Button>
      </div>
      <QueryView query={query}>
        {(categories) => <CategoryList categories={categories} onEdit={setEdited} />}
      </QueryView>
      {edited && (
        <CategoryModal
          category={edited === 'new' ? undefined : edited}
          onClose={() => setEdited(null)}
        />
      )}
    </div>
  );
}

function CategoryList({
  categories,
  onEdit,
}: {
  categories: AdminCategory[];
  onEdit: (category: AdminCategory) => void;
}) {
  const { t } = useI18n();
  const names = useMarketNames();
  const errorMessage = useErrorMessage();
  const save = useMarketWrite();
  const [isMoving, setMoving] = useState(false);
  const attempt = async (write: Promise<AdminCategory[]>, done?: string) => {
    try {
      await save(KEY, write);
      if (done) toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error), { duration: 8000 });
    }
  };
  const move = async (from: number, to: number) => {
    const ids = categories.map(({ id }) => id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    setMoving(true);
    await attempt(adminMarketApi.orderCategories(ids));
    setMoving(false);
  };

  return (
    <ol className="card divide-y divide-neutral-200 dark:divide-neutral-800">
      {categories.map((category, index) => {
        const Icon = categoryIcon(category.icon);
        const name = names.category(category);
        return (
          <li key={category.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
            <Icon
              className={clsx('h-5 w-5 shrink-0', !category.is_active && 'opacity-40')}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 basis-40">
              <p className="break-words font-medium">
                {name}{' '}
                {!category.is_active && (
                  <span className="badge-secondary">{t('adminMarket.hidden')}</span>
                )}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('adminMarket.listingsCount', { count: category.listings_count })}
              </p>
            </div>
            <div className="flex items-center">
              <Button
                variant="ghost"
                size="icon"
                disabled={isMoving || index === 0}
                aria-label={t('adminMarket.moveUp', { name })}
                onClick={() => void move(index, index - 1)}
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={isMoving || index === categories.length - 1}
                aria-label={t('adminMarket.moveDown', { name })}
                onClick={() => void move(index, index + 1)}
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('common.editItem', { name })}
                onClick={() => onEdit(category)}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </Button>
              {/* Place gardée : les boutons restent alignés d'une ligne à l'autre */}
              <span className="w-10">
                {category.listings_count === 0 && (
                  <DeleteButton
                    compact
                    name={name}
                    consequence={t('adminMarket.deleteCategoryText')}
                    onDelete={() =>
                      attempt(
                        adminMarketApi.removeCategory(category.id),
                        t('adminMarket.categoryDeleted')
                      )
                    }
                  />
                )}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const LANGUAGES = [
  { locale: 'fr', label: 'adminMarket.nameFr', dir: 'ltr' },
  { locale: 'ar', label: 'adminMarket.nameAr', dir: 'rtl' },
  { locale: 'en', label: 'adminMarket.nameEn', dir: 'ltr' },
] as const;

function CategoryModal({
  category,
  onClose,
}: {
  category: AdminCategory | undefined;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const save = useMarketWrite();
  const name = requiredText(t, 60);
  const { register, submit, watch, formError, formState } = useApiForm(
    z.object({
      name: z.object({ fr: name, ar: name, en: name }),
      icon: z.string(),
      is_active: z.boolean(),
    }),
    {
      name: category?.name ?? { fr: '', ar: '', en: '' },
      icon: category?.icon ?? 'package',
      is_active: category?.is_active ?? true,
    }
  );
  const { errors, isSubmitting } = formState;
  const chosen = watch('icon');
  const onSubmit = submit(async (values) => {
    await save(KEY, adminMarketApi.saveCategory(category?.id, values));
    toast.success(t('adminMarket.categorySaved'));
    onClose();
  });

  return (
    <Modal
      title={t(category ? 'adminMarket.editCategory' : 'adminMarket.newCategory')}
      onClose={onClose}
    >
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        {LANGUAGES.map(({ locale, label, dir }) => (
          <Field
            key={locale}
            label={t(label)}
            dir={dir}
            error={errors.name?.[locale]?.message}
            {...register(`name.${locale}`)}
          />
        ))}
        <fieldset>
          <legend className="label">{t('adminMarket.icon')}</legend>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {CATEGORY_ICONS.map((icon, index) => {
              const Icon = categoryIcon(icon);
              return (
                <label
                  key={icon}
                  className={clsx(
                    'flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border focus-within:ring-2 focus-within:ring-teal-600',
                    icon === chosen
                      ? 'border-teal-700 bg-teal-50 dark:border-teal-400 dark:bg-teal-950'
                      : 'border-neutral-300 dark:border-neutral-600'
                  )}
                >
                  <input
                    type="radio"
                    value={icon}
                    aria-label={t('adminMarket.iconNumber', { number: index + 1 })}
                    className="sr-only"
                    {...register('icon')}
                  />
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </label>
              );
            })}
          </div>
        </fieldset>
        <div>
          <CheckboxField
            label={t('adminMarket.visible')}
            aria-describedby="visible-hint"
            {...register('is_active')}
          />
          <p id="visible-hint" className="form-field-hint">
            {t('adminMarket.visibleHint')}
          </p>
        </div>
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
