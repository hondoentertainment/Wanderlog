import { describe, expect, it } from 'vitest';
import type { SquadExpense } from '../../types';
import { settleUp } from '../splitExpenses';

const paid = (paidBy: string, amount: number): SquadExpense => ({ id: `${paidBy}${amount}`, description: 'x', paidBy, amount });

describe('settleUp', () => {
  it('has nobody pay when costs are even', () => {
    expect(settleUp(['Ana', 'Ben'], [paid('Ana', 20), paid('Ben', 20)]).transfers).toEqual([]);
  });

  it('works out who pays whom', () => {
    const { total, transfers } = settleUp(['Ana', 'Ben', 'Cy'], [paid('Ana', 90)]);
    expect(total).toBe(90);
    expect(transfers).toEqual([
      { from: 'Ben', to: 'Ana', amount: 30 },
      { from: 'Cy', to: 'Ana', amount: 30 },
    ]);
  });

  it('accounts for every cent when a cost does not divide evenly', () => {
    const { transfers } = settleUp(['Ana', 'Ben', 'Cy'], [paid('Ben', 100)]);
    expect(transfers.reduce((sum, t) => sum + Math.round(t.amount * 100), 0)).toBe(10000 - 3333);
  });

  it('counts someone who paid but was taken off the squad', () => {
    expect(settleUp(['Ana'], [paid('Ben', 10)]).transfers).toEqual([{ from: 'Ana', to: 'Ben', amount: 5 }]);
  });
});
