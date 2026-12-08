/**
 * Dirt and cleaning.
 *
 * Offices get dirty while people work in them, businesses with every customer, the ground-floor
 * lobby with foot traffic, and car parks, the metro and sky lobbies on their own. Dirty places
 * put tenants, customers and visitors off (see economy.ts and people.ts).
 *
 * Cleaners are real people: they commute in for their shift, pick the dirtiest place nearby,
 * ride the lifts to it, clean it, then move on. In-house cleaners work from a Janitor's Room and
 * are paid a wage; contract cleaners are booked by the hour and come and go with their shift.
 * Tunables are in data/cleaning.ts.
 *
 * Housekeepers work the same way but only make up hotel rooms after guests leave (`p.house`).
 * In-house ones are based in a Linen Room; contract ones are booked separately (World.hkContract).
 * Their tunables are in data/hotel.ts.
 */
import { BALANCE } from '../data/balance';
import { CLEANING, getsDirty, inShift, shiftDef } from '../data/cleaning';
import { HOTEL } from '../data/hotel';
import { ROOMS, isHall, isHotelRoom, isOffice } from '../data/rooms';
import { randomName } from './names';
import { Rng } from './rng';
import { MIN, dayOf, hourOf } from './time';
import type { Cleaner, CleaningContract, Person, Room, ShiftId } from './types';
import type { World } from './world';
import * as people from './people';
import * as lobby from './lobby';
import * as upg from './upgrades';

const T = BALANCE.TILE_M;
/** Cleaning task key for a floor's lobby. Rooms use their id. */
export const lobbyKey = (level: number) => -(level + 1000);
const keyLevel = (key: number) => -key - 1000;
/** How often an idle cleaner looks for work (sim seconds). */
const LOOK_EVERY = 4 * MIN;

const clamp = (v: number) => Math.max(0, Math.min(100, v));

// ───────────────────────── dirt ─────────────────────────
export function dirtOf(w: World, r: Room): number {
  if (!getsDirty(r.kind)) return 0;
  return isHall(r.kind) ? w.hallDirt.get(r.level) ?? 0 : r.dirt ?? 0;
}

export function addDirt(w: World, r: Room, v: number) {
  if (!v || !getsDirty(r.kind)) return;
  if (isHall(r.kind)) w.hallDirt.set(r.level, clamp((w.hallDirt.get(r.level) ?? 0) + v * (r.kind === 'lobby' || r.kind === 'skyLobby' ? lobby.dirtShare(w) : 1)));
  else r.dirt = clamp((r.dirt ?? 0) + v);
}

/** Someone walked through the ground-floor lobby. */
export function lobbyTraffic(w: World) {
  const s = w.strips.get(0);
  if (!s) return;
  const tiles = Math.max(10, s.x1 - s.x0);
  w.hallDirt.set(0, clamp((w.hallDirt.get(0) ?? 0) + CLEANING.LOBBY_PER_PERSON * (30 / tiles) * lobby.dirtShare(w)));
}

/** Satisfaction lost to a dirty room. */
export function roomPenalty(dirt: number): number {
  return Math.round(Math.max(0, dirt - CLEANING.NOTICE_FROM) * CLEANING.ROOM_PENALTY);
}

/** Satisfaction everyone loses to a grubby ground-floor lobby. */
export function lobbyPenalty(w: World): number {
  return Math.round(Math.max(0, (w.hallDirt.get(0) ?? 0) - CLEANING.NOTICE_FROM) * CLEANING.LOBBY_PENALTY);
}

/** Customers avoid dirty places. */
export function footfallFactor(r: Room): number {
  return 1 - CLEANING.FOOTFALL_LOSS * ((r.dirt ?? 0) / 100);
}

/** Size of a cleaning job in "4-tile rooms" (bigger rooms take longer). */
function jobSize(w: World, key: number): number {
  if (key < 0) {
    const s = w.strips.get(keyLevel(key));
    return s ? Math.max(1, (s.x1 - s.x0) / 3 / 4) : 1;
  }
  const r = w.rooms.get(key);
  return r ? Math.max(0.5, r.w / 4) : 1;
}

function jobDirt(w: World, key: number): number {
  if (key < 0) return w.hallDirt.get(keyLevel(key)) ?? 0;
  return w.rooms.get(key)?.dirt ?? 0;
}

function setJobDirt(w: World, key: number, v: number) {
  if (key < 0) w.hallDirt.set(keyLevel(key), clamp(v));
  else { const r = w.rooms.get(key); if (r) r.dirt = clamp(v); }
}

