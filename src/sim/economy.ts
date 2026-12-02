/**
 * Money, satisfaction, leasing, reputation, star ranks and the advisor.
 */
import { BALANCE, RENT_LOCATION, RENT_TIERS } from '../data/balance';
import { ROOMS, isHall, isOperated, isVenue, type RoomKind } from '../data/rooms';
import { STAR_RANKS, type StarRequirement } from '../data/stars';
import { TRANSPORT } from '../data/transport';
import { durationText } from './time';
import type { DayStats, Room } from './types';
import { emptyLedger, levelName, type World } from './world';
import * as people from './people';
import * as business from './business';
import * as cleaning from './cleaning';

const T = BALANCE.TILE_M;

export interface SatPart { label: string; value: number }
export interface SatResult { total: number; parts: SatPart[] }

const isTenantRoom = (k: RoomKind) => k === 'office' || k === 'apartment';
const operated = isOperated;

// ───────────────────────── access & amenities ─────────────────────────
export function refreshAccess(w: World) {
  const src = people.streetSources(w);
  const tree = src.length ? w.graph.search(w, src) : null;
  for (const r of w.rooms.values()) {
    if (isHall(r.kind)) { r.noAccess = false; continue; }
    r.noAccess = !tree || tree.costTo(r.level, (r.x + r.w / 2) * T).cost === Infinity;
  }
  refreshAmenities(w);
}

export function refreshAmenities(w: World) {
  w.amenity.clear();
  const levels = new Set<number>();
  for (const r of w.rooms.values()) if (isTenantRoom(r.kind)) levels.add(r.level);
  const food: Room[] = [], shops: Room[] = [];
  for (const r of w.rooms.values()) {
    if (r.status === 'vacant' || r.noAccess) continue;
    if (business.isRun(r) && (r.closed || business.staffingProblem(w, r))) continue;
    if (r.kind === 'cafe' || r.kind === 'restaurant' || r.kind === 'foodCourt') food.push(r);
    if (r.kind === 'shop') shops.push(r);
  }
  for (const level of levels) {
    const s = w.strips.get(level);
    if (!s) continue;
    if (!food.length && !shops.length) { w.amenity.set(level, { food: Infinity, shop: Infinity }); continue; }
    const tree = w.graph.search(w, [{ level, x: ((s.x0 + s.x1) / 2) * T, cost: 0 }]);
    let f = Infinity, sh = Infinity;
    for (const r of food) f = Math.min(f, tree.costTo(r.level, (r.x + r.w / 2) * T).cost);
    for (const r of shops) sh = Math.min(sh, tree.costTo(r.level, (r.x + r.w / 2) * T).cost);
    w.amenity.set(level, { food: f, shop: sh });
  }
}

// ───────────────────────── satisfaction ─────────────────────────
function noiseAround(w: World, r: Room): number {
  const sens = ROOMS[r.kind].noiseSensitivity;
  if (!sens) return 0;
  const seen = new Set<number>();
  let n = 0;
  const g = w.grid.get(r.level);
  for (const x of [r.x - 1, r.x + r.w]) {
    const id = g && x >= 0 && x < g.length ? g[x] : 0;
    if (id && !seen.has(id)) { seen.add(id); const o = w.rooms.get(id); if (o) n += ROOMS[o.kind].noise; }
  }
  for (const dl of [-1, 1]) {
    const gg = w.grid.get(r.level + dl);
    if (!gg) continue;
    for (let x = r.x; x < r.x + r.w; x++) {
      const id = gg[x];
      if (id && !seen.has(id)) { seen.add(id); const o = w.rooms.get(id); if (o) n += ROOMS[o.kind].noise * 0.5; }
    }
  }
  return Math.min(25, n * sens);
}

// ───────────────────────── fair rent ─────────────────────────
export interface RentResult { total: number; parts: SatPart[] }

