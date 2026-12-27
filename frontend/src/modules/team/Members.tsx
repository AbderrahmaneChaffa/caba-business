import { useState } from 'react';
import { Pencil, Send, UserMinus, UserPlus, X } from 'lucide-react';
import { teamApi } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { QueryView } from '../../shared/components/QueryView';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useRoleNames } from '../../shared/hooks/useRoleNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TeamInvitation, TeamMember } from '../../shared/types';
import { InviteForm, MemberForm } from './MemberForms';
import { useInvitations, useMembers, useTeamActions } from './useTeam';

export function Members() {
  const { t } = useI18n();
  const canManage = usePermissions()('manage_users');
  const query = useMembers();
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);

  return (
    <QueryView query={query}>
      {({ members, seats }) => {
        const full = seats.maximum !== null && seats.used >= seats.maximum;
        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {seats.maximum === null
                  ? t('team.seatsUnlimited', { count: seats.used })
                  : t('team.seats', { count: seats.used, total: seats.maximum })}
                {canManage && `. ${t('team.seatsHint')}`}
              </p>
              {canManage && (
                <Button onClick={() => setInviting(true)} disabled={full}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {t('team.invite')}
                </Button>
              )}
            </div>
            {canManage && full && <Alert tone="info">{t('team.full')}</Alert>}

            <ul
              aria-label={t('team.members')}
              className="card divide-y divide-neutral-200 dark:divide-neutral-800"
            >
              {members.map((member) => (
                <MemberRow key={member.id} member={member} onEdit={() => setEditing(member)} />
              ))}
            </ul>

            {canManage && <Invitations />}
            {inviting && <InviteForm onClose={() => setInviting(false)} />}
            {editing && <MemberForm member={editing} onClose={() => setEditing(null)} />}
          </div>
        );
      }}
    </QueryView>
  );
}

function MemberRow({ member, onEdit }: { member: TeamMember; onEdit: () => void }) {
  const { t, formatDate } = useI18n();
  const { user } = useAuth();
  const roles = useRoleNames();
  const { run } = useTeamActions();
  const { name, email } = member.user;

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1 basis-56">
        <p className="break-words font-medium">
          {name}
          {member.user.id === user?.id && (
            <span className="font-normal text-neutral-600 dark:text-neutral-400">
              {' '}
              ({t('team.you')})
            </span>
          )}
        </p>
        <p
          dir="ltr"
          className="break-all text-sm text-neutral-600 dark:text-neutral-400 rtl:text-end"
        >
          {email}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {member.role && <span className="badge-secondary">{roles.name(member.role.name)}</span>}
        {member.status !== 'active' && <span className="badge-warning">{t('team.suspended')}</span>}
        {member.joined_at && (
          <span className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('team.since', {
              date: formatDate(member.joined_at, { dateStyle: 'medium' }),
            })}
          </span>
        )}
      </div>
      {member.can_manage && (
        <div className="ms-auto flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('team.editAccess', { name })}
            onClick={onEdit}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
          <ConfirmButton
            trigger={
              <Button variant="ghost" size="icon" aria-label={t('team.removeMember', { name })}>
                <UserMinus className="h-4 w-4" aria-hidden="true" />
              </Button>
            }
            question={t('team.removeQuestion', { name })}
            consequence={t('team.removeConsequence')}
            confirmLabel={t('common.remove')}
            onConfirm={() =>
              run((ws) => teamApi.removeMember(ws, member.id), t('team.removed', { name }))
            }
          />
        </div>
      )}
    </li>
  );
}

function Invitations() {
  const { t } = useI18n();
  const query = useInvitations();
  return (
    <QueryView query={query}>
      {(invitations) =>
        invitations.length > 0 && (
          <section aria-labelledby="pending-invitations">
            <h2 id="pending-invitations" className="mb-3 font-semibold">
              {t('team.pending')}
            </h2>
            <ul className="card divide-y divide-neutral-200 dark:divide-neutral-800">
              {invitations.map((invitation) => (
                <InvitationRow key={invitation.id} invitation={invitation} />
              ))}
            </ul>
          </section>
        )
      }
    </QueryView>
  );
}

function InvitationRow({ invitation }: { invitation: TeamInvitation }) {
  const { t, formatDate } = useI18n();
  const roles = useRoleNames();
  const { run } = useTeamActions();
  const [sending, setSending] = useState(false);
  const { id, email } = invitation;

  const resend = async () => {
    setSending(true);
    await run((ws) => teamApi.resendInvitation(ws, id), t('team.invited', { email }));
    setSending(false);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1 basis-56">
        <p dir="ltr" className="break-all font-medium rtl:text-end">
          {email}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {invitation.is_expired
            ? t('team.expiredHint')
            : t('team.invitedBy', {
                name: invitation.invited_by.name,
                date: formatDate(invitation.expires_at, { dateStyle: 'medium' }),
              })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge-secondary">{roles.name(invitation.role.name)}</span>
        {invitation.is_expired && <span className="badge-warning">{t('team.expired')}</span>}
      </div>
      <div className="ms-auto flex items-center gap-1">
        <Button
          variant="outline"
          loading={sending}
          aria-label={t('team.resendTo', { email })}
          onClick={() => void resend()}
        >
          {!sending && <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />}
          {t('team.resend')}
        </Button>
        <ConfirmButton
          trigger={
            <Button variant="ghost" size="icon" aria-label={t('team.cancelInvite', { email })}>
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          }
          question={t('team.cancelQuestion', { email })}
          consequence={t('team.cancelConsequence')}
          confirmLabel={t('common.cancel')}
          cancelLabel={t('team.keep')}
          onConfirm={() => run((ws) => teamApi.cancelInvitation(ws, id), t('team.cancelled'))}
        />
      </div>
    </li>
  );
}
