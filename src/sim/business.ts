/**
 * Businesses: leasing a shop or restaurant to a tenant, or running it yourself.
 *
 *  Leased:  the tenant pays rent every day. It rises with their footfall and the tower's prestige.
 *  Run:     you hire named staff, set menu prices and keep revenue − expenses:
 *           wages (paid for every opening hour), stock for what you sell, utilities and supplies.
 *
 * Serving: staff on duty give the business a serving speed (customers per hour). Customers who
 * arrive when everyone is busy are turned away. Prices above the fair price sell less and keep
 * people away; below it sells more. Tunables are in data/business.ts.
 */
import { RENT_TIERS } from '../data/balance';
import { spendShare as spendShareOf } from './triptime';
import { BUSINESS, PRICING, STAFF, type BusinessDef, type MenuItem, type RoleDef } from '../data/business';
import { ROOMS, isVenue } from '../data/rooms';
import { randomName } from './names';
import { Rng } from './rng';
import { DAY, HOUR, dayOf, hourOf, isWeekend } from './time';
import type { BizDay, Room, Staff } from './types';
import type { World } from './world';
import * as people from './people';
import * as units from './units';
import * as upg from './upgrades';
import * as structure from './structure';
import * as incidents from './incidents';
import * as seasons from './seasons';
import { CARGO } from '../data/cargo';
import * as brands from './brands';
import * as guide from './guide';

export const emptyDay = (): BizDay => ({ revenue: 0, stock: 0, wages: 0, utilities: 0, served: 0, lost: 0, noSale: 0, sold: {} });

export const bizDef = (r: Room): BusinessDef | undefined => BUSINESS[r.kind];
export const isRun = (r: Room) => r.mode === 'run' && !!BUSINESS[r.kind];
export const canRun = (r: Room) => isVenue(r.kind) && !!BUSINESS[r.kind];
export const profitOf = (d: BizDay | undefined) => (d ? d.revenue - d.stock - d.wages - d.utilities : 0);

// ───────────────────────── staff ─────────────────────────
export function staffOf(w: World, roomId: number): Staff[] {
  const out: Staff[] = [];
  for (const s of w.staff.values()) if (s.roomId === roomId) out.push(s);
  return out.sort((a, b) => a.id - b.id);
}

/** At work: in the building, at their post (not on the way, and not away on a course). */
export function onDuty(w: World, s: Staff): boolean {
  if (s.trainingUntil && s.trainingUntil > w.t) return false;
  const p = s.personId !== undefined ? w.persons.get(s.personId) : undefined;
  return !!p && p.where === 'room' && p.roomId === s.roomId;
}

/** Hired but not in yet (commuting, or the shop hasn't opened). */
export function onTheWay(w: World, s: Staff): boolean {
  const p = s.personId !== undefined ? w.persons.get(s.personId) : undefined;
  return !!p && p.where === 'moving' && p.ag?.dest.kind === 'room' && p.ag.dest.roomId === s.roomId;
}

function addPerson(w: World, s: Staff, newcomer: boolean) {
  const p = people.newPerson(w, 'staff', { work: s.roomId, job: s.id, name: s.name });
  s.personId = p.id;
  people.planPerson(w, p, dayOf(w.t), w.t, newcomer);
}

/** Saves from before staff commuted: give every employee a person. */
export function ensureStaffPeople(w: World) {
  for (const s of w.staff.values()) if (s.personId === undefined || !w.persons.has(s.personId)) addPerson(w, s, false);
}

/** The business reopened (or a course ended): staff who should be at work head in. */
export function callStaffIn(w: World, r: Room) {
  if (!withinHours(r, hourOf(w.t), w.t) || r.closed || seasons.outdoorClosed(w, r.kind)) return;
  for (const s of staffOf(w, r.id)) {
    const p = s.personId !== undefined ? w.persons.get(s.personId) : undefined;
    if (p && p.where === 'outside' && !p.pending && !(s.trainingUntil && s.trainingUntil > w.t)) people.arriveFromOutside(w, p, r, 'arrive');
  }
}

