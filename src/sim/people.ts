/**
 * People: daily schedules, trips through the building, venue visits, visitors and the metro.
 * Only people inside the building have an Agent; everyone else is just a record.
 */
import { BALANCE } from '../data/balance';
import { ROOMS, isHome, isOffice, isTenantRoom, isVenue, type RoomKind } from '../data/rooms';
import { hash } from './rng';
import { at, dayOf, hourOf, isWeekend, HOUR, MIN } from './time';
import type { Agent, ArrivalMode, Dest, Person, Purpose, Room } from './types';
import type { SimEvent, World } from './world';
import type { LiftBank } from './lifts';
import type { RouteTree, Source } from './routing';
import { randomName } from './names';
import * as business from './business';
import { tenantById, venuesFor, type Amenity } from '../data/tenants';
import { RESIDENT_TRIPS, TRIPS } from '../data/trips';
import { PETS, PET_WANTS, type PetKind } from '../data/pets';
import * as pets from './pets';
import * as cleaning from './cleaning';
import * as units from './units';
import * as reviews from './reviews';
import * as incidents from './incidents';
import * as hotel from './hotel';
import * as functions from './functions';
import { CLEANING, inShift, shiftDef } from '../data/cleaning';
import { REVIEWS } from '../data/reviews';
import { LOBBY_FX } from '../data/lobby';
import * as lobby from './lobby';
import { DRONES } from '../data/drones';
import * as seasons from './seasons';
import * as visitors from './visitors';
import * as triptime from './triptime';
import * as parking from './parking';
import * as siteplan from './site';
import { SITE } from '../data/site';
import * as brands from './brands';
import * as racing from './racing';
import * as guide from './guide';
import * as kids from './kids';
import { KIDS } from '../data/kids';
import * as upg from './upgrades';
import * as neighbours from './neighbours';

const T = BALANCE.TILE_M;
/** Business kinds by amenity (who sells coffee, food, groceries …), and the ones visitors come for. */
const VENUES = new Map<Amenity, RoomKind[]>();
const venueKinds = (a: Amenity) => { let v = VENUES.get(a); if (!v) { v = venuesFor(a); VENUES.set(a, v); } return v; };
let visitorKinds: RoomKind[] | null = null;
/** Visitors go anywhere that draws a crowd (not the clinic, daycare or laundromat). */
const VISITOR_VENUES = () => (visitorKinds ??= (Object.keys(ROOMS) as RoomKind[]).filter((k) => isVenue(k) && ROOMS[k].draw > 0));
const TRIP_COST = new Map(RESIDENT_TRIPS.map((t) => [t.amenity, t.maxCost]));

/** How keen this tenant is on an amenity: scales how often they go out for it (a pet owner also wants pet care). */
function interest(tenantId: string | undefined, a: Amenity, pet?: PetKind): number {
  const want = tenantById(tenantId)?.wants[a] ?? (pet ? PET_WANTS[pet][a] : undefined) ?? 0;
  return TRIPS.INTEREST_BASE + TRIPS.INTEREST_PER_WANT * want;
}

// ───────────────────────── places ─────────────────────────
export function streetSources(w: World): Source[] {
  const s = w.strips.get(0);
  if (!s) return [];
  return [
    { level: 0, x: s.x0 * T - 8, cost: 0 },
    { level: 0, x: s.x1 * T + 8, cost: 0 },
  ];
}

/** A stable spot inside a room for a given person (spreads people out). */
export function roomPoint(r: Room, pid: number): number {
  return (r.x + (0.15 + 0.7 * hash(pid * 7 + r.id)) * r.w) * T;
}

/** Staff, cleaners, housekeepers and emergency crews: the people allowed in Service Lifts. */
export const isCrew = (p: Person) => p.kind === 'staff' || p.kind === 'cleaner' || p.kind === 'responder';

/** The route map this person uses: crews may take Service Lifts, everyone else can't. */
function graphOf(w: World, p: Person) {
  return isCrew(p) ? w.staffGraph : w.graph;
}

function hereSources(w: World, p: Person): Source[] {
  if (p.ag) return [{ level: p.ag.level, x: p.ag.x, cost: 0 }];
  if (p.where === 'room' && p.roomId !== undefined) {
    const r = w.rooms.get(p.roomId);
    if (r) return [{ level: r.level, x: roomPoint(r, p.id), cost: 0 }];
  }
  return streetSources(w);
}

function freeCarPark(w: World): Room | undefined {
  for (const r of w.rooms.values()) {
    if (r.kind === 'carPark' && !r.noAccess && (r.parked ?? 0) < upg.capacity(r)) return r;
  }
  return undefined;
}

function metroStation(w: World): Room | undefined {
  for (const r of w.rooms.values()) if (r.kind === 'metro' && !r.noAccess) return r;
  return undefined;
}

/**
 * Underground Concourse (data/site.ts): a driver whose tower has no free car park parks in the one
 * across, and comes in through the concourse. Their bay is counted there, and they pay that tower's
 * fee on the way out (finishExit).
 */
function parkAcross(p: Person, sh: siteplan.Shared, t: number) {
  sh.room.parked = (sh.room.parked ?? 0) + 1;
  p.parkShared = sh.tower.towerId;
  p.parkT = t;
  sh.tower.parking.today.cars++;
}

/** The concourse this person leaves by: back to the car they parked across, or to the metro station across. */
function wayOutAcross(w: World, p: Person): Room | undefined {
  if (p.parkShared !== undefined) {
    for (const r of w.rooms.values()) if (r.kind === 'concourse' && r.link === p.parkShared && !r.noAccess) return r;
    return undefined;
  }
  if (p.mode === 'metro' && !metroStation(w)) return siteplan.sharedVia(w, 'metro')?.via;
  return undefined;
}

/** Is this shop, café or restaurant trading at hour h? (A business you run also needs its staff.) */
export function venueOpen(w: World, r: Room, h: number): boolean {
  return business.isOpenNow(w, r, h);
}

export function assignMode(w: World): ArrivalMode {
  const r = w.rng.next();
  if (r < BALANCE.CAR_SHARE) return 'car';
  if (r < BALANCE.CAR_SHARE + BALANCE.METRO_SHARE) return 'metro';
  return 'walk';
}

// ───────────────────────── people records ─────────────────────────
export function newPerson(w: World, kind: Person['kind'], extra: Partial<Person> = {}): Person {
  const p: Person = {
    id: w.nextId++, kind, name: randomName(w.rng), mode: assignMode(w), look: Math.floor(w.rng.next() * 1e6),
    stress: 0, commuter: false, where: 'outside', ...extra,
  };
  w.persons.set(p.id, p);
  return p;
}

/** Fill a newly leased office or home with people (how many depends on the unit and the tenant). */
export function createOccupants(w: World, r: Room) {
  const def = ROOMS[r.kind];
  const tenant = tenantById(r.tenant);
  if (isOffice(r.kind)) {
    for (let i = 0; i < def.capacity; i++) {
      const p = newPerson(w, 'worker', { work: r.id });
      r.occupants.push(p.id);
      planPerson(w, p, Math.floor(w.t / w.dayLength()), w.t, true);
    }
  } else if (isHome(r.kind)) {
    const [lo, hi] = tenant?.people ?? [1, def.capacity];
    const n = Math.min(def.capacity, w.rng.int(lo, hi));
    const h = hourOf(w.t);
    for (let i = 0; i < n; i++) {
      // a family's kids (everyone after the two parents) go to school instead (data/kids.ts)
      const commuter = w.rng.chance(tenant?.commuters ?? 0.6) && !(tenant?.id === KIDS.TENANT && i >= KIDS.PARENTS);
      const p = newPerson(w, 'resident', { home: r.id, commuter });
      r.occupants.push(p.id);
      if (h > 7 && h < 22) arriveFromOutside(w, p, r, 'moveIn');
      else enterRoom(w, p, r);
      planPerson(w, p, Math.floor(w.t / w.dayLength()), w.t);
    }
  }
}

export function removePerson(w: World, pid: number) {
  const p = w.persons.get(pid);
  if (!p) return;
  detachAgent(w, p);
  if (p.where === 'room' && p.roomId !== undefined) {
    const r = w.rooms.get(p.roomId);
    if (r) r.inside = Math.max(0, (r.inside ?? 0) - 1);
  }
  if (p.parkedAt !== undefined) {
    const cp = w.rooms.get(p.parkedAt);
    if (cp) cp.parked = Math.max(0, (cp.parked ?? 0) - 1);
  }
  if (p.parkShared !== undefined) unparkAcross(w, p, false);
  for (const st of w.trains.values()) { const i = st.queue.indexOf(pid); if (i >= 0) st.queue.splice(i, 1); }
  for (const st of w.pads.values()) { const i = st.queue.indexOf(pid); if (i >= 0) st.queue.splice(i, 1); }
  w.persons.delete(pid);
}

function detachAgent(w: World, p: Person) {
  const a = p.ag;
  if (a?.bank !== undefined) {
    const b = w.banks.get(a.bank);
    b?.removeWaiting(p.id);
    b?.removeRider(p.id);
  }
  p.ag = undefined;
  w.active.delete(p.id);
}

