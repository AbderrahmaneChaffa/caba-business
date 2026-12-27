import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { isNegative, isZero } from '../../shared/utils/decimal';

/** Ce que le client doit, ou ce qu'il faut lui rendre après un retour. */
export function CustomerBalance({ balance }: { balance: string }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const due = balance.replace('-', '');
  if (isZero(due))
    return <span className="text-neutral-500 dark:text-neutral-400">{t('customer.settled')}</span>;
  return (
    <>
      {isNegative(balance) && (
        <span className="block text-sm font-normal text-neutral-600 dark:text-neutral-400">
          {t('customer.weOwe')}
        </span>
      )}
      <bdi className="whitespace-nowrap tabular-nums">{amount(due)}</bdi>
    </>
  );
}
