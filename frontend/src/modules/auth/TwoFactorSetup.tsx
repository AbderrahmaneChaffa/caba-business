import { useState } from 'react';
import toast from 'react-hot-toast';
import { encode } from 'uqr';
import { z } from 'zod';
import { authApi, toApiFailure, type TwoFactorSecret } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { LINK_CLASS } from './AuthHeading';

/** Activation en deux temps : le mot de passe donne la clé, un premier code la confirme. */
export function TwoFactorSetup() {
  const [secret, setSecret] = useState<TwoFactorSecret | null>(null);
  return secret ? <ConfirmStep secret={secret} /> : <PasswordStep onReady={setSecret} />;
}

function PasswordStep({ onReady }: { onReady: (secret: TwoFactorSecret) => void }) {
  const { t } = useI18n();
  const { register, submit, setError, formError, formState } = useApiForm(
    z.object({ password: z.string().min(1, t('validation.required')) }),
    { password: '' }
  );
  const onSubmit = submit(async ({ password }) => {
    try {
      onReady(await authApi.prepareTwoFactor(password));
    } catch (error) {
      if (toApiFailure(error).code !== 'INVALID_PASSWORD') throw error;
      setError('password', { message: t('profile.passwordWrong') }, { shouldFocus: true });
    }
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <Field
        label={t('profile.currentPassword')}
        type="password"
        dir="ltr"
        autoComplete="current-password"
        error={formState.errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" loading={formState.isSubmitting}>
        {t('twoFactor.start')}
      </Button>
    </form>
  );
}

function ConfirmStep({ secret }: { secret: TwoFactorSecret }) {
  const { t } = useI18n();
  const { setUser } = useAuth();
  const { register, submit, setError, formError, formState } = useApiForm(
    z.object({ code: z.string().trim().min(1, t('validation.required')) }),
    { code: '' }
  );
  const onSubmit = submit(async ({ code }) => {
    try {
      setUser(await authApi.confirmTwoFactor(code));
      toast.success(t('twoFactor.enabled'));
    } catch (error) {
      if (toApiFailure(error).code !== 'INVALID_CODE') throw error;
      setError('code', { message: t('error.invalidCode') }, { shouldFocus: true });
    }
  });
  const copy = async () => {
    await navigator.clipboard.writeText(secret.recovery_codes.join('\n'));
    toast.success(t('twoFactor.copied'));
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <p className="text-sm">{t('twoFactor.scan')}</p>
        <QrCode text={secret.qr_code} label={t('twoFactor.qr')} />
        <a href={secret.qr_code} className={`${LINK_CLASS} block w-fit py-1 text-sm lg:hidden`}>
          {t('twoFactor.openApp')}
        </a>
        <div className="text-sm">
          <p className="text-neutral-600 dark:text-neutral-400">{t('twoFactor.key')}</p>
          <code dir="ltr" className="mt-1 block select-all break-all text-start font-mono">
            {secret.secret.match(/.{1,4}/g)?.join(' ')}
          </code>
        </div>
      </div>

      <section aria-labelledby="recovery-codes" className="space-y-3">
        <h3 id="recovery-codes" className="font-semibold">
          {t('twoFactor.recovery')}
        </h3>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('twoFactor.recoveryText')}
        </p>
        <ul
          dir="ltr"
          className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-neutral-100 px-4 py-3 font-mono text-sm dark:bg-neutral-800"
        >
          {secret.recovery_codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <Button variant="outline" onClick={() => void copy()}>
          {t('twoFactor.copy')}
        </Button>
      </section>

      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('login.code')}
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          error={formState.errors.code?.message}
          {...register('code')}
        />
        <Button type="submit" loading={formState.isSubmitting}>
          {t('twoFactor.confirm')}
        </Button>
      </form>
    </div>
  );
}

/** Dessiné ici : la clé n'est envoyée à aucun service d'images. Toujours noir sur blanc pour l'appareil photo. */
function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: 4 });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="h-52 w-52 rounded-lg border border-neutral-200 bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
