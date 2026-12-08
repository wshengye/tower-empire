/**
 * Emergencies: fires, stuck lifts, burst pipes, power cuts and trouble at the bar, played out live.
 *
 * One starts every week or so (data/emergencies.ts has the cards, odds, crews and costs). Its card
 * pauses the game like an event card (it's shown through w.incidents.pending), and the problem is
 * already on: the room shuts, the lift car stops, the lights go out. Once you choose, the crew you
 * sent arrives as real people who walk (and ride) to the spot, work for a while and leave. With
 * nobody sent, it's down to luck. A fire or leak left running adds to the repair bill. When it's
 * over, a message says what happened and what it cost.
 */
import { BALANCE } from '../data/balance';
import { CREWS, EMERGENCY, EMERGENCY_DEFS, type Crew, type CrisisKind, type CrisisOutcome, type EmergencyDef, POWER_CUT_TEXT } from '../data/emergencies';
import { ROOMS, isHall, isTenantRoom, isVenue, type RoomKind } from '../data/rooms';
import { DAY, HOUR, MIN, durationText, hourOf } from './time';
import type { Crisis, Mod, PendingEvent, Person, Room } from './types';
import { levelName, type World } from './world';
import * as business from './business';
import * as cleaning from './cleaning';
import * as incidents from './incidents';
import * as people from './people';
import * as utilities from './utilities';
import * as security from './security';
import * as liftService from './liftService';
import { SECURITY } from '../data/security';
import { XP } from '../data/levels';
import * as progress from './progress';
import * as seasons from './seasons';
import * as upg from './upgrades';
import * as structure from './structure';

const T = BALANCE.TILE_M;
/** Effects that last as long as the emergency does (taken off when it ends). */
const WHILE_IT_LASTS = 1e12;
/** How long your own team takes to walk over, roughly (they're late after this plus LATE_MIN). */
const OWN_TEAM_DUE_MIN = 15;

export const defOf = (k: CrisisKind): EmergencyDef => EMERGENCY_DEFS.find((d) => d.id === k)!;
const range = (w: World, [a, b]: [number, number]) => w.rng.range(a, b);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plainTitle = (def: EmergencyDef) => def.title.replace(/!$/, '');
const is = (crew: Crew) => (crew === 'police' ? 'are' : 'is');

const NIGHTLIFE = new Set<RoomKind>(['bar', 'rooftopBar', 'karaoke']);
const DINING = new Set<RoomKind>(['restaurant', 'fineDining', 'foodCourt', 'noodleBar', 'bar', 'rooftopBar', 'karaoke', 'trattoria', 'steakhouse', 'koreanBbq', 'curryHouse']);

/** Happiness line for neighbours, by emergency. */
const NEAR_LABEL: Partial<Record<CrisisKind, string>> = { fire: 'Smoke from a fire', trouble: 'Rowdy crowd nearby', collapse: 'Someone collapsed nearby' };
/** What the status line says while it's left to luck. */
const WAITING: Record<CrisisKind, string> = {
  fire: 'Sprinklers on', lift: 'Waiting for it to reset', pipe: 'Buckets out, waiting',
  power: 'Waiting for the power company', trouble: 'Staff trying to calm things down',
  collapse: 'Waiting for a doctor in the crowd',
};
/** What the card says once you've left it to luck. */
const WAIT_TEXT: Record<CrisisKind, string> = {
  fire: 'The sprinklers are on. Fingers crossed.',
  lift: 'You\'ll wait for it to reset. Anyone inside will have to be patient.',
  pipe: 'The buckets are out. Let\'s hope it eases off.',
  power: 'The power company has been told. Now you wait.',
  trouble: 'The staff are having a word. Let\'s see how it goes.',
  collapse: 'Someone\'s asking the crowd for a doctor. Let\'s hope one steps forward.',
};

export function crisisById(w: World, id?: number): Crisis | undefined {
  return id === undefined ? undefined : w.incidents.crises.find((c) => c.id === id);
}
export const roomOf = (w: World, c: Crisis): Room | undefined => (c.roomId !== undefined ? w.rooms.get(c.roomId) : undefined);
const outcomeOf = (c: Crisis): CrisisOutcome | undefined =>
  c.choice === undefined || c.outcome === undefined ? undefined : defOf(c.kind).responses[c.choice]?.outcomes[c.outcome];
