/** Graduations rondes (1, 2 ou 5 × 10ⁿ) qui couvrent les valeurs et zéro. Sert au dessin seulement, jamais à un calcul. */
export function axisTicks(values: number[], count = 4): number[] {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  if (top === bottom) return [0];
  const rough = (top - bottom) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = magnitude * ([1, 2, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10);
  const first = Math.floor(bottom / step);
  const last = Math.ceil(top / step);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

/** Place d'une barre partant de zéro, en pourcentage de la longueur disponible. */
export function barSpan(value: number, min: number, max: number) {
  const position = (amount: number) => ((amount - min) / (max - min || 1)) * 100;
  const [from, to] = [position(Math.min(0, value)), position(Math.max(0, value))];
  return { start: from, size: to - from };
}

/** Tous les mois (AAAA-MM) de l'un à l'autre, compris. */
export function monthsBetween(from: string, to: string): string[] {
  const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  const [first, last] = [index(from), index(to)];
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, offset) => {
    const month = first + offset;
    return `${String(Math.floor(month / 12)).padStart(4, '0')}-${String((month % 12) + 1).padStart(2, '0')}`;
  });
}