/** Room is being demolished or vacated: move everyone out of it. */
export function evictRoom(w: World, r: Room) {
  for (const pid of [...r.occupants]) removePerson(w, pid);
  r.occupants = [];
  for (const p of [...w.persons.values()]) {
    if (p.parkedAt === r.id) { p.parkedAt = undefined; }
    if (p.where === 'room' && p.roomId === r.id) {
      r.inside = Math.max(0, (r.inside ?? 0) - 1);
      p.where = 'outside'; p.roomId = undefined;
      if (p.kind === 'visitor') { w.persons.delete(p.id); continue; }
      // back to base without a trip (keeps things simple)
      const base = baseRoom(w, p);
      if (base && base.id !== r.id) enterRoom(w, p, base);
    } else if (p.ag && p.ag.dest.kind === 'room' && p.ag.dest.roomId === r.id) {
      if (p.kind === 'visitor') goExit(w, p, 'leave');
      else { const base = baseRoom(w, p); if (base && base.id !== r.id) goTo(w, p, base, 'fromVenue'); else goExit(w, p, 'leave'); }
    } else if (p.ag && p.ag.dest.kind === 'exit' && p.ag.dest.roomId === r.id) {
      goExit(w, p, 'leave', true);
    }
  }
  const pad = w.pads.get(r.id);
  if (pad) { for (const pid of pad.queue) w.persons.delete(pid); pad.queue = []; }
  const st = w.trains.get(r.id);
  if (st) {
    for (const pid of st.queue) {
      const p = w.persons.get(pid);
      if (!p) continue;
      p.pending = undefined;
      if (p.kind === 'visitor') w.persons.delete(pid);
    }
    st.queue = [];
  }
  r.inside = 0;
}

function baseRoom(w: World, p: Person): Room | undefined {
  if ((p.kind === 'worker' || p.kind === 'staff' || p.kind === 'cleaner' || p.kind === 'attendee') && p.work !== undefined) return w.rooms.get(p.work);
  if ((p.kind === 'resident' || p.kind === 'guest') && p.home !== undefined) return w.rooms.get(p.home);
  return undefined;
}

// ───────────────────────── trips ─────────────────────────
export function enterRoom(w: World, p: Person, r: Room) {
  p.where = 'room';
  p.roomId = r.id;
  if (p.walking && r.id === p.home) p.walking = false; // home from the dog walk
  r.inside = (r.inside ?? 0) + 1;
}

function leavePlace(w: World, p: Person) {
  if (p.where === 'room' && p.roomId !== undefined) {
    const r = w.rooms.get(p.roomId);
    if (r) r.inside = Math.max(0, (r.inside ?? 0) - 1);
  }
  p.roomId = undefined;
}

function startTrip(w: World, p: Person, tree: RouteTree, level: number, x: number, dest: Dest, purpose: Purpose, spawnX?: number): boolean {
  const res = tree.pathTo(level, x);
  if (!res) return false;
  leavePlace(w, p);
  const a: Agent = {
    level: res.origin.level, x: spawnX ?? res.origin.x, lane: (hash(p.id) - 0.5) * 1.2,
    legs: res.legs, li: -1, phase: 'walk', facing: 1, purpose, dest, startT: w.t, waitSince: 0, waited: 0,
  };
  p.ag = a;
  p.where = 'moving';
  p.fails = 0;
  w.active.add(p.id);
  advance(w, p);
  return true;
}

/** Trip from wherever the person is to a room. */
export function goTo(w: World, p: Person, r: Room, purpose: Purpose): boolean {
  if (p.ag) detachAgent(w, p);
  const tree = graphOf(w, p).search(w, hereSources(w, p));
  if (startTrip(w, p, tree, r.level, roomPoint(r, p.id), { kind: 'room', roomId: r.id }, purpose)) return true;
  failTrip(w, p);
  return false;
}

/** Leave the building by car, metro or on foot. */
export function goExit(w: World, p: Person, purpose: Purpose, forceStreet = false, from?: Source[]): boolean {
  const src = from ?? hereSources(w, p);
  if (p.ag) detachAgent(w, p);
  const tree = graphOf(w, p).search(w, src);
  type Opt = { level: number; x: number; dest: Dest };
  const opts: Opt[] = [];
  const cp = p.parkedAt !== undefined ? w.rooms.get(p.parkedAt) : undefined;
  const st = metroStation(w);
  if (!forceStreet && cp) opts.push({ level: cp.level, x: roomPoint(cp, p.id), dest: { kind: 'exit', via: 'car', roomId: cp.id } });
  else if (!forceStreet && p.mode === 'metro' && st) opts.push({ level: st.level, x: roomPoint(st, p.id), dest: { kind: 'exit', via: 'metro', roomId: st.id } });
  else if (!forceStreet && p.mode === 'drone' && !seasons.grounded(w)) for (const pad of dronePorts(w)) opts.push({ level: pad.level, x: roomPoint(pad, p.id), dest: { kind: 'exit', via: 'drone', roomId: pad.id } });
  else if (!forceStreet) { const via = wayOutAcross(w, p); if (via) opts.push({ level: via.level, x: roomPoint(via, p.id), dest: { kind: 'exit', via: 'walk', roomId: via.id } }); }
  for (const s of streetSources(w)) opts.push({ level: s.level, x: s.x, dest: { kind: 'exit', via: 'walk' } });
  let best: Opt | null = null, bc = Infinity;
  for (let i = 0; i < opts.length; i++) {
    const o = opts[i];
    let c = tree.costTo(o.level, o.x).cost;
    // prefer own car / metro / air taxi, or the concourse to the car or station across
    if (o.dest.kind === 'exit' && (o.dest.via !== 'walk' || o.dest.roomId !== undefined) && c < Infinity) c -= 1e4;
    if (c < bc) { bc = c; best = o; }
  }
  if (best && startTrip(w, p, tree, best.level, best.x, best.dest, purpose)) return true;
  // stuck: teleport out
  leavePlace(w, p);
  finishExit(w, p);
  return false;
}

/** Someone outside comes into the building headed for a room. */
export function arriveFromOutside(w: World, p: Person, r: Room, purpose: Purpose): boolean {
  if (r.noAccess) { failTrip(w, p, r); return false; }
  let sources: Source[] | null = null;
  if (p.mode === 'car') {
    const cp = freeCarPark(w);
    if (cp) {
      parking.park(w, p, cp);
      sources = [{ level: cp.level, x: roomPoint(cp, p.id), cost: 0 }];
    } else {
      const sh = siteplan.sharedVia(w, 'carPark');
      if (sh) { parkAcross(p, sh, w.t); sources = [{ level: sh.via.level, x: roomPoint(sh.via, p.id), cost: 0 }]; }
    }
  } else if (p.mode === 'metro') {
    const st = metroStation(w);
    if (st) {
      w.trains.get(st.id)?.queue.push(p.id);
      p.pending = `metro:${r.id}:${purpose}`;
      return true;
    }
    const sh = siteplan.sharedVia(w, 'metro');
    if (sh) sources = [{ level: sh.via.level, x: roomPoint(sh.via, p.id), cost: 0 }];
  }
  if (!sources) { sources = streetSources(w); cleaning.lobbyTraffic(w); }
  if (!sources.length) { failTrip(w, p, r); return false; }
  const tree = graphOf(w, p).search(w, sources);
  if (startTrip(w, p, tree, r.level, roomPoint(r, p.id), { kind: 'room', roomId: r.id }, purpose)) return true;
  if (p.parkedAt !== undefined) {
    const cp = w.rooms.get(p.parkedAt);
    if (cp) cp.parked = Math.max(0, (cp.parked ?? 0) - 1);
    p.parkedAt = undefined;
  }
  if (p.parkShared !== undefined) unparkAcross(w, p, false);
  failTrip(w, p, r);
  return false;
}

function failTrip(w: World, p: Person, r?: Room) {
  const room = r ?? baseRoom(w, p);
  if (room && p.kind !== 'visitor') { room.tripScore += (0 - room.tripScore) * BALANCE.TRIP_EMA; if (isTenantRoom(room.kind)) triptime.failed(room); }
  if (p.critic) reviews.onStuck(w, r);
  if (p.kind === 'visitor') { w.ledger.visitorScore += 0; w.ledger.visitorN++; }
}

function recordTrip(w: World, p: Person, a: Agent): number {
  const tt = triptime.measure(a, w.t);
  const score = triptime.score(tt);
  if (p.critic) reviews.onTrip(w, p, a, score);
  if (p.kind === 'visitor') { w.ledger.visitorScore += Math.max(0, Math.min(100, score + lobby.visitorTripBonus(w) + brands.visitorScore(w)) - cleaning.lobbyPenalty(w) * 2); w.ledger.visitorN++; return score; }
  if (p.kind === 'staff' || p.kind === 'cleaner' || p.kind === 'responder') return score;
  const base = baseRoom(w, p);
  if (base) { base.tripScore += (score - base.tripScore) * BALANCE.TRIP_EMA; if (isTenantRoom(base.kind)) triptime.remember(base, tt); }
  return score;
}

