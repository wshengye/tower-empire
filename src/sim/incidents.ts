/**
 * Events: decision cards that pop up now and then, and the temporary effects they leave behind.
 * The cards themselves (text, odds, costs, effects) live in data/events.ts; this module picks
 * one that fits the tower, applies the player's choice, plays out delayed outcomes, and answers
 * "is anything boosting / closing / discounting this room right now?" for the rest of the sim.
 */
import { XP } from '../data/levels';
import * as progress from './progress';
import { EMERGENCY, EMERGENCY_DEFS } from '../data/emergencies';
import { EVENTS, EVENT_DEFS, type Effect, type EventDef, type Outcome, type Scope, type Subject } from '../data/events';
import { ROOMS, isFunctionRoom, isHome, isHotelRoom, isOffice, isOutdoor, isTenantRoom, isVenue } from '../data/rooms';
import { tenantById } from '../data/tenants';
import { upgradeById } from '../data/upgrades';
import { DAY, HOUR, dayOf, hourOf, weekdayOf } from './time';
import type { IncidentState, Mod, PendingEvent, Room } from './types';
import { levelName, type World } from './world';
import * as business from './business';
import * as economy from './economy';
import * as emergencies from './emergencies';
import * as people from './people';
import * as units from './units';
import * as hotel from './hotel';
import * as functions from './functions';
import * as security from './security';
import * as seasons from './seasons';
import { SEASONS } from '../data/seasons';
import { GUIDE } from '../data/guide';
import * as brands from './brands';
import * as guide from './guide';
import * as kids from './kids';

export function freshState(w: World): IncidentState {
  return { nextT: w.t + EVENTS.FIRST_DAYS * DAY, mods: [], followUps: [], recent: [], crisisT: w.t + EMERGENCY.FIRST_DAYS * DAY, crises: [] };
}

const byId = (id: string) => EVENT_DEFS.find((e) => e.id === id);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ───────────────────────── temporary effects (read by the rest of the sim) ─────────────────────────
function applies(m: Mod, r: Room): boolean {
  if (m.roomId !== undefined) return m.roomId === r.id;
  if (m.scope === 'tenants') return isTenantRoom(r.kind) && r.status !== 'vacant';
  if (m.scope === 'homes') return isHome(r.kind) && r.status !== 'vacant';
  if (m.scope === 'offices') return isOffice(r.kind) && r.status !== 'vacant';
  if (m.scope === 'floor') return r.level === m.level && (isTenantRoom(r.kind) || isHotelRoom(r.kind)) && r.status !== 'vacant';
  if (m.scope === 'hotel') return isHotelRoom(r.kind);
  if (m.scope === 'near') return Math.abs(r.level - (m.level ?? 0)) <= 1 && isTenantRoom(r.kind) && r.status !== 'vacant';
  if (m.scope === 'venues') return isVenue(r.kind);
  return false;
}
const active = (w: World, kind: Mod['kind']) => w.incidents.mods.filter((m) => m.kind === kind && m.until > w.t);

/** Satisfaction changes from events, as lines for the satisfaction breakdown. */
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  return active(w, 'sat').filter((m) => applies(m, r)).map((m) => ({ label: m.label, value: m.value }));
}
/** Rent changes from events, as fractions of the rent (−0.15 = 15% off). */
export function rentParts(w: World, r: Room): { label: string; value: number }[] {
  return active(w, 'rent').filter((m) => applies(m, r)).map((m) => ({ label: m.label, value: m.value }));
}
/** Extra visitors from events (0.3 = +30%). */
export function visitorBoost(w: World): number {
  return active(w, 'visitors').reduce((t, m) => t + m.value, 0);
}
/** How many more (or fewer) customers pick this venue because of an event. */
export function customerFactor(w: World, r: Room): number {
  if (!w.incidents.mods.length) return 1;
  return active(w, 'customers').filter((m) => applies(m, r)).reduce((f, m) => f * (1 + m.value), 1);
}
/** Extra hotel bookings from events (0.4 = +40%). */
export function bookingBoost(w: World): number {
  return active(w, 'bookings').reduce((t, m) => t + m.value, 0);
}
/** Closed by an event or emergency (a walkout, a private party, a fire, a power cut)? */
export function closedNow(w: World, r: Room): boolean {
  return w.incidents.mods.length > 0 && active(w, 'closed').some((m) => applies(m, r));
}