/** The room a cleaner walks to for a job: the room itself, or the middle of a floor's lobby. */
function jobRoom(w: World, key: number): Room | undefined {
  if (key >= 0) return w.rooms.get(key);
  const level = keyLevel(key);
  const s = w.strips.get(level);
  if (!s) return undefined;
  const mid = Math.floor((s.x0 + s.x1) / 2);
  for (let d = 0; d < s.x1 - s.x0; d++) {
    for (const x of [mid - d, mid + d]) {
      const r = w.roomAt(level, x);
      if (r && isHall(r.kind) && !w.transportAt(level, x)) return r;
    }
  }
  return undefined;
}

/** Every place that needs cleaning, dirtiest first. */
export function dirtyPlaces(w: World): { key: number; dirt: number; label: string; level: number; x: number }[] {
  const out: { key: number; dirt: number; label: string; level: number; x: number }[] = [];
  for (const r of w.rooms.values()) {
    if (isHall(r.kind) || !getsDirty(r.kind) || (r.dirt ?? 0) < 1) continue;
    out.push({ key: r.id, dirt: r.dirt ?? 0, label: ROOMS[r.kind].name, level: r.level, x: r.x + r.w / 2 });
  }
  for (const [level, d] of w.hallDirt) {
    const s = w.strips.get(level);
    if (!s || d < 1) continue;
    out.push({ key: lobbyKey(level), dirt: d, label: level === 0 ? 'Lobby' : 'Sky Lobby', level, x: (s.x0 + s.x1) / 2 });
  }
  return out.sort((a, b) => b.dirt - a.dirt);
}

/** Average dirt over every place that collects it, weighted by size. */
export function averageDirt(w: World): number {
  let sum = 0, n = 0;
  for (const p of dirtyPlaces(w)) { const k = jobSize(w, p.key); sum += p.dirt * k; n += k; }
  for (const r of w.rooms.values()) if (!isHall(r.kind) && getsDirty(r.kind) && (r.dirt ?? 0) < 1) n += r.w / 4;
  return n ? sum / n : 0;
}

// ───────────────────────── hourly ─────────────────────────
/** Dirt that builds up over the hour, and the cleaning bill for it. */
export function hourly(w: World) {
  const hEnded = (Math.floor(hourOf(w.t)) + 23) % 24;
  const halls = new Set<number>();
  for (const r of w.rooms.values()) {
    if (isOffice(r.kind)) addDirt(w, r, (r.inside ?? 0) * CLEANING.PER_WORKER_HOUR);
    const perDay = CLEANING.PER_DAY[r.kind];
    if (!perDay) continue;
    if (isHall(r.kind)) { if (halls.has(r.level)) continue; halls.add(r.level); }
    addDirt(w, r, perDay / 24);
  }
  // wages for in-house cleaners and housekeepers on shift during the hour that just ended; contract ones by the hour
  for (const c of w.cleaners.values()) if (inShift(shiftDef(c.shift), hEnded + 0.5)) w.charge(c.wage, isHouseRoom(w, c.roomId) ? 'Housekeeping wages' : 'Cleaning wages');
  if (w.contract.count > 0 && inShift(shiftDef(w.contract.shift), hEnded + 0.5)) w.charge(w.contract.count * CLEANING.CONTRACT_RATE, 'Cleaning contract');
  if (w.hkContract.count > 0 && inShift(shiftDef(w.hkContract.shift), hEnded + 0.5)) w.charge(w.hkContract.count * HOTEL.CONTRACT_RATE, 'Housekeeping contract');
  // contract cleaners and housekeepers arrive at the start of their shift and go home at the end
  const h = Math.floor(hourOf(w.t));
  for (const house of [false, true]) {
    const sh = shiftDef(contractOf(w, house).shift);
    if (h === sh.from) callContractCleaners(w, house);
    if (h === sh.to) sendContractHome(w, house);
  }
}

/** Is this a Linen Room (housekeepers) rather than a Janitor's Room (cleaners)? */
function isHouseRoom(w: World, roomId: number): boolean {
  return w.rooms.get(roomId)?.kind === 'linenRoom';
}

/** The contract for cleaners, or for housekeepers. */
export function contractOf(w: World, house: boolean): CleaningContract {
  return house ? w.hkContract : w.contract;
}

// ───────────────────────── cleaners at work ─────────────────────────
function release(w: World, p: Person) {
  if (p.task !== undefined && w.cleanClaims.get(p.task) === p.id) w.cleanClaims.delete(p.task);
  p.task = undefined;
}

