import toast from 'react-hot-toast';
import { z } from 'zod';
import { profitabilityApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DecimalField } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePriceActions } from '../../shared/hooks/useProfitability';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PRICE_ROUNDINGS, type PriceSettings } from '../../shared/types';
import { trimDecimal } from '../../shared/utils/decimal';
import { marginIn } from './priceRules';

/** Marge et arrondi proposés pour chaque nouveau prix. */
export function PriceSettingsForm({
  settings,
  onClose,
}: {
  settings: PriceSettings;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const run = usePriceActions();
  const { register, submit, formError, formState } = useApiForm(
    z.object({
      target_margin: z.string().refine((value) => marginIn(value) !== null, t('price.marginRule')),
      rounding: z.enum(PRICE_ROUNDINGS),
    }),
    { target_margin: trimDecimal(settings.target_margin), rounding: settings.rounding }
  );
  const onSubmit = submit(async ({ target_margin, rounding }) => {
    await run((workspaceId) =>
      profitabilityApi.saveSettings(workspaceId, {
        target_margin: marginIn(target_margin),
        rounding,
      })
    );
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <Modal title={t('price.settingsTitle')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('price.settingsHint')}</p>
        {formError && <Alert tone="error">{formError}</Alert>}
        <DecimalField
          label={t('price.margin')}
          error={formState.errors.target_margin?.message}
          {...register('target_margin')}
        />
        <SelectField label={t('price.rounding')} {...register('rounding')}>
          {PRICE_ROUNDINGS.map((rounding) => (
            <option key={rounding} value={rounding}>
              {t(`price.rounding.${rounding}`)}
            </option>
          ))}
        </SelectField>
        <Button type="submit" fullWidth loading={formState.isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}
