import { useAuth } from '../../../services/auth/AuthContext';
import { SectionTabs } from '../../../shared/components/SectionTabs';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { ProfileSections } from '../../profile/Profile';
import { useMarketTitle } from '../useMarket';
import { Addresses } from './Addresses';
import { MyOrders } from './MyOrders';

/** Compte d'un acheteur : ses commandes, ses adresses et son profil. */
export default function AccountPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  useMarketTitle(t('account.title'));

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
        {t('account.title')}
      </h1>
      <p className="mb-6 mt-1 break-words text-neutral-600 dark:text-neutral-400">
        <bdi>{user?.name}</bdi>
      </p>
      <SectionTabs
        label={t('account.title')}
        sections={[
          { id: 'orders', label: t('account.orders'), visible: true, content: <MyOrders /> },
          { id: 'addresses', label: t('account.addresses'), visible: true, content: <Addresses /> },
          {
            id: 'profile',
            label: t('account.profile'),
            visible: true,
            content: <ProfileSections />,
          },
        ]}
      />
    </div>
  );
}