// ───────────────────────── picking an event ─────────────────────────
const DINING = new Set(['restaurant', 'fineDining', 'foodCourt', 'bar', 'rooftopBar', 'noodleBar', 'trattoria', 'sushiBar', 'steakhouse', 'koreanBbq', 'curryHouse', 'dimSum', 'thaiKitchen']);

export function weighted<T>(w: World, items: { v: T; wt: number }[]): T | null {
  const total = items.reduce((t, i) => t + i.wt, 0);
  if (total <= 0) return null;
  let pick = w.rng.next() * total;
  for (const i of items) { pick -= i.wt; if (pick <= 0) return i.v; }
  return items[items.length - 1].v;
}

/** The loudest neighbour of a home or office (same floor either side, or directly above/below). */
function noiseSource(w: World, r: Room): Room | null {
  let best: Room | null = null, bn = 3.5;
  const look = (id: number | undefined, f: number) => {
    const o = id ? w.rooms.get(id) : undefined;
    if (!o || o.id === r.id || o.status === 'vacant') return;
    const n = ROOMS[o.kind].noise * f;
    if (n > bn) { bn = n; best = o; }
  };
  const g = w.grid.get(r.level);
  for (const x of [r.x - 1, r.x + r.w]) look(g?.get(x) ?? 0, 1);
  for (const dl of [-1, 1]) {
    const gg = w.grid.get(r.level + dl);
    if (gg) for (let x = r.x; x < r.x + r.w; x++) look(gg.get(x), 0.5);
  }
  return best;
}

