/**
 * Money, satisfaction, leasing, reputation, star ranks and the advisor.
 */
import { BALANCE, RENT_LOCATION, RENT_TIERS } from '../data/balance';
import { AMENITY } from '../data/tenants';
import { AGEING } from '../data/structure';
import { ROOMS, isBackOfHouse, isFunctionRoom, isPlant, isHall, isHome, isHotelRoom, isOffice, isOperated, isTenantRoom, isVenue } from '../data/rooms';
import type { RouteTree } from './routing';
import { STAR_RANKS, type StarRequirement } from '../data/stars';
import { XP } from '../data/levels';
import * as progress from './progress';
import { transportUpkeep } from '../data/transport';
import { DAY, durationText, isWeekend } from './time';
import type { DayStats, Room } from './types';
import { emptyLedger, levelName, type World } from './world';
import * as people from './people';
import * as business from './business';
import * as cleaning from './cleaning';
import * as units from './units';
import * as loans from './loans';
import * as reviews from './reviews';
import * as incidents from './incidents';
import * as hotel from './hotel';
import * as functions from './functions';
import * as utilities from './utilities';
import * as waste from './waste';
import * as seasons from './seasons';
import * as triptime from './triptime';
import * as lobby from './lobby';
import * as pets from './pets';
import * as kids from './kids';
import * as parking from './parking';
import * as brands from './brands';
import * as structure from './structure';
import * as neighbours from './neighbours';
import * as city from './city';

const T = BALANCE.TILE_M;

export interface SatPart { label: string; value: number }
export interface SatResult { total: number; parts: SatPart[] }

const operated = isOperated;
const STRUCTURE_TIRED = AGEING.TIRED_FROM;

// ───────────────────────── access & amenities ─────────────────────────
export function refreshAccess(w: World) {
  const src = people.streetSources(w);
  const tree = src.length ? w.graph.search(w, src) : null;
  // back-of-house rooms only need a route for staff (a Service Lift will do)
  let staff: RouteTree | null | undefined;
  for (const r of w.rooms.values()) {
    if (isHall(r.kind)) { r.noAccess = false; continue; }
    let t = tree;
    if (isBackOfHouse(r.kind)) t = staff === undefined ? (staff = src.length ? w.staffGraph.search(w, src) : null) : staff;
    r.noAccess = !t || t.costTo(r.level, (r.x + r.w / 2) * T).cost === Infinity;
  }
  refreshAmenities(w);
}

export function refreshAmenities(w: World) {
  units.refreshAmenities(w);
}