/** A Security HQ counts as a Security Office: its team answers the same calls. */
const isKind = (r: Room, kind: RoomKind) => r.kind === kind || (kind === 'security' && r.kind === 'securityHq');
const hasRoom = (w: World, kind: RoomKind) => [...w.rooms.values()].some((r) => isKind(r, kind) && !r.noAccess);
/** Where to point the camera: the room, the jammed car, or the switchboard. */
export function focusOf(c: Crisis, w?: World) {
  const b = c.kind === 'lift' && c.bank !== undefined ? w?.banks.get(c.bank) : undefined;
  const car = b?.cars[c.car ?? 0];
  if (b && car) return { roomId: undefined, focus: { level: Math.round(car.pos), x: b.carX(car.idx) / T } };
  return { roomId: c.roomId, focus: { level: c.work.level, x: c.work.x / T } };
}

// ───────────────────────── where it happens ─────────────────────────
/** `at`: where it happened, for the card ("in the Café on 3F", "by the lift on 12F"). */
interface Spot { room?: Room; bank?: number; car?: number; spot: Room; work: { level: number; x: number }; at?: string }

const centre = (r: Room) => ({ level: r.level, x: (r.x + r.w / 2) * T });

function inRoom(w: World, rooms: Room[], weight: (r: Room) => number): Spot | null {
  const r = incidents.weighted(w, rooms.map((v) => ({ v, wt: weight(v) })));
  return r ? { room: r, spot: r, work: centre(r) } : null;
}

/** A room on this level as close as possible to tiles [x0, x1): a lobby first, else anything within a few tiles. */
export function roomNear(w: World, level: number, x0: number, x1: number): Room | undefined {
  for (const hallOnly of [true, false]) {
    for (let d = 0; d < (hallOnly ? 40 : 6); d++) {
      for (const x of d === 0 ? Array.from({ length: x1 - x0 }, (_, i) => x0 + i) : [x0 - d, x1 - 1 + d]) {
        const r = w.roomAt(level, x);
        if (r && !r.noAccess && (!hallOnly || isHall(r.kind))) return r;
      }
    }
  }
  return undefined;
}

function findSpot(w: World, def: EmergencyDef): Spot | null {
  const rooms = [...w.rooms.values()].filter((r) => !r.noAccess);
  const open = (r: Room) => r.status !== 'vacant' && business.isOpenNow(w, r);
  switch (def.where) {
    case 'kitchen':
      return inRoom(w, rooms.filter((r) => ROOMS[r.kind].category === 'food' && isVenue(r.kind) && open(r)), (r) => 1 + (r.dirt ?? 0) / 25);
    case 'unit':
      return inRoom(w, rooms.filter((r) => r.status !== 'vacant' && (isTenantRoom(r.kind) || isVenue(r.kind))), () => 1);
    case 'nightlife':
      return inRoom(w, rooms.filter((r) => DINING.has(r.kind) && open(r)), (r) => (NIGHTLIFE.has(r.kind) ? 3 : 1));
    case 'tower': {
      // the crew works at the main switchboard, by the lobby's left-hand entrance
      const s0 = w.strips.get(0);
      const lobby = rooms.filter((r) => r.kind === 'lobby' && r.level === 0 && !w.transportAt(0, r.x)).sort((a, b) => a.x - b.x);
      const r = lobby.find((l) => !s0 || l.x > s0.x0) ?? lobby[0];
      return r ? { spot: r, work: centre(r) } : null;
    }
    case 'public': {
      // someone collapses where people are: a busy venue, the lobby, a sky lobby, or waiting for a lift
      const c: { v: Spot; wt: number }[] = [];
      for (const r of rooms) {
        if (isVenue(r.kind) && open(r) && (r.inside ?? 0) > 0) c.push({ v: { room: r, spot: r, work: centre(r), at: `in ${incidents.place(r)}` }, wt: 1 + (r.inside ?? 0) / 4 });
        if (r.kind === 'skyLobby' && !w.transportAt(r.level, r.x) && r.x % 4 === 0) c.push({ v: { room: r, spot: r, work: centre(r), at: `in the sky lobby on ${levelName(r.level)}` }, wt: 0.5 });
      }
      const lobby = rooms.filter((r) => r.kind === 'lobby' && r.level === 0 && !w.transportAt(0, r.x));
      if (lobby.length) { const r = lobby[Math.floor(w.rng.next() * lobby.length)]; c.push({ v: { room: r, spot: r, work: centre(r), at: 'in the lobby' }, wt: 2 }); }
      for (const b of w.banks.values()) {
        if (b.stops.length < 2) continue;
        const level = b.stops[Math.floor(w.rng.next() * b.stops.length)];
        const r = roomNear(w, level, b.tr.x, b.tr.x + b.tr.w);
        if (r) c.push({ v: { room: r, spot: r, work: { level, x: (b.tr.x + b.tr.w + 1) * T }, at: level === 0 ? 'by the lifts in the lobby' : `by the lift on ${levelName(level)}` }, wt: 1 });
      }
      return incidents.weighted(w, c);
    }
    case 'lift': {
      // engineers work from the landing at the bottom of the shaft
      const c: { v: Spot; wt: number }[] = [];
      for (const b of w.banks.values()) {
        if (b.stops.length < 3) continue;
        const level = b.stops[0];
        const spot = roomNear(w, level, b.tr.x, b.tr.x + b.tr.w);
        if (!spot) continue;
        // a car on the move with people inside is the one that jams, more often than not, and worn cars most
        for (const car of b.cars) {
          if (car.service) continue; // the maintenance crew has it
          const busy = car.state === 'move' ? 4 + 2 * car.riders.length : 1;
          c.push({ v: { bank: b.tr.id, car: car.idx, spot, work: { level, x: b.carX(car.idx) } }, wt: busy * liftService.jamFactor(liftService.wearOf(b.tr, car.idx)) });
        }
      }
      return incidents.weighted(w, c);
    }
  }
}