function findSubject(w: World, s: Subject): { room?: Room; other?: Room } | null {
  const rooms = [...w.rooms.values()];
  const pick = (items: { v: Room; wt: number }[]) => { const r = weighted(w, items); return r ? { room: r } : null; };
  switch (s) {
    case 'tower': return {};
    case 'lobby': { const l = rooms.find((r) => r.kind === 'lobby' && r.level === 0); return l ? { room: l } : null; }
    case 'noisyNeighbour': {
      const c: { v: { room: Room; other: Room }; wt: number }[] = [];
      for (const r of rooms) {
        if (!isTenantRoom(r.kind) || r.status !== 'occupied' || !ROOMS[r.kind].noiseSensitivity) continue;
        if (units.installed(r).some((u) => u.noise)) continue; // already soundproofed
        const o = noiseSource(w, r);
        if (o) c.push({ v: { room: r, other: o }, wt: 1 });
      }
      return weighted(w, c);
    }
    case 'unhappyTenant': return pick(rooms.filter((r) => isTenantRoom(r.kind) && r.status === 'occupied' && r.sat < 62).map((r) => ({ v: r, wt: 70 - r.sat })));
    case 'runTeam': return pick(rooms.filter((r) => business.isRun(r) && business.staffOf(w, r.id).length >= 2).map((r) => ({ v: r, wt: 1 })));
    case 'foodVenue': return pick(rooms.filter((r) => ROOMS[r.kind].category === 'food' && isVenue(r.kind) && r.status !== 'vacant' && !r.noAccess).map((r) => ({ v: r, wt: 1 + (r.dirt ?? 0) / 20 })));
    case 'dining': return pick(rooms.filter((r) => DINING.has(r.kind) && r.status !== 'vacant' && !r.noAccess).map((r) => ({ v: r, wt: 1 })));
    case 'vacantHome': return pick(rooms.filter((r) => isHome(r.kind) && r.status === 'vacant' && !r.noAccess && !r.closed).map((r) => ({ v: r, wt: 1 + r.level / 10 })));
    case 'basementRoom': return pick(rooms.filter((r) => r.level < 0 && (isTenantRoom(r.kind) || isVenue(r.kind)) && r.status !== 'vacant' && !r.noAccess).map((r) => ({ v: r, wt: 1 })));
    case 'outdoorPlace': return pick(rooms.filter((r) => isOutdoor(r.kind) && r.status !== 'vacant' && !r.noAccess && !seasons.closedForSeason(w, r.kind)).map((r) => ({ v: r, wt: 1 })));
    case 'shop': return pick(rooms.filter((r) => ROOMS[r.kind].category === 'retail' && isVenue(r.kind) && r.status !== 'vacant' && !r.noAccess).map((r) => ({ v: r, wt: 1 })));
    case 'office': return pick(rooms.filter((r) => isOffice(r.kind) && r.status === 'occupied' && !r.noAccess).map((r) => ({ v: r, wt: 1 })));
    case 'startupOffice': return pick(rooms.filter((r) => isOffice(r.kind) && r.status === 'occupied' && r.tenant === 'startup').map((r) => ({ v: r, wt: 1 })));
    case 'freeSuite':
      if (!hotel.frontDesks(w).length) return null;
      return pick(rooms.filter((r) => hotel.bookable(r)).map((r) => ({ v: r, wt: (r.kind === 'hotelSuite' ? 6 : 1) * (1 + Math.max(0, r.level) / 20) })));
    case 'partyRoom': return pick(rooms.filter((r) => isHotelRoom(r.kind) && r.checkedIn && r.occupants.length).map((r) => ({ v: r, wt: r.kind === 'hotelSuite' ? 4 : 1 })));
    case 'hotelBlock':
      if (!hotel.frontDesks(w).length || rooms.filter((r) => hotel.bookable(r)).length < 6) return null;
      return {};
    case 'fnRoomFree': return pick(rooms.filter((r) => (r.kind === 'conferenceRoom' || r.kind === 'ballroom') && !r.closed && !r.noAccess && freeWeekdays(w, r, 3).length >= 3).map((r) => ({ v: r, wt: 1 })));
    case 'arenaFree': return pick(rooms.filter((r) => r.kind === 'skyArena' && !r.noAccess && freeDays(w, r, [4, 5], 1).length).map((r) => ({ v: r, wt: 1 })));
    case 'guideVenue': { const r = guide.pick(w); return r ? { room: r } : null; }
    case 'vacantFood': return pick(rooms.filter((r) => brands.isFood(r.kind) && r.status === 'vacant' && r.mode !== 'run' && !r.closed && !r.noAccess && r.w >= 5).map((r) => ({ v: r, wt: r.w })));
    case 'familyHome': return pick(rooms.filter((r) => kids.hasKids(r) && r.status === 'occupied' && !r.noAccess).map((r) => ({ v: r, wt: kids.kidsIn(r) })));
    case 'kidsPlace': return pick(rooms.filter((r) => (r.kind === 'playground' || r.kind === 'kidsClub' || r.kind === 'school') && r.status !== 'vacant' && !r.noAccess && !seasons.closedForSeason(w, r.kind)).map((r) => ({ v: r, wt: 1 })));
    case 'expoFree': return pick(rooms.filter((r) => r.kind === 'expoHall' && !r.noAccess && freeDays(w, r, [0, 1, 2, 3, 4, 5, 6], 2).length >= 2).map((r) => ({ v: r, wt: 1 })));
  }
}

/** The next `n` days on these weekdays (0 = Monday; from tomorrow, within 10 days) with nothing booked in this room. */
function freeDays(w: World, r: Room, weekdays: number[], n: number): number[] {
  const out: number[] = [];
  const today = dayOf(w.t);
  for (let d = today + 1; d <= today + 10 && out.length < n; d++) if (weekdays.includes(weekdayOf(d * DAY)) && !functions.onDay(w, r.id, d)) out.push(d);
  return out;
}

/** The next `n` weekdays (from tomorrow, within 10 days) with nothing booked in this function room. */
function freeWeekdays(w: World, r: Room, n: number): number[] {
  const out: number[] = [];
  const today = dayOf(w.t);
  for (let d = today + 1; d <= today + 10 && out.length < n; d++) if (weekdayOf(d * DAY) < 5 && !functions.onDay(w, r.id, d)) out.push(d);
  return out;
}

