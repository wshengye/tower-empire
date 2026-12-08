/**
 * Visitors: how many are in the tower right now, and why today is busier or quieter than usual.
 * (They're spawned in people.ts: draw of open venues × time of day × access × reputation × today.)
 */
import { VISITOR_DAYS } from '../data/balance';
import { WEATHER } from '../data/seasons';
import { dayOf, isWeekend, at, MIN } from './time';
import { hash } from './rng';
import type { World } from './world';
import * as seasons from './seasons';
import * as incidents from './incidents';
import * as city from './city';
import * as racing from './racing';

export interface VisitorDay {
  /** × visitors from the city's mood today. */
  mul: number;
  kind: 'busy' | 'quiet' | 'normal';
  /** For a busy or quiet day: why. */
  reason?: string;
}

/**
 * The city's mood on a day: fixed by the tower's seed, so the same day always rolls the same.
 * It's part of the seasons system (always on in the game; tests switch it off so their numbers hold still).
 */
export function dayMood(w: World, day: number): VisitorDay {
  if (day <= 0 || !seasons.on(w)) return { mul: 1, kind: 'normal' };
  const seed = (w.season?.seed ?? 0) ^ 0x51ed27;
  const roll = (salt: number) => hash((seed ^ Math.imul(day + 1, 0x85ebca6b) ^ salt) >>> 0);
  const r = roll(1);
  const V = VISITOR_DAYS;
  if (r < V.BUSY_CHANCE) return { mul: V.BUSY, kind: 'busy', reason: V.BUSY_REASONS[Math.floor(roll(2) * V.BUSY_REASONS.length)] };
  if (r < V.BUSY_CHANCE + V.QUIET_CHANCE) return { mul: V.QUIET, kind: 'quiet', reason: V.QUIET_REASONS[Math.floor(roll(3) * V.QUIET_REASONS.length)] };
  return { mul: 1 + (roll(4) * 2 - 1) * V.SPREAD, kind: 'normal' };
}

/** × visitors today from the weekend and the city's mood (the rest is in people.ts and seasons.ts). */
export function todayMul(w: World): number {
  return (isWeekend(w.t) ? VISITOR_DAYS.WEEKEND : 1) * dayMood(w, dayOf(w.t)).mul * city.effects(w).visitors;
}

/** What's pushing today's visitor numbers up or down, for the Finance panel. */
export function todayReasons(w: World): { label: string; mul: number }[] {
  const out: { label: string; mul: number }[] = [];
  const day = dayOf(w.t);
  if (isWeekend(w.t)) out.push({ label: 'Weekend', mul: VISITOR_DAYS.WEEKEND });
  const m = dayMood(w, day);
  if (m.kind !== 'normal') out.push({ label: `${m.kind === 'busy' ? 'Busy' : 'Quiet'} day: ${m.reason}`, mul: m.mul });
  else if (Math.abs(m.mul - 1) >= 0.03) out.push({ label: m.mul > 1 ? 'A bit busier than usual' : 'A bit quieter than usual', mul: m.mul });
  const ph = city.phase(w);
  if (ph !== 'steady') out.push({ label: ph === 'boom' ? 'The city is booming' : 'The city is in a slump', mul: city.effects(w).visitors });
  if (seasons.on(w)) {
    const s = seasons.season(w);
    if (Math.abs(s.visitors - 1) >= 0.03) out.push({ label: s.name, mul: s.visitors });
    const wx = seasons.weather(w);
    if (seasons.trouble(w) && Math.abs(WEATHER[wx].visitors - 1) >= 0.03) out.push({ label: WEATHER[wx].name, mul: WEATHER[wx].visitors });
  }
  const fans = racing.fans(w.site);
  if (fans.raceDay) out.push({ label: 'Race day: your runner brings fans', mul: 1 + fans.raceDay });
  if (fans.party) out.push({ label: 'Celebrating a racing win', mul: 1 + fans.party });
  const buzz = w.reviews.buzz + incidents.visitorBoost(w);
  if (Math.abs(buzz) >= 0.03) out.push({ label: buzz > 0 ? 'Press buzz and events' : 'Bad press', mul: 1 + buzz });
  return out;
}

const nowCaches = new WeakMap<World, { minute: number; size: number; n: number }>();
/** Visitors in the tower right now (on their way in, in a lift, or in a shop or attraction). */
export function inTowerNow(w: World): number {
  const minute = Math.floor(w.t / MIN);
  const c = nowCaches.get(w);
  if (c && minute === c.minute && w.persons.size === c.size) return c.n;
  let n = 0;
  for (const p of w.persons.values()) if (p.kind === 'visitor' && p.where !== 'outside') n++;
  nowCaches.set(w, { minute, size: w.persons.size, n });
  return n;
}

/** Note the busiest moment so far today (checked every game hour). */
export function hourly(w: World) {
  w.ledger.visitorPeak = Math.max(w.ledger.visitorPeak ?? 0, inTowerNow(w));
}

/** A past day's weekday, weather and mood, for the visitors chart. */
export function dayNote(w: World, day: number): string {
  const parts: string[] = [];
  if (isWeekend(at(day, 12))) parts.push('weekend');
  if (seasons.on(w)) parts.push(WEATHER[seasons.weatherOn(w, day)].name.toLowerCase());
  const m = dayMood(w, day);
  if (m.kind !== 'normal') parts.push(`${m.kind}: ${m.reason}`);
  return parts.join(' · ');
}