/** The business closed: staff go home. */
export function sendStaffHome(w: World, r: Room) {
  for (const s of staffOf(w, r.id)) {
    const p = s.personId !== undefined ? w.persons.get(s.personId) : undefined;
    if (p && p.where !== 'outside') people.goExit(w, p, 'leave');
  }
}

export function role(r: Room, id: string): RoleDef | undefined {
  return bizDef(r)?.roles.find((x) => x.id === id);
}

/** The going rate for this role and skill. */
export function fairWage(rd: RoleDef, skill: number): number {
  return Math.round(rd.wage * (1 + STAFF.WAGE_PER_SKILL * (skill - 3)) * 2) / 2;
}

/** The wage this employee is content with (they may quit if paid less). */
export function wantedWage(r: Room, s: Staff): number {
  return s.wants ?? fairWage(role(r, s.role)!, s.skill);
}

/** Is hour h within opening hours (on the day of sim time t: some places close at weekends)? */
export function withinHours(r: Room, h: number, t: number): boolean {
  const def = ROOMS[r.kind];
  const hrs = def.hours;
  if (def.weekdaysOnly && isWeekend(t)) return false;
  return !!hrs && h >= hrs[0] && h < hrs[1];
}

const away = (w: World, s: Staff) => !!s.trainingUntil && s.trainingUntil > w.t;

/** Why a business you run can't open: not enough staff hired (or too many away on courses). Null if it's staffed. */
export function staffingProblem(w: World, r: Room): string | null {
  const def = bizDef(r);
  if (!def) return null;
  const team = staffOf(w, r.id).filter((s) => !away(w, s));
  for (const rd of def.roles) {
    const n = team.filter((s) => s.role === rd.id).length;
    if (n < rd.min) return rd.min - n === 1 ? `Needs a ${rd.name.toLowerCase()}` : `Needs ${rd.min - n} more ${rd.name.toLowerCase()}s`;
  }
  return null;
}

/** Enough staff at their posts right now to trade? (They commute in, so they may still be on the way.) */
export function staffedNow(w: World, r: Room): boolean {
  const def = bizDef(r);
  if (!def) return true;
  const team = staffOf(w, r.id).filter((s) => onDuty(w, s));
  return def.roles.every((rd) => team.filter((s) => s.role === rd.id).length >= rd.min);
}

/** Is this business trading right now? */
export function isOpenNow(w: World, r: Room, h = hourOf(w.t)): boolean {
  if (!isVenue(r.kind) || !withinHours(r, h, w.t) || incidents.closedNow(w, r) || seasons.outdoorClosed(w, r.kind)) return false;
  if (isRun(r)) return !r.closed && staffedNow(w, r);
  return r.status !== 'vacant';
}

/** Customers per hour the team on duty can serve. */
export function capacityPerHour(w: World, r: Room): number {
  const def = bizDef(r);
  if (!def) return Infinity;
  const team = staffOf(w, r.id).filter((s) => onDuty(w, s));
  // self-service (a laundromat): nobody has to serve, so there's no limit
  if (!def.roles.some((rd) => rd.rate > 0)) return Infinity;
  let cap = Infinity, speed = 1;
  for (const rd of def.roles) {
    const mine = team.filter((s) => s.role === rd.id);
    if (rd.rate > 0) {
      if (!mine.length && rd.min === 0) continue;
      cap = Math.min(cap, mine.reduce((t, s) => t + rd.rate * STAFF.SPEED[s.skill], 0));
    } else if (mine.length && rd.speedBonus) speed += rd.speedBonus;
  }
  return cap === Infinity ? 0 : cap * speed * (1 + units.bonus(r, 'speed'));
}

export function avgSkill(w: World, r: Room): number {
  const team = staffOf(w, r.id).filter((s) => onDuty(w, s));
  return team.length ? team.reduce((t, s) => t + s.skill, 0) / team.length : 3;
}