function meetsMin(w: World, def: EventDef): boolean {
  const m = def.min;
  if (!m) return true;
  if (m.stars && w.stars < m.stars) return false;
  if (m.floors && w.floorsAbove < m.floors) return false;
  if (m.tenants && [...w.rooms.values()].filter((r) => isTenantRoom(r.kind) && r.status === 'occupied').length < m.tenants) return false;
  // venues the tower has (open or not right now) that visitors come for
  if (m.venues && [...w.rooms.values()].filter((r) => isVenue(r.kind) && ROOMS[r.kind].draw > 0 && r.status !== 'vacant' && !r.noAccess).length < m.venues) return false;
  return true;
}

/** Money multiplier: event amounts are written for a tower earning MONEY_BASE a day. */
export function moneyScale(w: World): number {
  const days = w.stats.slice(-3);
  const income = days.length ? days.reduce((t, d) => t + d.income, 0) / days.length : 0;
  return clamp(income / EVENTS.MONEY_BASE, EVENTS.MONEY_SCALE[0], EVENTS.MONEY_SCALE[1]);
}

/** Round to a tidy amount ($10s, $50s or $100s). */
export function tidy(v: number): number {
  const a = Math.abs(v), step = a < 1000 ? 10 : a < 10000 ? 50 : 100;
  return Math.sign(v) * Math.round(a / step) * step;
}

// ───────────────────────── text ─────────────────────────
function who(r?: Room): string {
  const t = tenantById(r?.tenant);
  if (!t) return 'your tenant';
  return `the ${t.id === 'retirees' ? 'retired couple' : t.name.toLowerCase()}`;
}
export function place(r?: Room): string {
  if (!r) return 'the tower';
  if (r.kind === 'lobby') return 'the lobby';
  return brands.placeName(r);
}
function dirtWord(d: number): string {
  return d < 10 ? 'spotless' : d < 30 ? 'fairly clean' : d < 55 ? 'a bit grubby' : 'filthy';
}
function fill(text: string, w: World, subject?: Room, other?: Room): string {
  const d = subject ? (subject.kind === 'lobby' ? w.hallDirt.get(0) ?? 0 : subject.dirt ?? 0) : 0;
  return text
    .replace(/\{Who\}/g, cap(who(subject))).replace(/\{who\}/g, who(subject))
    .replace(/\{Place\}/g, cap(place(subject))).replace(/\{place\}/g, place(subject))
    .replace(/\{Other\}/g, cap(place(other))).replace(/\{other\}/g, place(other))
    .replace(/\{dirt\}/g, dirtWord(d))
    .replace(/\{chef\}/g, guide.chefFor(w, subject)).replace(/\{guide\}/g, GUIDE.NAME);
}

// ───────────────────────── the flow ─────────────────────────
/** Each game hour: tidy up old effects, play out delayed outcomes, and maybe start an event. */
export function hourly(w: World) {
  const s = w.incidents;
  if (s.mods.some((m) => m.until <= w.t)) { s.mods = s.mods.filter((m) => m.until > w.t); w.stateVersion++; }
  for (const f of s.followUps.filter((f) => f.t <= w.t)) followUp(w, f);
  s.followUps = s.followUps.filter((f) => f.t > w.t);
  if (s.pending || w.cardTower || w.t < s.nextT || s.crises.length) return;
  if (!progress.has(w, 'events')) return; // from ★2
  const h = hourOf(w.t);
  if (h < EVENTS.HOURS[0] || h >= EVENTS.HOURS[1]) return;
  start(w);
}

