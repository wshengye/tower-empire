/**
 * Lift servicing: cars wear out as they stop at floors, worn cars jam more, and a Maintenance Room's
 * crew services them at night (numbers in data/liftService.ts).
 *
 * Wear is kept on the lift (`Transport.wear`, one number per car) so it's saved with the tower.
 * A service job holds the car at its landing (`Car.service`), sends the room's crew over, and when
 * they've finished the car is as good as new. Jobs aren't saved: after loading, the crew sets out again.
 *
 * You can also ask for a car to be serviced now (`request`): by your own crew, or by the lift engineer
 * for a fee. The car is marked `due` (no new calls), and once it's dropped off its riders and is
 * parked at a landing the job starts like any other.
 */
import { LIFT_SERVICE } from '../data/liftService';
import { CREWS } from '../data/emergencies';
import { TRANSPORT } from '../data/transport';
import { BALANCE } from '../data/balance';
import { MIN, hourOf } from './time';
import type { Crisis, Room, Transport } from './types';
import type { Car, LiftBank } from './lifts';
import { levelName, type World } from './world';
import * as people from './people';
import * as emergencies from './emergencies';
import * as upg from './upgrades';

export type ServiceBy = 'maintenance' | 'liftEngineer';

export interface ServiceJob {
  /** The Maintenance Room whose crew is on it (none: the lift engineer, called out). */
  room?: number;
  by: ServiceBy;
  /** You asked for it (rather than the crew's night round). */
  asked?: boolean;
  /** Asked for, but not started: waiting for the car to drop off its riders (and the engineer to drive over). */
  waiting?: boolean;
  /** The engineer gets here at this time. */
  readyT?: number;
  /** What you paid the engineer (refunded if the job can't go ahead). */
  fee?: number;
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
    for (const c of b.cars) {
      const wear = wearOf(b.tr, c.idx);
      if (wear <= bw || c.due) continue;
      const at = parked(w, b, c);
      if (!at) continue;
      best = { b, c, ...at }; bw = wear;
    }
  }
  return best;
}

/** Where a car is parked, free to take out of use (empty, no calls, stopped at a landing), or nothing. */
function parked(w: World, b: LiftBank, c: Car): { spot: Room; level: number } | undefined {
  if (c.broken || c.service || c.state !== 'idle' || c.riders.length || c.calls.size) return undefined;
  for (const ci of b.assign.values()) if (ci === c.idx) return undefined;
  const level = Math.round(c.pos);
  if (Math.abs(c.pos - level) > 0.02) return undefined;
  const spot = emergencies.roomNear(w, level, b.tr.x, b.tr.x + b.tr.w);
  return spot ? { spot, level } : undefined;
}

function begin(w: World, r: Room, pick: NonNullable<ReturnType<typeof nextCar>>): boolean {
  const { b, c } = pick;
  const job: ServiceJob = {
    room: r.id, by: 'maintenance', bank: b.tr.id, car: c.idx, spot: 0, work: { level: 0, x: 0 }, pids: [],
    workM: w.rng.range(LIFT_SERVICE.WORK_MIN[0], LIFT_SERVICE.WORK_MIN[1]) / upg.mul(r, 'speed'), dueT: 0,
  };
  if (!setOut(w, job, pick)) return false;
  w.liftJobs.push(job);
  return true;
}

/** The car's parked: hold it there and send the crew over (your own from their room, the engineer from the street). */
function setOut(w: World, j: ServiceJob, at: { b: LiftBank; c: Car; spot: Room; level: number }): boolean {
  const { b, c, spot, level } = at;
  const base = j.room !== undefined ? w.rooms.get(j.room) : undefined;
  j.spot = spot.id; j.work = { level, x: b.carX(c.idx) }; j.dueT = w.t + DUE_MIN * MIN;
  const size = j.by === 'liftEngineer' ? CREWS.liftEngineer.size : CREWS.maintenance.size;
  for (let k = 0; k < size; k++) {
    const p = people.newPerson(w, 'responder', { mode: 'walk', crew: j.by, work: base?.id });
    w.crewPids.add(p.id);
    j.pids.push(p.id);
    if (!base) { people.arriveFromOutside(w, p, spot, 'arrive'); continue; }
    people.enterRoom(w, p, base);
    if (!people.goTo(w, p, spot, 'arrive')) {
      // no way to get there from the workshop: try again later
      for (const pid of j.pids) { people.removePerson(w, pid); w.crewPids.delete(pid); }
      j.pids = [];
      return false;
    }
  }
  c.service = true;
  c.due = false;
  j.waiting = false;
  w.stateVersion++;
  return true;
}