// ───────────────────────── prices ─────────────────────────
/** What makes customers accept higher prices here: prestige, staff skill, a host. */
export function priceFactorParts(w: World, r: Room): { label: string; value: number }[] {
  const parts: { label: string; value: number }[] = [];
  if (w.stars > 1) parts.push({ label: `★${w.stars} tower`, value: PRICING.PRESTIGE_PER_STAR * (w.stars - 1) });
  if (isRun(r)) {
    const sk = avgSkill(w, r);
    if (Math.abs(sk - 3) > 0.05) parts.push({ label: `Staff skill ${sk.toFixed(1)}`, value: STAFF.PRICE_PER_SKILL * (sk - 3) });
    const def = bizDef(r)!;
    for (const rd of def.roles) {
      if (rd.priceBonus && staffOf(w, r.id).some((s) => s.role === rd.id && onDuty(w, s))) parts.push({ label: rd.name, value: rd.priceBonus });
    }
  }
  for (const u of units.installed(r)) if (u.price) parts.push({ label: u.name, value: u.price });
  const spoons = guide.pricePart(r);
  if (spoons) parts.push(spoons);
  return parts;
}

export function priceFactor(w: World, r: Room): number {
  return priceFactorParts(w, r).reduce((m, p) => m * (1 + p.value), 1);
}

export function fairPrice(w: World, r: Room, item: MenuItem): number {
  return item.price * priceFactor(w, r);
}

/** Your price for an item (defaults to the fair price, rounded to 10 cents). */
export function priceOf(w: World, r: Room, item: MenuItem): number {
  return r.prices?.[item.id] ?? Math.round(fairPrice(w, r, item) * 10) / 10;
}

/** Demand multiplier for an item priced at `ratio` × fair. */
export function demandAt(ratio: number): number {
  return Math.max(0, Math.min(PRICING.MAX_BOOST, 1 - PRICING.ELASTICITY * (ratio - 1)));
}

/** Popularity-weighted price ÷ fair price across the menu (1 = priced fairly). */
export function valueRatio(w: World, r: Room): number {
  const def = bizDef(r);
  if (!def || !isRun(r)) return 1;
  let num = 0, den = 0;
  for (const it of def.menu) { num += it.pop * priceOf(w, r, it) / fairPrice(w, r, it); den += it.pop; }
  return den ? num / den : 1;
}

/** How much overpricing (or bargains) changes how many people choose this place. */
export function footfallFactor(w: World, r: Room): number {
  if (!isRun(r)) return 1;
  return Math.max(0.25, Math.min(1.4, Math.pow(valueRatio(w, r), -PRICING.FOOTFALL_EXPONENT)));
}

export function setPrice(w: World, r: Room, itemId: string, price: number | null) {
  r.prices ??= {};
  if (price === null) delete r.prices[itemId];
  else r.prices[itemId] = Math.max(0.1, Math.round(price * 10) / 10);
  w.emit('changed');
}

// ───────────────────────── serving ─────────────────────────
/**
 * A customer walks in. Returns false if everyone is busy (they leave). Otherwise they order from
 * the menu, and the sale is recorded. Leased businesses just count the visit.
 */
/** `spend`: share of a happy customer's spending (a long trip here leaves them less keen: see triptime.spendShare). */
export function serveCustomer(w: World, r: Room, spend = 1): boolean {
  if (!isRun(r)) return true;
  const def = bizDef(r)!;
  const d = (r.biz ??= emptyDay());
  if ((r.serveTokens ?? 0) < 1) { d.lost++; return false; }
  r.serveTokens! -= 1;
  d.served++;
  let spent = 0;
  const stockMul = w.cargoHub ? 1 - cargoDiscount(w) : 1; // deliveries come up the cargo tubes
  for (const it of def.menu) {
    const price = priceOf(w, r, it);
    if (w.rng.chance(it.pop * demandAt(price / fairPrice(w, r, it)) * spend)) {
      d.revenue += price; d.stock += it.cost * stockMul; spent += price;
      d.sold[it.id] = (d.sold[it.id] ?? 0) + 1;
    }
  }
  if (spent === 0) d.noSale++;
  d.utilities += spent * def.supplies;
  return true;
}

