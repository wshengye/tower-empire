/**
 * Bank loans: one at a time, repaid in equal daily amounts at midnight (see data/loans.ts).
 */
import { LOANS } from '../data/loans';
import { ROOMS } from '../data/rooms';
import type { World } from './world';

export interface Loan {
  /** What you borrowed. */
  amount: number;
  /** What you still owe (before today's interest). */
  owed: number;
  /** The fixed payment each midnight. */
  daily: number;
  daysLeft: number;
}

const dollars = (v: number) => '$' + Math.round(v).toLocaleString();

/** What the tower is worth to the bank: what you paid for its rooms, transport and upgrades. */
export function towerValue(w: World): number {
  let v = 0;
  for (const r of w.rooms.values()) v += ROOMS[r.kind].cost + (r.upgradeCost ?? 0);
  for (const tr of w.transports.values()) v += tr.builtCost;
  return v;
}

const round = (v: number) => Math.floor(v / LOANS.ROUND_TO) * LOANS.ROUND_TO;

/** The most you can borrow right now (0 while a loan is running). */
export function limit(w: World): number {
  if (w.loan) return 0;
  return Math.max(LOANS.MIN_LIMIT, round(towerValue(w) * LOANS.LIMIT_SHARE));
}

/** The amounts on offer. */
export function choices(w: World): number[] {
  const l = limit(w);
  return [...new Set(LOANS.CHOICES.map((s) => Math.max(LOANS.ROUND_TO, round(l * s))))];
}

/** The daily payment that clears `amount` in TERM_DAYS days at DAILY_RATE. */
export function dailyFor(amount: number): number {
  const r = LOANS.DAILY_RATE, n = LOANS.TERM_DAYS;
  return Math.ceil((amount * r) / (1 - Math.pow(1 + r, -n)));
}

export function borrow(w: World, amount: number): boolean {
  if (w.loan || amount <= 0 || amount > limit(w)) return false;
  w.loan = { amount, owed: amount, daily: dailyFor(amount), daysLeft: LOANS.TERM_DAYS };
  w.funds += amount;
  w.notify('good', `Borrowed ${dollars(amount)}. You repay ${dollars(w.loan.daily)} a day for ${LOANS.TERM_DAYS} days.`);
  w.emit('changed');
  return true;
}

/** Pay off the rest now (no fee). */
export function repayEarly(w: World): boolean {
  const l = w.loan;
  if (!l || w.funds < l.owed) return false;
  w.charge(Math.ceil(l.owed), 'Loan repayment');
  w.loan = null;
  w.notify('good', 'Loan paid off early. No more daily repayments.');
  w.emit('changed');
  return true;
}

/** Midnight: one day's repayment. Returns what was paid. */
export function endOfDay(w: World): number {
  const l = w.loan;
  if (!l) return 0;
  const interest = l.owed * LOANS.DAILY_RATE;
  const pay = Math.min(l.daily, Math.ceil(l.owed + interest));
  l.owed = Math.max(0, l.owed + interest - pay);
  l.daysLeft--;
  if (l.daysLeft <= 0 || l.owed < 1) {
    w.loan = null;
    w.notify('good', 'Loan repaid in full.');
  }
  return pay;
}

/** Away time: the repayments for `days` whole days, as one sum. */
export function catchUp(w: World, days: number): number {
  let paid = 0;
  for (let i = 0; i < Math.floor(days) && w.loan; i++) paid += endOfDay(w);
  return paid;
}