function advance(w: World, p: Person) {
  const a = p.ag!;
  a.li++;
  if (a.li >= a.legs.length) { arrive(w, p); return; }
  const leg = a.legs[a.li];
  switch (leg.t) {
    case 'walk':
      a.phase = 'walk';
      a.level = leg.level;
      break;
    case 'lift': {
      const b = w.banks.get(leg.tr);
      if (!b || !b.stopSet.has(leg.from) || !b.stopSet.has(leg.to)) { replan(w, p); return; }
      a.phase = 'wait';
      a.bank = leg.tr;
      a.waitSince = w.t;
      a.rethinkT = w.t + BALANCE.RETHINK_FIRST_S * (0.75 + 0.5 * ((p.id * 0.618) % 1)); // spread out, so a crowd doesn't all move at once
      b.enqueue(p.id, leg.from, leg.to > leg.from ? 1 : -1);
      break;
    }
    case 'stair': {
      const tr = w.transports.get(leg.tr);
      if (!tr) { replan(w, p); return; }
      const up = leg.to > leg.from;
      const xl = tr.x * T + 0.6, xr = (tr.x + tr.w) * T - 0.6;
      a.phase = 'stairs';
      a.sFrom = leg.from; a.sTo = leg.to;
      a.sFromX = up ? xl : xr; a.sToX = up ? xr : xl;
      a.sT = 0;
      a.sDur = tr.kind === 'escalator' ? BALANCE.ESCALATOR_S : up ? BALANCE.STAIRS_UP_S : BALANCE.STAIRS_DOWN_S;
      if (tr.kind === 'escalator') a.sEsc = true; else delete a.sEsc;
      a.facing = up ? 1 : -1;
      break;
    }
  }
}

function arrive(w: World, p: Person) {
  const a = p.ag!;
  const dest = a.dest;
  if (dest.kind === 'exit') {
    if ((dest.via === 'metro' || dest.via === 'drone') && dest.roomId !== undefined && w.rooms.has(dest.roomId)) {
      a.phase = 'platform';
      recordTrip(w, p, a);
      return;
    }
    recordTrip(w, p, a);
    if (dest.via === 'walk' && dest.roomId === undefined) cleaning.lobbyTraffic(w);
    finishExit(w, p);
    return;
  }
  const r = w.rooms.get(dest.roomId);
  detachAgent(w, p);
  if (!r) { p.where = 'outside'; if (p.kind === 'visitor') w.persons.delete(p.id); else goExit(w, p, 'leave'); return; }
  const score = recordTrip(w, p, a);
  if (a.purpose === 'checkIn') { hotel.atDesk(w, p, r); return; }
  if (a.purpose === 'checkOut') { hotel.atDeskOut(w, p, r); return; }
  if (a.purpose === 'toVenue') {
    const def = ROOMS[r.kind];
    if (venueOpen(w, r, hourOf(w.t)) && (r.inside ?? 0) < upg.capacity(r) && business.serveCustomer(w, r, triptime.spendShare(score))) {
      enterRoom(w, p, r);
      r.customersToday++;
      triptime.rememberCustomer(r, score);
      if (p.critic) reviews.onVenueIn(w, r);
      cleaning.addDirt(w, r, CLEANING.PER_CUSTOMER[r.kind] ?? 0);
      // pupils stay until the Tower School closes, kids at the Kids' Club until a parent's home (data/kids.ts)
      const close = def.stayToClose && def.hours ? at(dayOf(w.t), def.hours[1]) - w.rng.range(KIDS.LEAVE_BEFORE_CLOSE[0], KIDS.LEAVE_BEFORE_CLOSE[1]) * HOUR : 0;
      p.stayUntil = close > w.t + 10 * MIN ? close : w.t + (def.stayMinutes ?? 30) * MIN * w.rng.range(0.7, 1.3);
      w.events.push(p.stayUntil, { pid: p.id, act: 'venueDone' });
    } else {
      // turned away (full or closed): move on from the doorway
      if (p.critic) reviews.onTurnedAway(w, r, !venueOpen(w, r, hourOf(w.t)) ? 'closed' : (r.inside ?? 0) >= upg.capacity(r) ? 'full' : 'busy');
      p.stress = Math.min(100, p.stress + 12);
      p.where = 'outside';
      p.roomId = undefined;
      afterVenue(w, p, [{ level: r.level, x: roomPoint(r, p.id), cost: 0 }], r.id);
    }
    return;
  }
  enterRoom(w, p, r);
  if (p.kind === 'attendee' && r.id === p.work) functions.arrived(w, p, r, score);
  if (p.pending && !p.pending.startsWith('metro')) {
    const act = p.pending;
    p.pending = undefined;
    handleEvent(w, { pid: p.id, act });
  }
}

export function finishExit(w: World, p: Person) {
  detachAgent(w, p);
  p.where = 'outside';
  p.roomId = undefined;
  if (p.parkedAt !== undefined) {
    const cp = w.rooms.get(p.parkedAt);
    if (cp) cp.parked = Math.max(0, (cp.parked ?? 0) - 1);
    p.parkedAt = undefined;
    parking.payOnExit(w, p); // drivers pay for their stay on the way out
  }
  if (p.parkShared !== undefined) unparkAcross(w, p, true);
  // visitors, contract cleaners, crews and checked-out guests are gone for good; everyone else comes back later
  if (p.kind === 'visitor' || p.kind === 'attendee' || p.contract || p.callout !== undefined || p.kind === 'responder' || (p.kind === 'guest' && p.home === undefined)) { w.persons.delete(p.id); w.cleanerPids.delete(p.id); w.crewPids.delete(p.id); }
  else if (p.pending && !p.pending.startsWith('metro')) p.pending = undefined;
}

/** A car parked in the tower across drives off: its bay is free again, and (if `pay`) the stay is paid to that tower. */
function unparkAcross(w: World, p: Person, pay: boolean) {
  const t = w.tower(p.parkShared!);
  p.parkShared = undefined;
  if (!t) { p.parkT = undefined; return; }
  for (const r of t.rooms.values()) if (r.kind === 'carPark' && (r.parked ?? 0) > 0) { r.parked = (r.parked ?? 0) - 1; break; }
  if (pay) parking.payOnExit(t, p); else p.parkT = undefined;
}

/** Put someone straight into a room, wherever they were (an emergency crew that got stuck on the way). */
export function placeIn(w: World, p: Person, r: Room) {
  detachAgent(w, p);
  leavePlace(w, p);
  enterRoom(w, p, r);
}

/** Customers leave a venue now (a fire, a power cut) and move on. Staff stay to help. */
export function evacuate(w: World, r: Room) {
  for (const p of [...w.persons.values()]) {
    if (p.where !== 'room' || p.roomId !== r.id) continue;
    if (p.kind === 'responder' || p.kind === 'staff' || p.kind === 'cleaner') continue;
    if (p.critic) reviews.onTurnedAway(w, r, 'closed');
    afterVenue(w, p, [{ level: r.level, x: roomPoint(r, p.id), cost: 0 }], r.id);
  }
}

/**
 * Someone queuing for a lift looks for a quicker way: another lift, or the stairs. They weigh their own
 * place in this queue (and the car on its way) against the usual estimate for the others, and only walk
 * over for a clear gain (BALANCE.SWITCH_*). True if they switched.
 */
function rethink(w: World, p: Person): boolean {
  const a = p.ag!, leg = a.legs[a.li];
  const b = a.bank !== undefined ? w.banks.get(a.bank) : undefined;
  if (!b || !leg || leg.t !== 'lift' || (a.switches ?? 0) >= BALANCE.SWITCH_MAX) return false;
  const dir: 1 | -1 = leg.to > leg.from ? 1 : -1;
  const mine = b.waitFor(p.id, leg.from, dir);
  if (mine < BALANCE.SWITCH_MIN_S) return false; // the car's nearly here
  const target = destTarget(w, p);
  if (!target) return false;
  const margin = Math.max(BALANCE.SWITCH_MIN_S, mine * BALANCE.SWITCH_SHARE);
  const tree = graphOf(w, p).search(w, [{ level: a.level, x: a.x, cost: 0 }], { tr: b.tr.id, level: leg.from, wait: Math.max(0, mine - margin) });
  const res = tree.pathTo(target.level, target.x);
  if (!res) return false;
  const first = res.legs.find((l) => l.t !== 'walk');
  if (first && first.t === 'lift' && first.tr === b.tr.id && first.from === leg.from) return false; // staying is still best
  // walk over: what they've waited so far still counts towards the trip
  const so = w.t - a.waitSince;
  a.waited += so;
  w.ledger.waitSum += so;
  b.removeWaiting(p.id);
  a.bank = undefined;
  a.phase = 'walk';
  a.switches = (a.switches ?? 0) + 1;
  a.legs = res.legs;
  a.li = -1;
  advance(w, p);
  return true;
}

/** The point a person's trip is heading for (their room, or the exit room they picked), or null. */
function destTarget(w: World, p: Person): { level: number; x: number } | null {
  const a = p.ag!;
  const id = a.dest.kind === 'room' ? a.dest.roomId : a.dest.roomId;
  const r = id !== undefined ? w.rooms.get(id) : undefined;
  return r ? { level: r.level, x: roomPoint(r, p.id) } : null;
}