/** Pick the most worthwhile job: dirty, big, and not too far. */
function pickJob(w: World, p: Person, from: { level: number; x: number }[]): number | null {
  const cands: number[] = [];
  if (p.house) {
    // housekeepers: hotel rooms the last guests have left
    for (const r of w.rooms.values()) {
      if (!isHotelRoom(r.kind) || r.noAccess || r.occupants.length || (r.dirt ?? 0) < 1 || w.cleanClaims.has(r.id)) continue;
      cands.push(r.id);
    }
  } else {
    for (const r of w.rooms.values()) {
      if (isHall(r.kind) || r.noAccess || !getsDirty(r.kind) || (r.dirt ?? 0) < CLEANING.MIN_DIRT) continue;
      if (w.cleanClaims.has(r.id)) continue;
      cands.push(r.id);
    }
    for (const [level, d] of w.hallDirt) {
      if (d < CLEANING.MIN_DIRT || w.cleanClaims.has(lobbyKey(level))) continue;
      cands.push(lobbyKey(level));
    }
  }
  if (!cands.length) return null;
  const tree = w.staffGraph.search(w, from.map((f) => ({ ...f, cost: 0 })));
  let best: number | null = null, bs = 0;
  for (const key of cands) {
    const r = jobRoom(w, key);
    if (!r) continue;
    const c = tree.costTo(r.level, (r.x + r.w / 2) * T).cost;
    if (c === Infinity) continue;
    const score = jobDirt(w, key) * Math.sqrt(jobSize(w, key)) / (1 + c / 60);
    if (score > bs) { bs = score; best = key; }
  }
  void p;
  return best;
}

function where(w: World, p: Person): { level: number; x: number }[] {
  if (p.where === 'room' && p.roomId !== undefined) {
    const r = w.rooms.get(p.roomId);
    if (r) return [{ level: r.level, x: (r.x + r.w / 2) * T }];
  }
  return people.streetSources(w).map((s) => ({ level: s.level, x: s.x }));
}

function onShift(w: World, p: Person): boolean {
  if (p.callout !== undefined) return true; // here for one job, whatever the hour
  const h = hourOf(w.t);
  if (p.contract) return inShift(shiftDef(contractOf(w, !!p.house).shift), h);
  const c = p.job !== undefined ? w.cleaners.get(p.job) : undefined;
  return !!c && inShift(shiftDef(c.shift), h);
}

/** Send a cleaner to their next job, or back to base if there's nothing to do. */
function nextJob(w: World, p: Person) {
  release(w, p);
  if (p.callout !== undefined) { calloutNext(w, p); return; }
  const key = pickJob(w, p, where(w, p));
  if (key !== null) {
    const r = jobRoom(w, key)!;
    w.cleanClaims.set(key, p.id);
    p.task = key;
    if (p.where === 'room' && p.roomId === r.id) return; // already there
    if (p.where === 'outside') people.arriveFromOutside(w, p, r, 'clean');
    else people.goTo(w, p, r, 'clean');
    return;
  }
  // nothing dirty: in-house cleaners wait in the janitor's room, contract cleaners wherever they are
  const base = p.work !== undefined ? w.rooms.get(p.work) : undefined;
  if (base && !(p.where === 'room' && p.roomId === base.id)) {
    if (p.where === 'outside') people.arriveFromOutside(w, p, base, 'arrive');
    else people.goTo(w, p, base, 'arrive');
  } else if (!base && p.where === 'outside') {
    const lobby = jobRoom(w, lobbyKey(0));
    if (lobby) people.arriveFromOutside(w, p, lobby, 'clean');
  }
  p.stayUntil = w.t + LOOK_EVERY;
}

