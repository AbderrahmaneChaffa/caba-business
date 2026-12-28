import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import { toApiFailure } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { QueryView } from '../../shared/components/QueryView';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';

/** Fiche publique. Une adresse partagée peut mener à une annonce retirée : c'est dit, avec une suite. */
export function MarketView<T>({
  gone,
  ...props
}: ComponentProps<typeof QueryView<T>> & { gone: MessageId }) {
  const { t } = useI18n();
  if (props.query.error && toApiFailure(props.query.error).status === 404)
    return <Gone title={t(gone)} />;
  return <QueryView {...props} />;
}

export function Gone({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mx-auto mt-3 max-w-md text-neutral-600 dark:text-neutral-400">
        {t('market.goneText')}
      </p>
      <Button asChild variant="market" className="mt-6">
        <Link to="/market/search">{t('market.allProducts')}</Link>
      </Button>
    </div>
  );
}