/** Location effects on a home's or office's rent, as shares of the base rent. Tunables in data/balance.ts (RENT_LOCATION). */
export function fairRent(w: World, r: Room, customers?: number): RentResult {
  const def = ROOMS[r.kind];
  if (isVenue(r.kind)) return business.venueFairRent(w, r, customers);
  const base = def.rent;
  const parts: SatPart[] = [{ label: 'Base rent', value: base }];
  if (!isTenantRoom(r.kind) || !base) return { total: base, parts };
  const L = RENT_LOCATION;
  const up = Math.max(0, r.level);
  if (r.kind === 'apartment') {
    if (up) parts.push({ label: `Height & view (${levelName(r.level)})`, value: base * Math.min(L.VIEW_MAX, up * L.VIEW_PER_FLOOR) });
  } else if (up) parts.push({ label: `Prestige address (${levelName(r.level)})`, value: base * Math.min(L.ADDRESS_MAX, up * L.ADDRESS_PER_FLOOR) });
  const am = w.amenity.get(r.level);
  if (r.kind === 'office') {
    const ok = !!am && am.food < 90;
    parts.push({ label: ok ? 'Food nearby for lunch' : 'No food within reach', value: base * (ok ? L.AMENITY : -L.AMENITY) });
  } else {
    let n = 0;
    if (am && am.shop < 120) n++;
    if (am && am.food < 120) n++;
    if (n) parts.push({ label: 'Shops & food in the tower', value: base * L.AMENITY * 0.5 * n });
  }
  const noise = noiseAround(w, r);
  if (noise) parts.push({ label: 'Noisy neighbours', value: -base * noise * L.NOISE_PER_POINT });
  if (w.stars > 1) parts.push({ label: `★${w.stars} tower prestige`, value: base * L.PER_STAR * (w.stars - 1) });
  const total = Math.max(base * 0.4, parts.reduce((t, p) => t + p.value, 0));
  return { total, parts };
}

export function computeSat(w: World, r: Room, assumeTrip?: number): SatResult {
  const def = ROOMS[r.kind];
  const parts: SatPart[] = [];
  const tier = RENT_TIERS[r.tier];
  if (business.isRun(r)) {
    return business.runSat(w, r);
  } else if (isVenue(r.kind)) {
    const target = def.targetCustomers ?? 30;
    const cust = r.customersYesterday || r.customersToday;
    const health = 20 + 80 * Math.min(1.25, cust / target);
    parts.push({ label: `Customers (${cust} / ${target} wanted)`, value: Math.round(health) });
    if (tier.sat) parts.push({ label: `Rent: ${tier.name}`, value: Math.round(tier.sat * 0.5) });
    const dirty = cleaning.roomPenalty(r.dirt ?? 0);
    if (dirty) parts.push({ label: 'Dirty', value: -dirty });
  } else if (isTenantRoom(r.kind)) {
    parts.push({ label: 'Base', value: BALANCE.SAT_BASE });
    const trip = assumeTrip ?? r.tripScore;
    parts.push({ label: 'Commute & lift waits', value: Math.round((trip - 70) * BALANCE.SAT_COMMUTE_WEIGHT) });
    const noise = noiseAround(w, r);
    if (noise) parts.push({ label: 'Noisy neighbours', value: -Math.round(noise) });
    const dirty = r.kind === 'office' ? cleaning.roomPenalty(r.dirt ?? 0) : 0;
    if (dirty) parts.push({ label: 'Dirty office', value: -dirty });
    const lobby = cleaning.lobbyPenalty(w);
    if (lobby) parts.push({ label: 'Grubby lobby', value: -lobby });
    if (r.kind === 'apartment') parts.push({ label: 'Height & view', value: Math.round(Math.min(15, Math.max(0, r.level) * 0.5)) });
    else parts.push({ label: 'Prestige address', value: Math.round(Math.min(8, Math.max(0, r.level) * 0.25)) });
    const am = w.amenity.get(r.level);
    if (r.kind === 'office') {
      const ok = am && am.food < 90;
      parts.push({ label: ok ? 'Food nearby for lunch' : 'No food within reach', value: ok ? 8 : -8 });
    } else {
      let v = 0;
      if (am && am.shop < 120) v += 5;
      if (am && am.food < 120) v += 5;
      if (v) parts.push({ label: 'Shops & food in the tower', value: v });
    }
    if (tier.sat) parts.push({ label: `Rent: ${tier.name}`, value: tier.sat });
    if (w.stars > 1) parts.push({ label: `★${w.stars} tower prestige`, value: (w.stars - 1) * 2 });
  } else {
    return { total: 100, parts: [] };
  }
  if (r.noAccess) parts.push({ label: 'No route from the street!', value: -40 });
  const total = Math.max(0, Math.min(100, parts.reduce((s, p) => s + p.value, 0)));
  return { total, parts };
}