/** Recompute a moving person's route from where they are now. */
function replan(w: World, p: Person) {
  const a = p.ag;
  if (!a) return;
  if (a.bank !== undefined) {
    const b = w.banks.get(a.bank);
    b?.removeWaiting(p.id);
    b?.removeRider(p.id);
    a.bank = undefined;
  }
  if (a.phase === 'stairs' && a.sFrom !== undefined) { a.level = a.sFrom; a.x = a.sFromX ?? a.x; }
  a.phase = 'walk';
  const tree = graphOf(w, p).search(w, [{ level: a.level, x: a.x, cost: 0 }]);
  let target: { level: number; x: number } | null = null;
  if (a.dest.kind === 'room') {
    const r = w.rooms.get(a.dest.roomId);
    if (r) target = { level: r.level, x: roomPoint(r, p.id) };
  } else if (a.dest.roomId !== undefined) {
    const r = w.rooms.get(a.dest.roomId);
    if (r) target = { level: r.level, x: roomPoint(r, p.id) };
  }
  if (!target) { goExit(w, p, a.purpose, true); return; }
  const res = tree.pathTo(target.level, target.x);
  if (!res) {
    // nowhere to go: teleport to the destination so nobody is stuck forever
    failTrip(w, p);
    if (a.dest.kind === 'room') {
      const r = w.rooms.get(a.dest.roomId)!;
      detachAgent(w, p);
      if (a.purpose === 'toVenue') { p.where = 'outside'; if (p.kind === 'visitor') w.persons.delete(p.id); }
      else enterRoom(w, p, r);
    } else finishExit(w, p);
    return;
  }
  a.legs = res.legs;
  a.li = -1;
  advance(w, p);
}

export function replanWaiting(w: World, pid: number) {
  const p = w.persons.get(pid);
  if (p?.ag) { p.ag.bank = undefined; replan(w, p); }
}

export function ejectRider(w: World, pid: number, level: number) {
  const p = w.persons.get(pid);
  if (!p?.ag) return;
  p.ag.level = level;
  p.ag.bank = undefined;
  replan(w, p);
}

export function riderDest(w: World, pid: number): number | null {
  const a = w.persons.get(pid)?.ag;
  if (!a) return null;
  const leg = a.legs[a.li];
  return leg && leg.t === 'lift' ? leg.to : null;
}

export function onBoard(w: World, pid: number, bank: LiftBank, car: number) {
  const a = w.persons.get(pid)?.ag;
  if (!a) return;
  const waited = w.t - a.waitSince;
  a.waited += waited;
  a.phase = 'ride';
  a.car = car;
  bank.waitEMA = bank.waitEMA * 0.92 + waited * 0.08;
  bank.servedToday++;
  if (w.persons.get(pid)?.critic) reviews.onBoard(w, bank.cars[car]?.riders.length ?? 1, bank.cap, a.level);
  w.ledger.waitSum += waited;
  w.ledger.waitN++;
}

export function onAlight(w: World, pid: number, level: number, bank: LiftBank, car: number) {
  const p = w.persons.get(pid);
  const a = p?.ag;
  if (!p || !a) return;
  a.level = level;
  a.x = bank.carX(car);
  a.bank = undefined;
  a.car = undefined;
  advance(w, p);
}

/** After construction changes: fix anyone whose route now uses something that is gone. */
export function revalidateAgents(w: World) {
  for (const pid of [...w.active]) {
    const p = w.persons.get(pid);
    const a = p?.ag;
    if (!p || !a) { w.active.delete(pid); continue; }
    if (a.phase === 'ride' || a.phase === 'platform') continue;
    let bad = false;
    let lv = a.level, x = a.x; // where they'll be at the start of each leg
    for (let i = Math.max(0, a.li); i < a.legs.length; i++) {
      const l = a.legs[i];
      if (l.t === 'lift') { const b = w.banks.get(l.tr); if (!b || !b.stopSet.has(l.from) || !b.stopSet.has(l.to)) { bad = true; break; } }
      if (l.t === 'stair' && !w.transports.has(l.tr)) { bad = true; break; }
      if (l.t === 'walk' && !w.strips.has(l.level) && l.level !== 0) { bad = true; break; }
      // twin towers: a walk across open air (its Sky Bridge was taken away)
      if (l.t === 'walk') {
        if (l.level === lv && w.graph.apart(lv, x, l.x)) { bad = true; break; }
        lv = l.level; x = l.x;
      } else {
        const tr = w.transports.get(l.tr);
        lv = l.to; x = tr ? (tr.x + tr.w / 2) * T : x;
      }
    }
    if (bad) replan(w, p);
  }
}

/** Still more than an hour of today's shift left (staff: before closing; office workers: before home time)? */
function worthComingIn(w: World, p: Person, r: Room): boolean {
  const h = hourOf(w.t);
  if (p.kind === 'staff') { const hrs = ROOMS[r.kind].hours; return !!hrs && h < hrs[1] - 1; }
  return h < (tenantById(r.tenant)?.hours?.[1] ?? 17.5) - 1;
}

// ───────────────────────── venues ─────────────────────────
function chooseVenue(w: World, tree: RouteTree, kinds: RoomKind[], maxCost: number, exclude?: number): { room: Room; cost: number } | null {
  const h = hourOf(w.t);
  let total = 0;
  const cands: { room: Room; weight: number; cost: number }[] = [];
  for (const r of w.rooms.values()) {
    if (!kinds.includes(r.kind) || r.id === exclude || !venueOpen(w, r, h)) continue;
    const free = upg.capacity(r) - (r.inside ?? 0);
    if (free <= 0) continue;
    const c = tree.costTo(r.level, roomPoint(r, 0)).cost;
    if (c > maxCost) continue;
    const weight = (1 / (1 + c / 25)) * (free + 1) * (0.4 + r.sat / 100) * business.footfallFactor(w, r) * cleaning.footfallFactor(r) * (1 + units.bonus(r, 'footfall')) * incidents.customerFactor(w, r) * seasons.venueMul(w, r.kind, upg.bonus(r, 'weather')) * guide.pull(w, r) * neighbours.pull(w, r);
    cands.push({ room: r, weight, cost: c });
    total += weight;
  }
  if (!cands.length) return null;
  let pick = w.rng.next() * total;
  for (const c of cands) { pick -= c.weight; if (pick <= 0) return c; }
  return cands[cands.length - 1];
}

function goVenue(w: World, p: Person, kinds: RoomKind[], maxCost: number, src?: Source[], exclude?: number): boolean {
  const sources = src ?? hereSources(w, p);
  const tree = graphOf(w, p).search(w, sources);
  const v = chooseVenue(w, tree, kinds, maxCost, exclude);
  if (!v) return false;
  if (p.ag) detachAgent(w, p);
  return startTrip(w, p, tree, v.room.level, roomPoint(v.room, p.id), { kind: 'room', roomId: v.room.id }, 'toVenue');
}

/** Off to a place for this amenity (a bar, a restaurant…) within `maxCost`; false if there's none. */
export function goOut(w: World, p: Person, a: Amenity, maxCost: number): boolean {
  return goVenue(w, p, venueKinds(a), maxCost);
}

function afterVenue(w: World, p: Person, src?: Source[], exclude?: number) {
  if (p.critic) { criticNext(w, p, src); return; }
  if (kidAfterVenue(w, p, src, exclude)) return;
  if (p.kind === 'visitor') {
    if ((p.plan ?? 0) > 0) {
      p.plan = (p.plan ?? 0) - 1;
      if (goVenue(w, p, VISITOR_VENUES(), 120, src, exclude)) return;
    }
    goExit(w, p, 'leave', false, src);
    return;
  }
  const base = baseRoom(w, p);
  const h = hourOf(w.t);
  if (p.kind === 'worker' && (!base || h >= (tenantById(base.tenant)?.hours?.[1] ?? 17.5) - 0.2)) { goExit(w, p, 'leave', false, src); return; }
  // event guests go back to the event after lunch, or home once it's over
  if (p.kind === 'attendee' && !functions.running(w, p)) { goExit(w, p, 'leave', false, src); return; }
  if (base) {
    const tree = graphOf(w, p).search(w, src ?? hereSources(w, p));
    if (startTrip(w, p, tree, base.level, roomPoint(base, p.id), { kind: 'room', roomId: base.id }, p.kind === 'worker' ? 'fromVenue' : 'home')) return;
    enterRoom(w, p, base);
  }
}

// ───────────────────────── schedules ─────────────────────────
function push(w: World, t: number, pid: number, act: string, fromT: number) {
  if (t > fromT) w.events.push(t, { pid, act });
}