/** Per sim step: cleaners clean the place they're in, then look for the next one. */
export function update(w: World, dt: number) {
  if (!w.cleanerPids.size) return;
  for (const pid of [...w.cleanerPids]) {
    const p = w.persons.get(pid);
    if (!p) { w.cleanerPids.delete(pid); continue; }
    if (p.where === 'moving') {
      if (p.ag?.purpose === 'leave') release(w, p);
      continue;
    }
    if (!onShift(w, p) || p.pending) { if (p.task !== undefined) release(w, p); continue; }
    if (p.where === 'outside') {
      // contract and call-out cleaners (or anyone who got bounced outside) come back in to work
      if ((p.contract || p.callout !== undefined) && (p.stayUntil ?? 0) <= w.t) nextJob(w, p);
      continue;
    }
    if (p.task !== undefined) {
      const r = jobRoom(w, p.task);
      if (!r) { release(w, p); continue; }
      if (p.roomId !== r.id) continue;
      // cleaners based in an upgraded Janitor's Room or Linen Room (a ride-on scrubber …) work faster
      const base = p.work !== undefined ? w.rooms.get(p.work) : undefined;
      const rate = (p.house ? HOTEL.MAKE_UP_PER_MIN : CLEANING.RATE_PER_MIN) * (base ? upg.mul(base, 'speed') : 1);
      const left = jobDirt(w, p.task) - rate * (dt / MIN) / jobSize(w, p.task);
      setJobDirt(w, p.task, left);
      if (left <= 1) { setJobDirt(w, p.task, 0); nextJob(w, p); }
      continue;
    }
    if ((p.stayUntil ?? 0) <= w.t) nextJob(w, p);
  }
}

// ───────────────────────── in-house cleaners ─────────────────────────
export function cleanersOf(w: World, roomId: number): Cleaner[] {
  const out: Cleaner[] = [];
  for (const c of w.cleaners.values()) if (c.roomId === roomId) out.push(c);
  return out.sort((a, b) => a.id - b.id);
}

function addPerson(w: World, c: Cleaner, newcomer: boolean): Person {
  const p = people.newPerson(w, 'cleaner', { work: c.roomId, job: c.id, mode: 'walk', name: c.name, house: isHouseRoom(w, c.roomId) || undefined });
  c.personId = p.id;
  w.cleanerPids.add(p.id);
  people.planPerson(w, p, dayOf(w.t), w.t, newcomer);
  return p;
}

/** A job applicant for a Janitor's Room (fresh names each day). */
export function applicant(w: World, roomId: number): string {
  const rng = new Rng((roomId * 7919 + dayOf(w.t) * 15485863 + cleanersOf(w, roomId).length * 31) >>> 0);
  return randomName(rng);
}

/** Hire an in-house cleaner (in a Janitor's Room) or housekeeper (in a Linen Room). */
export function hireCleaner(w: World, roomId: number, shift: ShiftId): Cleaner | string {
  const r = w.rooms.get(roomId);
  if (!r || (r.kind !== 'janitor' && r.kind !== 'linenRoom')) return 'Hire cleaners from a Janitor\'s Room, and housekeepers from a Linen Room';
  const house = r.kind === 'linenRoom';
  const max = house ? HOTEL.PER_ROOM : CLEANING.PER_ROOM;
  if (cleanersOf(w, roomId).length >= max) return house ? `A Linen Room holds at most ${max} housekeepers` : `A Janitor's Room holds at most ${max} cleaners`;
  const c: Cleaner = { id: w.nextId++, name: applicant(w, roomId), roomId, shift, wage: house ? HOTEL.WAGE : CLEANING.WAGE, hiredDay: dayOf(w.t) };
  w.cleaners.set(c.id, c);
  addPerson(w, c, true);
  w.stateVersion++;
  w.emit('changed');
  return c;
}

export function fireCleaner(w: World, id: number, payOff = true) {
  const c = w.cleaners.get(id);
  if (!c) return;
  if (payOff) w.charge(c.wage * CLEANING.SEVERANCE_HOURS, 'Cleaning wages');
  if (c.personId !== undefined) {
    const p = w.persons.get(c.personId);
    if (p) release(w, p);
    people.removePerson(w, c.personId);
    w.cleanerPids.delete(c.personId);
  }
  w.cleaners.delete(id);
  w.stateVersion++;
  w.emit('changed');
}

/** Change a cleaner's shift: they finish what they're doing and follow the new hours from now on. */
export function setShift(w: World, id: number, shift: ShiftId) {
  const c = w.cleaners.get(id);
  if (!c || c.shift === shift) return;
  c.shift = shift;
  if (c.personId !== undefined) {
    const p = w.persons.get(c.personId);
    if (p) {
      release(w, p);
      if (p.where !== 'outside' && !inShift(shiftDef(shift), hourOf(w.t))) people.goExit(w, p, 'leave');
      people.planPerson(w, p, dayOf(w.t), w.t, true);
    }
  }
  w.emit('changed');
}

/** Saves from before cleaners commuted, or after loading: make sure every cleaner has a person. */
export function ensureCleanerPeople(w: World) {
  for (const c of w.cleaners.values()) {
    const p = c.personId !== undefined ? w.persons.get(c.personId) : undefined;
    if (!p) addPerson(w, c, false);
  }
}