/** Per sim step: staff on duty refill serving capacity; wages and utilities tick over opening hours. */
export function update(w: World, dt: number) {
  const h = hourOf(w.t);
  const frac = dt / HOUR;
  for (const r of w.rooms.values()) {
    if (!isRun(r)) continue;
    const def = bizDef(r)!;
    const hrs = ROOMS[r.kind].hours!;
    if (!withinHours(r, h, w.t) || r.closed || seasons.outdoorClosed(w, r.kind)) { r.serveTokens = undefined; continue; }
    const d = (r.biz ??= emptyDay());
    for (const s of staffOf(w, r.id)) if (!away(w, s)) d.wages += s.wage * frac;
    if (!staffedNow(w, r)) { r.serveTokens = undefined; continue; }
    d.utilities += (def.utilities / (hrs[1] - hrs[0])) * frac;
    const cap = capacityPerHour(w, r);
    // a full bucket when the doors open (or staff are back): the team is ready for the first rush
    const most = Math.max(2, cap * 0.5);
    r.serveTokens = Math.min(most, (r.serveTokens ?? most) + cap * frac);
  }
}

// ───────────────────────── hiring ─────────────────────────
export interface Candidate { name: string; skill: number; wage: number }

/** Today's job candidates for a role (the same list all day; fresh tomorrow). */
export function candidates(w: World, r: Room, roleId: string): Candidate[] {
  const rd = role(r, roleId);
  if (!rd) return [];
  const rng = new Rng((r.id * 7919 + roleId.length * 104729 + dayOf(w.t) * 15485863 + roleId.charCodeAt(0) * 31) >>> 0);
  const out: Candidate[] = [];
  for (let i = 0; i < STAFF.CANDIDATES; i++) {
    let x = rng.next(), skill = 1;
    for (let k = 1; k <= 5; k++) { x -= STAFF.CANDIDATE_SKILL[k]; if (x <= 0) { skill = k; break; } }
    out.push({ name: randomName(rng), skill, wage: Math.round(fairWage(rd, skill) * rng.range(0.95, 1.1) * 2) / 2 });
  }
  return out;
}

export function hire(w: World, r: Room, roleId: string, c: Candidate): Staff | string {
  const rd = role(r, roleId);
  if (!rd || !isRun(r)) return 'Not a business you run';
  if (staffOf(w, r.id).filter((s) => s.role === roleId).length >= rd.max) return `At most ${rd.max} ${rd.name.toLowerCase()}s here`;
  if (staffOf(w, r.id).some((s) => s.name === c.name)) return `${c.name} already works here`;
  const s: Staff = { id: w.nextId++, name: c.name, roomId: r.id, role: roleId, skill: c.skill, wage: c.wage, wants: c.wage, hiredDay: dayOf(w.t) };
  w.staff.set(s.id, s);
  addPerson(w, s, true);
  w.stateVersion++;
  w.emit('changed');
  return s;
}

export function fire(w: World, staffId: number, payOff = true): boolean {
  const s = w.staff.get(staffId);
  if (!s) return false;
  if (payOff) w.charge(s.wage * STAFF.SEVERANCE_HOURS, 'Wages');
  if (s.personId !== undefined) people.removePerson(w, s.personId);
  w.staff.delete(staffId);
  w.stateVersion++;
  w.emit('changed');
  return true;
}

export function trainCost(s: Staff): number { return STAFF.TRAIN_COST[s.skill] ?? 0; }

export function train(w: World, staffId: number): string | null {
  const s = w.staff.get(staffId);
  if (!s) return 'Gone';
  if (s.skill >= 5) return 'Already at the top skill';
  if (s.trainingUntil && s.trainingUntil > w.t) return 'Already on a course';
  const cost = trainCost(s);
  if (cost > w.funds) return 'Not enough funds';
  w.charge(cost, 'Training');
  s.trainingUntil = w.t + STAFF.TRAIN_DAYS * DAY;
  const p = s.personId !== undefined ? w.persons.get(s.personId) : undefined;
  if (p && p.where !== 'outside') people.goExit(w, p, 'leave');
  w.stateVersion++;
  w.emit('changed');
  return null;
}