export function planPerson(w: World, p: Person, day: number, fromT: number, newcomer = false) {
  const r = w.rng;
  const weekend = isWeekend(at(day, 12));
  if (p.kind === 'worker') {
    if (weekend) return;
    // office hours depend on the company (startups start late and stay late)
    const office = p.work !== undefined ? w.rooms.get(p.work) : undefined;
    const [h0, h1] = tenantById(office?.tenant)?.hours ?? [8.5, 17.5];
    let arr = at(day, Math.max(7, Math.min(h0 + 1.6, r.normal(h0 - 0.1, 0.6))));
    // snow: the roads are slow, and some get in late
    const late = seasons.lateHours(w);
    if (late) arr += r.range(0, late) * HOUR;
    const lunch = at(day, r.normal(12.2, 0.5));
    const leave = at(day, Math.max(h1 - 1.5, r.normal(h1, 0.6)));
    if (newcomer && fromT > arr && fromT < leave - HOUR) arr = fromT + r.range(0.1, 0.8) * HOUR;
    push(w, arr, p.id, 'arrive', fromT);
    if (r.chance(TRIPS.MORNING_COFFEE * interest(office?.tenant, 'coffee'))) push(w, arr + r.range(0.3, 1) * HOUR, p.id, 'trip:coffee', fromT);
    if (hash(p.id * 41) < TRIPS.WORKER_DAYCARE) push(w, arr + r.range(0.05, 0.25) * HOUR, p.id, 'trip:childcare', fromT);
    if (r.chance(0.75)) push(w, lunch, p.id, 'lunch', fromT);
    push(w, leave, p.id, 'leave', fromT);
  } else if (p.kind === 'staff') {
    // staff of a business you run: in before opening, out after closing, every day it trades
    const room = p.work !== undefined ? w.rooms.get(p.work) : undefined;
    const job = p.job !== undefined ? w.staff.get(p.job) : undefined;
    const hrs = room ? ROOMS[room.kind].hours : undefined;
    if (!room || !hrs || !job || room.closed || (weekend && ROOMS[room.kind].weekdaysOnly) || seasons.outdoorClosed(w, room.kind, day)) return;
    const open = at(day, hrs[0]);
    if (job.trainingUntil && job.trainingUntil > open) return;
    let arr = open - r.range(0.6, 1) * HOUR; // in well before opening (the walk up can take a while)
    const leave = at(day, hrs[1]) + r.range(0.05, 0.25) * HOUR;
    if (newcomer && fromT > arr && fromT < leave - HOUR / 2) arr = fromT + r.range(0.02, 0.15) * HOUR;
    push(w, arr, p.id, 'arrive', fromT);
    push(w, leave, p.id, 'leave', fromT);
  } else if (p.kind === 'cleaner') {
    // in-house cleaners: to the janitor's room at the start of the shift, home at the end
    const c = p.job !== undefined ? w.cleaners.get(p.job) : undefined;
    if (!c) return;
    const sh = shiftDef(c.shift);
    const wraps = sh.from > sh.to;
    // hired mid-shift: come in now (and leave when this shift ends)
    if (newcomer && inShift(sh, hourOf(fromT))) {
      push(w, fromT + r.range(0.02, 0.15) * HOUR, p.id, 'arrive', fromT);
      if (wraps && hourOf(fromT) < sh.to) push(w, at(day, sh.to), p.id, 'leave', fromT);
    }
    push(w, at(day, sh.from) - r.range(0.05, 0.2) * HOUR, p.id, 'arrive', fromT);
    push(w, wraps ? at(day + 1, sh.to) : at(day, sh.to), p.id, 'leave', fromT);
  } else if (p.kind === 'resident') {
    const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
    if (home && kids.isKid(w, p)) { planKid(w, p, home, day, fromT, weekend); return; }
    // families: one parent drops the kids at daycare on weekday mornings (and leaves for work after)
    const dropT = !weekend && home && home.occupants[0] === p.id && (tenantById(home.tenant)?.wants.childcare ?? 0) > 0 && r.chance(TRIPS.DAYCARE_CHANCE)
      ? at(day, r.normal(TRIPS.DAYCARE_DROP, 0.1)) : 0;
    if (dropT) push(w, dropT, p.id, 'trip:childcare', fromT);
    if (!weekend && p.commuter) {
      // on a school day, one parent who works outside the tower sets off with the kids
      const escort = home && kids.schoolDay(w, day) && kids.escortOf(w, home) === p.id;
      push(w, escort ? at(day, KIDS.SCHOOL_RUN) + r.range(0, 0.1) * HOUR : Math.max(at(day, r.normal(7.9, 0.35)), dropT + 0.4 * HOUR), p.id, 'out', fromT);
      push(w, at(day, r.normal(18.4, 0.6)), p.id, 'back', fromT);
    }
    // the dog gets walked morning and evening, by the first person in the household (see data/pets.ts)
    if (home?.pet === 'dog' && home.occupants[0] === p.id) {
      const [m0, m1] = weekend ? PETS.WALK_WEEKEND_MORNING : PETS.WALK_MORNING;
      push(w, at(day, r.range(m0, m1)), p.id, 'walk', fromT);
      push(w, at(day, r.range(PETS.WALK_EVENING[0], PETS.WALK_EVENING[1])), p.id, 'walk', fromT);
    }
    // errands to the tower's shops, cafés, gyms and bars (see data/trips.ts)
    const working = p.commuter && !weekend;
    for (const tr of RESIDENT_TRIPS) {
      const win = working ? tr.afterWork : tr.window;
      if (!win) continue;
      if (tr.amenity === 'petCare' && !home?.pet) continue; // pet owners only
      const chance = Math.min(0.95, (weekend ? tr.weekend : tr.weekday) * interest(home?.tenant, tr.amenity, home?.pet));
      if (r.chance(chance)) push(w, at(day, r.range(win[0], win[1])), p.id, `trip:${tr.amenity}`, fromT);
    }
  } else if (p.kind === 'guest') {
    hotel.planGuest(w, p, day, fromT);
  }
}

/** A school-age kid's day (data/kids.ts): the school run on school days; play, and the Kids' Club camp, in the holidays. */
function planKid(w: World, p: Person, home: Room, day: number, fromT: number, weekend: boolean) {
  const r = w.rng;
  p.commuter = false;
  if (p.mode === 'car') p.mode = 'walk'; // kids don't drive
  // still out from yesterday (held up on the way back): home first thing
  if (p.where === 'outside' && !p.pending) push(w, at(day, 6.5), p.id, 'back', fromT);
  const holiday = seasons.holidays(w, day);
  if (!weekend && !holiday) {
    push(w, at(day, r.normal(KIDS.SCHOOL_RUN, KIDS.SCHOOL_RUN_SD)), p.id, 'school', fromT);
    // back from a school in town (kids at the Tower School are in class then, and come home when it closes)
    push(w, at(day, r.normal(KIDS.BACK_HOME, KIDS.BACK_HOME_SD)), p.id, 'back', fromT);
    if (r.chance(KIDS.PLAY_AFTER_SCHOOL)) push(w, at(day, r.range(KIDS.PLAY_AFTER_SCHOOL_WINDOW[0], KIDS.PLAY_AFTER_SCHOOL_WINDOW[1])), p.id, 'trip:play', fromT);
    return;
  }
  // the summer holidays: working families send the kids to the Kids' Club's day camp
  if (!weekend && kids.working(w, home)) push(w, at(day, KIDS.CAMP_START + r.range(0, 0.4)), p.id, 'camp', fromT);
  for (const c of weekend ? KIDS.PLAY_WEEKEND : KIDS.PLAY_HOLIDAY) {
    if (r.chance(c)) push(w, at(day, r.range(KIDS.PLAY_DAY_WINDOW[0], KIDS.PLAY_DAY_WINDOW[1])), p.id, 'trip:play', fromT);
  }
}

/** Off to the nearest Tower School with a free seat (counting kids already on their way), if one is in reach. */
function goSchool(w: World, p: Person): boolean {
  const h = hourOf(w.t);
  const open = [...w.rooms.values()].filter((r) => r.kind === 'school' && venueOpen(w, r, h));
  if (!open.length) return false;
  const bound = new Map<number, number>();
  for (const id of w.active) {
    const a = w.persons.get(id)?.ag;
    if (a?.purpose === 'toVenue' && a.dest.kind === 'room') bound.set(a.dest.roomId, (bound.get(a.dest.roomId) ?? 0) + 1);
  }
  const tree = graphOf(w, p).search(w, hereSources(w, p));
  let best: Room | undefined, bc = Infinity;
  for (const r of open) {
    if ((r.inside ?? 0) + (bound.get(r.id) ?? 0) >= upg.capacity(r)) continue;
    const c = tree.costTo(r.level, roomPoint(r, 0)).cost;
    if (c <= KIDS.SCHOOL_MAX_COST && c < bc) { bc = c; best = r; }
  }
  if (!best) return false;
  if (p.ag) detachAgent(w, p);
  return startTrip(w, p, tree, best.level, roomPoint(best, p.id), { kind: 'room', roomId: best.id }, 'toVenue');
}

/** A kid leaving the Tower School: off to the Kids' Club if nobody's home; turned away (full), off to school in town. */
function kidAfterVenue(w: World, p: Person, src: Source[] | undefined, exclude: number | undefined): boolean {
  const id = exclude ?? p.roomId;
  const venue = id !== undefined ? w.rooms.get(id) : undefined;
  if (venue?.kind !== 'school' || !kids.isKid(w, p)) return false;
  if (exclude !== undefined) { goExit(w, p, 'leave', true, src); return true; }
  const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
  return !!home && kids.working(w, home) && goVenue(w, p, venueKinds('afterSchool'), KIDS.CLUB_MAX_COST, src);
}

export function planDay(w: World, day: number, fromT: number) {
  for (const p of w.persons.values()) if (p.kind !== 'visitor') planPerson(w, p, day, fromT);
}

