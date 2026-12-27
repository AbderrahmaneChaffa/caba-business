import * as Tabs from '@radix-ui/react-tabs';
import { PageHeader } from '../../shared/components/PageHeader';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ActivityLog } from './ActivityLog';
import { Members } from './Members';
import { Roles } from './Roles';

/** Membres, rôles et journal de l'espace. */
export function Team() {
  const { t, isRTL } = useI18n();
  const can = usePermissions();
  const { get, set } = useListParams();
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
  ].filter(({ visible }) => visible);
  const tab = (sections.find(({ id }) => id === get('tab')) ?? sections[0])?.id ?? '';

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.team')} subtitle={t('team.subtitle')} />
      <Tabs.Root
        value={tab}
        onValueChange={(value) => set({ tab: value, member: undefined })}
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        {sections.length > 1 && (
          <Tabs.List
            aria-label={t('module.team')}
            className="mb-6 flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-700"
          >
            {sections.map(({ id, label }) => (
              <Tabs.Trigger
                key={id}
                value={id}
                className="min-h-11 whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-medium text-neutral-600 hover:text-neutral-900 data-[state=active]:border-teal-600 data-[state=active]:text-neutral-900 dark:text-neutral-400 dark:hover:text-white dark:data-[state=active]:border-teal-400 dark:data-[state=active]:text-white"
              >
                {label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        )}
        {sections.map(({ id, content }) => (
          <Tabs.Content key={id} value={id} className="focus-visible:outline-none">
            {content}
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </div>
  );
}
