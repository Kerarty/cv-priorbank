/** Форматирование чисел, денег и времени — единое для всего приложения. */

const NBSP = '\u00A0';

/** 1234567.891 → «1 234 567,89» (русская типографика, неразрывные пробелы). */
export function money(value: number, digits = 2): string {
  return value
    .toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    .replace(/\u202F|\u00A0/g, NBSP);
}

/** Целое с разрядами: 1247 → «1 247». */
export function count(value: number): string {
  return Math.round(value).toLocaleString('ru-RU').replace(/\u202F|\u00A0/g, NBSP);
}

/** Знаковая дельта: +1 234,56 / −1 234,56 */
export function delta(value: number, digits = 2): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return sign + money(Math.abs(value), digits);
}

/** 01:20 из часов и минут. */
export function hhmm(hours: number, minutes: number): string {
  return `${String(hours % 24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Длительность в человеческом виде: 45000 → «45 с». */
export function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}${NBSP}с`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m}${NBSP}мин ${rest}${NBSP}с` : `${m}${NBSP}мин`;
}

/** Склонение: 1 счёт / 2 счёта / 5 счетов. */
export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