/** Where should this person be right now (used after loading). */
export function placeBySchedule(w: World, p: Person) {
  p.where = 'outside'; p.roomId = undefined; p.parkedAt = undefined; p.parkShared = undefined; p.pending = undefined;
  const h = hourOf(w.t);
  const weekend = isWeekend(w.t);
  if (p.kind === 'worker') {
    const r = p.work !== undefined ? w.rooms.get(p.work) : undefined;
    const [h0, h1] = tenantById(r?.tenant)?.hours ?? [8.5, 17.5];
    if (r && !r.noAccess && !weekend && h >= h0 + 0.1 && h < h1 - 0.2) {
      enterRoom(w, p, r);
      if (p.mode === 'car') { const cp = freeCarPark(w); if (cp) { cp.parked = (cp.parked ?? 0) + 1; p.parkedAt = cp.id; p.parkT = parking.parkedSince(w, h0); } }
    }
  } else if (p.kind === 'resident') {
    const r = p.home !== undefined ? w.rooms.get(p.home) : undefined;
    // a kid on a school day is at school (they come home with the afternoon's 'back')
    if (kids.isKid(w, p)) { if (r && !(kids.schoolDay(w) && h >= 7.6 && h < KIDS.BACK_HOME)) enterRoom(w, p, r); }
    else if (r && !(p.commuter && !weekend && h >= 8.2 && h < 18.3)) enterRoom(w, p, r);
  } else if (p.kind === 'staff') {
    const r = p.work !== undefined ? w.rooms.get(p.work) : undefined;
    const job = p.job !== undefined ? w.staff.get(p.job) : undefined;
    const hrs = r ? ROOMS[r.kind].hours : undefined;
    if (r && hrs && job && !r.noAccess && !r.closed && !(weekend && ROOMS[r.kind].weekdaysOnly) && !(job.trainingUntil && job.trainingUntil > w.t) && !seasons.outdoorClosed(w, r.kind) && h >= hrs[0] - 0.3 && h < hrs[1]) enterRoom(w, p, r);
  } else if (p.kind === 'cleaner') {
    const r = p.work !== undefined ? w.rooms.get(p.work) : undefined;
    const c = p.job !== undefined ? w.cleaners.get(p.job) : undefined;
    if (r && c && !r.noAccess && inShift(shiftDef(c.shift), h)) enterRoom(w, p, r);
  } else if (p.kind === 'guest') {
    hotel.placeGuest(w, p);
  } else if (p.kind === 'attendee') {
    functions.placeAttendee(w, p);
  }
}

export function handleEvent(w: World, ev: SimEvent) {
  const p = w.persons.get(ev.pid);
  if (!p) return;
  if (p.where === 'moving') {
    if (ev.act === 'leave' || ev.act === 'out' || ev.act === 'venueDone' || ev.act === 'checkout' || ev.act === 'fnEnd') p.pending = ev.act;
    // a parent still on the way in to work: drop the kids at daycare once they're there
    else if (ev.act === 'trip:childcare' && hourOf(w.t) < TRIPS.DAYCARE_LAST) w.events.push(w.t + 0.2 * HOUR, { pid: p.id, act: ev.act });
    // staff or an office worker still on the way out from last night (stuck in a long lift queue) when
    // today's shift starts: come in once they're out, instead of missing the whole day
    else if (ev.act === 'arrive' && p.ag?.purpose === 'leave' && (p.kind === 'staff' || p.kind === 'worker')) {
      const r = p.work !== undefined ? w.rooms.get(p.work) : undefined;
      if (r && worthComingIn(w, p, r)) w.events.push(w.t + 0.2 * HOUR, { pid: p.id, act: ev.act });
    }
    return;
  }
  const room = p.roomId !== undefined ? w.rooms.get(p.roomId) : undefined;
  switch (ev.act) {
    case 'arrive': {
      const r = p.work !== undefined ? w.rooms.get(p.work) : undefined;
      if (p.where === 'outside' && r && !p.pending) arriveFromOutside(w, p, r, 'arrive');
      break;
    }
    case 'lunch':
      if (p.where === 'room' && p.roomId === p.work) goVenue(w, p, venueKinds('food'), 90);
      break;
    case 'leave':
      if (p.where === 'room') {
        // now and then, a drink or the gym on the way home (then they head out from there)
        if (p.kind === 'worker' && p.roomId === p.work && afterWork(w, p)) break;
        goExit(w, p, 'leave');
      } else if (p.pending?.startsWith('metro')) cancelMetroArrival(w, p);
      break;
    case 'out':
      if (p.where === 'room') goExit(w, p, 'leave');
      break;
    case 'checkIn':
      if (p.where === 'outside' && !p.pending) hotel.arrive(w, p);
      break;
    case 'checkout':
      hotel.checkOut(w, p);
      break;
    case 'fnArrive':
      if (p.where === 'outside' && !p.pending) functions.arrive(w, p);
      break;
    case 'fnEnd':
      // the event is over: anyone who never got here (still waiting for a train) gives up
      if (p.where === 'outside') { if (p.pending?.startsWith('metro')) cancelMetroArrival(w, p); removePerson(w, p.id); break; }
      functions.leave(w, p);
      break;
    case 'deskDone':
      if (p.where === 'room' && room?.kind === 'frontDesk') goExit(w, p, 'leave');
      break;
    case 'back': {
      // hotel guests back from a day out (or not checked in yet) go through the hotel's own arrival
      if (p.kind === 'guest') { if (p.where === 'outside' && !p.pending) hotel.arrive(w, p); break; }
      const r = p.home !== undefined ? w.rooms.get(p.home) : undefined;
      if (p.where !== 'outside' || !r || p.pending) break;
      // kids back from a school in town go to the Kids' Club if nobody's home (data/kids.ts)
      if (kids.isKid(w, p) && kids.working(w, r) && goVenue(w, p, venueKinds('afterSchool'), KIDS.CLUB_MAX_COST + 120, streetSources(w))) { cleaning.lobbyTraffic(w); break; }
      arriveFromOutside(w, p, r, 'home');
      break;
    }
    case 'school': {
      // the school run: to the Tower School if there's one in reach with a seat free, otherwise out to a school in town
      const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
      if (p.where !== 'room' || !home || p.roomId !== home.id) break;
      if (!goSchool(w, p)) goExit(w, p, 'leave', true);
      break;
    }
    case 'camp': {
      // the summer holidays: to the Kids' Club's day camp (nobody's home to look after them)
      const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
      if (p.where === 'room' && home && p.roomId === home.id) goVenue(w, p, venueKinds('afterSchool'), KIDS.CLUB_MAX_COST);
      break;
    }
    case 'walk': {
      // walk the dog to a Pet Relief Room or Dog Run; with nowhere in reach, there's an accident on the floor
      const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
      if (p.where !== 'room' || !home || p.roomId !== home.id || home.pet !== 'dog') break;
      if (goVenue(w, p, venueKinds('dogWalk'), PETS.WALK_MAX_COST)) p.walking = true;
      else pets.accident(w, home.level);
      break;
    }
    case 'venueDone':
      if (p.where === 'room' && room && isVenue(room.kind)) {
        if (p.critic) reviews.onVenueDone(w, room);
        afterVenue(w, p);
      }
      break;
    default:
      if (ev.act.startsWith('trip:')) {
        const a = ev.act.slice(5) as Amenity;
        const base = p.kind === 'worker' || p.kind === 'attendee' ? p.work : p.home;
        const retry = a === 'childcare' && hourOf(w.t) < TRIPS.DAYCARE_LAST;
        if (p.where !== 'room' || p.roomId !== base) break;
        const went = goVenue(w, p, venueKinds(a), a === 'childcare' ? TRIPS.DAYCARE_MAX_COST : a === 'play' ? KIDS.PLAY_MAX_COST : TRIP_COST.get(a) ?? 120);
        // the daycare isn't open yet (staff still on their way in): try again shortly
        if (!went && retry) w.events.push(w.t + 0.2 * HOUR, { pid: p.id, act: ev.act });
      }
  }
}

/** An office worker heading home might stop for a drink or a workout first. */
function afterWork(w: World, p: Person): boolean {
  const office = p.work !== undefined ? w.rooms.get(p.work) : undefined;
  for (const [a, chance] of Object.entries(TRIPS.AFTER_WORK) as [Amenity, number][]) {
    if (w.rng.chance(chance * interest(office?.tenant, a)) && goVenue(w, p, venueKinds(a), 110)) return true;
  }
  return false;
}

function cancelMetroArrival(w: World, p: Person) {
  for (const st of w.trains.values()) { const i = st.queue.indexOf(p.id); if (i >= 0) st.queue.splice(i, 1); }
  p.pending = undefined;
}

// ───────────────────────── visitors ─────────────────────────
function visitorTimeFactor(h: number): number {
  if (h < 7) return 0;
  if (h < 10) return 0.35;
  if (h < 11.5) return 0.5;
  if (h < 14) return 1;
  if (h < 17) return 0.6;
  if (h < 21) return 0.95;
  if (h < 23) return 0.4;
  return 0;
}

/** Each tower's draw and access, worked out once a game minute (one per tower: a site's towers step in the same minute). */
const drawCaches = new WeakMap<World, { minute: number; draw: number; access: number }>();

/** How strongly a venue pulls visitors in (a Sky Bar pulls harder the higher it is; a posh tenant, Brass Spoons or `draw` upgrades pull harder still). */
export function drawOf(r: Room): number {
  const d = ROOMS[r.kind];
  return d.draw * (d.drawPerFloor ? Math.min(3, 1 + d.drawPerFloor * Math.max(0, r.level)) : 1) * brands.drawMul(r) * upg.mul(r, 'draw');
}

