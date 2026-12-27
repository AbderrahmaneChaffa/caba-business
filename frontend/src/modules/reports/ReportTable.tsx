import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { clsx } from 'clsx';
import { Money } from '../../shared/components/Money';
import { useAmounts } from '../../shared/hooks/useAmounts';
import type { Dates } from '../../shared/hooks/usePeriod';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useShares } from '../../shared/hooks/useShares';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ReportColumn, ReportRow, ReportView } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { DETAILS, detailSearch, recordPath, reportPath } from './reportLinks';

/** Colonnes où un montant négatif est une perte, et non une charge ou un retour. */
const GAINS = ['profit', 'net_profit', 'net_result', 'net'];
const DAY = { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' } as const;
const link = 'rounded underline decoration-neutral-400 underline-offset-2 hover:decoration-current';

const isBlank = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === '';

const isNothing = (value: string | number | null | undefined) =>
  isBlank(value) || isZero(String(value).replace('-', ''));

/** Des cartes tant que les colonnes ne tiennent pas côte à côte ; le menu prend sa part de l'écran. */
const LAYOUTS = {
  narrow: {
    block: 'max-md:block',
    hidden: 'max-md:hidden',
    only: 'md:hidden',
    row: 'max-md:flex max-md:flex-col max-md:py-3',
    cell: 'max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-4 max-md:px-4 max-md:py-1 md:px-3 md:py-3',
    title: 'max-md:order-first max-md:text-base',
    number: 'md:whitespace-nowrap md:text-end',
    content: 'max-md:text-end',
  },
  wide: {
    block: 'max-xl:block',
    hidden: 'max-xl:hidden',
    only: 'xl:hidden',
    row: 'max-xl:grid max-xl:py-3 sm:max-xl:grid-cols-2',
    cell: 'max-xl:flex max-xl:items-baseline max-xl:justify-between max-xl:gap-4 max-xl:px-4 max-xl:py-1 xl:px-3 xl:py-3',
    title: 'max-xl:order-first max-xl:col-span-full max-xl:text-base',
    number: 'xl:whitespace-nowrap xl:text-end',
    content: 'max-xl:text-end',
  },
};

/** Affiche une valeur selon le type de sa colonne. */
function useCell() {
  const { formatNumber, formatDate } = useI18n();
  const { quantity, rate } = useAmounts();
  const share = useShares();
  return ({ type, key }: ReportColumn, value: string | number): ReactNode => {
    const text = String(value);
    switch (type) {
      case 'date':
        return formatDate(text, DAY);
      case 'month':
        return formatDate(`${text}-01`, { month: 'long', year: 'numeric', timeZone: 'UTC' });
      case 'money':
        return <Money value={text} ordinary={!GAINS.includes(key)} />;
      case 'percent':
        return <bdi>{share(text)}</bdi>;
      case 'number':
        return <bdi>{quantity(text)}</bdi>;
      case 'rate':
        return <bdi>{rate(text)}</bdi>;
      case 'days':
      case 'count':
        return formatNumber(Number(text));
      default:
        return <bdi>{text}</bdi>;
    }
  };
}

const linked = (path: string | null, content: ReactNode) =>
  path ? (
    // Le détail s'affiche souvent dans la même page, qui ne remonte pas d'elle-même
    <Link to={path} onClick={() => window.scrollTo({ top: 0 })} className={link}>
      {content}
    </Link>
  ) : (
    content
  );

/**
 * Tableau d'un rapport. Chaque ligne s'ouvre sur ce qu'elle regroupe, chaque opération sur sa fiche, et
 * une colonne détaillée ailleurs sur son propre rapport. Sur un petit écran, chaque ligne devient une carte.
 */
export function ReportTable({
  view,
  sort,
  onSort,
  period,
  search,
}: {
  view: ReportView;
  sort: string | undefined;
  /** Absent : l'ordre a un sens, comme celui d'un relevé de compte. */
  onSort: ((sort: string) => void) | undefined;
  period: Dates;
  /** Critères de l'adresse, sans la présentation. */
  search: Record<string, string | undefined>;
}) {
  const { t } = useI18n();
  const can = usePermissions();
  const cell = useCell();
  const { columns, totals, report } = view;
  const isDetailed = DETAILS.includes(report.group);
  const hasDetail = report.groups.some(({ key }) => key === 'operation');
  // Ce qui nomme la ligne : son groupe, ou le code ou le nom de l'opération
  const title =
    columns.find(({ key }) => key === 'label' || key === 'code') ??
    columns.find(({ type }) => type === 'text');
  const layout = LAYOUTS[columns.length > 6 ? 'wide' : 'narrow'];
  // Un mois où rien ne s'est passé n'apprend rien
  const rows =
    report.group === 'month'
      ? view.data.filter(({ values }) =>
          columns.some(({ key, is_measure }) => is_measure && !isNothing(values[key]))
        )
      : view.data;
  const hasTotals = columns.some(({ key }) => !isBlank(totals[key]));

  // Une situation à ce jour s'explique dans les autres rapports par tout ce qui s'est passé avant
  const toDetail = (key: string, filter: ReportRow['filter']) =>
    reportPath(
      key,
      detailSearch(
        filter,
        report.has_period || key === report.key ? search : { ...search, period: 'all' },
        period
      )
    );

  const pathOf = (column: ReportColumn, row: ReportRow): string | null => {
    if (column === title)
      return isDetailed
        ? recordPath(row.record, can)
        : hasDetail
          ? toDetail(report.key, row.filter)
          : null;
    return column.opens && !isNothing(row.values[column.key])
      ? toDetail(column.opens, row.filter)
      : null;
  };

  const isNumeric = ({ type }: ReportColumn) => !['text', 'date', 'month'].includes(type);
  const heading = (column: ReportColumn) => {
    const isAscending = sort === column.key;
    const isDescending = sort === `-${column.key}`;
    const Arrow = isAscending ? ArrowUp : ArrowDown;
    return (
      <th
        key={column.key}
        scope="col"
        aria-sort={isAscending ? 'ascending' : isDescending ? 'descending' : undefined}
        className={clsx('table-head h-auto px-3 py-2', isNumeric(column) && 'text-end')}
      >
        {onSort ? (
          <button
            type="button"
            // Du plus grand au plus petit d'abord pour un chiffre, de A à Z pour un nom
            onClick={() =>
              onSort(
                isDescending || (!isAscending && !column.is_measure) ? column.key : `-${column.key}`
              )
            }
            className={clsx(
              'inline-flex min-h-8 items-center gap-1 rounded hover:text-neutral-900 dark:hover:text-white',
              isNumeric(column) ? 'flex-row-reverse text-end' : 'text-start'
            )}
          >
            {column.label}
            {(isAscending || isDescending) && (
              <Arrow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
          </button>
        ) : (
          column.label
        )}
      </th>
    );
  };

  /** Une case ; dans une carte, le nom de la colonne l'accompagne. */
  const data = (column: ReportColumn, content: ReactNode, isTotal = false) => (
    <td
      key={column.key}
      className={clsx(
        'align-top',
        layout.cell,
        isNumeric(column) && `tabular-nums ${layout.number}`,
        ['date', 'code'].includes(column.key) && 'whitespace-nowrap',
        column === title && !isTotal && `font-medium ${layout.title}`,
        content === null && layout.hidden
      )}
    >
      {column !== title && (
        <span className={`text-neutral-600 dark:text-neutral-400 ${layout.only}`}>
          {column.label}
        </span>
      )}
      {content !== null && (
        <span className={clsx('min-w-0 break-words', column !== title && layout.content)}>
          {content}
        </span>
      )}
    </td>
  );

  return (
    <div className="card overflow-x-auto">
      <table className={`table ${layout.block}`}>
        <thead className={`table-header ${layout.hidden}`}>
          <tr>{columns.map(heading)}</tr>
        </thead>
        <tbody className={layout.block}>
          {rows.map((row, index) => (
            <tr
              key={`${row.id ?? 'none'}-${index}`}
              className={`table-row last:border-0 ${layout.row}`}
            >
              {columns.map((column) => {
                const value = row.values[column.key];
                if (value === null || value === undefined || value === '')
                  return data(column, column === title ? '—' : null);
                // Un tableau se lit mieux sans ses zéros
                if (column.type === 'money' && isNothing(value)) return data(column, '—');
                return data(column, linked(pathOf(column, row), cell(column, value)));
              })}
            </tr>
          ))}
        </tbody>
        {hasTotals && (
          <tfoot
            className={`border-t-2 border-neutral-300 font-semibold dark:border-neutral-600 ${layout.block}`}
          >
            <tr className={layout.row}>
              {columns.map((column, index) => {
                if (index === 0)
                  return (
                    <th
                      key={column.key}
                      scope="row"
                      className={`text-start align-top font-semibold ${layout.cell} ${layout.title}`}
                    >
                      {linked(
                        hasDetail && !isDetailed ? toDetail(report.key, {}) : null,
                        t('report.total')
                      )}
                    </th>
                  );
                const value = totals[column.key];
                if (value === null || value === undefined) return data(column, null, true);
                // Le total d'une période seulement : celui des voyages laisse de côté ce qui n'en a pas
                const path =
                  report.has_period && column.opens && !isNothing(value)
                    ? toDetail(column.opens, {})
                    : null;
                return data(column, linked(path, cell(column, value)), true);
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
