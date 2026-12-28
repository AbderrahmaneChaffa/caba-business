import { Alert } from './Alert';
import { DateFilter, FilterSelect } from './Filters';
import { useI18n } from '../i18n/I18nProvider';
import type { Period, PeriodId } from '../hooks/usePeriod';

/** Choix de la période, dans la rangée des filtres. */
export function PeriodFilter({ period }: { period: Period }) {
  const { t } = useI18n();
  return (
    <>
      <FilterSelect
        label={t('profitability.period')}
        value={period.id}
        onChange={(id) => period.choose(id as PeriodId)}
        options={period.ids.map((id) => ({ value: id, label: t(`profitability.period.${id}`) }))}
      />
      {period.id === 'custom' &&
        (['from', 'to'] as const).map((name) => (
          <DateFilter
            key={name}
            label={t(`common.${name}`)}
            value={period[name]}
            onChange={(date) => date && period.change({ [name]: date })}
          />
        ))}
      {period.problem && (
        <div className="basis-full">
          <Alert tone="warning">{t(period.problem)}</Alert>
        </div>
      )}
    </>
  );
}
