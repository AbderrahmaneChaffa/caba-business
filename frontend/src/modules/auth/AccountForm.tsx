import toast from 'react-hot-toast';
import { z } from 'zod';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { emailField, matchPasswords, nameField, newPasswordFields } from './schemas';

interface AccountFormProps {
  /** Compte ouvert depuis une invitation : son adresse est imposée, aucun autre espace n'est créé. */
  invitation?: { token: string; email: string };
  /** Compte pour acheter sur Caba Market : aucun espace de travail n'est créé. */
  isCustomer?: boolean;
  submitLabel: string;
  onDone?: () => void;
}

/** Création d'un compte. Ouvre aussi la session. */
export function AccountForm({
  invitation,
  isCustomer = false,
  submitLabel,
  onDone,
}: AccountFormProps) {
  const { t, locale } = useI18n();
  const { register: createAccount } = useAuth();

  const schema = z
    .object({
      name: nameField(t),
      workspace_name: z.string().trim().max(255, t('validation.max')),
      email: emailField(t),
      ...newPasswordFields(t),
    })
    .superRefine(matchPasswords(t));
  const { register, submit, formError, formState } = useApiForm(schema, {
    name: '',
    workspace_name: '',
    email: invitation?.email ?? '',
    password: '',
    password_confirmation: '',
  });
  const { errors } = formState;

  const onSubmit = submit(async ({ workspace_name, ...values }) => {
    const { user, emailQueued } = await createAccount({
      ...values,
      ...(workspace_name && { workspace_name }),
      ...(invitation && { invitation_token: invitation.token }),
      ...(isCustomer && { account: 'customer' as const }),
      locale,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    if (!emailQueued && !user.email_verified_at)
      toast.error(t('register.emailNotSent'), { duration: 8000 });
    onDone?.();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <Field
        label={t('auth.name')}
        autoComplete="name"
        error={errors.name?.message}
        {...register('name')}
      />
      {!invitation && !isCustomer && (
        <Field
          label={t('auth.workspaceName')}
          hint={t('auth.workspaceNameHint')}
          autoComplete="organization"
          error={errors.workspace_name?.message}
          {...register('workspace_name')}
        />
      )}
      <Field
        label={t('auth.email')}
        type="email"
        dir="ltr"
        autoComplete="email"
        readOnly={invitation !== undefined}
        hint={invitation && t('invite.emailHint')}
        error={errors.email?.message}
        {...register('email')}
      />
      <Field
        label={t('auth.password')}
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
      <Button
        type="submit"
        variant={isCustomer ? 'market' : 'primary'}
        size="lg"
        fullWidth
        loading={formState.isSubmitting}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