// ───────────────────────── satisfaction ─────────────────────────
/** Noise from the neighbours (either side, and half from the floors above and below), as felt by this room. */
export function noiseAround(w: World, r: Room): number {
  const sens = ROOMS[r.kind].noiseSensitivity * (units.tenantOf(r)?.noise ?? 1) * units.noiseFactor(r);
  if (!sens) return 0;
  const seen = new Set<number>();
  let n = 0;
  const g = w.grid.get(r.level);
  for (const x of [r.x - 1, r.x + r.w]) {
    const id = g?.get(x) ?? 0;
    if (id && !seen.has(id)) { seen.add(id); const o = w.rooms.get(id); if (o) n += ROOMS[o.kind].noise; }
  }
  for (const dl of [-1, 1]) {
    const gg = w.grid.get(r.level + dl);
    if (!gg) continue;
    for (let x = r.x; x < r.x + r.w; x++) {
      const id = gg.get(x);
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
  if (isHome(r.kind)) {
    if (up) parts.push({ label: `Height & view (${levelName(r.level)})`, value: base * Math.min(L.VIEW_MAX, up * L.VIEW_PER_FLOOR) });
  } else if (up) parts.push({ label: `Prestige address (${levelName(r.level)})`, value: base * Math.min(L.ADDRESS_MAX, up * L.ADDRESS_PER_FLOOR) });
  // amenities the tenant wants, a short trip away
  const score = units.amenityScore(w, r);
  const am = AMENITY.RENT_SPREAD * (score - 0.4);
  if (Math.abs(am) > 0.001) parts.push({ label: `Amenities nearby (${Math.round(score * 100)}% of wants)`, value: base * am });
  for (const u of units.installed(r)) if (u.rent) parts.push({ label: u.name, value: base * u.rent });
  const noise = noiseAround(w, r);
  if (noise) parts.push({ label: 'Noisy neighbours', value: -base * noise * L.NOISE_PER_POINT });
  if (w.stars > 1) parts.push({ label: `★${w.stars} tower prestige`, value: base * L.PER_STAR * (w.stars - 1) });
  if (lobby.rentShare(w)) parts.push({ label: `${lobby.style(w).name} lobby`, value: base * lobby.rentShare(w) });
  const petRent = pets.rentPart(r, base);
  if (petRent) parts.push(petRent);
  // events: a discount you agreed to, a celebrity paying double…
  const sub = parts.reduce((t, p) => t + p.value, 0);
  for (const m of incidents.rentParts(w, r)) parts.push({ label: m.label, value: sub * m.value });
  // a boom or slump in the city (data/city.ts)
  const cm = city.rentMul(w, r);
  if (cm !== 1) parts.push({ label: cm > 1 ? 'City boom' : 'City slump', value: sub * (cm - 1) });
  const total = Math.max(base * 0.4, parts.reduce((t, p) => t + p.value, 0));
  return { total, parts };
}

export function computeSat(w: World, r: Room, assumeTrip?: number): SatResult {
  const def = ROOMS[r.kind];
  const parts: SatPart[] = [];
  const tier = RENT_TIERS[r.tier];
  if (isHotelRoom(r.kind)) return hotel.appeal(w, r);
  if (isFunctionRoom(r.kind)) return functions.appeal(w, r);
  if (business.isRun(r)) {
    return business.runSat(w, r);
  } else if (isVenue(r.kind)) {
    // outdoor places: fewer customers expected in a quiet season or bad weather, none on a day it was shut
    const expect = seasons.outdoorExpect(w, r.kind);
    if (expect <= 0) parts.push({ label: 'Shut yesterday (season or weather): no complaints', value: 80 });
    else {
      // a posher tenant, or one with spoons, expects more customers
      const target = Math.max(1, Math.round((def.targetCustomers ?? 30) * expect * brands.expectMul(r)));
      const cust = r.customersYesterday || r.customersToday;
      const health = 20 + 80 * Math.min(1.25, cust / target);
      parts.push({ label: `Customers (${cust} / ${target} wanted${expect < 1 ? ', a quiet day outdoors' : ''})`, value: Math.round(health) });
    }
    if (r.custMood !== undefined && Math.abs(r.custMood - 85) >= 2.5) parts.push({ label: r.custMood >= 85 ? 'Customers arrive happy (quick trips here)' : 'Customers arrive fed up (long waits and trips here)', value: Math.max(-15 * brands.fussy(r), Math.min(5, Math.round((r.custMood - 85) * 0.4 * (r.custMood < 85 ? brands.fussy(r) : 1)))) });
    if (tier.sat) parts.push({ label: `Rent: ${tier.name}`, value: Math.round(tier.sat * 0.5) });
    const dirty = Math.round(cleaning.roomPenalty(r.dirt ?? 0) * brands.fussy(r));
    if (dirty) parts.push({ label: brands.fussy(r) > 1 ? 'Dirty (a fussy tenant)' : 'Dirty', value: -dirty });
    const up = units.bonus(r, 'sat');
    if (up) parts.push({ label: 'Upgrades', value: up });
    parts.push(...brands.satParts(w, r));
  } else if (isTenantRoom(r.kind)) {
    parts.push({ label: 'Base', value: BALANCE.SAT_BASE });
    parts.push(...triptime.satLines(r, assumeTrip !== undefined));
    const noise = noiseAround(w, r);
    if (noise) parts.push({ label: 'Noisy neighbours', value: -Math.round(noise) });
    const dirty = isOffice(r.kind) ? cleaning.roomPenalty(r.dirt ?? 0) : 0;
    if (dirty) parts.push({ label: 'Dirty office', value: -dirty });
    const grubby = cleaning.lobbyPenalty(w);
    if (grubby) parts.push({ label: 'Grubby lobby', value: -grubby });
    const grand = lobby.satLine(w);
    if (grand) parts.push(grand);
    parts.push(...pets.satParts(w, r));
    parts.push(...kids.satParts(w, r));
    const park = parking.satPart(w, r);
    if (park) parts.push(park);
    const choice = brands.tenantSat(w, r);
    if (choice) parts.push(choice);
    parts.push(...neighbours.satParts(w, r));
    if (isHome(r.kind)) parts.push({ label: 'Height & view', value: Math.round(Math.min(15, Math.max(0, r.level) * 0.5)) });
    else parts.push({ label: 'Prestige address', value: Math.round(Math.min(8, Math.max(0, r.level) * 0.25)) });
    // amenities this tenant cares about (the three that matter most are listed; the rest are summed)
    const lines = units.amenityLines(w, r);
    const total = units.amenitySat(w, r);
    const shown = lines.slice(0, 3).map((l) => ({ label: l.have >= 0.99 ? `${l.label} nearby` : l.have > 0 ? `${l.label}: a long trip` : `${l.label}: none nearby`, value: Math.round(l.sat) }));
    const rest = Math.round(total) - shown.reduce((t, p) => t + p.value, 0);
    for (const p of shown) if (p.value) parts.push(p);
    if (rest) parts.push({ label: 'Other amenities', value: rest });
    const up = units.bonus(r, 'sat');
    if (up) parts.push({ label: 'Upgrades', value: up });
    const t = units.tenantOf(r);
    if (tier.sat) parts.push({ label: `Rent: ${tier.name}`, value: Math.round(tier.sat * (tier.sat < 0 ? t?.rentSensitivity ?? 1 : 1)) });
    if (w.stars > 1) parts.push({ label: `★${w.stars} tower prestige`, value: (w.stars - 1) * 2 });
  } else {
    return { total: 100, parts: [] };
  }
  parts.push(...incidents.satParts(w, r));
  parts.push(...utilities.satParts(w, r));
  parts.push(...waste.satParts(w, r));
  parts.push(...structure.satParts(w, r));
  if (r.noAccess) parts.push({ label: 'No route from the street!', value: -40 });
  const total = Math.max(0, Math.min(100, parts.reduce((s, p) => s + p.value, 0)));
  return { total, parts };
}

// ───────────────────────── hourly ─────────────────────────
export function hourly(w: World) {
  refreshAmenities(w);
  let movedIn = 0, branded = 0;
  const repF = (0.5 + w.reputation / 100) * city.effects(w).lease; // a boom or slump in the city
  for (const r of w.rooms.values()) {
    if (r.status !== 'vacant' || operated(r.kind) || r.noAccess || r.closed) continue;
    const tier = RENT_TIERS[r.tier];
    let p: number;
    if (isVenue(r.kind)) {
      // shopkeepers want foot traffic: workers, residents, or a transit hub
      const pop = w.population;
      // …and like to open in a food hall or beside an anchor store (data/neighbours.ts)
      p = BALANCE.LEASE_CHANCE_PER_HOUR * 1.5 * tier.lease * repF * Math.min(1.5, 0.35 + pop / 60) * neighbours.leaseMul(w, r);
    } else {
      const d = computeSat(w, r, 80).total;
      p = BALANCE.LEASE_CHANCE_PER_HOUR * Math.max(0.05, Math.min(2, (d / 60) ** 2)) * tier.lease * repF * pets.leaseMul(w, r);
    }
    if (w.rng.chance(p)) {
      r.status = 'occupied';
      r.lowDays = 0;
      r.tripScore = 80; r.waitAvg = undefined; r.travelOver = undefined; r.custMood = undefined;
      r.customersToday = 0; r.customersYesterday = 0;
      r.tenant = units.pickTenant(w, r)?.id;
      pets.onLease(w, r);
      brands.onLease(w, r); // a shop or restaurant: the tenant brings its brand (and announces itself)
      if (r.brand) branded++;
      r.sat = computeSat(w, r).total;
      people.createOccupants(w, r);
      movedIn++;
    }
  }
  if (movedIn) {
    w.stateVersion++;
    const others = movedIn - branded;
    if (others) w.notify('good', others === 1 ? 'A new tenant moved in.' : `${others} new tenants moved in.`);
    progress.gain(w, XP.TENANT * movedIn, movedIn === 1 ? 'New tenant' : `${movedIn} new tenants`);
    seasons.count(w, 'leases', movedIn);
  }
  // businesses you run: customers react to prices and service within the hour
  for (const r of w.rooms.values()) if (business.isRun(r)) r.sat = computeSat(w, r).total;
  cleaning.hourly(w);
  // people relax a bit when they are inside
  for (const p of w.persons.values()) if (p.where === 'room') p.stress *= 0.6;
  checkStars(w);
}

// ───────────────────────── end of day ─────────────────────────
export function vacate(w: World, r: Room, why: string) {
  const def = ROOMS[r.kind];
  people.evictRoom(w, r);
  r.status = 'vacant';
  r.lowDays = 0;
  r.occupants = [];
  r.tenant = undefined;
  const name = r.brand ? `${r.brand.name} (${def.name})` : def.name;
  pets.onVacate(r);
  brands.onVacate(r);
  w.stateVersion++;
  w.notify('bad', `${name} on ${levelName(r.level)} ${why}`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
}

export function endOfDay(w: World, day: number) {
  const L = w.ledger;
  let settle = 0;
  const add = (cat: string, v: number) => { L.income[cat] = (L.income[cat] ?? 0) + v; settle += v; };
  const cost = (cat: string, v: number) => { L.expenses[cat] = (L.expenses[cat] ?? 0) + v; settle -= v; };
  for (const r of w.rooms.values()) {
    const def = ROOMS[r.kind];
    cost('Upkeep', def.upkeep + units.bonus(r, 'upkeep'));
    if (r.status === 'vacant' || business.isRun(r) || isHotelRoom(r.kind)) continue;
    if (def.rent) add('Rent', fairRent(w, r, r.customersToday).total * RENT_TIERS[r.tier].income);
  }
  // businesses you run: today's takings and costs (severance and training were paid when they happened)
  const biz = business.endOfDay(w);
  if (biz.revenue) add('Business sales', biz.revenue);
  if (biz.wages) cost('Wages', biz.wages);
  if (biz.stock) cost('Stock', biz.stock);
  if (biz.utilities) cost('Utilities & supplies', biz.utilities);
  for (const tr of w.transports.values()) cost('Transport upkeep', transportUpkeep(tr));
  const lobbyCost = lobby.upkeep(w);
  if (lobbyCost) cost('Lobby upkeep', lobbyCost);
  // power, water and data the city supplied (whatever your plant rooms didn't cover)
  const bill = utilities.cityBill(w);
  if (bill > 0) cost('Utility bills', bill);
  // the bank loan's daily repayment
  const repaid = w.host ? 0 : loans.endOfDay(w); // the site's loan is repaid by its first tower
  if (repaid) cost('Loan repayment', repaid);
  // parking, metro, hotel and event income were recorded during the day but not yet paid out
  const intraday = (L.income['Parking'] ?? 0) + (L.income['Metro tickets'] ?? 0) + (L.income['Hotel rooms'] ?? 0) + (L.income['Functions'] ?? 0);
  w.funds += settle + intraday;

  // the Metro Ledger's business column: a boom or slump starting, ending or on its way
  city.daily(w);

  // a day's wear (busy places age faster), before today's customer counts roll over; worn plant rooms supply less
  structure.age(w);
  if ([...w.rooms.values()].some((r) => isPlant(r.kind) && (r.wear ?? 0) > STRUCTURE_TIRED)) utilities.refresh(w);

  // satisfaction & move-outs
  let satSum = 0, satN = 0;
  for (const r of [...w.rooms.values()]) {
    // the tower's own venues (a Sky Garden) just roll their visitor count over
    if (operated(r.kind)) { if (isVenue(r.kind)) { r.customersYesterday = r.customersToday; r.customersToday = 0; } continue; }
    if (r.status === 'vacant') { r.customersYesterday = r.customersToday; r.salesYesterday = r.salesToday; r.customersToday = 0; r.salesToday = 0; continue; }
    // places closed at weekends keep Friday's numbers (so an empty Sunday doesn't look like failure)
    const closedDay = ROOMS[r.kind].weekdaysOnly && isWeekend(w.t - 1);
    if (isVenue(r.kind) && !closedDay) { r.customersYesterday = r.customersToday; r.salesYesterday = r.salesToday; }
    const s = computeSat(w, r);
    r.sat = s.total;
    if (business.isRun(r)) { r.customersToday = 0; r.salesToday = 0; continue; }
    if (isTenantRoom(r.kind)) { satSum += r.sat; satN++; }
    if (r.sat < BALANCE.MOVE_OUT_BELOW) r.lowDays++; else r.lowDays = 0;
    const patience = isVenue(r.kind) ? brands.patience(r) : BALANCE.MOVE_OUT_DAYS;
    if (r.lowDays >= patience) {
      vacate(w, r, isVenue(r.kind) ? 'closed — not enough customers.' : 'tenants moved out — they were unhappy.');
      if (!isVenue(r.kind)) seasons.count(w, 'noMoveOut');
    } else if (r.lowDays === patience - 1) {
      w.notify('warn', `${r.brand ? `${r.brand.name} (${ROOMS[r.kind].name})` : ROOMS[r.kind].name} on ${levelName(r.level)} is about to ${isVenue(r.kind) ? 'close' : 'move out'} (satisfaction ${Math.round(r.sat)}).`, { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } });
    }
    r.customersToday = 0; r.salesToday = 0;
  }
  pets.nightly(w);
  parking.endOfDay(w);
  const avgSat = satN ? satSum / satN : 0;
  const visitorAvg = L.visitorN ? L.visitorScore / L.visitorN : avgSat || 60;
  w.reputation = Math.max(0, Math.min(100, w.reputation * 0.75 + 0.25 * (0.6 * (avgSat || 60) + 0.4 * visitorAvg)));

  const income = Object.values(L.income).reduce((a, b) => a + b, 0);
  const expenses = Object.values(L.expenses).reduce((a, b) => a + b, 0);
  const breakdown: Record<string, number> = {};
  for (const [k, v] of Object.entries(L.income)) breakdown[k] = v;
  for (const [k, v] of Object.entries(L.expenses)) breakdown[k] = -v;
  const stat: DayStats = {
    day, income, expenses, population: w.population, avgSat, visitors: L.visitors, visitorPeak: L.visitorPeak ?? 0,
    avgWait: L.waitN ? L.waitSum / L.waitN : 0, breakdown,
  };
  w.stats.push(stat);
  if (w.stats.length > 60) w.stats.shift();
  // the day's XP comes once for the whole site (the other towers' days end first: see World.advance)
  if (w.host) { w.host.siteDay.profit += income - expenses; w.host.siteDay.visitors += L.visitors; }
  else { progress.endOfDay(w, income - expenses + w.siteDay.profit, L.visitors + w.siteDay.visitors); w.siteDay = { profit: 0, visitors: 0 }; }
  seasons.endOfDay(w, L.visitors, income - expenses);
  w.ledger = emptyLedger();
  for (const b of w.banks.values()) b.servedToday = 0;

  // bankruptcy (the site's money: checked by its first tower)
  if (w.host) { /* the first tower checks */ } else if (w.funds < BALANCE.BANKRUPT_LIMIT) {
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
  reviews.endOfDay(w);
  if (!w.host) checkStars(w);
  w.stateVersion++;
  w.emit('dayEnd', stat);
}

function advisor(w: World, stat: DayStats) {
  const net = stat.income - stat.expenses;
  w.notify(net >= 0 ? 'info' : 'warn', `Day ${stat.day + 1} closed: ${net >= 0 ? '+' : '−'}$${Math.abs(Math.round(net)).toLocaleString()} · population ${stat.population} · avg lift wait ${durationText(stat.avgWait)}.`);
  const blocked = [...w.rooms.values()].filter((r) => r.noAccess && !isPlant(r.kind));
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
  hotel.advise(w);
  utilities.advise(w);
  waste.advise(w);
  structure.advise(w);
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

/**
 * One item of a star's checklist. Stars belong to the whole site (data/site.ts): population, visitors
 * and hotel rooms are added up over its towers, a room counts in any tower, happiness is the average
 * over every tenant, and the floor count is the tallest tower's. The promotion review is at the first.
 */
export function reqStatus(w: World, q: StarRequirement): { met: boolean; progress: number; text: string } {
  const towers = w.towers;
  if (towers.length > 1 && !q.future && q.level === undefined) return siteStatus(w, towers, q);
  return towerStatus(w, q);
}

function siteStatus(w: World, towers: World[], q: StarRequirement): { met: boolean; progress: number; text: string } {
  const sum = (f: (t: World) => number) => towers.reduce((n, t) => n + f(t), 0);
  if (q.population !== undefined) {
    const p = sum((t) => t.population);
    return { met: p >= q.population, progress: Math.min(1, p / q.population), text: `${p.toLocaleString()} / ${q.population.toLocaleString()}` };
  }
  if (q.avgSatisfaction !== undefined) {
    let s = 0, n = 0;
    for (const t of towers) for (const r of t.rooms.values()) if (isTenantRoom(r.kind) && r.status === 'occupied') { s += r.sat; n++; }
    const a = n ? s / n : 0;
    return { met: a >= q.avgSatisfaction, progress: Math.min(1, a / q.avgSatisfaction), text: `${Math.round(a)} / ${q.avgSatisfaction}` };
  }
  if (q.hasRoom || q.anyRoom || q.foodTypes !== undefined || q.twin !== undefined) {
    // the best tower's answer
    const all = towers.map((t) => towerStatus(t, q));
    if (q.foodTypes !== undefined) {
      const kinds = new Set<string>();
      for (const t of towers) for (const r of t.rooms.values()) if (ROOMS[r.kind].category === 'food' && r.status === 'occupied') kinds.add(r.kind);
      return { met: kinds.size >= q.foodTypes, progress: Math.min(1, kinds.size / q.foodTypes), text: `${kinds.size} / ${q.foodTypes}` };
    }
    return all.reduce((b, s) => (s.met && !b.met) || s.progress > b.progress ? s : b);
  }
  if (q.visitorsPerDay !== undefined) {
    const v = sum((t) => visitorsPerDay(t));
    return { met: v >= q.visitorsPerDay, progress: Math.min(1, v / q.visitorsPerDay), text: `${v.toLocaleString()} / ${q.visitorsPerDay.toLocaleString()}` };
  }
  if (q.review !== undefined) return reviewStatus(w.site, q.review);
  if (q.hotelRooms !== undefined) {
    const n = sum((t) => hotel.roomsForRank(t));
    const desk = towers.some((t) => [...t.rooms.values()].some((r) => r.kind === 'frontDesk'));
    return { met: n >= q.hotelRooms, progress: Math.min(1, n / q.hotelRooms), text: desk ? `${n} / ${q.hotelRooms} rooms` : 'Needs a Front Desk' };
  }
  if (q.utilities) {
    // every tower with people in it supplies its own
    const all = towers.filter((t) => t.population > 0 || t === w.site).map((t) => utilities.selfSufficient(t));
    return all.reduce((b, s) => (!s.met && b.met) || s.progress < b.progress ? s : b);
  }
  if (q.minFloors !== undefined) {
    const f = Math.max(...towers.map((t) => t.floorsAbove));
    return { met: f >= q.minFloors, progress: Math.min(1, f / q.minFloors), text: `${f} / ${q.minFloors}` };
  }
  return towerStatus(w, q);
}

function towerStatus(w: World, q: StarRequirement): { met: boolean; progress: number; text: string } {
  if (q.future) return { met: false, progress: 0, text: 'Coming in a later milestone' };
  if (q.level !== undefined) {
    const need = progress.levelDef(q.level)?.xp ?? 0;
    return { met: w.level >= q.level, progress: w.level >= q.level ? 1 : Math.min(0.99, w.xp / Math.max(1, need)), text: `Level ${w.level} / ${q.level}` };
  }
  if (q.population !== undefined) {
    const p = w.population;
    return { met: p >= q.population, progress: Math.min(1, p / q.population), text: `${p.toLocaleString()} / ${q.population.toLocaleString()}` };
  }
  if (q.avgSatisfaction !== undefined) {
    const s = avgSatisfaction(w);
    return { met: s >= q.avgSatisfaction, progress: Math.min(1, s / q.avgSatisfaction), text: `${Math.round(s)} / ${q.avgSatisfaction}` };
  }
  if (q.hasRoom || q.anyRoom) {
    const kinds = q.anyRoom ?? [q.hasRoom!];
    const has = [...w.rooms.values()].some((r) => kinds.includes(r.kind));
    return { met: has, progress: has ? 1 : 0, text: has ? 'Built' : 'Not built' };
  }
  if (q.foodTypes !== undefined) {
    const kinds = new Set<string>();
    for (const r of w.rooms.values()) if (ROOMS[r.kind].category === 'food' && r.status === 'occupied') kinds.add(r.kind);
    return { met: kinds.size >= q.foodTypes, progress: Math.min(1, kinds.size / q.foodTypes), text: `${kinds.size} / ${q.foodTypes}` };
  }
  if (q.visitorsPerDay !== undefined) {
    const v = visitorsPerDay(w);
    return { met: v >= q.visitorsPerDay, progress: Math.min(1, v / q.visitorsPerDay), text: `${v.toLocaleString()} / ${q.visitorsPerDay.toLocaleString()}` };
  }
  if (q.review !== undefined) return reviewStatus(w, q.review);
  if (q.hotelRooms !== undefined) {
    const n = hotel.roomsForRank(w);
    const desk = [...w.rooms.values()].some((r) => r.kind === 'frontDesk');
    return { met: n >= q.hotelRooms, progress: Math.min(1, n / q.hotelRooms), text: desk ? `${n} / ${q.hotelRooms} rooms` : 'Needs a Front Desk' };
  }
  if (q.utilities) return utilities.selfSufficient(w);
  if (q.twin !== undefined) {
    let side = 0, bridge = false;
    for (const [l, s] of w.strips) {
      if (l < 1 || !s.gap) continue;
      side++;
      if (w.bridged(l)) bridge = true;
    }
    const text = side ? `${side} / ${q.twin} floors${bridge ? ', bridged' : ', needs a Sky Bridge'}` : 'No twin tower yet';
    return { met: side >= q.twin && bridge, progress: Math.min(side / q.twin, bridge ? 1 : 0.95), text };
  }
  if (q.minFloors !== undefined) {
    const f = w.floorsAbove;
    return { met: f >= q.minFloors, progress: Math.min(1, f / q.minFloors), text: `${f} / ${q.minFloors}` };
  }
  return { met: true, progress: 1, text: '' };
}

/** Visitors a day, averaged over the last 3 days. */
export function visitorsPerDay(w: World): number {
  const days = w.stats.slice(-3);
  return days.length ? Math.round(days.reduce((t, d) => t + d.visitors, 0) / days.length) : 0;
}

/** The mystery shopper item on the checklist: passed, on the way, or waiting for the rest of the list. */
function reviewStatus(w: World, bar: number): { met: boolean; progress: number; text: string } {
  const rank = w.stars + 1;
  const last = reviews.lastFor(w, rank);
  if (w.reviews.passed === rank) return { met: true, progress: 1, text: `Passed${last ? ` (${last.stars}★)` : ''}` };
  const progress = last ? Math.min(0.95, last.stars / bar) : 0;
  if (w.critic?.forRank === rank) return { met: false, progress, text: 'Here now' };
  if (!reviews.readyForReview(w)) return { met: false, progress, text: last ? `Got ${last.stars}★` : 'After the rest' };
  if (w.reviews.reason !== 'promotion') return { met: false, progress, text: 'Being arranged' };
  const days = Math.max(0, (w.reviews.nextT - w.t) / DAY);
  const when = days < 1 ? 'any time' : `~${Math.ceil(days)} days`;
  return { met: false, progress, text: last && !last.passed ? `Got ${last.stars}★ · again in ${when}` : `Due in ${when}` };
}

export function checkStars(w: World) {
  const next = STAR_RANKS[w.stars + 1];
  if (!next) return;
  if (next.requirements.every((q) => reqStatus(w, q).met)) {
    w.stars++;
    w.stateVersion++;
    w.notify('good', `★${w.stars} reached — "${next.title}"! New rooms, new challenges and taller floors.`);
    // the star opens the first level of its tier (and any banked XP carries on from there)
    progress.check(w);
    // a new star can switch systems on (the city's reach, for one): work the utilities out again
    utilities.refresh(w);
    seasons.onStarUp(w);
    w.emit('starUp', w.stars);
  }
}
