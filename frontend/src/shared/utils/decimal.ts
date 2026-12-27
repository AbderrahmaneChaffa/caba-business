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

/*
 * Calculs exacts pour l'aperçu d'une saisie. Les montants enregistrés sont toujours ceux de l'API ;
 * ces fonctions suivent la même règle d'arrondi (au pair) pour afficher la même valeur qu'elle.
 */
const parts = (value: string) => {
  const negative = value.startsWith('-');
  const [integer = '0', decimals = ''] = value.replace('-', '').split('.');
  const units = BigInt(integer + decimals);
  return { units: negative ? -units : units, scale: decimals.length };
};

const power = (exponent: number) => BigInt(`1${'0'.repeat(exponent)}`);

function format(units: bigint, scale: number): string {
  const negative = units < 0;
  const digits = String(negative ? -units : units).padStart(scale + 1, '0');
  const text = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits;
  return negative ? `-${text}` : text;
}

/** Quotient arrondi au pair. */
function quotient(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0 !== denominator < 0;
  const a = numerator < 0 ? -numerator : numerator;
  const b = denominator < 0 ? -denominator : denominator;
  const floor = a / b;
  const twice = (a % b) * BigInt(2);
  const up = twice > b || (twice === b && floor % BigInt(2) === BigInt(1));
  const result = up ? floor + BigInt(1) : floor;
  return negative ? -result : result;
}

export function round(value: string, scale: number): string {
  const { units, scale: from } = parts(value);
  return from <= scale
    ? format(units * power(scale - from), scale)
    : format(quotient(units, power(from - scale)), scale);
}

export function add(...values: string[]): string {
  const all = values.map(parts);
  const scale = Math.max(0, ...all.map((value) => value.scale));
  return format(
    all.reduce((sum, value) => sum + value.units * power(scale - value.scale), BigInt(0)),
    scale
  );
}

export const subtract = (a: string, b: string) => add(a, b.startsWith('-') ? b.slice(1) : `-${b}`);

export function multiply(a: string, b: string): string {
  const [x, y] = [parts(a), parts(b)];
  return format(x.units * y.units, x.scale + y.scale);
}

export function divide(a: string, b: string, scale: number): string {
  const [x, y] = [parts(a), parts(b)];
  return format(quotient(x.units * power(scale + y.scale), y.units * power(x.scale)), scale);
}

export const isNegative = (value: string) => value.startsWith('-') && !isZero(value.slice(1));
