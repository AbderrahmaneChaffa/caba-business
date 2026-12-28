import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useSubscription } from '../../shared/hooks/useSubscription';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { CurrentPlan } from './CurrentPlan';
import { OpenPayment } from './OpenPayment';
import { PaymentHistory } from './PaymentHistory';
import { Plans } from './Plans';
import { Usage } from './Usage';

/** Offre de l'espace : où elle en est, ce qu'elle consomme, comment la payer ou en changer. */
export function Subscriptions() {
  const { t } = useI18n();
  const query = useSubscription();
  const canManage = usePermissions()('manage_subscription');
  usePageTitle('module.subscriptions');

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.subscriptions')} subtitle={t('subscription.subtitle')} />
      <QueryView query={query}>
        {(state) => (
          <>
            <CurrentPlan state={state} canManage={canManage} />
            {state.payment && (
              <OpenPayment payment={state.payment} state={state} canManage={canManage} />
            )}
            <Usage usage={state.usage} />
            <Plans state={state} canManage={canManage} />
            <PaymentHistory />
          </>
        )}
      </QueryView>
    </div>
  );
}
