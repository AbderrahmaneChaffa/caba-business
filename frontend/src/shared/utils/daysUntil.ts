/** Jours restants, le jour entamé compris. */
export const daysUntil = (instant: string) =>
  Math.max(0, Math.ceil((new Date(instant).getTime() - Date.now()) / 86_400_000));
