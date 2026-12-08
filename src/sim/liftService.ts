/**
 * Lift servicing: cars wear out as they stop at floors, worn cars jam more, and a Maintenance Room's
 * crew services them at night (numbers in data/liftService.ts).
 *
 * Wear is kept on the lift (`Transport.wear`, one number per car) so it's saved with the tower.
 * A service job holds the car at its landing (`Car.service`), sends the room's crew over, and when
 * they've finished the car is as good as new. Jobs aren't saved: after loading, the crew sets out again.
 */
import { LIFT_SERVICE } from '../data/liftService';
import { CREWS } from '../data/emergencies';
import { TRANSPORT } from '../data/transport';
import { MIN, hourOf } from './time';
import type { Crisis, Room, Transport } from './types';
import type { Car, LiftBank } from './lifts';
import { levelName, type World } from './world';
import * as people from './people';
import * as emergencies from './emergencies';
import * as upg from './upgrades';

export interface ServiceJob {
  /** The Maintenance Room whose crew is on it. */
  room: number;
  bank: number;
  car: number;
  /** Where the crew stands (the landing), and the car's spot for drawing them. */
  spot: number;
  work: { level: number; x: number };
  pids: number[];
  workM: number;
  /** If they're not there by now, they get there anyway (a long queue, a slow lift). */
  dueT: number;
  arrivedT?: number;
  doneT?: number;
}

/** Give up on reaching a car for this long before trying again. */
const RETRY_MIN = 30;
/** Your own crew is due within this many game minutes. */
const DUE_MIN = 20;

/** Maintenance Rooms that people can get to. */
export const rooms = (w: World) => [...w.rooms.values()].filter((r) => r.kind === 'maintenance' && !r.noAccess);

/** How worn a car is, 0–1. */
export const wearOf = (tr: Transport, i: number) => tr.wear?.[i] ?? 0;

/** How much likelier a car is to jam than usual, by its wear. */
export const jamFactor = (wear: number) => LIFT_SERVICE.JAM_FRESH + (LIFT_SERVICE.JAM_WORN - LIFT_SERVICE.JAM_FRESH) * Math.max(0, Math.min(1, wear));

/** Lifts that can jam: the ones that serve 3 or more floors. */
const jammable = (w: World) => [...w.banks.values()].filter((b) => b.def.isLift && b.stops.length >= 3);

/** How much likelier a lift jam is than usual across the tower: the average over every car. */
export function jamMul(w: World): number {
  let sum = 0, n = 0;
  for (const b of jammable(w)) for (const c of b.cars) { sum += jamFactor(wearOf(b.tr, c.idx)); n++; }
  return n ? sum / n : 1;
}

/** "Good", "Fair", "Worn" or "Needs a service". */
export function condition(wear: number): string {
  const L = LIFT_SERVICE.CONDITION;
  return L[Math.min(L.length - 1, Math.floor(Math.max(0, wear) * L.length))];
}

const setWear = (tr: Transport, i: number, v: number) => { (tr.wear ??= [])[i] = Math.max(0, Math.min(1, v)); };

/** A jam is over: whoever fixed it also went over the car. */
export function afterJam(w: World, c: Crisis) {
  const b = c.bank !== undefined ? w.banks.get(c.bank) : undefined;
  if (!b || c.car === undefined) return;
  if (c.crew === 'liftEngineer') setWear(b.tr, c.car, 0);
  else if (c.crew === 'maintenance') setWear(b.tr, c.car, wearOf(b.tr, c.car) * (1 - LIFT_SERVICE.CREW_FIX_SHARE));
}

export const inHours = (w: World) => { const h = hourOf(w.t); return h >= LIFT_SERVICE.HOURS[0] && h < LIFT_SERVICE.HOURS[1]; };

/** The job on this car, if the crew is servicing it. */
export const jobOn = (w: World, bank: number, car: number) => w.liftJobs.find((j) => j.bank === bank && j.car === car);

/** The most worn car that's due a service and free to take out of use right now (parked, empty, not called). */
function nextCar(w: World): { b: LiftBank; c: Car; spot: Room; level: number } | undefined {
  let best: { b: LiftBank; c: Car; spot: Room; level: number } | undefined, bw = LIFT_SERVICE.SERVICE_FROM;
  for (const b of w.banks.values()) {
    if (!b.def.isLift) continue;
    const called = new Set(b.assign.values());
    for (const c of b.cars) {
      const wear = wearOf(b.tr, c.idx);
      if (wear <= bw || c.broken || c.service || c.state !== 'idle' || c.riders.length || c.calls.size || called.has(c.idx)) continue;
      const level = Math.round(c.pos);
      if (Math.abs(c.pos - level) > 0.02) continue;
      const spot = emergencies.roomNear(w, level, b.tr.x, b.tr.x + b.tr.w);
      if (!spot) continue;
      best = { b, c, spot, level }; bw = wear;
    }
  }
  return best;
}

