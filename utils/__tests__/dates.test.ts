import { describe, expect, it } from 'vitest';
import { formatVisitDate, parseVisitDate, todayISO, visitYear } from '../dates';

describe('visit dates', () => {
  it('stay on the day that was picked, whatever the time zone', () => {
    const date = parseVisitDate('2024-01-01');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2024, 0, 1]);
    expect(visitYear('2024-01-01')).toBe('2024');
  });

  it('write today as a local day', () => {
    expect(todayISO(new Date(2026, 2, 5, 23, 59))).toBe('2026-03-05');
  });

  it('do not print a broken date', () => {
    expect(formatVisitDate('')).toBe('Date unknown');
    expect(visitYear('')).toBe('');
  });
});
