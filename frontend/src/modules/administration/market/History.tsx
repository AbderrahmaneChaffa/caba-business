import { DetailSection } from '../../../shared/components/Details';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminCase, PlatformLog } from '../../../shared/types';
import { LogList } from '../LogList';
import { CaseList } from './CaseList';

/** Dossiers et décisions passées d'une boutique ou d'une annonce. Rien ne s'affiche tant qu'il n'y en a pas. */
export function History({ cases, logs }: { cases: AdminCase[]; logs: PlatformLog[] }) {
  const { t } = useI18n();
  return (
    <>
      {cases.length > 0 && (
        <DetailSection id="market-cases" title={t('adminMarket.tab.cases')}>
          <div className="-mx-5 sm:-mx-6">
            <CaseList cases={cases} label={t('adminMarket.tab.cases')} />
          </div>
        </DetailSection>
      )}
      {logs.length > 0 && (
        <DetailSection id="market-logs" title={t('admin.recentEvents')}>
          <div className="-mx-5 sm:-mx-6">
            <LogList logs={logs} label={t('admin.recentEvents')} />
          </div>
        </DetailSection>
      )}
    </>
  );
}
