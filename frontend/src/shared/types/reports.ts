import type { Paginated } from './catalog';

export const REPORT_SECTIONS = ['result', 'activity', 'situation', 'directory'] as const;

/** Un rapport que le membre peut lire. Ses textes arrivent déjà dans la langue demandée. */
export interface ReportInfo {
  key: string;
  section: (typeof REPORT_SECTIONS)[number];
  name: string;
  description: string;
  /** Présentations possibles, la première par défaut ; « operation » et « line » détaillent. */
  groups: { key: string; label: string }[];
  /** Faux pour une situation à ce jour. */
  has_period: boolean;
  /** Critère sans lequel ce rapport n'a pas de sens. */
  requires: string | null;
}

export interface ReportColumn {
  key: string;
  /** « money » est en dinars. */
  type: 'text' | 'date' | 'month' | 'days' | 'count' | 'money' | 'number' | 'rate' | 'percent';
  label: string;
  is_measure: boolean;
  /** Rapport qui détaille cette colonne. */
  opens: string | null;
}

type Values = Record<string, string | number | null>;

export interface ReportRow {
  id: string | null;
  /** Fiche à ouvrir, pour une opération. */
  record: { type: string; id: string } | null;
  /** Critère qui désigne ce que cette ligne regroupe. */
  filter: Record<string, string>;
  values: Values;
}

export type ReportView = Paginated<ReportRow> & {
  totals: Values;
  columns: ReportColumn[];
  report: ReportInfo & {
    group: string;
    filters: { key: string; label: string; value: string; name: string }[];
    /** Colonnes à dessiner. */
    chart: string[];
  };
};
