import toast from 'react-hot-toast';
import { z } from 'zod';
import { teamApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CheckboxField } from '../../shared/components/CheckboxField';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { QueryView } from '../../shared/components/QueryView';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TeamPermission, TeamRole } from '../../shared/types';
import { optionalText, requiredText, textOrNull } from '../../shared/utils/forms';
import { PERMISSIONS, PERMISSION_GROUPS, toggle, type PermissionName } from './permissions';
import { usePermissionList, useTeamActions } from './useTeam';

interface RoleFormProps {
  /** Rôle à modifier ; absent pour en créer un. */
  role?: TeamRole;
  /** Rôle dont les droits servent de point de départ. */
  from?: TeamRole;
  onClose: () => void;
}

export function RoleForm(props: RoleFormProps) {
  const { t } = useI18n();
  const names = useRoleNames();
  const query = usePermissionList();
  const { role, from, onClose } = props;
  const title = role
    ? names.name(role.name)
    : from
      ? t('role.copy', { name: names.name(from.name) })
      : t('role.new');

  return (
    <Modal title={title} onClose={onClose}>
      <QueryView query={query}>
        {(permissions) => <RoleFields {...props} permissions={permissions} />}
      </QueryView>
    </Modal>
  );
}

function RoleFields({
  role,
  from,
  onClose,
  permissions,
}: RoleFormProps & { permissions: TeamPermission[] }) {
  const { t } = useI18n();
  const can = usePermissions();
  const { save } = useTeamActions();
  const { register, submit, watch, setValue, formError, formState } = useApiForm(
    z.object({
      name: requiredText(t, 100),
      description: optionalText(t, 255),
      permissions: z.array(z.custom<PermissionName>()),
    }),
    {
      name: role?.name ?? '',
      description: role?.description ?? '',
      permissions: PERMISSIONS.filter(
        (name) => can(name) && (role ?? from)?.permissions.includes(name)
      ),
    }
  );
  const { errors, isSubmitting } = formState;
  const selected = watch('permissions') as PermissionName[];

  const onSubmit = submit(async (values) => {
    // Un droit que cet écran ne montre pas encore reste tel qu'il est
    const hidden =
      role?.permissions.filter((name) => !(PERMISSIONS as readonly string[]).includes(name)) ?? [];
    const kept = [...values.permissions, ...hidden];
    await save((ws) =>
      teamApi.saveRole(ws, role?.id, {
        name: values.name,
        description: textOrNull(values.description),
        permissions: permissions.filter(({ name }) => kept.includes(name)).map(({ id }) => id),
      })
    );
    toast.success(t('common.saved'));
    onClose();
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
      <Field label={t('common.name')} error={errors.name?.message} {...register('name')} />
      <Field
        label={t('common.description')}
        error={errors.description?.message}
        {...register('description')}
      />
      <fieldset>
        <legend className="label">{t('role.permissions')}</legend>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('role.permissionsHint')}
        </p>
        {PERMISSION_GROUPS.map((group) => {
          const own = (group.names as readonly PermissionName[]).filter((name) => can(name));
          return (
            own.length > 0 && (
              <div key={group.id} role="group" aria-labelledby={`permissions-${group.id}`}>
                <h3 id={`permissions-${group.id}`} className="mt-4 text-sm font-semibold">
                  {t(`permission.group.${group.id}`)}
                </h3>
                {own.map((name) => (
                  <div key={name}>
                    <CheckboxField
                      label={t(`permission.${name}`)}
                      checked={selected.includes(name)}
                      onChange={() =>
                        setValue('permissions', toggle(selected, name), { shouldDirty: true })
                      }
                    />
                  </div>
                ))}
              </div>
            )
          );
        })}
      </fieldset>
      {formError && <Alert tone="error">{formError}</Alert>}
      <Button type="submit" fullWidth loading={isSubmitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}