function meetsMin(w: World, def: EmergencyDef): boolean {
  const m = def.min;
  if (!m) return true;
  if (m.floors && w.floorsAbove < m.floors) return false;
  if (m.tenants && [...w.rooms.values()].filter((r) => isTenantRoom(r.kind) && r.status === 'occupied').length < m.tenants) return false;
  return true;
}

/** "between 7F and 8F", "between the ground floor and 1F" or "at 4F". */
function liftWhere(pos: number): string {
  const lo = Math.floor(pos + 0.02), hi = Math.ceil(pos - 0.02);
  const name = (l: number) => (l === 0 ? 'the ground floor' : levelName(l));
  return lo >= hi ? `at ${name(Math.round(pos))}` : `between ${name(lo)} and ${name(hi)}`;
}

function fill(text: string, w: World, c: Crisis): string {
  const r = roomOf(w, c);
  const first = c.choice !== undefined ? defOf(c.kind).responses[c.choice]?.crew : undefined;
  const crew = first ? CREWS[first].name : 'the crew';
  const car = c.bank !== undefined ? w.banks.get(c.bank)?.cars[c.car ?? 0] : undefined;
  return text
    .replace(/\{Place\}/g, cap(incidents.place(r))).replace(/\{place\}/g, incidents.place(r))
    .replace(/\{Crew\}/g, cap(crew)).replace(/\{crew\}/g, crew)
    .replace(/\{where\}/g, car ? liftWhere(car.pos) : 'somewhere');
}

// ───────────────────────── starting one ─────────────────────────
/** How often this emergency is picked: power cuts come more or less often with the state of the power supply. */
export function crisisWeight(w: World, def: EmergencyDef): number {
  const season = seasons.crisisMul(w, def.id); // spring rain and frozen pipes, summer heat …
  if (def.id === 'power') return def.weight * utilities.cutRisk(w).mul * season;
  if (def.id === 'trouble') return def.weight * security.crimeMul(w) * season;
  if (def.id === 'lift') return def.weight * liftService.jamMul(w) * season;
  return def.weight * season;
}

/** How many come: a Security HQ sends a bigger team than a Security Office. */
function crewSize(w: World, c: Crisis): number {
  const base = c.base !== undefined ? w.rooms.get(c.base) : undefined;
  return base?.kind === 'securityHq' ? SECURITY.HQ_CREW : CREWS[c.crew!].size;
}

/** The power cut card: what tripped, and whether a Backup Generator kept the lifts going. */
function powerCutText(w: World, text: string): string {
  const cause = utilities.cutRisk(w).mul > 1 ? POWER_CUT_TEXT.overload : POWER_CUT_TEXT.fault;
  const { backed, lifts } = utilities.liftsBacked(w);
  const liftLine = !lifts ? '' : !backed ? POWER_CUT_TEXT.crawl : backed >= lifts ? POWER_CUT_TEXT.backedAll : POWER_CUT_TEXT.backedSome.replace('{n}', String(backed)).replace('{m}', String(lifts));
  return text.replace('{cause}', cause).replace('{lifts}', liftLine).trim();
}

/** Each game hour: start an emergency if one's due and nothing else is going on. */
export function hourly(w: World) {
  const s = w.incidents;
  // one card at a time across the site: not while another tower's card is up
  if (s.pending || w.cardTower || s.crises.length || w.t < s.crisisT) return;
  if (!progress.has(w, 'emergencies')) return; // from ★2
  start(w);
}