export function setWage(w: World, staffId: number, wage: number) {
  const s = w.staff.get(staffId);
  if (!s) return;
  s.wage = Math.max(1, Math.round(wage * 2) / 2);
  w.emit('changed');
}

/** Switch a business unit to running it yourself (only while it has no tenant). */
export function startRunning(w: World, r: Room): string | null {
  if (!canRun(r)) return 'Only businesses can be run';
  if (r.status !== 'vacant') return 'A tenant is leasing it';
  r.mode = 'run';
  r.status = 'occupied';
  r.closed = false;
  r.lowDays = 0;
  r.biz = emptyDay(); r.bizY = undefined;
  r.customersToday = 0; r.customersYesterday = 0;
  brands.onRun(w, r); // your own house brand (rename it in the inspector)
  w.version++;
  w.stateVersion++;
  w.emit('changed');
  return null;
}

/** What it costs to end a tenant's lease early so you can run the unit yourself. */
export function buyoutCost(w: World, r: Room): number {
  return r.status === 'vacant' ? 0 : Math.round(w.roomIncomePerDay(r) * PRICING.LEASE_BUYOUT_DAYS);
}

/** Run this unit yourself: straight away if it's empty, otherwise pay the tenant to leave first. */
export function takeOver(w: World, r: Room): string | null {
  if (!canRun(r)) return 'Only businesses can be run';
  if (isRun(r)) return null;
  if (r.status !== 'vacant') {
    const cost = buyoutCost(w, r);
    if (cost > w.funds) return 'Not enough funds';
    w.charge(cost, 'Lease buyouts');
    people.evictRoom(w, r);
    r.status = 'vacant';
    brands.onVacate(r);
  }
  return startRunning(w, r);
}

/** Stop running it: staff are let go (with severance) and the unit goes back on the lease market. */
export function stopRunning(w: World, r: Room) {
  for (const s of staffOf(w, r.id)) fire(w, s.id);
  r.mode = 'lease';
  r.status = 'vacant';
  r.biz = undefined; r.bizY = undefined; r.prices = undefined; r.serveTokens = 0;
  brands.onVacate(r);
  w.version++;
  w.stateVersion++;
  w.emit('changed');
}

// ───────────────────────── end of day ─────────────────────────
export interface DayTotals { revenue: number; stock: number; wages: number; utilities: number }