// ───────────────────────── hourly ─────────────────────────
export function hourly(w: World) {
  refreshAmenities(w);
  let movedIn = 0;
  const repF = 0.5 + w.reputation / 100;
  for (const r of w.rooms.values()) {
    if (r.status !== 'vacant' || operated(r.kind) || r.noAccess || r.closed) continue;
    const tier = RENT_TIERS[r.tier];
    let p: number;
    if (isVenue(r.kind)) {
      // shopkeepers want foot traffic: workers, residents, or a transit hub
      const pop = w.population;
      p = BALANCE.LEASE_CHANCE_PER_HOUR * 1.5 * tier.lease * repF * Math.min(1.5, 0.35 + pop / 60);
    } else {
      const d = computeSat(w, r, 80).total;
      p = BALANCE.LEASE_CHANCE_PER_HOUR * Math.max(0.05, Math.min(2, (d / 60) ** 2)) * tier.lease * repF;
    }
    if (w.rng.chance(p)) {
      r.status = 'occupied';
      r.lowDays = 0;
      r.tripScore = 80;
      r.customersToday = 0; r.customersYesterday = 0;
      r.sat = computeSat(w, r).total;
      people.createOccupants(w, r);
      movedIn++;
    }
  }
  if (movedIn) {
    w.stateVersion++;
    w.notify('good', movedIn === 1 ? 'A new tenant moved in.' : `${movedIn} new tenants moved in.`);
  }
  // businesses you run: customers react to prices and service within the hour
  for (const r of w.rooms.values()) if (business.isRun(r)) r.sat = computeSat(w, r).total;
  cleaning.hourly(w);
  // people relax a bit when they are inside
  for (const p of w.persons.values()) if (p.where === 'room') p.stress *= 0.6;
  checkStars(w);
}