export function spawnVisitors(w: World, dt: number) {
  const minute = Math.floor(w.t / MIN);
  let drawCache = drawCaches.get(w) ?? { minute: -1, draw: 0, access: 1 };
  if (minute !== drawCache.minute) {
    const h = hourOf(w.t);
    // the best Metro Station and Car Park count (their `draw` upgrades too), and up to DRONES.ACCESS_PORTS air-taxi pads
    let draw = 0, metro = 0, car = 0;
    const pads: number[] = [];
    const seen = new Map<RoomKind, number>();
    for (const r of w.rooms.values()) {
      if (r.noAccess) continue;
      if (venueOpen(w, r, h)) {
        // the third Burger Joint brings fewer new visitors than the first (data/brands.ts VARIETY)
        const nth = (seen.get(r.kind) ?? 0) + 1;
        seen.set(r.kind, nth);
        // a food hall draws visitors in from the street too (data/neighbours.ts)
        draw += (drawOf(r) + neighbours.drawBonus(w, r)) * seasons.outdoorMul(w, r.kind, undefined, upg.bonus(r, 'weather')) * brands.duplicateMul(nth);
      }
      if (r.kind === 'metro') metro = Math.max(metro, upg.mul(r, 'draw'));
      if (r.kind === 'carPark') car = Math.max(car, upg.mul(r, 'draw'));
      if (r.kind === 'dronePort') pads.push(upg.mul(r, 'draw'));
    }
    // a Metro Station or Car Park across an Underground Concourse brings some of its crowd too (data/site.ts)
    const metroAcross = !metro && siteplan.sharedVia(w, 'metro');
    const carAcross = !car ? siteplan.sharedVia(w, 'carPark') : null;
    const access = 1 + (metro ? 0.7 * metro : metroAcross ? 0.7 * SITE.SHARED_ACCESS : 0)
      + (car ? parking.accessBonus(w) * car : carAcross ? parking.accessBonus(carAcross.tower) * SITE.SHARED_ACCESS : 0)
      + pads.sort((a, b) => b - a).slice(0, DRONES.ACCESS_PORTS).reduce((t, v) => t + v, 0) * DRONES.ACCESS;
    drawCache = { minute, draw, access };
    drawCaches.set(w, drawCache);
  }
  if (drawCache.draw <= 0) return;
  const h = hourOf(w.t);
  const today = visitors.todayMul(w); // the weekend, and a busy or quiet day in the city
  const rep = 0.3 + (w.reputation / 100) * 1.4;
  const buzz = 1 + w.reviews.buzz + incidents.visitorBoost(w); // a recent article or event brings more visitors (or fewer)
  const perHour = drawCache.draw * BALANCE.VISITORS_PER_DRAW * visitorTimeFactor(h) * drawCache.access * rep * today * buzz * seasons.visitorMul(w) * lobby.visitorMul(w) * brands.visitorMul(w) * racing.visitorMul(w);
  w.visitorCarry += (perHour * dt) / HOUR;
  let guard = 0;
  while (w.visitorCarry >= 1 && guard++ < 20) {
    w.visitorCarry -= 1;
    if (w.active.size > 1500) continue;
    spawnVisitor(w);
  }
}

/** One visitor arrives now (the grand opening's crowd), if there's somewhere open for them to go. */
export const spawnVisitorNow = (w: World) => spawnVisitor(w);

function spawnVisitor(w: World) {
  if (w.pads.size && flyIn(w)) return;
  const st = metroStation(w);
  const cp = freeCarPark(w);
  // no station or free car park here: the ones across an Underground Concourse
  const stAcross = !st ? siteplan.sharedVia(w, 'metro') : null;
  const cpAcross = !cp ? siteplan.sharedVia(w, 'carPark') : null;
  const roll = w.rng.next();
  let mode: ArrivalMode = (st || stAcross) && roll < BALANCE.METRO_SHARE ? 'metro' : (cp || cpAcross) && roll < BALANCE.METRO_SHARE + BALANCE.CAR_SHARE ? 'car' : 'walk';
  // the parking fee puts some drivers off: the metro, on foot, or they don't come at all
  if (mode === 'car') { const m = parking.visitorMode(cp || !cpAcross ? w : cpAcross.tower, !!(st || stAcross)); if (!m) return; mode = m; }
  if (mode === 'metro' && st) {
    const p = newPerson(w, 'visitor', { mode, plan: w.rng.chance(0.3) ? 1 : 0, pending: 'metroVisit' });
    w.trains.get(st.id)!.queue.push(p.id);
    w.ledger.visitors++;
    return;
  }
  let sources: Source[];
  const across = mode === 'car' && !cp ? cpAcross : mode === 'metro' ? stAcross : null;
  if (mode === 'car' && cp) sources = [{ level: cp.level, x: roomPoint(cp, w.nextId), cost: 0 }];
  else if (across) sources = [{ level: across.via.level, x: roomPoint(across.via, w.nextId), cost: 0 }];
  else sources = streetSources(w);
  if (!sources.length) return;
  const tree = w.graph.search(w, sources);
  const v = chooseVenue(w, tree, VISITOR_VENUES(), 150 * lobby.visitorReach(w));
  if (!v) return;
  const p = newPerson(w, 'visitor', { mode, plan: w.rng.chance(0.3) ? 1 : 0 });
  if (mode === 'car' && cp) parking.park(w, p, cp);
  else if (mode === 'car' && cpAcross) parkAcross(p, cpAcross, w.t);
  w.ledger.visitors++;
  if (lobby.has(w, 'media')) w.income('Media wall ads', LOBBY_FX.MEDIA_AD_PER_VISITOR);
  if (!startTrip(w, p, tree, v.room.level, roomPoint(v.room, p.id), { kind: 'room', roomId: v.room.id }, 'toVenue')) {
    removePerson(w, p.id);
  }
}

// ───────────────────────── mystery shopper ─────────────────────────
/** Venues a mystery shopper can review: open now, reachable, and the kind visitors come for. */
export function criticVenues(w: World): Room[] {
  const h = hourOf(w.t);
  const kinds = VISITOR_VENUES();
  return [...w.rooms.values()].filter((r) => kinds.includes(r.kind) && !r.noAccess && venueOpen(w, r, h));
}

/** Their next stop: a kind of place they haven't tried yet if possible (they explore, so distance hardly matters). */
function criticStop(w: World, tree: RouteTree): Room | null {
  const c = w.critic;
  const tried = new Set(c?.tried ?? []);
  const kindsSeen = new Set((c?.tried ?? []).map((id) => w.rooms.get(id)?.kind));
  const likes: string[] = c ? reviews.criticOf(c).likes : [];
  let total = 0;
  const cands: { r: Room; wt: number }[] = [];
  for (const r of criticVenues(w)) {
    if (tried.has(r.id)) continue;
    if (tree.costTo(r.level, roomPoint(r, 0)).cost === Infinity) continue;
    const liked = likes.includes(r.kind) || likes.includes(ROOMS[r.kind].category) ? REVIEWS.LIKED_WEIGHT : 1;
    const wt = (kindsSeen.has(r.kind) ? 0.12 : 1) * (0.5 + drawOf(r)) * liked;
    cands.push({ r, wt });
    total += wt;
  }
  let pick = w.rng.next() * total;
  for (const c of cands) { pick -= c.wt; if (pick <= 0) return c.r; }
  return cands.length ? cands[cands.length - 1].r : null;
}

/** Send the mystery shopper (w.critic, already set up) in from the street. They come on foot so they see the lobby. */
export function spawnCritic(w: World): Person | null {
  const c = w.critic;
  const sources = streetSources(w);
  if (!c || !sources.length) return null;
  const tree = w.graph.search(w, sources);
  const v = criticStop(w, tree);
  if (!v) return null;
  const p = newPerson(w, 'visitor', { mode: 'walk', critic: true });
  w.ledger.visitors++;
  p.name = c.author;
  c.pid = p.id; c.tried.push(v.id);
  if (!startTrip(w, p, tree, v.level, roomPoint(v, p.id), { kind: 'room', roomId: v.id }, 'toVenue')) { w.persons.delete(p.id); return null; }
  return p;
}

function criticNext(w: World, p: Person, src?: Source[]) {
  const c = w.critic;
  if (c && c.visited.length < REVIEWS.STOPS && c.tried.length < REVIEWS.STOPS + 2) {
    const tree = w.graph.search(w, src ?? hereSources(w, p));
    const v = criticStop(w, tree);
    if (v) {
      c.tried.push(v.id);
      if (p.ag) detachAgent(w, p);
      if (startTrip(w, p, tree, v.level, roomPoint(v, p.id), { kind: 'room', roomId: v.id }, 'toVenue')) return;
    }
  }
  goExit(w, p, 'leave', false, src);
}

// ───────────────────────── metro ─────────────────────────
const TRAIN_IN = 1.4, TRAIN_OUT = 1.4;