/** Start an emergency now (or a particular one, for testing; that ignores the hours). False if nothing fits the tower. */
export function start(w: World, only?: CrisisKind): boolean {
  const s = w.incidents;
  if (s.pending || w.cardTower || s.crises.length) return false;
  const h = hourOf(w.t);
  const options: { v: { def: EmergencyDef; spot: Spot }; wt: number }[] = [];
  for (const def of EMERGENCY_DEFS) {
    if (only ? def.id !== only : h < def.hours[0] || h >= def.hours[1]) continue;
    if (!meetsMin(w, def)) continue;
    // power cuts and collapses join in at ★3
    if (def.id === 'power' && !progress.has(w, 'powerCuts')) continue;
    if (def.id === 'collapse' && !progress.has(w, 'collapse')) continue;
    const spot = findSpot(w, def);
    if (spot) options.push({ v: { def, spot }, wt: crisisWeight(w, def) });
  }
  const got = incidents.weighted(w, options);
  if (!got) { if (!only) s.crisisT = w.t + 6 * HOUR; return false; }
  const { def, spot } = got;
  const c: Crisis = {
    id: w.nextId++, kind: def.id, start: w.t, roomId: spot.room?.id, bank: spot.bank, car: spot.car,
    spot: spot.spot.id, work: spot.work, scale: incidents.moneyScale(w), damage: 0, fees: 0, pids: [],
  };
  let text = fill(def.text, w, c);
  if (c.kind === 'lift') {
    const car = w.banks.get(c.bank!)!.cars[c.car!];
    c.trapped = car.riders.length;
    car.broken = true;
    car.v = 0;
    text += c.trapped ? ` ${c.trapped === 1 ? 'One person is' : `${c.trapped} people are`} trapped inside.` : ' Nobody\'s inside, but it\'s out of service until it\'s fixed.';
  }
  if (c.kind === 'power') { text = powerCutText(w, text); seasons.count(w, 'noPowerCut'); }
  if (c.kind === 'collapse') text = text.replace('{at}', spot.at ?? 'in the tower');
  // the options: call-out services and free ones always; your own team only if you have their room
  const choices: PendingEvent['choices'] = [];
  let tip: string | undefined;
  def.responses.forEach((r, i) => {
    const room = r.crew ? CREWS[r.crew].room : undefined;
    if (room && !hasRoom(w, room)) {
      if (progress.unlocked(w, room)) tip = `Tip: with a ${ROOMS[room].name}, your own crew could handle this for free, and sooner.`;
      return;
    }
    choices.push({ label: r.label, hint: r.hint, cost: r.cost ? incidents.tidy(r.cost * c.scale) : 0, ref: i });
  });
  s.crises.push(c);
  applyHazard(w, c, def);
  const pending: PendingEvent = { id: def.id, t: w.t, subject: c.roomId, scale: c.scale, text, choices, crisis: c.id, tip, focus: focusOf(c, w).focus };
  s.pending = pending;
  s.crisisT = w.t + range(w, EMERGENCY.EVERY_DAYS) * DAY;
  w.stateVersion++;
  w.emit('event', pending);
  return true;
}

/** Switch on what happens while it lasts: closures, unhappy neighbours, fewer customers. */
function applyHazard(w: World, c: Crisis, def: EmergencyDef) {
  const hz = def.hazard, room = roomOf(w, c), label = plainTitle(def);
  const mod = (m: Omit<Mod, 'label' | 'until' | 'crisis'>, l = label) => w.incidents.mods.push({ ...m, label: l, until: WHILE_IT_LASTS, crisis: c.id });
  if (hz.closes) {
    if (room) {
      mod({ kind: 'closed', value: 1, roomId: room.id });
      if (isVenue(room.kind)) people.evacuate(w, room);
    } else {
      mod({ kind: 'closed', value: 1, scope: 'venues' });
      for (const r of w.rooms.values()) if (isVenue(r.kind) && (r.inside ?? 0) > 0) people.evacuate(w, r);
    }
  }
  if (hz.sat && room) mod({ kind: 'sat', value: hz.sat, roomId: room.id });
  if (hz.neighbours && room) mod({ kind: 'sat', value: hz.neighbours, scope: 'near', level: room.level }, NEAR_LABEL[c.kind] ?? label);
  if (hz.everyone) mod({ kind: 'sat', value: hz.everyone, scope: 'tenants' });
  if (hz.customers && room) mod({ kind: 'customers', value: hz.customers, roomId: room.id });
}

