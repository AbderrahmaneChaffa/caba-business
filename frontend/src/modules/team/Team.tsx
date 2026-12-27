import { PageHeader } from '../../shared/components/PageHeader';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ActivityLog } from './ActivityLog';
import { Members } from './Members';
import { Roles } from './Roles';

/** Membres, rôles et journal de l'espace. */
export function Team() {
  const { t } = useI18n();
  const can = usePermissions();
  usePageTitle('module.team');

  const sections = [
    {
      id: 'members',
      label: t('team.members'),
      visible: can('view_users'),
      content: <Members />,
    },
    { id: 'roles', label: t('team.roles'), visible: can('view_roles'), content: <Roles /> },
    {
      id: 'activity',
      label: t('team.activity'),
      visible: can('view_audit_logs'),
      content: <ActivityLog />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.team')} subtitle={t('team.subtitle')} />
      <SectionTabs label={t('module.team')} sections={sections} />
    </div>
  );
}