export function updateMetro(w: World, dt: number) {
  if (!w.trains.size) return;
  if (w.t >= w.nextTrainT) {
    w.nextTrainT = w.t + BALANCE.TRAIN_INTERVAL_MIN * MIN;
    for (const st of w.trains.values()) if (st.phase === 'none') { st.phase = 'in'; st.t = 0; }
  }
  for (const [id, st] of w.trains) {
    if (st.phase === 'none') continue;
    st.t += dt;
    if (st.phase === 'in' && st.t >= TRAIN_IN) { st.phase = 'dwell'; st.t = 0; trainArrived(w, id); }
    else if (st.phase === 'dwell' && st.t >= BALANCE.TRAIN_DWELL_S) { st.phase = 'out'; st.t = 0; trainDeparts(w, id); }
    else if (st.phase === 'out' && st.t >= TRAIN_OUT) { st.phase = 'none'; st.t = 0; }
  }
}

function trainArrived(w: World, stationId: number) {
  const st = w.trains.get(stationId)!;
  const room = w.rooms.get(stationId);
  if (!room) return;
  const queue = st.queue;
  st.queue = [];
  const src: Source[] = [{ level: room.level, x: roomPoint(room, 1), cost: 0 }];
  const tree = queue.length ? w.graph.search(w, src) : null;
  let crewTree: RouteTree | undefined;
  for (const pid of queue) {
    const p = w.persons.get(pid);
    if (!p || !tree) continue;
    const t = isCrew(p) ? (crewTree ??= w.staffGraph.search(w, src)) : tree;
    const pending = p.pending ?? '';
    p.pending = undefined;
    w.income('Metro tickets', (ROOMS.metro.spend ?? 0) * upg.mul(room, 'price'));
    const spawnX = (room.x + 0.1 * room.w + 0.8 * room.w * hash(pid)) * T;
    if (pending === 'metroVisit') {
      const v = chooseVenue(w, tree, VISITOR_VENUES(), 160 * lobby.visitorReach(w));
      if (!v || !startTrip(w, p, tree, v.room.level, roomPoint(v.room, p.id), { kind: 'room', roomId: v.room.id }, 'toVenue', spawnX)) w.persons.delete(pid);
      continue;
    }
    const [, rid, purpose] = pending.split(':');
    const r = w.rooms.get(Number(rid));
    if (!r) continue;
    if (!startTrip(w, p, t, r.level, roomPoint(r, p.id), { kind: 'room', roomId: r.id }, (purpose as Purpose) || 'arrive', spawnX)) failTrip(w, p, r);
  }
}

function trainDeparts(w: World, stationId: number) {
  for (const pid of [...w.active]) {
    const p = w.persons.get(pid);
    const a = p?.ag;
    if (p && a && a.phase === 'platform' && a.dest.kind === 'exit' && a.dest.roomId === stationId) {
      const st = w.rooms.get(stationId);
      w.income('Metro tickets', (ROOMS.metro.spend ?? 0) * (st ? upg.mul(st, 'price') : 1));
      finishExit(w, p);
    }
  }
}

// ───────────────────────── air taxis (Drone Port) ─────────────────────────
function dronePorts(w: World): Room[] {
  const out: Room[] = [];
  for (const r of w.rooms.values()) if (r.kind === 'dronePort' && !r.noAccess) out.push(r);
  return out;
}

/** Maybe this visitor flies in: they wait for the next air taxi to the emptiest Drone Port. */
function flyIn(w: World): boolean {
  let best: Room | undefined, bq = Infinity;
  for (const r of dronePorts(w)) {
    const q = w.pads.get(r.id)?.queue.length ?? Infinity;
    if (q < bq) { bq = q; best = r; }
  }
  if (!best || bq >= DRONES.QUEUE_MAX || seasons.grounded(w) || !w.rng.chance(DRONES.SHARE)) return false;
  const p = newPerson(w, 'visitor', { mode: 'drone', plan: w.rng.chance(DRONES.EXTRA_STOP) ? 1 : 0, pending: 'droneVisit' });
  w.pads.get(best.id)!.queue.push(p.id);
  w.ledger.visitors++;
  return true;
}

/** Someone waiting on this pad to fly home. */
function waitingToFly(w: World, padId: number): boolean {
  for (const pid of w.active) {
    const a = w.persons.get(pid)?.ag;
    if (a && a.phase === 'platform' && a.dest.kind === 'exit' && a.dest.via === 'drone' && a.dest.roomId === padId) return true;
  }
  return false;
}

/** Air taxis: one comes when someone is waiting to fly in or out (at most every INTERVAL_MIN), lands, swaps passengers and leaves. */
export function updateDrones(w: World, dt: number) {
  const grounded = seasons.grounded(w);
  for (const [id, s] of w.pads) {
    const r = w.rooms.get(id);
    if (!r) continue;
    if (s.phase === 'none') {
      if (grounded) { groundedPad(w, s); continue; } // a storm: no air taxis today
      if (w.t < s.next) continue;
      if (!s.queue.length && !waitingToFly(w, id)) { s.next = w.t + MIN; continue; } // look again in a minute
      s.phase = 'in'; s.t = 0;
      continue;
    }
    s.t += dt;
    if (s.phase === 'in' && s.t >= DRONES.LAND_S) { s.phase = 'dwell'; s.t = 0; taxiLanded(w, r); }
    else if (s.phase === 'dwell' && s.t >= DRONES.DWELL_S) { s.phase = 'out'; s.t = 0; taxiLeaves(w, r); }
    else if (s.phase === 'out' && s.t >= DRONES.LAND_S) { s.phase = 'none'; s.t = 0; s.next = w.t + DRONES.INTERVAL_MIN * MIN; }
  }
}

/** A storm grounded the air taxis: nobody waits for one (people at the pad head down to the street). */
function groundedPad(w: World, s: { queue: number[] }) {
  for (const pid of s.queue.splice(0)) removePerson(w, pid);
  if (w.t < (groundedCheck.get(w) ?? 0)) return;
  groundedCheck.set(w, w.t + MIN);
  for (const pid of [...w.active]) {
    const p = w.persons.get(pid), a = p?.ag;
    if (p && a && a.phase === 'platform' && a.dest.kind === 'exit' && a.dest.via === 'drone') goExit(w, p, a.purpose, true);
  }
}
const groundedCheck = new WeakMap<World, number>();

function taxiLanded(w: World, r: Room) {
  const s = w.pads.get(r.id)!;
  const batch = s.queue.splice(0, Math.round(DRONES.SEATS * upg.mul(r, 'cap')));
  if (!batch.length) return;
  const tree = w.graph.search(w, [{ level: r.level, x: roomPoint(r, 1), cost: 0 }]);
  for (const pid of batch) {
    const p = w.persons.get(pid);
    if (!p) continue;
    p.pending = undefined;
    w.income('Air taxis', DRONES.FARE * upg.mul(r, 'price'));
    const spawnX = (r.x + 0.15 * r.w + 0.7 * r.w * hash(pid)) * T;
    const v = chooseVenue(w, tree, VISITOR_VENUES(), 160 * lobby.visitorReach(w));
    if (!v || !startTrip(w, p, tree, v.room.level, roomPoint(v.room, p.id), { kind: 'room', roomId: v.room.id }, 'toVenue', spawnX)) w.persons.delete(pid);
  }
}

function taxiLeaves(w: World, r: Room) {
  let seats = Math.round(DRONES.SEATS * upg.mul(r, 'cap'));
  for (const pid of [...w.active]) {
    if (seats <= 0) break;
    const p = w.persons.get(pid);
    const a = p?.ag;
    if (p && a && a.phase === 'platform' && a.dest.kind === 'exit' && a.dest.via === 'drone' && a.dest.roomId === r.id) {
      w.income('Air taxis', DRONES.FARE * upg.mul(r, 'price'));
      finishExit(w, p);
      seats--;
    }
  }
}

// ───────────────────────── per-tick movement ─────────────────────────
export function updateAgents(w: World, dt: number) {
  const step = BALANCE.WALK_SPEED * dt;
  const walkways = lobby.has(w, 'walkways');
  let looks = BALANCE.RETHINK_PER_STEP;
  for (const pid of w.active) {
    const p = w.persons.get(pid);
    const a = p?.ag;
    if (!p || !a) { w.active.delete(pid); continue; }
    switch (a.phase) {
      case 'walk': {
        const leg = a.legs[a.li];
        if (!leg || leg.t !== 'walk') { advance(w, p); break; }
        const dx = leg.x - a.x;
        const st = walkways ? step * lobby.walkFactor(w, a.level, a.x) : step; // moving walkways on lobby floors
        if (Math.abs(dx) <= st) { a.x = leg.x; advance(w, p); }
        else { a.x += Math.sign(dx) * st; a.facing = dx > 0 ? 1 : -1; }
        break;
      }
      case 'wait':
        if (w.t - a.waitSince > BALANCE.PATIENCE_S) p.stress = Math.min(100, p.stress + BALANCE.STRESS_PER_WAIT_S * dt);
        // every so often, look for a quicker way: another lift that's free, or the stairs
        if (w.t >= (a.rethinkT ?? 0) && looks > 0) {
          looks--;
          a.rethinkT = w.t + BALANCE.RETHINK_S * (0.8 + 0.4 * ((p.id * 0.618 + w.t) % 1));
          rethink(w, p);
        }
        break;
      case 'stairs':
        a.sT = (a.sT ?? 0) + dt;
        if (a.sT >= (a.sDur ?? 1)) { a.level = a.sTo!; a.x = a.sToX!; advance(w, p); }
        break;
      default:
        break;
    }
  }
}