/** Close the books on today's businesses, finish training courses, and let underpaid staff quit. */
export function endOfDay(w: World): DayTotals {
  const tot: DayTotals = { revenue: 0, stock: 0, wages: 0, utilities: 0 };
  for (const r of w.rooms.values()) {
    if (!isRun(r)) continue;
    const d = r.biz ?? emptyDay();
    tot.revenue += d.revenue; tot.stock += d.stock; tot.wages += d.wages; tot.utilities += d.utilities;
    r.bizY = d;
    r.biz = emptyDay();
    r.salesYesterday = d.revenue;
  }
  for (const s of [...w.staff.values()]) {
    const r = w.rooms.get(s.roomId);
    if (!r || !isRun(r)) { if (s.personId !== undefined) people.removePerson(w, s.personId); w.staff.delete(s.id); continue; }
    if (s.trainingUntil && s.trainingUntil <= w.t + 1) {
      s.trainingUntil = undefined;
      s.skill = Math.min(5, s.skill + 1);
      s.wants = Math.max(s.wage, fairWage(role(r, s.role)!, s.skill));
      w.notify('good', `${s.name} finished training: now skill ${s.skill}. They'd like ${money(s.wants)}/h.`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
      continue;
    }
    const fair = wantedWage(r, s);
    const short = (fair - s.wage) / fair;
    if (short > 0.005 && w.rng.chance(Math.min(0.6, short * STAFF.QUIT_PER_UNDERPAY))) {
      if (s.personId !== undefined) people.removePerson(w, s.personId);
      w.staff.delete(s.id);
      w.notify('warn', `${s.name} quit the ${ROOMS[r.kind].name.toLowerCase()} on ${r.level === 0 ? 'the ground floor' : `${r.level}F`}: underpaid (wanted ${money(fair)}/h).`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
    }
  }
  return tot;
}

// ───────────────────────── customer happiness ─────────────────────────
/** How happy customers are with a business you run: it decides how many choose it. */
export function runSat(w: World, r: Room): { total: number; parts: RentPart[] } {
  const parts: RentPart[] = [{ label: 'Base', value: 60 }];
  const problem = staffingProblem(w, r);
  if (r.closed) parts.push({ label: 'Closed by you', value: -20 });
  else if (problem) parts.push({ label: `Can't open: ${problem.toLowerCase()}`, value: -30 });
  const d = r.bizY && r.bizY.served + r.bizY.lost > 0 ? r.bizY : r.biz;
  if (d && d.lost > 0) {
    const share = d.lost / (d.served + d.lost);
    parts.push({ label: `Turned away ${d.lost} (short-staffed)`, value: -Math.round(45 * share) });
  }
  const v = valueRatio(w, r);
  if (Math.abs(v - 1) > 0.02) parts.push({ label: v > 1 ? `Prices ${Math.round((v - 1) * 100)}% over fair` : `Prices ${Math.round((1 - v) * 100)}% under fair`, value: Math.round(Math.max(-35, Math.min(20, (1 - v) * 80))) });
  const sk = avgSkill(w, r);
  if (Math.abs(sk - 3) > 0.05) parts.push({ label: `Staff skill ${sk.toFixed(1)}`, value: Math.round((sk - 3) * 6) });
  if (w.stars > 1) parts.push({ label: `★${w.stars} tower`, value: (w.stars - 1) * 2 });
  const up = upg.bonus(r, 'sat');
  if (up) parts.push({ label: 'Upgrades', value: up });
  parts.push(...structure.satParts(w, r));
  const total = Math.max(0, Math.min(100, parts.reduce((t, p) => t + p.value, 0)));
  return { total, parts };
}

/** How much cheaper stock is with a Cargo Hub: its `output` upgrades make the saving bigger (at most half). */
export function cargoDiscount(w: World): number {
  let best = 1;
  for (const r of w.rooms.values()) if (r.kind === 'cargoHub') best = Math.max(best, upg.mul(r, 'output'));
  return Math.min(0.5, CARGO.STOCK_DISCOUNT * best);
}

const money = (v: number) => `$${v % 1 ? v.toFixed(2) : v.toFixed(0)}`;

// ───────────────────────── rent ─────────────────────────
export interface RentPart { label: string; value: number }

/** Fair rent per day for a leased unit, with the reasons. Homes and offices are filled in by economy.ts. */
export function venueFairRent(w: World, r: Room, customers?: number): { total: number; parts: RentPart[] } {
  const def = ROOMS[r.kind];
  const parts: RentPart[] = [{ label: 'Base rent', value: def.rent }];
  const cust = customers ?? (r.status === 'vacant' ? Math.round((def.targetCustomers ?? 30) * 0.6) : r.customersYesterday);
  if (def.rentPerCustomer) {
    // customers who had a long trip here spend less, so the tenant can pay less for them
    const mood = r.status === 'vacant' || r.custMood === undefined ? 1 : spendShareOf(r.custMood);
    parts.push({ label: `Footfall (${cust} customers${mood < 0.97 ? `, spending ${Math.round(mood * 100)}% after long trips here` : ''})`, value: def.rentPerCustomer * cust * mood });
  }
  const sub = parts.reduce((t, p) => t + p.value, 0);
  if (w.stars > 1) parts.push({ label: `★${w.stars} tower`, value: sub * PRICING.RENT_PRESTIGE_PER_STAR * (w.stars - 1) });
  // a leased place's tenant pays for an upgrade that lets it charge more (`price`) as rent
  for (const u of units.installed(r)) { const share = u.rent ?? u.price; if (share) parts.push({ label: u.name, value: sub * share }); }
  // the tenant's vendor level (a luxury flagship pays far more) and any Brass Spoons
  if (r.status !== 'vacant') parts.push(...brands.rentParts(r, sub));
  return { total: parts.reduce((t, p) => t + p.value, 0), parts };
}

export function tierMultiplier(r: Room) { return RENT_TIERS[r.tier].income; }