/** Start an event now (or a particular one, for testing). Returns false if nothing fits the tower. */
export function start(w: World, only?: string): boolean {
  const s = w.incidents;
  // the food guide's inspector takes the next event slot when a visit is due
  if (!only && guide.due(w) && start(w, 'guideVisit')) { guide.scheduled(w); return true; }
  const options: { v: { def: EventDef; room?: Room; other?: Room }; wt: number }[] = [];
  for (const def of EVENT_DEFS) {
    if (only ? def.id !== only : s.recent.includes(def.id)) continue;
    // weather cards need the right weather, seasonal ones their season; festivals only come when the season sends them
    if (!only && !seasons.cardFits(w, def)) continue;
    if (!meetsMin(w, def)) continue;
    if (def.crime && !progress.has(w, 'theft')) continue; // thefts from ★3
    const subj = findSubject(w, def.subject);
    // a card asked for by name (the food guide's visit, a test) comes up even if it never comes up at random
    if (subj) options.push({ v: { def, ...subj }, wt: only ? 1 : def.crime ? def.weight * security.crimeMul(w) : def.weight });
  }
  const got = weighted(w, options);
  if (!got) { s.nextT = w.t + DAY; return false; }
  const { def, room, other } = got;
  const scale = moneyScale(w);
  const pending: PendingEvent = {
    id: def.id, t: w.t, subject: room?.id, other: other?.id, scale,
    text: fill(def.text, w, room, other),
    // options that need a room (e.g. a Security HQ) only show when you have one; `ref` keeps their place in the data
    choices: def.choices.map((c, ref) => ({ c, ref })).filter(({ c }) => !c.needs || [...w.rooms.values()].some((r) => r.kind === c.needs && !r.noAccess))
      .map(({ c, ref }) => ({ label: fill(c.label, w, room, other), hint: c.hint, cost: c.cost ? (c.exact ? c.cost : tidy(c.cost * scale)) : 0, ref })),
    focus: room ? { level: room.level, x: room.x + room.w / 2 } : undefined,
  };
  s.pending = pending;
  s.recent = [...s.recent, def.id].slice(-EVENTS.NO_REPEAT);
  s.nextT = w.t + w.rng.range(EVENTS.EVERY_DAYS[0], EVENTS.EVERY_DAYS[1]) * DAY;
  w.emit('event', pending);
  return true;
}

/** What the card's header shows: an event's or an emergency's emoji, title and tag. */
export function cardHead(p: PendingEvent): { emoji: string; title: string; tag: string } | null {
  if (p.crisis !== undefined) {
    const d = EMERGENCY_DEFS.find((e) => e.id === p.id);
    return d ? { emoji: d.emoji, title: d.title, tag: 'Emergency' } : null;
  }
  const d = byId(p.id);
  return d ? { emoji: d.emoji, title: d.title, tag: d.kind } : null;
}

/** Can the player afford this option? */
export function canChoose(w: World, i: number): boolean {
  const c = w.incidents.pending?.choices[i];
  return !!c && (c.cost <= 0 || w.funds >= c.cost);
}

/** The player picked option i: pay for it, roll the outcome, and apply it now or later. */
export function choose(w: World, i: number) {
  const s = w.incidents, p = s.pending;
  if (!p || p.result || !canChoose(w, i)) return;
  if (p.crisis !== undefined) { emergencies.choose(w, p, i); return; }
  const ci = p.choices[i].ref ?? i;
  const def = byId(p.id), c = def?.choices[ci];
  if (!def || !c) { s.pending = undefined; return; }
  const cost = p.choices[i].cost;
  if (cost > 0) w.charge(cost, 'Events');
  progress.gain(w, XP.EVENT, 'Decision made');
  const subject = p.subject !== undefined ? w.rooms.get(p.subject) : undefined;
  const other = p.other !== undefined ? w.rooms.get(p.other) : undefined;
  const o = roll(w, c.outcomes, subject);
  const costLine = cost > 0 ? [`−$${cost.toLocaleString()}`] : [];
  if (!o) { p.result = { text: 'Nothing came of it.', lines: costLine }; return; }
  if (o.delayHours) {
    s.followUps.push({ t: w.t + o.delayHours * HOUR, id: p.id, choice: ci, outcome: c.outcomes.indexOf(o), subject: p.subject, other: p.other, scale: p.scale });
    const when = o.delayHours >= 36 ? `in ${Math.round(o.delayHours / 24)} days` : o.delayHours >= 20 ? 'tomorrow' : 'later today';
    p.result = { text: `Done. You'll hear how it went ${when}.`, lines: costLine, later: true };
  } else {
    p.result = { text: fill(o.text, w, subject, other), lines: [...costLine, ...apply(w, def, o, p.scale, subject, other)] };
  }
  w.stateVersion++;
  w.emit('changed');
}

