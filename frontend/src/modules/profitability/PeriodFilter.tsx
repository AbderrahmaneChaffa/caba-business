import { Alert } from '../../shared/components/Alert';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PERIODS, type Period, type PeriodId } from './usePeriod';

/** Choix de la période, dans la rangée des filtres. */
export function PeriodFilter({ period }: { period: Period }) {
  const { t } = useI18n();
  return (
    <>
      <select
        aria-label={t('profitability.period')}
        value={period.id}
        onChange={(event) => period.choose(event.target.value as PeriodId)}
        className="input h-11 w-auto min-w-0 max-w-full py-0"
      >
        {PERIODS.map((id) => (
          <option key={id} value={id}>
            {t(`profitability.period.${id}`)}
          </option>
        ))}
      </select>
      {period.id === 'custom' &&
        (['from', 'to'] as const).map((name) => (
          <label key={name} className="flex items-center gap-2 text-sm">
            {t(`common.${name}`)}
            <input
              type="date"
              value={period[name]}
              onChange={(event) =>
                event.target.value && period.change({ [name]: event.target.value })
              }
              className="input h-11 w-auto py-0"
            />
          </label>
        ))}
      {period.problem && (
        <div className="basis-full">
          <Alert tone="warning">{t(period.problem)}</Alert>
        </div>
      )}
    </>
  );
}
