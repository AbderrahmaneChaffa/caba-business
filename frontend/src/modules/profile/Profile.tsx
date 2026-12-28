import { Select } from '../../shared/components/ui/Select';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { authApi, toApiFailure } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useLogout } from '../../shared/hooks/useLogout';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { LOCALES, isLocale, type Locale } from '../../shared/i18n/catalog';
import { Message, useI18n } from '../../shared/i18n/I18nProvider';
import type { User } from '../../shared/types';
import { matchPasswords, nameField, newPasswordFields } from '../auth/schemas';
import { TwoFactorSection } from './TwoFactorSection';

export function Profile() {
  const { t } = useI18n();
  usePageTitle('profile.title');

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl rtl:tracking-normal">
        {t('profile.title')}
      </h1>
      <ProfileSections />
    </div>
  );
}

/** Informations, mot de passe, double authentification et déconnexion : les mêmes pour un acheteur. */
export function ProfileSections() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { leaving, leave } = useLogout();
  if (!user) return null;

  return (
    <div className="space-y-6">
      <ProfileForm user={user} />
      <PasswordForm />
      <TwoFactorSection />
      <Button variant="outline" onClick={() => void leave()} loading={leaving}>
        {t('user.logout')}
      </Button>
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { t, locale, setLocale } = useI18n();
  const { setUser } = useAuth();
  const schema = z.object({
    name: nameField(t),
    phone: z.string().trim().max(20, t('validation.max')),
    locale: z.custom<Locale>(isLocale),
  });
  const { register, submit, formError, formState } = useApiForm(schema, {
    name: user.name,
    phone: user.phone ?? '',
    locale: isLocale(user.locale) ? user.locale : locale,
  });

  const onSubmit = submit(async (values) => {
    setUser(await authApi.updateProfile({ ...values, phone: values.phone || null }));
    setLocale(values.locale);
    toast.success(<Message id="profile.saved" />);
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      aria-labelledby="profile-info"
      className="card space-y-5 p-5 sm:p-6"
    >
      <h2 id="profile-info" className="font-semibold">
        {t('profile.info')}
      </h2>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Field label={t('auth.email')} type="email" dir="ltr" value={user.email} disabled readOnly />
      <Field
        label={t('auth.name')}
        autoComplete="name"
        error={formState.errors.name?.message}
        {...register('name')}
      />
      <Field
        label={t('profile.phone')}
        type="tel"
        dir="ltr"
        autoComplete="tel"
        error={formState.errors.phone?.message}
        {...register('phone')}
      />
      <div>
        <label htmlFor="profile-locale" className="label">
          {t('profile.locale')}
        </label>
        <Select
          id="profile-locale"
          options={LOCALES.map(({ code, name }) => ({ value: code, label: name }))}
          {...register('locale')}
        />
      </div>
      <Button type="submit" loading={formState.isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}

function PasswordForm() {
  const { t } = useI18n();
  const schema = z
    .object({
      current_password: z.string().min(1, t('validation.required')),
      ...newPasswordFields(t),
    })
    .superRefine(matchPasswords(t));
  const { register, submit, setError, reset, formError, formState } = useApiForm(schema, {
    current_password: '',
    password: '',
    password_confirmation: '',
  });
  const { errors } = formState;

  const onSubmit = submit(async (values) => {
    try {
      await authApi.updatePassword(values);
    } catch (error) {
      if (toApiFailure(error).code !== 'INVALID_PASSWORD') throw error;
      setError('current_password', { message: t('profile.passwordWrong') }, { shouldFocus: true });
      return;
    }
    reset();
    toast.success(t('profile.passwordSaved'));
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      aria-labelledby="profile-password"
      className="card space-y-5 p-5 sm:p-6"
    >
      <h2 id="profile-password" className="font-semibold">
        {t('profile.password')}
      </h2>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Field
        label={t('profile.currentPassword')}
        type="password"
        dir="ltr"
        autoComplete="current-password"
        error={errors.current_password?.message}
        {...register('current_password')}
      />
      <Field
        label={t('profile.newPassword')}
        type="password"
        dir="ltr"
        hint={t('auth.passwordHint')}
        autoComplete="new-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Field
        label={t('auth.passwordConfirmation')}
        type="password"
        dir="ltr"
        autoComplete="new-password"
        error={errors.password_confirmation?.message}
        {...register('password_confirmation')}
      />
      <Button type="submit" loading={formState.isSubmitting}>
        {t('reset.submit')}
      </Button>
    </form>
  );
}