/** The player read the result: back to the tower. */
export function dismiss(w: World) {
  w.incidents.pending = undefined;
  w.emit('changed');
}

function roll(w: World, outcomes: Outcome[], subject?: Room): Outcome | null {
  const d = subject ? (subject.kind === 'lobby' ? w.hallDirt.get(0) ?? 0 : subject.dirt ?? 0) : 0;
  const fit = outcomes.filter((o) => (o.dirtBelow === undefined || d < o.dirtBelow) && (o.dirtAtLeast === undefined || d >= o.dirtAtLeast));
  return weighted(w, fit.map((o) => ({ v: o, wt: o.chance })));
}

function followUp(w: World, f: { id: string; choice: number; outcome: number; subject?: number; other?: number; scale: number }) {
  const def = byId(f.id);
  const o = def?.choices[f.choice]?.outcomes[f.outcome];
  if (!def || !o) return;
  const subject = f.subject !== undefined ? w.rooms.get(f.subject) : undefined;
  const other = f.other !== undefined ? w.rooms.get(f.other) : undefined;
  const lines = apply(w, def, o, f.scale, subject, other);
  const verdict = lastVerdict;
  const bad = verdict < 0 || o.effects.some((e) => ('money' in e && e.money < 0) || ('rep' in e && e.rep < 0) || ('sat' in e && e.sat < 0) || 'leave' in e || 'quit' in e);
  const good = verdict > 0 || o.effects.some((e) => ('money' in e && e.money > 0) || ('rep' in e && e.rep > 0) || ('sat' in e && e.sat > 0));
  w.notify(bad ? 'warn' : good ? 'good' : 'info', `${def.emoji} ${def.title}: ${fill(o.text, w, subject, other)}${lines.length ? ` (${lines.join(', ')})` : ''}`,
    subject ? { roomId: subject.id, focus: { level: subject.level, x: subject.x + subject.w / 2 } } : {});
}

// ───────────────────────── effects ─────────────────────────
function scopeText(on: Scope, subject?: Room, other?: Room): string {
  switch (on) {
    case 'subject': return place(subject);
    case 'other': return place(other);
    case 'floor': return subject ? `everyone on ${levelName(subject.level)}` : 'the floor';
    case 'tenants': return 'all homes and offices';
    case 'homes': return 'all residents';
    case 'offices': return 'all offices';
  }
}

function modTarget(on: Scope, subject?: Room, other?: Room): Pick<Mod, 'roomId' | 'scope' | 'level'> | null {
  if (on === 'subject') return subject ? { roomId: subject.id } : null;
  if (on === 'other') return other ? { roomId: other.id } : null;
  if (on === 'floor') return subject ? { scope: 'floor', level: subject.level } : null;
  return { scope: on };
}

const signed = (v: number, unit = '') => `${v >= 0 ? '+' : '−'}${Math.abs(v)}${unit}`;
const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
const daysText = (d: number) => `${d} day${d === 1 ? '' : 's'}`;

/** The last food-guide verdict an outcome gave (+ a spoon won, − one lost), so the follow-up message is coloured to match. */
let lastVerdict = 0;

