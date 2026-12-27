import toast from 'react-hot-toast';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { z } from 'zod';
import { teamApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { SelectField } from '../../shared/components/SelectField';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TeamMember } from '../../shared/types';
import { emailField } from '../auth/schemas';
import { useRoles, useTeamActions } from './useTeam';

export function InviteForm({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { save } = useTeamActions();
  const { register, submit, watch, formError, formState } = useApiForm(
    z.object({ email: emailField(t), role_id: z.string().min(1, t('validation.required')) }),
    { email: '', role_id: '' }
  );
  const { errors, isSubmitting } = formState;

  const onSubmit = submit(async (values) => {
    await save((ws) => teamApi.invite(ws, values));
    toast.success(t('team.invited', { email: values.email }));
    onClose();
  });

  return (
    <Modal title={t('team.invite')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('team.inviteHint')}</p>
        <Field
          label={t('auth.email')}
          type="email"
          dir="ltr"
          autoComplete="off"
          error={errors.email?.message}
          {...register('email')}
        />
        <RoleField
          selected={watch('role_id')}
          error={errors.role_id?.message}
          field={register('role_id')}
        />
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={isSubmitting}>
          {t('team.sendInvite')}
        </Button>
      </form>
    </Modal>
  );
}

export function MemberForm({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const { t } = useI18n();
  const { save } = useTeamActions();
  const { register, submit, watch, formError, formState } = useApiForm(
    z.object({ role_id: z.string().min(1, t('validation.required')), is_active: z.boolean() }),
    { role_id: member.role?.id ?? '', is_active: member.status === 'active' }
  );

  const onSubmit = submit(async ({ role_id, is_active }) => {
    await save((ws) =>
      teamApi.updateMember(ws, member.id, {
        ...(role_id !== member.role?.id && { role_id }),
        status: is_active ? 'active' : 'inactive',
      })
    );
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <Modal title={member.user.name} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        <RoleField
          current={member.role}
          selected={watch('role_id')}
          error={formState.errors.role_id?.message}
          field={register('role_id')}
        />
        <div>
          <CheckboxField label={t('team.accessOpen')} {...register('is_active')} />
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('team.accessHint')}</p>
        </div>
        {formError && <Alert tone="error">{formError}</Alert>}
        <Button type="submit" fullWidth loading={formState.isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Modal>
  );
}

/** Rôles que le membre connecté peut donner, avec ce que permet celui qui est choisi. */
function RoleField({
  current,
  selected,
  error,
  field,
}: {
  current?: TeamMember['role'];
  selected: string;
  error: string | undefined;
  field: UseFormRegisterReturn;
}) {
  const { t } = useI18n();
  const names = useRoleNames();
  const { data: roles } = useRoles();
  const options = roles?.filter(({ id, can_assign }) => can_assign || id === current?.id) ?? [];
  const role = options.find(({ id }) => id === selected);

  return (
    <SelectField
      // La valeur choisie ne s'affiche que si sa ligne existe déjà
      key={roles ? 'ready' : 'loading'}
      label={t('team.role')}
      hint={role && names.hint(role)}
      error={error}
      disabled={!roles}
      {...field}
    >
      <option value="">{t('common.choose')}</option>
      {options.map(({ id, name }) => (
        <option key={id} value={id}>
          {names.name(name)}
        </option>
      ))}
    </SelectField>
  );
}
