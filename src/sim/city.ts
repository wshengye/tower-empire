/**
 * The city (numbers in data/city.ts): its booms and slumps, which the Metro Ledger sees coming a few
 * days ahead, and the planning permission a tower needs to go very tall.
 *
 * The business cycle is worked out from the site's seed, day by day, so the forecast is always the
 * same and nothing needs saving. Every tower on a site shares it (it's one city).
 */
import { CITY, type Phase, type PhaseEffects } from '../data/city';
import { isHome, isOffice } from '../data/rooms';
import { dayOf } from './time';
import { hash } from './rng';
import type { Room } from './types';
import type { World } from './world';
import * as progress from './progress';

const E = CITY.ECONOMY, P = CITY.PLANNING;

// ───────────────────────── booms and slumps ─────────────────────────
export interface Spell { phase: 'boom' | 'slump'; start: number; end: number; headline: string; warning: string }

export const economyOn = (w: World) => progress.has(w, 'economy');

function seedOf(w: World): number {
  const root = w.host ?? w;
  return ((root.season?.seed ?? 0) ^ 0xc17ec0de) >>> 0;
}

/** The boom or slump in one chapter of the cycle, if any. */
function spellIn(w: World, chapter: number): Spell | null {
  if (chapter < 0) return null;
  const seed = seedOf(w);
  const roll = (salt: number) => hash((seed ^ Math.imul(chapter + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0);
  const r = roll(1);
  const phase = r < E.BOOM_CHANCE ? 'boom' : r < E.BOOM_CHANCE + E.SLUMP_CHANCE ? 'slump' : null;
  if (!phase) return null;
  const start = chapter * E.CHAPTER_DAYS + E.START[0] + Math.floor(roll(2) * (E.START[1] - E.START[0] + 1));
  if (start < E.FIRST_DAY) return null;
  const len = E.LENGTH[0] + Math.floor(roll(3) * (E.LENGTH[1] - E.LENGTH[0] + 1));
  const H = E.HEADLINES[phase], Wn = E.WARNINGS[phase];
  return { phase, start, end: start + len, headline: H[Math.floor(roll(4) * H.length)], warning: Wn[Math.floor(roll(5) * Wn.length)] };
}

/** The boom or slump on a day (null: a steady day, or before ★3). */
export function spellOn(w: World, day: number): Spell | null {
  if (!economyOn(w)) return null;
  const ch = Math.floor(day / E.CHAPTER_DAYS);
  for (const c of [ch, ch - 1]) {
    const s = spellIn(w, c);
    if (s && day >= s.start && day < s.end) return s;
  }
  return null;
}

export const phase = (w: World): Phase => spellOn(w, dayOf(w.t))?.phase ?? 'steady';
export const effects = (w: World): PhaseEffects => E.EFFECTS[phase(w)];

/** Today's spell, and the next one the paper can already see (within WARN_DAYS). */
export function outlook(w: World): { now: Spell | null; next: Spell | null; inDays: number } {
  const d = dayOf(w.t);
  const now = spellOn(w, d);
  for (let k = 1; k <= E.WARN_DAYS; k++) {
    const s = spellOn(w, d + k);
    if (s && (!now || s.start !== now.start)) return { now, next: s, inDays: s.start - d };
  }
  return { now, next: null, inDays: 0 };
}

/** Home or office rent × in a boom or slump. */
export function rentMul(w: World, r: Room): number {
  const e = effects(w);
  return isOffice(r.kind) ? e.rentOffice : isHome(r.kind) ? e.rentHome : 1;
}

const pctText = (m: number) => `${m >= 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`;

/** What a boom or slump does, in a line. */
export function effectText(p: 'boom' | 'slump'): string {
  const e = E.EFFECTS[p];
  return `office rents ${pctText(e.rentOffice)}, home rents ${pctText(e.rentHome)}, tenants ${p === 'boom' ? 'move in faster' : 'slower to sign'}, visitors ${pctText(e.visitors)}`;
}

/** Each new day (first tower only): the paper's forecast, and the start and end of a spell. */
export function daily(w: World) {
  if (w.host || !economyOn(w)) return;
  const d = dayOf(w.t);
  const now = spellOn(w, d), was = spellOn(w, d - 1);
  const paper = `📰 ${E.PAPER}`;
  if (now && now.start === d) {
    w.notify(now.phase === 'boom' ? 'good' : 'warn', `${paper}: "${now.headline}". The city is in a ${now.phase} for about ${now.end - now.start} days: ${effectText(now.phase)}.`, {});
  } else if (was && was.end === d) {
    w.notify('info', `${paper}: the ${was.phase} is over. Rents, tenants and visitors are back to normal.`, {});
  }
  const ahead = spellOn(w, d + E.WARN_DAYS);
  if (ahead && ahead.start === d + E.WARN_DAYS) {
    const tip = ahead.phase === 'slump'
      ? 'Fill empty units and sign tenants now: in a slump they\'re slow to sign, and office rents fall.'
      : 'A good time to have units ready to let: tenants sign faster and office rents rise.';
    w.notify('info', `${paper}: "${ahead.warning}". A ${ahead.phase} is expected in about ${E.WARN_DAYS} days. ${tip} (Press panel)`, {});
  }
}

// ───────────────────────── planning permission ─────────────────────────
export const planningOn = (w: World) => !w.sandbox && progress.has(w, 'planning');

/** How many floors planning permission allows (Infinity: no limit but your star rank). */
export function permitFloors(w: World): number {
  if (!planningOn(w)) return Infinity;
  const n = w.permits;
  return n <= 0 ? P.FREE_FLOORS : P.TIERS[Math.min(n, P.TIERS.length) - 1];
}

/** Permits a tower of this many floors needs (for old saves, which keep every floor they have). */
export function permitsFor(floors: number): number {
  if (floors <= P.FREE_FLOORS) return 0;
  const i = P.TIERS.findIndex((t) => floors <= t);
  return i < 0 ? P.TIERS.length : i + 1;
}

export type BenefitId = 'plaza' | 'affordable' | 'transit';
export interface Benefit { id: BenefitId; label: string; met: boolean; text: string; progress: number }

/** The public benefits the city counts, and how close you are to each. */
export function benefits(w: World): Benefit[] {
  let plaza = 0, homes = 0, low = 0, transit = false;
  for (const r of w.rooms.values()) {
    if (r.level === 0 && P.PLAZA_KINDS.includes(r.kind)) plaza += r.w;
    if (isHome(r.kind)) { homes++; if (r.tier === 0) low++; }
    if ((r.kind === 'metro' && (r.upgrades?.length ?? 0) > 0) || r.kind === 'dronePort') transit = true;
  }
  const needLow = Math.max(P.AFFORDABLE_MIN, Math.ceil(homes * P.AFFORDABLE_SHARE));
  return [
    { id: 'plaza', label: 'A public plaza', met: plaza >= P.PLAZA_TILES, text: `${plaza} of ${P.PLAZA_TILES} tiles of park, playground or dog run by the street`, progress: Math.min(1, plaza / P.PLAZA_TILES) },
    { id: 'affordable', label: 'Affordable homes', met: low >= needLow, text: `${low} of ${needLow} homes at Low rent`, progress: Math.min(1, low / needLow) },
    { id: 'transit', label: 'A transit upgrade', met: transit, text: transit ? 'Done' : 'Upgrade a Metro Station, or build a Drone Port', progress: transit ? 1 : 0 },
  ];
}

export interface NextPermit { tier: number; floors: number; fee: number; need: number; have: number }
export function nextPermit(w: World): NextPermit | null {
  const n = w.permits;
  if (n >= P.TIERS.length) return null;
  return { tier: n + 1, floors: P.TIERS[n], fee: P.FEES[n], need: n + 1, have: benefits(w).filter((b) => b.met).length };
}

export const floorsText = (n: number) => (Number.isFinite(n) ? `${n} floors` : 'any height');

export function cannotApply(w: World): string | null {
  if (!planningOn(w)) return 'Planning permission starts at ★3';
  const nx = nextPermit(w);
  if (!nx) return 'You have every permit';
  if (nx.have < nx.need) return `The city wants ${nx.need === 3 ? 'all three' : nx.need === 2 ? 'any two' : 'one'} of these first`;
  if (nx.fee > w.funds) return 'Not enough funds';
  return null;
}

/** Apply for the next permit: granted on the spot if the city's conditions are met. Null, or why not. */
export function apply(w: World): string | null {
  const why = cannotApply(w);
  if (why) return why;
  const nx = nextPermit(w)!;
  w.charge(nx.fee, 'Planning');
  w.permits = nx.tier;
  w.notify('good', `Planning permission granted: this tower can now rise to ${floorsText(nx.floors)}, as your star rank allows.`, {});
  w.stateVersion++;
  return null;
}
