import React, { useState } from 'react';
import type { SquadTrip } from '../types';
import { settleUp } from '../utils/splitExpenses';
import { Button } from './Button';

interface SquadExpensesProps {
  trip: SquadTrip;
  onUpdate: (trip: SquadTrip) => void;
}

const money = (amount: number) => amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const FIELD = 'bg-[#2c3440] px-3 py-2.5 rounded text-sm text-white outline-none focus:ring-1 focus:ring-[#00e054]';

export const SquadExpenses: React.FC<SquadExpensesProps> = ({ trip, onUpdate }) => {
  const expenses = trip.expenses ?? [];
  const names = trip.members.map((m) => m.name);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(names[0] ?? '');
  const { total, transfers } = settleUp(names, expenses);

  if (names.length === 0) {
    return <p className="text-sm text-[#9ab]">Add the people on this trip first, then log who paid for what.</p>;
  }

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    if (!description.trim() || !(value > 0)) return;
    const expense = { id: crypto.randomUUID(), description: description.trim(), amount: value, paidBy };
    onUpdate({ ...trip, expenses: [...expenses, expense] });
    setDescription('');
    setAmount('');
  };

  return (
    <div className="space-y-6">
      <form onSubmit={add} className="grid grid-cols-2 sm:grid-cols-[1fr_7rem_9rem_auto] gap-2">
        <input
          aria-label="What was it for?"
          placeholder="Dinner, tickets, gas..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={`${FIELD} col-span-2 sm:col-span-1`}
          required
        />
        <input
          aria-label="Amount"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={FIELD}
          required
        />
        <select aria-label="Who paid?" value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className={FIELD}>
          {names.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <Button type="submit" className="col-span-2 sm:col-span-1 py-2.5">Add</Button>
      </form>

      {expenses.length === 0 ? (
        <p className="text-sm text-[#9ab]">No costs yet. Each one is split evenly across the squad.</p>
      ) : (
        <>
          <ul className="divide-y divide-[#2c3440]">
            {expenses.map((expense) => (
              <li key={expense.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-white min-w-0 break-words">
                  {expense.description} <span className="text-[#9ab]">paid by {expense.paidBy}</span>
                </span>
                <span className="flex items-center gap-3 shrink-0 text-white tabular-nums">
                  {money(expense.amount)}
                  <button
                    type="button"
                    aria-label={`Remove ${expense.description}`}
                    onClick={() => onUpdate({ ...trip, expenses: expenses.filter((e) => e.id !== expense.id) })}
                    className="w-8 h-8 text-[#9ab] hover:text-red-400"
                  >
                    <i className="fas fa-times" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <div className="bg-[#14181c] rounded-lg p-4 space-y-2 text-sm">
            <p className="font-bold text-white">
              {money(total)} total, {money(total / names.length)} each
            </p>
            {transfers.length === 0 ? (
              <p className="text-[#00e054]">Everyone is even.</p>
            ) : (
              transfers.map((t) => (
                <p key={`${t.from}-${t.to}`} className="text-[#def]">
                  {t.from} owes {t.to} {money(t.amount)}
                </p>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
