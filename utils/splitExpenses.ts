import type { SquadExpense } from '../types';

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

const toCents = (amount: number) => Math.round(amount * 100);

/**
 * Splits every expense evenly across the squad and works out who pays whom.
 * Works in whole cents, so the transfers always clear the balances exactly.
 */
export function settleUp(members: string[], expenses: SquadExpense[]): { total: number; transfers: Transfer[] } {
  const people = [...new Set([...members, ...expenses.map((e) => e.paidBy)])];
  const totalCents = expenses.reduce((sum, e) => sum + toCents(e.amount), 0);
  if (people.length === 0) return { total: 0, transfers: [] };

  const share = Math.floor(totalCents / people.length);
  const spareCents = totalCents - share * people.length;
  const balances = people.map((name, i) => ({
    name,
    cents:
      expenses.filter((e) => e.paidBy === name).reduce((sum, e) => sum + toCents(e.amount), 0) -
      share -
      (i < spareCents ? 1 : 0),
  }));

  const owed = balances.filter((b) => b.cents > 0).sort((a, b) => b.cents - a.cents);
  const owing = balances.filter((b) => b.cents < 0).sort((a, b) => a.cents - b.cents);
  const transfers: Transfer[] = [];
  while (owed.length > 0 && owing.length > 0) {
    const cents = Math.min(owed[0].cents, -owing[0].cents);
    transfers.push({ from: owing[0].name, to: owed[0].name, amount: cents / 100 });
    owed[0].cents -= cents;
    owing[0].cents += cents;
    if (owed[0].cents === 0) owed.shift();
    if (owing[0].cents === 0) owing.shift();
  }
  return { total: totalCents / 100, transfers };
}
