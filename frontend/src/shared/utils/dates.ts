const pad = (value: number) => String(value).padStart(2, '0');

/** Date de l'API (AAAA-MM-JJ), ou rien si le jour n'existe pas : 31 février, 13e mois. */
function toIso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists =
    year >= 1900 &&
    year < 2200 &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCFullYear() === year;
  return exists ? `${year}-${pad(month)}-${pad(day)}` : null;
}

const latinDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));

/** Date écrite en entier : 28/12/2026, 28122026, ou telle que l'API l'écrit. */
export function parseFullDate(text: string): string | null {
  const typed = latinDigits(text.trim());
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typed);
  if (iso) return toIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const day = /^(\d{2})([/.\- ]?)(\d{2})\2(\d{4})$/.exec(typed);
  return day ? toIso(Number(day[4]), Number(day[3]), Number(day[1])) : null;
}

/** Date écrite en abrégé, une fois la saisie terminée : 5/1, 5-1-27, 050127. L'année manquante est celle en cours. */
export function parseTypedDate(text: string, today: string): string | null {
  const full = parseFullDate(text);
  if (full) return full;
  const typed = latinDigits(text.trim());
  const parts =
    /^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{2}|\d{4}))?$/.exec(typed) ??
    /^(\d{2})(\d{2})(\d{2})?$/.exec(typed);
  if (!parts) return null;
  const year = parts[3] ? Number(parts[3]) : Number(today.slice(0, 4));
  return toIso(year < 100 ? 2000 + year : year, Number(parts[2]), Number(parts[1]));
}

/** 2026-12-28 s'affiche 28/12/2026 : le même ordre dans les trois langues. */
export function displayDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return year && month && day ? `${day}/${month}/${year}` : iso;
}

/** Jour du calendrier, à l'heure de l'appareil : aucun décalage d'un fuseau à l'autre. */
export function toDay(iso: string | undefined): Date | undefined {
  const [year, month, day] = (iso ?? '').split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
}

export const fromDay = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
