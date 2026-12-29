/**
 * Visit dates are plain days ("2024-06-01"). `new Date()` reads those as midnight UTC,
 * which shows the previous day anywhere west of London, so parse them as local days.
 */
export function parseVisitDate(value: string): Date {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value);
}

export function formatVisitDate(value: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  const date = parseVisitDate(value);
  return Number.isNaN(date.getTime()) ? 'Date unknown' : date.toLocaleDateString(undefined, options);
}

export function visitYear(value: string): string {
  const date = parseVisitDate(value);
  return Number.isNaN(date.getTime()) ? '' : String(date.getFullYear());
}

/** Today as a plain local day, for date inputs. */
export function todayISO(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