// ───────────────────────── end of day ─────────────────────────
function vacate(w: World, r: Room, why: string) {
  const def = ROOMS[r.kind];
  people.evictRoom(w, r);
  r.status = 'vacant';
  r.lowDays = 0;
  r.occupants = [];
  w.stateVersion++;
  w.notify('bad', `${def.name} on ${levelName(r.level)} ${why}`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
}

export function endOfDay(w: World, day: number) {
  const L = w.ledger;
  let settle = 0;
  const add = (cat: string, v: number) => { L.income[cat] = (L.income[cat] ?? 0) + v; settle += v; };
  const cost = (cat: string, v: number) => { L.expenses[cat] = (L.expenses[cat] ?? 0) + v; settle -= v; };
  for (const r of w.rooms.values()) {
    const def = ROOMS[r.kind];
    cost('Upkeep', def.upkeep);
    if (r.status === 'vacant' || business.isRun(r)) continue;
    if (def.rent) add('Rent', fairRent(w, r, r.customersToday).total * RENT_TIERS[r.tier].income);
  }
  // businesses you run: today's takings and costs (severance and training were paid when they happened)
  const biz = business.endOfDay(w);
  if (biz.revenue) add('Business sales', biz.revenue);
  if (biz.wages) cost('Wages', biz.wages);
  if (biz.stock) cost('Stock', biz.stock);
  if (biz.utilities) cost('Utilities & supplies', biz.utilities);
  for (const tr of w.transports.values()) {
    const def = TRANSPORT[tr.kind];
    cost('Transport upkeep', def.upkeep * (def.isLift ? tr.cars : 1));
  }
  // parking & metro income were recorded during the day but not yet paid out
  const intraday = (L.income['Parking'] ?? 0) + (L.income['Metro tickets'] ?? 0);
  w.funds += settle + intraday;

  // satisfaction & move-outs
  let satSum = 0, satN = 0;
  for (const r of [...w.rooms.values()]) {
    if (operated(r.kind)) continue;
    if (r.status === 'vacant') { r.customersYesterday = r.customersToday; r.salesYesterday = r.salesToday; r.customersToday = 0; r.salesToday = 0; continue; }
    if (isVenue(r.kind)) { r.customersYesterday = r.customersToday; r.salesYesterday = r.salesToday; }
    const s = computeSat(w, r);
    r.sat = s.total;
    if (business.isRun(r)) { r.customersToday = 0; r.salesToday = 0; continue; }
    if (isTenantRoom(r.kind)) { satSum += r.sat; satN++; }
    if (r.sat < BALANCE.MOVE_OUT_BELOW) r.lowDays++; else r.lowDays = 0;
    if (r.lowDays >= BALANCE.MOVE_OUT_DAYS) {
      vacate(w, r, isVenue(r.kind) ? 'closed — not enough customers.' : 'tenants moved out — they were unhappy.');
    } else if (r.lowDays === BALANCE.MOVE_OUT_DAYS - 1) {
      w.notify('warn', `${ROOMS[r.kind].name} on ${levelName(r.level)} is about to ${isVenue(r.kind) ? 'close' : 'move out'} (satisfaction ${Math.round(r.sat)}).`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
    }
    r.customersToday = 0; r.salesToday = 0;
  }
  const avgSat = satN ? satSum / satN : 0;
  const visitorAvg = L.visitorN ? L.visitorScore / L.visitorN : avgSat || 60;
  w.reputation = Math.max(0, Math.min(100, w.reputation * 0.75 + 0.25 * (0.6 * (avgSat || 60) + 0.4 * visitorAvg)));

  const income = Object.values(L.income).reduce((a, b) => a + b, 0);
  const expenses = Object.values(L.expenses).reduce((a, b) => a + b, 0);
  const breakdown: Record<string, number> = {};
  for (const [k, v] of Object.entries(L.income)) breakdown[k] = v;
  for (const [k, v] of Object.entries(L.expenses)) breakdown[k] = -v;
  const stat: DayStats = {
    day, income, expenses, population: w.population, avgSat, visitors: L.visitors,
    avgWait: L.waitN ? L.waitSum / L.waitN : 0, breakdown,
  };
  w.stats.push(stat);
  if (w.stats.length > 60) w.stats.shift();
  w.ledger = emptyLedger();
  for (const b of w.banks.values()) b.servedToday = 0;

  // bankruptcy
  if (w.funds < BALANCE.BANKRUPT_LIMIT) {
    w.bankruptDays++;
    if (w.bankruptDays >= BALANCE.BANKRUPT_DAYS) {
      w.gameOver = true;
      w.emit('gameOver', 'The bank has foreclosed on the tower.');
    } else {
      w.notify('bad', `Funds are deep in the red. Bankruptcy in ${BALANCE.BANKRUPT_DAYS - w.bankruptDays} days unless you recover.`);
    }
  } else {
    w.bankruptDays = 0;
    if (w.funds < 0) w.notify('warn', 'Funds are negative. Upkeep keeps running — fill vacant rooms or cut costs.');
  }
  advisor(w, stat);
  checkStars(w);
  w.stateVersion++;
  w.emit('dayEnd', stat);
}

function advisor(w: World, stat: DayStats) {
  const net = stat.income - stat.expenses;
  w.notify(net >= 0 ? 'info' : 'warn', `Day ${stat.day + 1} closed: ${net >= 0 ? '+' : '−'}$${Math.abs(Math.round(net)).toLocaleString()} · population ${stat.population} · avg lift wait ${durationText(stat.avgWait)}.`);
  const blocked = [...w.rooms.values()].filter((r) => r.noAccess);
  if (blocked.length) {
    const r = blocked[0];
    w.notify('warn', `${blocked.length} room${blocked.length > 1 ? 's have' : ' has'} no route from the street. Connect with stairs or a lift.`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
  }
  let worst: { wait: number; id: number } | null = null;
  for (const b of w.banks.values()) if (!worst || b.waitEMA > worst.wait) worst = { wait: b.waitEMA, id: b.tr.id };
  if (worst && worst.wait > 35) {
    const tr = w.transports.get(worst.id)!;
    w.notify('warn', `Lift at ${levelName(tr.bottom)}–${levelName(tr.top)} averages ${durationText(worst.wait)} waits. Add cars, another lift, or a sky lobby.`, { focus: { level: tr.bottom, x: tr.x + tr.w / 2 } });
  }
  const dirt = cleaning.averageDirt(w);
  if (dirt > 35) {
    const worst = cleaning.dirtyPlaces(w)[0];
    w.notify('warn', `The tower is getting dirty${worst ? ` (worst: ${worst.label}, ${levelName(worst.level)})` : ''}. ${w.cleaners.size || w.contract.count ? 'Add more cleaners' : 'Build a Janitor\'s Room and hire cleaners, or book contract cleaners'} in the Cleaning panel.`, worst ? { focus: { level: worst.level, x: worst.x } } : {});
  }
  const unhappy = [...w.rooms.values()].filter((r) => r.status === 'occupied' && !operated(r.kind) && r.sat < 40).sort((a, b) => a.sat - b.sat);
  if (unhappy.length) {
    const r = unhappy[0];
    w.notify('warn', `${unhappy.length} unhappy tenant${unhappy.length > 1 ? 's' : ''}. Worst: ${ROOMS[r.kind].name} on ${levelName(r.level)} (${Math.round(r.sat)}). Tap to inspect.`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
  }
}

// ───────────────────────── stars ─────────────────────────
export function avgSatisfaction(w: World): number {
  let s = 0, n = 0;
  for (const r of w.rooms.values()) if (isTenantRoom(r.kind) && r.status === 'occupied') { s += r.sat; n++; }
  return n ? s / n : 0;
}

export function reqStatus(w: World, q: StarRequirement): { met: boolean; progress: number; text: string } {
  if (q.future) return { met: false, progress: 0, text: 'Coming in a later milestone' };
  if (q.population !== undefined) {
    const p = w.population;
    return { met: p >= q.population, progress: Math.min(1, p / q.population), text: `${p.toLocaleString()} / ${q.population.toLocaleString()}` };
  }
  if (q.avgSatisfaction !== undefined) {
    const s = avgSatisfaction(w);
    return { met: s >= q.avgSatisfaction, progress: Math.min(1, s / q.avgSatisfaction), text: `${Math.round(s)} / ${q.avgSatisfaction}` };
  }
  if (q.hasRoom) {
    const has = [...w.rooms.values()].some((r) => r.kind === q.hasRoom);
    return { met: has, progress: has ? 1 : 0, text: has ? 'Built' : 'Not built' };
  }
  if (q.foodTypes !== undefined) {
    const kinds = new Set<string>();
    for (const r of w.rooms.values()) if ((r.kind === 'cafe' || r.kind === 'restaurant' || r.kind === 'foodCourt') && r.status === 'occupied') kinds.add(r.kind);
    return { met: kinds.size >= q.foodTypes, progress: Math.min(1, kinds.size / q.foodTypes), text: `${kinds.size} / ${q.foodTypes}` };
  }
  if (q.minFloors !== undefined) {
    const f = w.floorsAbove;
    return { met: f >= q.minFloors, progress: Math.min(1, f / q.minFloors), text: `${f} / ${q.minFloors}` };
  }
  return { met: true, progress: 1, text: '' };
}

export function checkStars(w: World) {
  const next = STAR_RANKS[w.stars + 1];
  if (!next) return;
  if (next.requirements.every((q) => reqStatus(w, q).met)) {
    w.stars++;
    w.stateVersion++;
    w.notify('good', `★${w.stars} reached — "${next.title}"! New rooms and taller floors unlocked.`);
    w.emit('starUp', w.stars);
  }
}