/** The job's over (done, or dropped): the car goes back into use and the crew walks back. */
function finish(w: World, j: ServiceJob, done: boolean, why?: string) {
  const b = w.banks.get(j.bank), car = b?.cars[j.car];
  if (car) { car.service = false; car.due = false; }
  if (done && b) setWear(b.tr, j.car, 0);
  const base = j.room !== undefined ? w.rooms.get(j.room) : undefined;
  for (const pid of j.pids) {
    const p = w.persons.get(pid);
    if (!p) continue;
    if (base) { if (!(p.where === 'room' && p.roomId === base.id)) people.goTo(w, p, base, 'home'); }
    else people.goExit(w, p, 'leave');
  }
  w.liftJobs = w.liftJobs.filter((x) => x !== j);
  w.stateVersion++;
  if (!j.asked) return;
  const what = carName(w, j.bank, j.car);
  const level = j.waiting ? (car ? Math.round(car.pos) : 0) : j.work.level;
  const focus = { focus: { level, x: b ? (b.tr.x + b.tr.w / 2) * BALANCE.TILE_M : 0 } };
  if (done) { w.notify('good', `${what} is serviced: as good as new.`, focus); return; }
  // it didn't go ahead: give back what the engineer was paid if they never started
  const refund = j.fee && j.arrivedT === undefined ? j.fee : 0;
  if (refund) w.charge(-refund, 'Lift service');
  w.notify('info', `${what}: the service is off${why ? ` (${why})` : ''}.${refund ? ` The $${refund.toLocaleString()} fee is refunded.` : ''}`, focus);
}

/** "Express Lift, car 2". */
export function carName(w: World, bank: number, car: number): string {
  const b = w.banks.get(bank);
  return `${b ? TRANSPORT[b.tr.kind].name : 'Lift'}, car ${car + 1}`;
}

