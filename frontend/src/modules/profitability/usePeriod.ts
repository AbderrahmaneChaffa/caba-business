import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useListParams } from '../../shared/hooks/useListParams';
import type { MessageId } from '../../shared/i18n/messages/fr';
import { todayIn } from '../../shared/utils/forms';

export const PERIODS = ['last12', 'month', 'year', 'lastYear', 'custom'] as const;
export type PeriodId = (typeof PERIODS)[number];
type Dates = { from: string; to: string };

const MAX_YEARS = 5;

/** Dates des périodes toutes faites, un jour donné (AAAA-MM-JJ). */
export function presetDates(today: string): Record<Exclude<PeriodId, 'custom'>, Dates> {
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
export function periodProblem({ from, to }: Dates): MessageId | null {
  if (from > to) return 'profitability.datesInvalid';
  const limit = `${String(Number(from.slice(0, 4)) + MAX_YEARS).padStart(4, '0')}${from.slice(4)}`;
  return limit < to ? 'profitability.datesTooLong' : null;
}

/** Période étudiée, conservée dans l'adresse. */
export function usePeriod() {
  const { get, set } = useListParams();
  const presets = presetDates(todayIn(useWorkspace().currentWorkspace?.timezone));
  const asked = get('period');
  const id = PERIODS.find((period) => period === asked) ?? 'last12';
  const dates =
    id === 'custom'
      ? { from: get('from') ?? presets.last12.from, to: get('to') ?? presets.last12.to }
      : presets[id];

  return {
    id,
    ...dates,
    problem: periodProblem(dates),
    choose: (next: PeriodId) =>
      set({
        period: next === 'last12' ? undefined : next,
        // Les dates affichées servent de point de départ
        from: next === 'custom' ? dates.from : undefined,
        to: next === 'custom' ? dates.to : undefined,
      }),
    change: (dates: Partial<Dates>) => set(dates),
  };
}
export type Period = ReturnType<typeof usePeriod>;
