const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/**
 * Nombre saisi au clavier vers le format attendu par l'API : « 1 234,50 » devient « 1234.50 ».
 * La valeur reste un texte : la convertir en nombre JavaScript lui ferait perdre des décimales.
 * Renvoie null si la saisie n'est pas un nombre positif sans ambiguïté.
 */
export function parseDecimal(input: string): string | null {
  const text = input
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/٫/g, '.')
    .replace(/[\s\u00a0\u202f]/g, '');
  // « 1,234.50 » ou « 1.234,50 » : milliers ou décimales ? On ne devine pas un montant.
  return /^\d+([.,]\d+)?$/.test(text) ? text.replace(',', '.') : null;
}

/** « 40.000000 » devient « 40 », « 0.250000 » devient « 0.25 » : valeur à remettre dans un champ. */
export const trimDecimal = (value: string | null) =>
  value === null ? '' : value.includes('.') ? value.replace(/\.?0+$/, '') : value;

export const isZero = (value: string) => /^0+(\.0*)?$/.test(value);
