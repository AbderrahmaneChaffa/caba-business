import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { marketApi, toApiFailure } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { requiredText } from '../../shared/utils/forms';
import { useMarketTitle } from './useMarket';

/** Retrouver une commande sans son lien : le numéro seul ne suffit pas, il faut aussi le téléphone. */
export function FindOrder({ number = '' }: { number?: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  useMarketTitle(t('track.title'));
  const { register, submit, formError, setFormError, formState } = useApiForm(
    z.object({ number: requiredText(t, 20), phone: requiredText(t, 30) }),
    { number, phone: '' }
  );
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    try {
      const found = await marketApi.findOrder(values.number, values.phone);
      navigate(`/market/orders/${found.number}#${found.key}`, { replace: true });
    } catch (error) {
      if (toApiFailure(error).status !== 404) throw error;
      setFormError(t('track.notFound'));
    }
  });

  return (
    <div className="mx-auto max-w-md py-4">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
        {t('track.title')}
      </h1>
      <p className="mt-3 text-neutral-700 dark:text-neutral-300">{t('track.hint')}</p>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="mt-6 space-y-4">
        <Field
          label={t('track.number')}
          placeholder="CM-XXXX-XXXX"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          error={errors.number?.message}
          {...register('number')}
        />
        <Field
          label={t('checkout.phone')}
          type="tel"
          dir="ltr"
          autoComplete="tel"
          error={errors.phone?.message}
          {...register('phone')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" variant="market" size="lg" fullWidth loading={isSubmitting}>
          {t('track.submit')}
        </Button>
      </form>
    </div>
  );
}