// ───────────────────────── your decision ─────────────────────────
/** The player picked option i on an emergency card: pay, send the crew (or don't), and let it play out. */
export function choose(w: World, p: PendingEvent, i: number) {
  const c = crisisById(w, p.crisis), ch = p.choices[i];
  if (!c || !ch || ch.ref === undefined || p.result) return;
  const r = defOf(c.kind).responses[ch.ref];
  if (!r) return;
  if (p.again && ch.ref === c.choice) {
    // brought back up with "Send help", and you'd still rather wait: nothing changes
    p.result = { text: 'You keep waiting. You can still send help from its panel.', lines: [], later: true };
    w.stateVersion++;
    w.emit('changed');
    return;
  }
  if (r.crew) c.selfT = undefined;
  if (ch.cost > 0) { w.charge(ch.cost, 'Emergencies'); c.fees += ch.cost; }
  c.choice = ch.ref;
  c.outcome = incidents.weighted(w, r.outcomes.map((o, k) => ({ v: k, wt: o.chance }))) ?? 0;
  const o = r.outcomes[c.outcome];
  let text: string;
  if (r.crew) text = dispatch(w, c, r.crew, r.workMin ?? [15, 25]);
  else { c.selfT = w.t + range(w, o.selfMin ?? [60, 120]) * MIN; text = WAIT_TEXT[c.kind]; }
  p.result = { text: `${text} You'll get a message when it's over.`, lines: ch.cost > 0 ? [`−$${ch.cost.toLocaleString()}`] : [], later: true };
  w.stateVersion++;
  w.emit('changed');
}

