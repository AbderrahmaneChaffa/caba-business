import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import type { MessageId } from '../i18n/messages/fr';
import { todayIn } from '../utils/forms';
import { useListParams } from './useListParams';

export const PERIODS = ['last12', 'month', 'year', 'lastYear', 'all', 'custom'] as const;
export type PeriodId = (typeof PERIODS)[number];
export type Dates = { from: string; to: string };

const MAX_YEARS = 5;
/** Les bornes de l'API : rien n'est plus ancien, et une date à venir compte aussi. */
const EVERYTHING: Dates = { from: '2000-01-01', to: '2100-12-31' };

/** Dates des périodes toutes faites, un jour donné (AAAA-MM-JJ). */
export function presetDates(today: string): Record<Exclude<PeriodId, 'all' | 'custom'>, Dates> {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return {
    // Onze mois entiers et le mois en cours
    last12: { from: new Date(Date.UTC(year, month - 12, 1)).toISOString().slice(0, 10), to: today },
    month: { from: `${today.slice(0, 7)}-01`, to: today },
    year: { from: `${year}-01-01`, to: today },
    lastYear: { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` },
  };
}

/** Des dates en cours de frappe passent par des valeurs absurdes : rien n'est demandé tant qu'elles durent. */
export function periodProblem({ from, to }: Dates, isLimited = true): MessageId | null {
  if (from > to) return 'profitability.datesInvalid';
  const limit = `${String(Number(from.slice(0, 4)) + MAX_YEARS).padStart(4, '0')}${from.slice(4)}`;
  if (isLimited && limit < to) return 'profitability.datesTooLong';
  return from < EVERYTHING.from ? 'profitability.datesInvalid' : null;
}

/** Période étudiée, conservée dans l'adresse. « isLimited » : cinq ans au plus. */
export function usePeriod({ isLimited = true } = {}) {
  const { get, set } = useListParams();
  const presets = {
    ...presetDates(todayIn(useWorkspace().currentWorkspace?.timezone)),
    all: EVERYTHING,
  };
  const ids = PERIODS.filter((period) => !isLimited || period !== 'all');
  const asked = get('period');
  const id = ids.find((period) => period === asked) ?? 'last12';
  const dates =
    id === 'custom'
      ? { from: get('from') ?? presets.last12.from, to: get('to') ?? presets.last12.to }
      : presets[id];

  return {
    id,
    ids,
    ...dates,
    problem: periodProblem(dates, isLimited),
    choose: (next: PeriodId) => {
      // Les dates affichées servent de point de départ
      const start = id === 'all' ? presets.last12 : dates;
      set({
        period: next === 'last12' ? undefined : next,
        from: next === 'custom' ? start.from : undefined,
        to: next === 'custom' ? start.to : undefined,
      });
    },
    change: (dates: Partial<Dates>) => set(dates),
  };
}
export type Period = ReturnType<typeof usePeriod>;
