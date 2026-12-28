import { Link } from 'react-router-dom';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n/I18nProvider';
import { Alert } from './Alert';
import { Button } from './Button';

/** Fonction absente de l'offre : dit ce qui reste possible, et où en changer. */
export function FeatureNotice({ feature }: { feature: 'multi_currency' }) {
  const { t } = useI18n();
  const seesPlans = usePermissions()('view_subscription');
  return (
    <Alert
      tone="info"
      action={
        seesPlans && (
          <Button asChild size="sm" variant="outline">
            <Link to="/subscriptions">{t('subscription.seePlans')}</Link>
          </Button>
        )
      }
    >
      {t(`feature.${feature}`)}
    </Alert>
  );
}