/** The nearest room your own team works from. */
function baseFor(w: World, kind: RoomKind, near: { level: number }): Room | undefined {
  let best: Room | undefined, bd = Infinity;
  for (const r of w.rooms.values()) {
    if (!isKind(r, kind) || r.noAccess) continue;
    const d = Math.abs(r.level - near.level);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

/** Send a crew. Returns what the card says about it. */
function dispatch(w: World, c: Crisis, crew: Crew, work: [number, number]): string {
  const cd = CREWS[crew];
  c.crew = crew; c.workM = range(w, work);
  c.arrivedT = undefined; c.fixT = undefined; c.pids = [];
  const base = cd.room ? baseFor(w, cd.room, c.work) : undefined;
  if (base) {
    c.base = base.id; c.spawnT = w.t; c.dueT = w.t + OWN_TEAM_DUE_MIN * MIN;
    // a Security HQ's team is bigger, out on patrol already, and quicker about it
    if (base.kind === 'securityHq') { c.workM = Math.max(1, Math.round(c.workM * SECURITY.HQ_WORK_MUL)); c.dueT = w.t + SECURITY.HQ_DUE_MIN * MIN; }
    // a better-equipped base (CCTV, defibrillators, a parts store …) gets the job done sooner
    const quick = upg.mul(base, 'speed');
    if (quick > 1) c.workM = Math.max(1, Math.round(c.workM / quick));
    spawnCrew(w, c);
    return `${cap(cd.name)} ${is(crew)} on the way from the ${ROOMS[base.kind].name} on ${levelName(base.level)}.`;
  }
  const mins = range(w, cd.driveMin ?? [15, 25]);
  c.base = undefined; c.spawnT = w.t + mins * MIN; c.dueT = c.spawnT + OWN_TEAM_DUE_MIN * MIN;
  return `${cap(cd.name)} ${is(crew)} on the way, about ${Math.max(5, Math.round(mins / 5) * 5)} minutes out.`;
}

/** The crew's people walk in: from their room (your own team) or from the street (a call-out). */
function spawnCrew(w: World, c: Crisis) {
  const spot = w.rooms.get(c.spot);
  if (!c.crew || !spot) return;
  const base = c.base !== undefined ? w.rooms.get(c.base) : undefined;
  for (let k = 0; k < crewSize(w, c); k++) {
    const p = people.newPerson(w, 'responder', { mode: 'walk', crew: c.crew, work: base?.id });
    w.crewPids.add(p.id);
    c.pids.push(p.id);
    if (base) { people.enterRoom(w, p, base); people.goTo(w, p, spot, 'arrive'); }
    else people.arriveFromOutside(w, p, spot, 'arrive');
  }
}

/** The crew is done here: your own team walks back to their room, call-outs leave. */
function sendHome(w: World, c: Crisis) {
  for (const pid of c.pids) {
    const p = w.persons.get(pid);
    if (!p) continue;
    const base = p.work !== undefined ? w.rooms.get(p.work) : undefined;
    if (base && !(p.where === 'room' && p.roomId === base.id)) people.goTo(w, p, base, 'home');
    else if (!base) people.goExit(w, p, 'leave');
  }
  c.pids = [];
}

/** The full fee for calling in this service on this emergency. */
function feeFor(c: Crisis, crew: Crew): number {
  const r = defOf(c.kind).responses.find((x) => x.crew === crew);
  return r?.cost ? incidents.tidy(r.cost * c.scale) : 0;
}

/** It didn't work: call in someone else, at their full fee. */
function escalate(w: World, c: Crisis, crew: Crew) {
  const def = defOf(c.kind);
  c.escalated = true;
  sendHome(w, c);
  const fee = feeFor(c, crew);
  if (fee > 0) { w.charge(fee, 'Emergencies'); c.fees += fee; }
  const work = def.responses.find((r) => r.crew === crew)?.workMin ?? [15, 25];
  const msg = dispatch(w, c, crew, work);
  w.notify('warn', `${def.emoji} ${plainTitle(def)}: still not sorted. ${msg}${fee ? ` (−$${fee.toLocaleString()})` : ''}`, focusOf(c, w));
}

// ───────────────────────── live ─────────────────────────
/** Every sim step: lifts, damage, crews arriving and finishing, and responders heading home. */
export function update(w: World, dt: number) {
  const s = w.incidents;
  const cut = s.crises.some((c) => c.kind === 'power');
  for (const b of w.banks.values()) {
    // in a power cut, lifts crawl on batteries unless a Backup Generator keeps them going
    const power = cut && !w.util.backup.has(b.tr.id) ? EMERGENCY.POWER_CUT_LIFT_SPEED : 1;
    // a tall tower with no Wind Damper: lifts reaching its swaying top slow down in a storm
    b.power = Math.min(power, utilities.liftPower(w, b.tr.id), structure.liftWind(w, b.tr));
  }
  for (const c of [...s.crises]) step(w, c, dt);
  if (w.crewPids.size) homeward(w);
}

function step(w: World, c: Crisis, dt: number) {
  const s = w.incidents, def = defOf(c.kind), room = roomOf(w, c);
  // the room or lift is gone (demolished): nothing left to deal with
  if (c.roomId !== undefined && !room) { end(w, c, true); return; }
  if (c.kind === 'lift') {
    const car = c.bank !== undefined ? w.banks.get(c.bank)?.cars[c.car ?? 0] : undefined;
    if (!car) { end(w, c, true); return; }
    car.broken = true;
  }
  if (c.choice === undefined) {
    // the card is up (the game is paused); if it was lost somehow, leave it to luck
    if (s.pending?.crisis !== c.id) autoChoose(w, c);
    return;
  }
  const o = outcomeOf(c);
  if (def.hazard.damagePerHour) c.damage += def.hazard.damagePerHour * (o?.damage ?? 1) * (dt / HOUR);
  if (def.hazard.dirtPerHour && room) cleaning.addDirt(w, room, def.hazard.dirtPerHour * (dt / HOUR));
  if (c.crew) {
    // call-outs walk in once they've driven over
    if (!c.pids.length && c.arrivedT === undefined && c.spawnT !== undefined && w.t >= c.spawnT) spawnCrew(w, c);
    if (c.arrivedT === undefined) {
      const spot = w.rooms.get(c.spot);
      const there = c.pids.some((pid) => { const p = w.persons.get(pid); return p?.where === 'room' && p.roomId === c.spot; });
      const late = c.dueT !== undefined && w.t > c.dueT + EMERGENCY.LATE_MIN * MIN;
      if (there || late) {
        // anyone held up on the way (a queue, no route) gets there anyway; the rest walk in behind the first
        if (late && spot) for (const pid of c.pids) { const p = w.persons.get(pid); if (p && !(p.where === 'room' && p.roomId === spot.id)) people.placeIn(w, p, spot); }
        c.arrivedT = w.t;
        c.fixT = w.t + (c.workM ?? 20) * MIN;
        w.stateVersion++;
      }
    } else if (c.fixT !== undefined && w.t >= c.fixT) {
      if (o?.escalate && !c.escalated && o.escalate !== c.crew) escalate(w, c, o.escalate);
      else end(w, c);
    }
  } else if (c.selfT !== undefined && w.t >= c.selfT) {
    if (o?.escalate && !c.escalated) escalate(w, c, o.escalate);
    else end(w, c);
  }
}

// ───────────────────────── sending help later ─────────────────────────
/** An emergency you're waiting out (a free option, or left to luck): the help you could still send. */
export function helpChoices(w: World, c: Crisis): PendingEvent['choices'] {
  if (c.choice === undefined || c.crew) return [];
  const out: PendingEvent['choices'] = [];
  defOf(c.kind).responses.forEach((r, i) => {
    if (!r.crew) return;
    const room = CREWS[r.crew].room;
    if (room && !hasRoom(w, room)) return;
    out.push({ label: r.label, hint: r.hint, cost: r.cost ? incidents.tidy(r.cost * c.scale) : 0, ref: i });
  });
  return out;
}

/** Bring the emergency's card back up with the help you can send, and "Keep waiting". False if there's nothing to send or another card is up. */
export function reopen(w: World, c: Crisis): boolean {
  const s = w.incidents, help = helpChoices(w, c);
  if (s.pending || w.cardTower || !help.length) return false;
  const def = defOf(c.kind), wait = def.responses[c.choice!];
  const pending: PendingEvent = {
    id: def.id, t: w.t, subject: c.roomId, scale: c.scale, crisis: c.id, focus: focusOf(c, w).focus, again: true,
    text: `${plainTitle(def)} (${whereText(w, c)}): you've been waiting it out. Send someone now?`,
    choices: [...help, { label: 'Keep waiting', hint: wait?.hint ?? 'Leave it be for now.', cost: 0, ref: c.choice }],
  };
  s.pending = pending;
  w.stateVersion++;
  w.emit('event', pending);
  return true;
}

/** Fallback if a card went missing: the last free option. */
function autoChoose(w: World, c: Crisis) {
  const def = defOf(c.kind);
  let i = def.responses.length - 1;
  while (i > 0 && (def.responses[i].cost || def.responses[i].crew)) i--;
  const r = def.responses[i];
  c.choice = i;
  c.outcome = incidents.weighted(w, r.outcomes.map((o, k) => ({ v: k, wt: o.chance }))) ?? 0;
  if (r.crew) dispatch(w, c, r.crew, r.workMin ?? [15, 25]);
  else c.selfT = w.t + range(w, r.outcomes[c.outcome].selfMin ?? [60, 120]) * MIN;
}

/** It's over: switch the hazard off, pay the repair bill, and say how it went. */
function end(w: World, c: Crisis, quiet = false) {
  const s = w.incidents, def = defOf(c.kind), o = outcomeOf(c), room = roomOf(w, c);
  s.mods = s.mods.filter((m) => m.crisis !== c.id);
  s.crises = s.crises.filter((x) => x !== c);
  if (c.kind === 'lift') { const car = c.bank !== undefined ? w.banks.get(c.bank)?.cars[c.car ?? 0] : undefined; if (car) car.broken = false; }
  if (c.kind === 'lift' && !quiet) liftService.afterJam(w, c);
  sendHome(w, c);
  if (s.pending?.crisis === c.id && !s.pending.result) s.pending = undefined;
  w.stateVersion++;
  if (quiet) { w.emit('changed'); return; }
  progress.gain(w, XP.EMERGENCY, `${plainTitle(def)} dealt with`);
  const lines: string[] = [];
  const bill = incidents.tidy(c.damage * c.scale);
  if (bill > 0) w.charge(bill, 'Emergencies');
  const usd = (v: number) => '$' + v.toLocaleString();
  if (bill > 0 && c.fees > 0) lines.push(`Cost −${usd(bill + c.fees)} (repairs ${usd(bill)} + call-outs ${usd(c.fees)})`);
  else if (bill > 0) lines.push(`Repairs −${usd(bill)}`);
  else if (c.fees > 0) lines.push(`Call-outs −${usd(c.fees)}`);
  if (o?.rep) { w.reputation = Math.max(0, Math.min(100, w.reputation + o.rep)); lines.push(`Reputation ${o.rep > 0 ? '+' : '−'}${Math.abs(o.rep)}`); }
  const a = def.after;
  if (a?.closedHours && room && isVenue(room.kind)) {
    s.mods.push({ kind: 'closed', value: 1, until: w.t + a.closedHours * HOUR, roomId: room.id, label: `${plainTitle(def)} clean-up` });
    lines.push(`Reopens in ${a.closedHours} hour${a.closedHours === 1 ? '' : 's'}`);
  }
  if (a?.sat && room) s.mods.push({ kind: 'sat', value: a.sat, until: w.t + (a.satDays ?? 1) * DAY, roomId: room.id, label: plainTitle(def) });
  const text = o ? fill(o.text, w, c) : 'It\'s over.';
  const bad = (o?.rep ?? 0) < 0 || bill + c.fees > 1000 * c.scale;
  w.notify(bad ? 'warn' : 'good', `${def.emoji} ${plainTitle(def)} over after ${durationText(w.t - c.start)}. ${text}${lines.length ? ` ${lines.join(' · ')}.` : ''}`, focusOf(c, w));
  w.emit('changed');
}

/** Responders no longer on a job vanish once they're home, out of the building, or stuck. */
function homeward(w: World) {
  const busy = new Set<number>();
  for (const c of w.incidents.crises) for (const pid of c.pids) busy.add(pid);
  for (const j of w.liftJobs) for (const pid of j.pids) busy.add(pid);
  for (const pid of [...w.crewPids]) {
    if (busy.has(pid)) continue;
    const p = w.persons.get(pid);
    if (!p) { w.crewPids.delete(pid); continue; }
    if (p.patrol) continue;
    if (p.where !== 'moving') { people.removePerson(w, pid); w.crewPids.delete(pid); }
  }
}

/** After loading or catching up: jam the lift again and put the crews back where they were. */
export function resync(w: World) {
  for (const p of [...w.persons.values()]) if (p.kind === 'responder') people.removePerson(w, p.id);
  w.crewPids.clear();
  for (const c of w.incidents.crises) {
    c.pids = [];
    if (c.kind === 'lift') { const car = c.bank !== undefined ? w.banks.get(c.bank)?.cars[c.car ?? 0] : undefined; if (car) car.broken = true; }
    if (!c.crew || c.choice === undefined) continue;
    const spot = w.rooms.get(c.spot);
    if (c.arrivedT !== undefined) {
      if (!spot) continue;
      for (let k = 0; k < crewSize(w, c); k++) {
        const p = people.newPerson(w, 'responder', { mode: 'walk', crew: c.crew, work: c.base });
        w.crewPids.add(p.id); c.pids.push(p.id);
        people.enterRoom(w, p, spot);
      }
    } else if (c.base !== undefined || (c.spawnT ?? 0) <= w.t) {
      c.dueT = w.t + OWN_TEAM_DUE_MIN * MIN;
      spawnCrew(w, c);
    }
  }
}

// ───────────────────────── for the UI and the renderer ─────────────────────────
export function whereText(w: World, c: Crisis): string {
  const r = roomOf(w, c);
  if (r) return `${ROOMS[r.kind].name} · ${levelName(r.level)}`;
  if (c.kind === 'lift') {
    const car = c.bank !== undefined ? w.banks.get(c.bank)?.cars[c.car ?? 0] : undefined;
    if (!car) return 'Lift';
    const at = liftWhere(car.pos);
    return at.charAt(0).toUpperCase() + at.slice(1);
  }
  return 'Whole tower';
}

export function statusText(w: World, c: Crisis): string {
  if (c.choice === undefined) return 'Waiting for your decision';
  if (!c.crew) return WAITING[c.kind];
  const n = cap(CREWS[c.crew].name);
  const mins = (t: number) => Math.max(1, Math.round(t / MIN));
  if (c.arrivedT !== undefined && c.fixT !== undefined) return `${n} at work · about ${mins(c.fixT - w.t)} min left`;
  if (c.spawnT !== undefined && c.spawnT > w.t) return `${n} on the way · about ${mins(c.spawnT - w.t) + 5} min`;
  return `${n} arriving`;
}

/** How fierce it is right now, 0–1: flames and water die down as the crew works, or as it fizzles out. */
export function intensity(w: World, c: Crisis): number {
  if (c.arrivedT !== undefined && c.fixT !== undefined) return Math.max(0.15, 1 - (w.t - c.arrivedT) / Math.max(1, c.fixT - c.arrivedT));
  if (!c.crew && c.selfT !== undefined) {
    const o = outcomeOf(c);
    if (!o?.escalate) return Math.max(0.15, Math.min(1, (c.selfT - w.t) / (10 * MIN)));
  }
  return 1;
}

/** Is the crew in this room busy at an emergency right now (and how many of them are out)? */
export function crewOut(w: World, roomId: number): number {
  let n = 0;
  const onJob = new Set<number>();
  for (const c of w.incidents.crises) for (const pid of c.pids) { onJob.add(pid); if (c.base === roomId) n++; }
  for (const j of w.liftJobs) for (const pid of j.pids) { onJob.add(pid); if (j.room === roomId) n++; }
  // and anyone still walking back
  for (const pid of w.crewPids) { const p = w.persons.get(pid); if (p?.work === roomId && p.where === 'moving' && !onJob.has(pid)) n++; }
  return n;
}

/** What a responder is up to, for the inspector. */
export function activity(w: World, p: Person): string | null {
  if (p.kind !== 'responder') return null;
  if (p.patrol) return 'On patrol';
  const j = w.liftJobs.find((x) => x.pids.includes(p.id));
  if (j) return j.arrivedT !== undefined ? 'Servicing a lift' : 'On the way to service a lift';
  const c = w.incidents.crises.find((x) => x.pids.includes(p.id));
  if (!c) return 'Heading back';
  const def = defOf(c.kind);
  const where = roomOf(w, c) ? incidents.place(roomOf(w, c)) : c.kind === 'lift' ? 'the stuck lift' : 'the switchboard';
  if (c.arrivedT !== undefined) return `Dealing with the ${plainTitle(def).toLowerCase()} at ${where}`;
  return `On the way to ${where}`;
}
