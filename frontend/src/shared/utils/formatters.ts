import { format, parseISO, isValid } from 'date-fns';
import { fr, ar, enUS } from 'date-fns/locale';
import { format as formatNumber } from 'date-fns';

/**
 * Get locale for date-fns based on language code
 */
export function getDateFnsLocale(locale: string) {
  switch (locale) {
    case 'ar':
      return ar;
    case 'en':
      return enUS;
    case 'fr':
    default:
      return fr;
  }
}

/**
 * Format date according to locale
 */
export function formatDate(
  date: string | Date,
  locale: string = 'fr',
  formatStr: string = 'dd/MM/yyyy'
): string {
  const d = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(d)) return '-';
  return format(d, formatStr, { locale: getDateFnsLocale(locale) });
}

/**
 * Format date and time
 */
export function formatDateTime(
  date: string | Date,
  locale: string = 'fr'
): string {
  return formatDate(date, locale, 'dd/MM/yyyy HH:mm');
}

/**
 * Format relative time (e.g., "il y a 2 heures")
 */
export function formatRelativeTime(date: string | Date, locale: string = 'fr'): string {
  const d = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(d)) return '-';

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  const locales: Record<string, Record<string, string>> = {
    fr: {
      justNow: 'à l\'instant',
      secs: 'il y a %ds',
      mins: 'il y a %dmin',
      hours: 'il y a %dh',
      days: 'il y a %dj',
      months: 'il y a %d mois',
      years: 'il y a %d an',
    },
    ar: {
      justNow: 'الآن',
      secs: 'منذ %d ثانية',
      mins: 'منذ %d دقيقة',
      hours: 'منذ %d ساعة',
      days: 'منذ %d يوم',
      months: 'منذ %d شهر',
      years: 'منذ %d سنة',
    },
    en: {
      justNow: 'just now',
      secs: '%ds ago',
      mins: '%dmin ago',
      hours: '%dh ago',
      days: '%dd ago',
      months: '%d months ago',
      years: '%d years ago',
    },
  };

  const t = locales[locale] || locales.fr;

  if (diffSecs < 30) return t.justNow;
  if (diffSecs < 60) return t.secs.replace('%d', diffSecs.toString());
  if (diffMins < 60) return t.mins.replace('%d', diffMins.toString());
  if (diffHours < 24) return t.hours.replace('%d', diffHours.toString());
  if (diffDays < 30) return t.days.replace('%d', diffDays.toString());
  if (diffDays < 365) return t.months.replace('%d', Math.floor(diffDays / 30).toString());
  return t.years.replace('%d', Math.floor(diffDays / 365).toString());
}

/**
 * Format currency amount
 */
export function formatCurrency(
  amount: number,
  currency: { code: string; symbol: string; symbol_position: 'before' | 'after'; decimal_places: number; thousands_separator: string; decimal_separator: string } = {
    code: 'DZD',
    symbol: 'DA',
    symbol_position: 'after',
    decimal_places: 2,
    thousands_separator: ' ',
    decimal_separator: ',',
  }
): string {
  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  // Format integer part with thousands separator
  const integerPart = Math.floor(absAmount).toString();
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, currency.thousands_separator);

  // Format decimal part
  const decimalPart = (absAmount % 1).toFixed(currency.decimal_places).slice(2);
  const formattedDecimal = decimalPart.padEnd(currency.decimal_places, '0');

  let formatted = formattedInteger;
  if (currency.decimal_places > 0) {
    formatted += currency.decimal_separator + formattedDecimal;
  }

  if (currency.symbol_position === 'before') {
    return sign + currency.symbol + formatted;
  }
  return sign + formatted + ' ' + currency.symbol;
}

/**
 * Format number with locale-specific separators
 */
export function formatNumber(
  value: number,
  options: {
    decimals?: number;
    thousandsSep?: string;
    decimalSep?: string;
  } = {}
): string {
  const { decimals = 2, thousandsSep = ' ', decimalSep = ',' } = options;

  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);

  if (decimals > 0) {
    return formattedInt + decimalSep + decPart;
  }
  return formattedInt;
}

/**
 * Format percentage
 */
export function formatPercent(value: number, decimals: number = 2): string {
  return formatNumber(value, { decimals }) + '%';
}

/**
 * Format quantity with unit
 */
export function formatQuantity(quantity: number, unit: string): string {
  return `${formatNumber(quantity, { decimals: 0 })} ${unit}`;
}

/**
 * Format price per unit
 */
export function formatUnitPrice(
  price: number,
  currency: { code: string; symbol: string; symbol_position: 'before' | 'after'; decimal_places: number; thousands_separator: string; decimal_separator: string },
  unit: string
): string {
  return `${formatCurrency(price, currency)} / ${unit}`;
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Generate initials from name
 */
export function getInitials(firstName?: string, lastName?: string): string {
  const first = firstName?.charAt(0).toUpperCase() || '';
  const last = lastName?.charAt(0).toUpperCase() || '';
  return first + last;
}

/**
 * Generate slug from string
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Format file size
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Format duration in human readable format
 */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}min ${seconds % 60}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}min`;
  return `${Math.floor(seconds / 86400)}j ${Math.floor((seconds % 86400) / 3600)}h`;
}

/**
 * Generate random ID
 */
export function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

/**
 * Deep clone object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Debounce function
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

/**
 * Throttle function
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

/**
 * Get error message from API error
 */
export function getErrorMessage(error: any): string {
  if (error?.response?.data?.error?.message) {
    return error.response.data.error.message;
  }
  if (error?.message) {
    return error.message;
  }
  return 'Une erreur inattendue s\'est produite';
}

/**
 * Get validation errors from API error
 */
export function getValidationErrors(error: any): Record<string, string[]> {
  return error?.response?.data?.error?.details || {};
}

/**
 * Check if error is network error
 */
export function isNetworkError(error: any): boolean {
  return !error?.response && error?.message?.includes('Network Error');
}

/**
 * Check if error is timeout
 */
export function isTimeoutError(error: any): boolean {
  return error?.code === 'ECONNABORTED' || error?.message?.includes('timeout');
}

/**
 * Parse query string to object
 */
export function parseQueryString(queryString: string): Record<string, string> {
  const params = new URLSearchParams(queryString);
  const result: Record<string, string> = {};
  params.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

/**
 * Build query string from object
 */
export function buildQueryString(params: Record<string, any>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      if (Array.isArray(value)) {
        value.forEach((v) => searchParams.append(key, v));
      } else {
        searchParams.append(key, String(value));
      }
    }
  });
  return searchParams.toString();
}

/**
 * Sleep utility
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  retries: number = 3,
  delay: number = 1000
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;
    await sleep(delay);
    return retry(fn, retries - 1, delay * 2);
  }
}