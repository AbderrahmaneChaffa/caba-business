import { useState } from 'react';
import { CopyPlus, Pencil, Plus } from 'lucide-react';
import { teamApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { DeleteButton } from '../../shared/components/DeleteButton';
import { QueryView } from '../../shared/components/QueryView';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TeamRole } from '../../shared/types';
import { PERMISSION_GROUPS } from './permissions';
import { RoleForm } from './RoleForm';
import { useRoles, useTeamActions } from './useTeam';

/** `role` : à modifier. `from` : rôle dont on reprend les droits pour en créer un autre. */
interface Editing {
  role?: TeamRole;
  from?: TeamRole;
}

export function Roles() {
  const { t } = useI18n();
  const canManage = usePermissions()('manage_roles');
  const query = useRoles();
  const [editing, setEditing] = useState<Editing | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-neutral-600 dark:text-neutral-400">{t('role.hint')}</p>
        {canManage && (
          <Button onClick={() => setEditing({})}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('role.new')}
          </Button>
        )}
      </div>
      <QueryView query={query}>
        {(roles) => (
          <ul className="card divide-y divide-neutral-200 dark:divide-neutral-800">
            {roles.map((role) => (
              <RoleRow key={role.id} role={role} canManage={canManage} onEdit={setEditing} />
            ))}
          </ul>
        )}
      </QueryView>
      {editing && <RoleForm {...editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RoleRow({
  role,
  canManage,
  onEdit,
}: {
  role: TeamRole;
  canManage: boolean;
  onEdit: (editing: Editing) => void;
}) {
  const { t } = useI18n();
  const names = useRoleNames();
  const { run } = useTeamActions();
  const name = names.name(role.name);
  const groups = PERMISSION_GROUPS.map(({ id, names: all }) => ({
    id,
    allowed: all.filter((permission) => role.permissions.includes(permission)),
  })).filter(({ allowed }) => allowed.length > 0);

  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="break-words font-medium">{name}</h2>
            {role.is_system && <span className="badge-secondary">{t('role.shared')}</span>}
            <span className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('role.people', { count: role.members_count })}
            </span>
          </div>
          <p className="mt-1 break-words text-sm text-neutral-600 dark:text-neutral-400">
            {names.hint(role)}
          </p>
        </div>
        {canManage && (
          <div className="ms-auto flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('role.copy', { name })}
              title={t('role.copy', { name })}
              onClick={() => onEdit({ from: role })}
            >
              <CopyPlus className="h-4 w-4" aria-hidden="true" />
            </Button>
            {!role.is_system && role.can_assign && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('common.editItem', { name })}
                  onClick={() => onEdit({ role })}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                <DeleteButton
                  compact
                  name={name}
                  consequence={t('role.deleteHint')}
                  onDelete={() => run((ws) => teamApi.removeRole(ws, role.id), t('common.deleted'))}
                />
              </>
            )}
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="inline-flex min-h-10 cursor-pointer items-center rounded font-medium text-teal-700 hover:underline dark:text-teal-400">
          {t('role.allows')}
        </summary>
        {groups.length === 0 ? (
          <p className="mt-2">{t('role.nothing')}</p>
        ) : (
          <dl className="mt-2 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {groups.map(({ id, allowed }) => (
              <div key={id}>
                <dt className="font-medium">{t(`permission.group.${id}`)}</dt>
                {allowed.map((permission) => (
                  <dd key={permission} className="mt-1 text-neutral-600 dark:text-neutral-400">
                    {t(`permission.${permission}`)}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        )}
      </details>
    </li>
  );
}