// ───────────────────────── contract cleaners & housekeepers ─────────────────────────
/** Book contract cleaners (or, with `house`, contract housekeepers): how many, and which shift. */
export function setContract(w: World, count: number, shift?: ShiftId, house = false) {
  const cur = contractOf(w, house);
  const sh = shift ?? cur.shift;
  const next = { count: Math.max(0, Math.min(house ? HOTEL.CONTRACT_MAX : CLEANING.CONTRACT_MAX, Math.round(count))), shift: sh };
  if (house) w.hkContract = next; else w.contract = next;
  const now = inShift(shiftDef(sh), hourOf(w.t));
  if (cur.shift !== sh || !now) sendContractHome(w, house);
  if (now) callContractCleaners(w, house);
  w.emit('changed');
}

function contractPeople(w: World, house: boolean): Person[] {
  const out: Person[] = [];
  for (const pid of w.cleanerPids) { const p = w.persons.get(pid); if (p?.contract && !!p.house === house) out.push(p); }
  return out;
}

/** Bring the booked number of contract cleaners (or housekeepers) in, or send extras home. */
export function callContractCleaners(w: World, house = false) {
  const want = contractOf(w, house).count;
  const here = contractPeople(w, house).filter((p) => !(p.ag?.purpose === 'leave'));
  for (let i = here.length; i < want; i++) {
    const p = people.newPerson(w, 'cleaner', { contract: true, mode: 'walk', house: house || undefined });
    w.cleanerPids.add(p.id);
    p.stayUntil = w.t + i * 0.4 * MIN; // they don't all walk in at once
  }
  for (const p of here.slice(want)) { release(w, p); people.goExit(w, p, 'leave'); }
}

function sendContractHome(w: World, house = false) {
  for (const p of contractPeople(w, house)) {
    release(w, p);
    if (p.where === 'outside' && !p.ag) { w.persons.delete(p.id); w.cleanerPids.delete(p.id); }
    else people.goExit(w, p, 'leave');
  }
}

// ───────────────────────── sending someone yourself ─────────────────────────
/** The cleaning job for a room: the room itself, or its floor's lobby. */
export const jobKey = (r: Room) => (isHall(r.kind) ? lobbyKey(r.level) : r.id);

/** Who's on this job (on the way, or cleaning it). */
export function cleanerOn(w: World, r: Room): Person | undefined {
  const pid = w.cleanClaims.get(jobKey(r));
  return pid !== undefined ? w.persons.get(pid) : undefined;
}

/** The nearest cleaner on shift who could drop what they're doing (not housekeepers, nobody on their way home). */
function nearestFree(w: World, r: Room): Person | undefined {
  const tree = w.staffGraph.search(w, [{ level: r.level, x: (r.x + r.w / 2) * T, cost: 0 }]);
  const street = people.streetSources(w)[0];
  let best: Person | undefined, bc = Infinity;
  for (const pid of w.cleanerPids) {
    const p = w.persons.get(pid);
    if (!p || p.house || p.callout !== undefined || p.pending || p.ag?.purpose === 'leave' || !onShift(w, p)) continue;
    const at = p.where === 'room' && p.roomId !== undefined ? w.rooms.get(p.roomId) : undefined;
    const pos = at ? { level: at.level, x: (at.x + at.w / 2) * T } : p.ag ? { level: p.ag.level, x: p.ag.x } : street;
    if (!pos) continue;
    const c = tree.costTo(pos.level, pos.x).cost + (p.where === 'outside' ? 60 : 0);
    if (c < bc) { bc = c; best = p; }
  }
  return best;
}

/** Why "Clean now" can't happen right now (null: it can). */
export function cannotCleanNow(w: World, r: Room): string | null {
  if (!getsDirty(r.kind)) return 'Its residents keep it clean';
  if (dirtOf(w, r) < CLEANING.NOW_FROM) return "It's clean";
  if (w.cleanClaims.has(jobKey(r))) return 'Someone is already on it';
  if (!nearestFree(w, r)) return 'Nobody is on shift';
  return null;
}