function step(w: World, j: ServiceJob) {
  const b = w.banks.get(j.bank), car = b?.cars[j.car];
  const own = j.room !== undefined, room = own ? w.rooms.get(j.room!) : undefined;
  const called = own && w.incidents.crises.some((c) => c.base === j.room);
  if (!b || !car) { finish(w, j, false, 'the car is gone'); return; }
  if (car.broken) { finish(w, j, false, "it jammed, so it's an emergency now"); return; }
  if (own && (!room || room.noAccess)) { finish(w, j, false, "your crew can't get out of the Maintenance Room"); return; }
  if (j.waiting) {
    // asked for: wait for the engineer to drive over and the car to empty, then set out
    car.due = true;
    if (called || w.t < (j.readyT ?? 0)) return;
    const at = parked(w, b, car);
    if (at && !setOut(w, j, { b, c: car, ...at })) finish(w, j, false, "your crew can't reach it");
    return;
  }
  const spot = w.rooms.get(j.spot);
  // the landing is gone, or the crew's been called to an emergency
  if (!spot || called) { finish(w, j, false, called ? 'your crew was called to an emergency' : undefined); return; }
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

/** After loading or catching up: no jobs on the go (the crew sets out again if it's still night). A lift engineer you'd paid did the job while you were away. */
export function resync(w: World) {
  for (const j of w.liftJobs) {
    const b = w.banks.get(j.bank);
    if (j.by === 'liftEngineer' && b && j.car < b.cars.length) setWear(b.tr, j.car, 0);
  }
  for (const b of w.banks.values()) for (const c of b.cars) { c.service = false; c.due = false; }
  w.liftJobs = [];
  w.serviceT = 0;
}

// ───────────────────────── asking for a service yourself ─────────────────────────
/** The service job on this car (asked for, or the night round), if any. */
export const jobFor = (w: World, bank: number, car: number) => w.liftJobs.find((j) => j.bank === bank && j.car === car);

/** Has this Maintenance Room's crew got something on (a car, an emergency, or still walking back)? */
export const crewBusy = (w: World, roomId: number) =>
  w.liftJobs.some((j) => j.room === roomId) || w.incidents.crises.some((c) => c.base === roomId) || emergencies.crewOut(w, roomId) > 0;

/** The Maintenance Room nearest this floor whose crew has nothing on. */
function freeCrewRoom(w: World, level: number): Room | undefined {
  let best: Room | undefined, bd = Infinity;
  for (const r of rooms(w)) {
    if (crewBusy(w, r.id)) continue;
    const d = Math.abs(r.level - level);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

/** Why you can't ask for this car to be serviced this way right now (null: you can). */
export function cannotRequest(w: World, bank: number, car: number, by: ServiceBy): string | null {
  const b = w.banks.get(bank), c = b?.cars[car];
  if (!b || !c || !b.def.isLift || b.def.sharedShafts) return 'Only lift cars are serviced';
  if (c.broken) return "It's stuck: that's an emergency";
  if (jobFor(w, bank, car)) return 'Already being seen to';
  if (wearOf(b.tr, car) < LIFT_SERVICE.MANUAL_FROM) return "It's just been serviced";
  if (by === 'maintenance') {
    if (!rooms(w).length) return 'Build a Maintenance Room (Build → Services) for a crew of your own';
    if (!freeCrewRoom(w, Math.round(c.pos))) return 'Your maintenance crew is busy';
  } else if (w.funds < LIFT_SERVICE.ENGINEER_FEE) return 'Not enough funds';
  return null;
}

/** Ask for a car to be serviced now: by your own crew (free) or the lift engineer (a fee, paid now). */
export function request(w: World, bank: number, car: number, by: ServiceBy): { ok: true; text: string } | { ok: false; reason: string } {
  const why = cannotRequest(w, bank, car, by);
  if (why) return { ok: false, reason: why };
  const b = w.banks.get(bank)!, c = b.cars[car];
  const base = by === 'maintenance' ? freeCrewRoom(w, Math.round(c.pos)) : undefined;
  const drive = by === 'liftEngineer' ? w.rng.range(LIFT_SERVICE.ENGINEER_DRIVE_MIN[0], LIFT_SERVICE.ENGINEER_DRIVE_MIN[1]) : 0;
  const fee = by === 'liftEngineer' ? LIFT_SERVICE.ENGINEER_FEE : 0;
  if (fee) w.charge(fee, 'Lift service');
  w.liftJobs.push({
    room: base?.id, by, asked: true, waiting: true, readyT: w.t + drive * MIN, fee: fee || undefined,
    bank, car, spot: 0, work: { level: Math.round(c.pos), x: b.carX(car) }, pids: [],
    workM: w.rng.range(LIFT_SERVICE.WORK_MIN[0], LIFT_SERVICE.WORK_MIN[1]) / (base ? upg.mul(base, 'speed') : 1), dueT: 0,
  });
  c.due = true;
  w.stateVersion++;
  const what = carName(w, bank, car);
  const first = c.riders.length || c.calls.size ? ' The car drops off its riders first.' : '';
  return {
    ok: true,
    text: by === 'liftEngineer'
      ? `The lift engineer is on the way to ${what}, about ${Math.max(5, Math.round(drive / 5) * 5)} minutes out (−$${fee.toLocaleString()}).${first}`
      : `Your maintenance crew is coming to service ${what}.${first}`,
  };
}

const minsLeft = (t: number) => Math.max(1, Math.round(t / MIN));

/** What's happening with this car's service, for its row in the lift's panel (undefined: nothing). */
export function statusOf(w: World, bank: number, car: number): string | undefined {
  const j = jobFor(w, bank, car);
  if (!j) return undefined;
  const who = j.by === 'liftEngineer' ? 'The lift engineer' : 'Your crew';
  if (j.waiting) {
    if (j.readyT !== undefined && w.t < j.readyT) return `${who} is driving over · about ${minsLeft(j.readyT - w.t)} min`;
    if (j.room !== undefined && w.incidents.crises.some((c) => c.base === j.room)) return 'Your crew is at an emergency, then they\'ll come';
    return 'Finishing its trips, then it\'s serviced';
  }
  if (j.arrivedT === undefined) return `${who} ${j.by === 'liftEngineer' ? 'is' : 'are'} on the way`;
  return `Being serviced · about ${minsLeft((j.doneT ?? w.t) - w.t)} min left`;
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
  if (j.waiting) return `Waiting to service ${name}, car ${j.car + 1} (it's finishing its trips)`;
  const what = `${name}, car ${j.car + 1} · ${levelName(j.work.level)}`;
  return j.arrivedT === undefined ? `On the way to service ${what}` : `Servicing ${what} · about ${Math.max(1, Math.round(((j.doneT ?? w.t) - w.t) / MIN))} min left`;
}
