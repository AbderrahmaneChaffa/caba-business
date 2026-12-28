import { PageHeader } from '../../shared/components/PageHeader';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { NoticeChoices } from './NoticeChoices';
import { NoticeList } from './NoticeList';

/** Ce qui demande l'attention du membre dans l'espace ouvert, et ce dont il veut être prévenu. */
export function Notifications() {
  const { t } = useI18n();
  usePageTitle('module.notifications');

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t('module.notifications')} subtitle={t('notice.subtitle')} />
      <SectionTabs
        label={t('module.notifications')}
        sections={[
          { id: 'list', label: t('notice.list'), visible: true, content: <NoticeList /> },
          { id: 'choices', label: t('notice.choices'), visible: true, content: <NoticeChoices /> },
        ]}
      />
    </div>
  );
}