/** Send the nearest cleaner on shift there now: they drop their current job. */
export function cleanNow(w: World, r: Room): { ok: true; text: string } | { ok: false; reason: string } {
  const why = cannotCleanNow(w, r);
  if (why) return { ok: false, reason: why };
  const p = nearestFree(w, r)!;
  const key = jobKey(r), to = jobRoom(w, key);
  if (!to) return { ok: false, reason: 'Nowhere to clean' };
  release(w, p);
  w.cleanClaims.set(key, p.id);
  p.task = key;
  if (!(p.where === 'room' && p.roomId === to.id)) {
    const went = p.where === 'outside' ? people.arriveFromOutside(w, p, to, 'clean') : people.goTo(w, p, to, 'clean');
    if (went === false) { release(w, p); return { ok: false, reason: "Your cleaners can't get there" }; }
  }
  w.stateVersion++;
  return { ok: true, text: `${p.contract ? 'A contract cleaner' : p.name} is on the way to clean it.` };
}

/** Why "Call a cleaner" can't happen right now (null: it can). */
export function cannotCallOut(w: World, r: Room): string | null {
  if (!getsDirty(r.kind)) return 'Its residents keep it clean';
  if (dirtOf(w, r) < CLEANING.NOW_FROM) return "It's clean";
  if (w.cleanClaims.has(jobKey(r))) return 'Someone is already on it';
  if (w.funds < CLEANING.CALL_OUT_FEE) return 'Not enough funds';
  return null;
}

/** A cleaning firm sends someone for this one job (a fee, paid now). */
export function callOut(w: World, r: Room): { ok: true; text: string } | { ok: false; reason: string } {
  const why = cannotCallOut(w, r);
  if (why) return { ok: false, reason: why };
  const key = jobKey(r);
  const mins = w.rng.range(CLEANING.CALL_OUT_MIN[0], CLEANING.CALL_OUT_MIN[1]);
  w.charge(CLEANING.CALL_OUT_FEE, 'Cleaning');
  const p = people.newPerson(w, 'cleaner', { mode: 'walk', callout: key });
  w.cleanerPids.add(p.id);
  w.cleanClaims.set(key, p.id); // nobody else takes it while they're on their way
  p.task = key;
  p.stayUntil = w.t + mins * MIN;
  w.stateVersion++;
  return { ok: true, text: `A cleaner from a cleaning firm is on the way, about ${Math.max(5, Math.round(mins / 5) * 5)} minutes out (−$${CLEANING.CALL_OUT_FEE}).` };
}

/** A call-out cleaner: go to their one job, or leave once it's done. */
function calloutNext(w: World, p: Person) {
  const key = p.callout!, r = jobRoom(w, key);
  if (r && jobDirt(w, key) >= 1 && !w.cleanClaims.has(key)) {
    w.cleanClaims.set(key, p.id);
    p.task = key;
    if (p.where === 'room' && p.roomId === r.id) return;
    if (p.where === 'outside') people.arriveFromOutside(w, p, r, 'clean');
    else people.goTo(w, p, r, 'clean');
    return;
  }
  // done, or there's nothing left to do here: off they go
  if (p.where === 'outside') {
    // never came in (the room's gone): the firm doesn't charge
    if (!r) w.charge(-CLEANING.CALL_OUT_FEE, 'Cleaning');
    w.persons.delete(p.id);
    w.cleanerPids.delete(p.id);
    return;
  }
  people.goExit(w, p, 'leave');
}

/** After loading or catching up: rebuild who's cleaning, and bring contract cleaners back if mid-shift. */
export function resync(w: World) {
  w.cleanClaims.clear();
  w.cleanerPids.clear();
  for (const p of w.persons.values()) {
    if (p.kind !== 'cleaner') continue;
    p.task = undefined;
    if (!p.contract) p.house = (p.work !== undefined && isHouseRoom(w, p.work)) || undefined;
    w.cleanerPids.add(p.id);
  }
  for (const house of [false, true]) {
    const c = contractOf(w, house);
    if (c.count > 0 && inShift(shiftDef(c.shift), hourOf(w.t))) callContractCleaners(w, house);
  }
}

/** What a cleaner is up to, for the inspector. */
export function activity(w: World, p: Person): string | null {
  if (p.task === undefined) return null;
  const r = jobRoom(w, p.task);
  if (!r) return null;
  const name = p.task < 0 ? (keyLevel(p.task) === 0 ? 'the lobby' : 'the sky lobby') : ROOMS[r.kind].name.toLowerCase();
  if (p.house) return p.where === 'room' && p.roomId === r.id ? `Making up a ${name}` : `On the way to make up a ${name}`;
  return p.where === 'room' && p.roomId === r.id ? `Cleaning ${name}` : `On the way to clean ${name}`;
}
