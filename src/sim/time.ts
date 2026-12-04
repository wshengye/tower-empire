import { BALANCE } from '../data/balance';

export const DAY = BALANCE.DAY_SECONDS;
/** Sim seconds per in-game minute. */
export const MIN = DAY / 1440;
export const HOUR = MIN * 60;

export const dayOf = (t: number) => Math.floor(t / DAY);
/** Hour of day as a decimal 0–24. */
export const hourOf = (t: number) => ((t % DAY) + DAY) % DAY / HOUR;
/** 0 = Monday … 6 = Sunday. Day 0 is a Monday. */
export const weekdayOf = (t: number) => dayOf(t) % 7;
export const isWeekend = (t: number) => weekdayOf(t) >= 5;
/** Sim time for a given day and hour. */
export const at = (day: number, hour: number) => day * DAY + hour * HOUR;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export function clockText(t: number): string {
  const h = hourOf(t);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
export function dateText(t: number): string {
  return `Day ${dayOf(t) + 1} · ${WEEKDAYS[weekdayOf(t)]}`;
}
export function durationText(simSeconds: number): string {
  const m = Math.round(simSeconds / MIN);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}