/** Apply an outcome's effects; returns a short line for each, for the result card. */
function apply(w: World, def: EventDef, o: Outcome, scale: number, subject?: Room, other?: Room): string[] {
  const lines: string[] = [];
  lastVerdict = 0;
  const label = def.title;
  const mod = (m: Omit<Mod, 'label'>) => w.incidents.mods.push({ ...m, label });
  for (const e of o.effects as Effect[]) {
    if ('money' in e) {
      const v = tidy(e.money * scale);
      if (v >= 0) { w.funds += v; w.income('Events', v); } else w.charge(-v, 'Events');
      lines.push(`${v >= 0 ? '+' : '−'}$${Math.abs(v).toLocaleString()}`);
    } else if ('rep' in e) {
      w.reputation = clamp(w.reputation + e.rep, 0, 100);
      lines.push(`Reputation ${signed(e.rep)}`);
    } else if ('sat' in e) {
      const tg = modTarget(e.on, subject, other);
      if (!tg) continue;
      mod({ kind: 'sat', value: e.sat, until: w.t + e.days * DAY, ...tg });
      lines.push(`Happiness ${signed(e.sat)} for ${daysText(e.days)} (${scopeText(e.on, subject, other)})`);
    } else if ('rent' in e) {
      const tg = modTarget(e.on, subject, other);
      if (!tg) continue;
      mod({ kind: 'rent', value: e.rent, until: w.t + e.days * DAY, ...tg });
      lines.push(`Rent ${pct(e.rent)} for ${daysText(e.days)} (${scopeText(e.on, subject, other)})`);
    } else if ('visitors' in e) {
      mod({ kind: 'visitors', value: e.visitors, until: w.t + e.days * DAY });
      lines.push(`Visitors ${pct(e.visitors)} for ${daysText(e.days)}`);
    } else if ('customers' in e) {
      const r = e.on === 'other' ? other : subject;
      if (!r) continue;
      mod({ kind: 'customers', value: e.customers, until: w.t + e.days * DAY, roomId: r.id });
      lines.push(`Customers ${pct(e.customers)} for ${daysText(e.days)} (${place(r)})`);
    } else if ('closed' in e) {
      if (!subject) continue;
      mod({ kind: 'closed', value: 1, until: w.t + e.closed * HOUR, roomId: subject.id });
      lines.push(`${cap(place(subject))} closed for ${e.closed} hours`);
    } else if ('dirt' in e) {
      if (e.on === 'lobby') w.hallDirt.set(0, Math.min(100, (w.hallDirt.get(0) ?? 0) + e.dirt));
      else if (subject) subject.dirt = Math.min(100, (subject.dirt ?? 0) + e.dirt);
      lines.push(`${e.on === 'lobby' ? 'The lobby' : cap(place(subject))} got dirty`);
    } else if ('clean' in e) {
      if (!subject) continue;
      if (subject.kind === 'lobby') w.hallDirt.set(subject.level, 0); else subject.dirt = 0;
      lines.push(`${cap(place(subject))} cleaned`);
    } else if ('leave' in e) {
      if (!subject || subject.status !== 'occupied') continue;
      economy.vacate(w, subject, 'tenants moved out.');
      lines.push(`Tenant left ${place(subject)}`);
    } else if ('quit' in e) {
      if (!subject) continue;
      const team = business.staffOf(w, subject.id);
      if (!team.length) continue;
      const s = team[Math.floor(w.rng.next() * team.length)];
      business.fire(w, s.id, false);
      lines.push(`${s.name} quit`);
    } else if ('raise' in e) {
      if (!subject) continue;
      for (const s of business.staffOf(w, subject.id)) { s.wage = Math.round(s.wage * (1 + e.raise) * 100) / 100; s.wants = Math.max(s.wants ?? 0, s.wage); }
      lines.push(`Wages ${pct(e.raise)} (${place(subject)})`);
    } else if ('upgrade' in e) {
      const u = upgradeById(e.upgrade);
      if (!subject || !u || subject.upgrades?.includes(u.id)) continue;
      (subject.upgrades ??= []).push(u.id);
      lines.push(`${u.name} installed in ${place(subject)}`);
    } else if ('hotelRating' in e) {
      w.hotel.rating = clamp(w.hotel.rating + e.hotelRating, 0, 100);
      lines.push(`Guest rating ${signed(e.hotelRating)}`);
    } else if ('bookings' in e) {
      mod({ kind: 'bookings', value: e.bookings, until: w.t + e.days * DAY, scope: 'hotel' });
      lines.push(`Hotel bookings ${pct(e.bookings)} for ${daysText(e.days)}`);
    } else if ('vip' in e) {
      if (!subject || !hotel.bookable(subject)) continue;
      hotel.book(w, subject, e.vip);
      lines.push(`${cap(place(subject))} booked for ${e.vip} night${e.vip === 1 ? '' : 's'}`);
    } else if ('block' in e) {
      const free = [...w.rooms.values()].filter((r) => hotel.bookable(r)).sort((a, b) => a.level - b.level || a.x - b.x).slice(0, e.block);
      for (const r of free) { r.rateMul = e.rate; hotel.book(w, r, e.nights); }
      if (free.length) lines.push(`${free.length} hotel rooms booked for ${e.nights} nights${e.rate < 1 ? ` at ${Math.round((1 - e.rate) * 100)}% off` : ''}`);
    } else if ('checkout' in e) {
      if (!subject || !subject.occupants.length) continue;
      hotel.throwOut(w, subject);
      lines.push(`The guests in ${place(subject)} were asked to leave`);
    } else if ('fnBook' in e) {
      if (!subject || !isFunctionRoom(subject.kind)) continue;
      const type = functions.typeOf(subject.kind === 'ballroom' ? 'conference' : 'training');
      const days = freeWeekdays(w, subject, e.fnBook);
      const booked = days.map((d) => functions.book(w, subject, d, { type, feeMul: e.fee, deal: true, quiet: true })).filter((b) => !!b);
      if (booked.length) lines.push(`${booked.length} day${booked.length === 1 ? '' : 's'} booked in ${place(subject)} (${days.map((d) => functions.dayLabel(w, d)).join(', ')}), $${booked.reduce((t, b) => t + b.fee, 0).toLocaleString()} in all`);
    } else if ('show' in e) {
      if (!subject || !isFunctionRoom(subject.kind)) continue;
      const type = functions.typeOf(e.show);
      if (!type) continue;
      // the first free day that suits the show (a concert wants a Friday or Saturday night)
      const best = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => type.days[b] - type.days[a]).filter((d) => type.days[d] > 0);
      const day = freeDays(w, subject, best.slice(0, 2), 1)[0] ?? freeDays(w, subject, best, 1)[0];
      if (day === undefined) continue;
      const b = functions.book(w, subject, day, { type, feeMul: e.fee, deal: true, quiet: true, crowd: e.crowd });
      if (b) lines.push(`${type.emoji} ${b.name} booked in ${place(subject)} for ${functions.dayLabel(w, day)}: ${b.guests} guests, $${b.fee.toLocaleString()}`);
    } else if ('festival' in e) {
      const f = def.festival ? SEASONS[def.festival].festival : seasons.season(w).festival;
      seasons.startFestival(w, e.festival);
      lines.push(`${f.name}: decorations up and festival crowds for ${daysText(e.festival)}`);
    } else if ('inspect' in e) {
      if (!subject) continue;
      const v = guide.inspect(w, subject, e.inspect);
      lastVerdict = v.delta;
      lines.push(...v.lines);
    } else if ('quality' in e) {
      if (!subject) continue;
      mod({ kind: 'quality', value: e.quality, until: w.t + e.days * DAY, roomId: subject.id });
      lines.push(`Food quality ${signed(e.quality)} for ${daysText(e.days)} (${place(subject)})`);
    } else if ('spoons' in e) {
      if (!subject) continue;
      const line = guide.loseSpoon(w, subject);
      if (line) { lines.push(line); lastVerdict = -1; }
    } else if ('chef' in e) {
      if (!subject || subject.status !== 'vacant') continue;
      const chef = guide.chefFor(w, subject);
      subject.status = 'occupied'; subject.lowDays = 0; subject.tripScore = 80; subject.waitAvg = undefined; subject.travelOver = undefined;
      subject.customersToday = 0; subject.customersYesterday = 0;
      brands.onLease(w, subject, 4, chef, true);
      subject.sat = economy.computeSat(w, subject).total;
      w.stateVersion++; w.version++;
      lines.push(`${chef} opened ${subject.brand?.name ?? 'a restaurant'} on ${levelName(subject.level)}`);
    } else if ('lease' in e) {
      if (!subject || subject.status !== 'vacant') continue;
      subject.status = 'occupied'; subject.lowDays = 0; subject.tripScore = 80; subject.waitAvg = undefined; subject.travelOver = undefined;
      subject.tenant = units.pickTenant(w, subject)?.id;
      brands.onLease(w, subject, undefined, undefined, true);
      people.createOccupants(w, subject);
      subject.sat = economy.computeSat(w, subject).total;
      lines.push(`${cap(place(subject))} is let`);
    }
  }
  return lines;
}