function begin(w: World, r: Room, pick: NonNullable<ReturnType<typeof nextCar>>): boolean {
  const { b, c, spot, level } = pick;
  const job: ServiceJob = {
    room: r.id, bank: b.tr.id, car: c.idx, spot: spot.id, work: { level, x: b.carX(c.idx) }, pids: [],
    workM: w.rng.range(LIFT_SERVICE.WORK_MIN[0], LIFT_SERVICE.WORK_MIN[1]) / upg.mul(r, 'speed'), dueT: w.t + DUE_MIN * MIN,
  };
  for (let k = 0; k < CREWS.maintenance.size; k++) {
    const p = people.newPerson(w, 'responder', { mode: 'walk', crew: 'maintenance', work: r.id });
    w.crewPids.add(p.id);
    job.pids.push(p.id);
    people.enterRoom(w, p, r);
    if (!people.goTo(w, p, spot, 'arrive')) {
      // no way to get there from the workshop: try again later
      for (const pid of job.pids) { people.removePerson(w, pid); w.crewPids.delete(pid); }
      return false;
    }
  }
  c.service = true;
  w.liftJobs.push(job);
  w.stateVersion++;
  return true;
}

/** The job's over (done, or dropped): the car goes back into use and the crew walks back. */
function finish(w: World, j: ServiceJob, done: boolean) {
  const b = w.banks.get(j.bank), car = b?.cars[j.car];
  if (car) car.service = false;
  if (done && b) setWear(b.tr, j.car, 0);
  const base = w.rooms.get(j.room);
  for (const pid of j.pids) {
    const p = w.persons.get(pid);
    if (!p) continue;
    if (base && !(p.where === 'room' && p.roomId === base.id)) people.goTo(w, p, base, 'home');
  }
  w.liftJobs = w.liftJobs.filter((x) => x !== j);
  w.stateVersion++;
}

function step(w: World, j: ServiceJob) {
  const b = w.banks.get(j.bank), car = b?.cars[j.car], room = w.rooms.get(j.room), spot = w.rooms.get(j.spot);
  // the lift, the car, the workshop or the landing is gone, or the crew's been called to an emergency
  if (!b || !car || !room || room.noAccess || !spot || car.broken || w.incidents.crises.some((c) => c.base === j.room)) { finish(w, j, false); return; }
  car.service = true;
  if (j.arrivedT === undefined) {
    const there = j.pids.some((pid) => { const p = w.persons.get(pid); return p?.where === 'room' && p.roomId === spot.id; });
    if (!there && w.t <= j.dueT) return;
    for (const pid of j.pids) { const p = w.persons.get(pid); if (p && !(p.where === 'room' && p.roomId === spot.id)) people.placeIn(w, p, spot); }
    j.arrivedT = w.t;
    j.doneT = w.t + j.workM * MIN;
    w.stateVersion++;
  } else if (w.t >= (j.doneT ?? 0)) finish(w, j, true);
}

/** Once a game second or so: carry on with the jobs, and start new ones at night. */
export function update(w: World) {
  if (w.t < w.serviceT) return;
  w.serviceT = w.t + 1;
  for (const j of [...w.liftJobs]) step(w, j);
  if (!inHours(w)) return;
  for (const r of rooms(w)) {
    if (w.liftJobs.some((j) => j.room === r.id) || emergencies.crewOut(w, r.id) > 0) continue;
    if (w.incidents.crises.some((c) => c.base === r.id)) continue;
    const pick = nextCar(w);
    if (!pick) break;
    if (!begin(w, r, pick)) { w.serviceT = w.t + RETRY_MIN * MIN; return; }
  }
}

/** After loading or catching up: no jobs on the go (the crew sets out again if it's still night). */
export function resync(w: World) {
  for (const b of w.banks.values()) for (const c of b.cars) c.service = false;
  w.liftJobs = [];
  w.serviceT = 0;
}

/** While you were away: cars wore, and each Maintenance Room serviced a few each night. */
export function afterAway(w: World, days: number) {
  const cars: { tr: Transport; i: number }[] = [];
  for (const tr of w.transports.values()) if (TRANSPORT[tr.kind].isLift) for (let i = 0; i < tr.cars; i++) cars.push({ tr, i });
  if (!cars.length) return;
  const perNight = rooms(w).length * LIFT_SERVICE.AWAY_CARS_PER_NIGHT;
  for (let left = days; left > 0; left -= 1) {
    const d = Math.min(1, left);
    for (const { tr, i } of cars) setWear(tr, i, wearOf(tr, i) + LIFT_SERVICE.AWAY_WEAR_PER_DAY * d);
    if (d < 1 || !perNight) continue;
    const due = cars.filter(({ tr, i }) => wearOf(tr, i) > LIFT_SERVICE.SERVICE_FROM).sort((a, b) => wearOf(b.tr, b.i) - wearOf(a.tr, a.i));
    for (const { tr, i } of due.slice(0, perNight)) setWear(tr, i, 0);
  }
}

/** For the Maintenance Room's panel: the car they're on ("Lift car 2 at Lobby · Ground"). */
export function jobText(w: World, r: Room): string | undefined {
  const j = w.liftJobs.find((x) => x.room === r.id);
  if (!j) return undefined;
  const b = w.banks.get(j.bank);
  const name = b ? TRANSPORT[b.tr.kind].name : 'Lift';
  const what = `${name}, car ${j.car + 1} · ${levelName(j.work.level)}`;
  return j.arrivedT === undefined ? `On the way to service ${what}` : `Servicing ${what} · about ${Math.max(1, Math.round(((j.doneT ?? w.t) - w.t) / MIN))} min left`;
}
