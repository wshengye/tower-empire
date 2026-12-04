/**
 * Life inside rooms: drawing only. The simulation knows who is in which room;
 * this file decides where each of them is drawn and what they are doing.
 *
 * Each room model lists "anchors" in public/assets/manifest.json: seats, standing spots,
 * shop browsing spots and staff spots (made by the Blender scripts). People inside a room
 * take an anchor, and now and then wander to another one and back, so offices, homes,
 * cafés and shops look lived-in. Staff appear behind the counter while a venue is open.
 *
 * Tweakables are in LIFE below.
 */
import { BALANCE } from '../data/balance';
import { ROOMS, isFunctionRoom, isHome, isHotelRoom, isOffice, isVenue, type RoomKind } from '../data/rooms';
import type { FunctionType } from '../data/functions';
import { hash } from '../sim/rng';
import { hourOf } from '../sim/time';
import type { Room } from '../sim/types';

/** A spot in a room model. `tag` says what it is for (desk, meeting, sofa, kitchen, queue …), set by the Blender scripts. */
export interface Anchor { type: 'seat' | 'stand' | 'browse' | 'staff'; x: number; y: number; z: number; yaw: number; tag?: string }

/** Where and how to draw one person (world metres; yaw in radians, 0 = facing the camera). */
export interface Pose { x: number; y: number; z: number; yaw: number; sit: boolean; moving: boolean; /** arm motion while seated (typing, eating) */ busy: number }

const LIFE = {
  /** Walking speed inside rooms, metres per sim second. */
  walk: 1.3,
  /** Office workers: how often (sim seconds) each one gets up, and the share of that time spent away from the desk. */
  officeCycle: 70, officeAway: 0.16,
  /** Residents: how often they move around the flat, and the share of time spent at the other spot. */
  homeCycle: 55, homeAway: 0.3,
  /** Shoppers hop to a new rack this often (sim seconds); gym-goers and gamers change machine this often. */
  shopHop: 16,
  stationHop: 45,
  /** Kids on a playground dash from one thing to the next this often (seconds). */
  kidHop: 14,
  /** Arm motion: typing at a desk, eating at a table. */
  typing: 0.22, eating: 0.12,
  /** Evening events in the Ballroom: each guest gets up to dance this often (sim seconds), for this share of the time. */
  danceCycle: 60, danceShare: 0.35,
};

/** Kids are drawn at this scale (the Blender scripts size kids' furniture for it). */
export const KID_SCALE = 0.6;

/**
 * How customers use each kind of venue: the anchor tags they're based at, where the rest wait
 * when those are taken, and whether they move between spots (gym machines, arcade games).
 * Venues not listed use their seats (cafés, restaurants) or browsing spots (shops).
 */
const VENUE_LIFE: Partial<Record<RoomKind, { home: string[]; spill?: string[]; hop?: boolean }>> = {
  gym: { home: ['TREADMILL', 'BIKE', 'WEIGHTS', 'MAT'], hop: true },
  arcade: { home: ['game'], spill: ['prizes'], hop: true },
  salon: { home: ['CLIENT'], spill: ['waiting'] },
  clinic: { home: ['PATIENT'], spill: ['waiting'] },
  spa: { home: ['TREATMENT'], spill: ['lounge'] },
  laundromat: { home: ['washer', 'folding', 'waiting'] },
  daycare: { home: ['parent'] },
  cinema: { home: ['cinema'], spill: ['lobby', 'tickets', 'queue'] },
  karaoke: { home: ['sofa', 'bar'], spill: ['waiting'] },
  rooftopBar: { home: ['lounge', 'bar'], spill: ['drinks'] },
  bar: { home: ['bar', 'lounge'] },
  fastFood: { home: ['booth'], spill: ['queue', 'drinks'] },
  pharmacy: { home: ['shelf', 'display', 'consult'], spill: ['queue'], hop: true },
  // guests line up at the Front Desk; the rest wait in the lounge
  frontDesk: { home: ['queue'], spill: ['lounge'] },
  // event guests sit at the boardroom table or a round table; latecomers stand at the coffee, the dance floor or the bar
  conferenceRoom: { home: ['meeting'], spill: ['coffee'] },
  ballroom: { home: ['table'], spill: ['drinks', 'dance'] },
  // destinations: deck visitors drift between the windows and telescopes, garden visitors stroll,
  // expo visitors browse the booths; arena fans have a seat and get up to dance
  observationDeck: { home: ['view', 'telescope'], spill: ['bench', 'queue', 'souvenir'], hop: true },
  skyPavilion: { home: ['view', 'lounge', 'bar'], spill: ['drinks'], hop: true },
  skyGarden: { home: ['stroll', 'bench', 'pond'], hop: true },
  expoHall: { home: ['booth', 'demo'], spill: ['aisle', 'queue', 'registration'], hop: true },
  skyArena: { home: ['table'], spill: ['dance', 'drinks', 'merch'] },
  // outdoors: park and garden visitors stroll and sit; shoppers drift between stalls; swimmers and sunbathers
  // swap between the pool and the loungers; film-goers take a deck chair and queue at the snack cart
  pocketPark: { home: ['stroll', 'bench', 'lawn'], hop: true },
  terraceGarden: { home: ['stroll', 'bench', 'lounger'], hop: true },
  marketStalls: { home: ['stall'], hop: true },
  rooftopPool: { home: ['swim', 'lounger'], spill: ['bar'], hop: true },
  openAirCinema: { home: ['cinema'], spill: ['snacks'] },
  // pets: owners wait while their dogs are on the turf (the 'dog' spots are for the dogs); vet and groomer clients at the table
  petRelief: { home: ['owner'], spill: ['owner'] },
  dogRun: { home: ['owner', 'bench'], spill: ['owner'], hop: true },
  vet: { home: ['PATIENT'], spill: ['waiting'] },
  groomer: { home: ['CLIENT'], spill: ['waiting'] },
};

/** Residents are asleep (in bed, not drawn, lights dimmed) between these hours. */
export const SLEEP = { from: 23.5, to: 6.25 };

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M;
const DEG = Math.PI / 180;

interface Lists { all: Anchor[]; seat: Anchor[]; stand: Anchor[]; browse: Anchor[]; staff: Anchor[] }
const byAsset = new Map<string, Lists>();

function split(all: Anchor[]): Lists {
  return { all, seat: all.filter((a) => a.type === 'seat'), stand: all.filter((a) => a.type === 'stand'), browse: all.filter((a) => a.type === 'browse'), staff: all.filter((a) => a.type === 'staff') };
}

/** Load anchors from the asset manifest (called once at startup). Missing ones use a simple fallback layout. */
export function setAnchors(asset: string, list: Anchor[]) { if (list.length) byAsset.set(asset, split(list)); }

/** A plain layout used until/unless the model provides anchors. */
function fallback(kind: RoomKind): Lists {
  const W = ROOMS[kind].tiles * T;
  const out: Anchor[] = [];
  const row = (type: Anchor['type'], n: number, z: number, y: number, yaw: number) => {
    for (let i = 0; i < n; i++) out.push({ type, x: (W * (i + 0.5)) / n, y, z, yaw });
  };
  if (isOffice(kind)) { row('seat', ROOMS[kind].capacity, -4.2, 0.46, 0); row('stand', 3, -6.6, 0, 180); return split(out); }
  if (isHome(kind)) { row('seat', ROOMS[kind].capacity + 1, -4.5, 0.45, 0); row('stand', 3, -6.4, 0, 180); return split(out); }
  switch (kind) {
    case 'cafe': case 'restaurant': case 'foodCourt': row('seat', Math.max(4, ROOMS[kind].capacity), -3.6, 0.46, 0); row('staff', Math.max(1, Math.round(W / 8)), -6.8, 0, 0); row('stand', 2, -5.2, 0, 180); break;
    case 'shop': row('browse', 6, -6.2, 0, 180); row('staff', 1, -2.2, 0, 0); row('stand', 3, -4, 0, 0); break;
    default: break;
  }
  return split(out);
}

/** Anchors with one of these tags, or the whole list if none have them (e.g. the fallback layout). */
function tagged(list: Anchor[], ...tags: string[]): Anchor[] {
  const f = list.filter((a) => a.tag !== undefined && tags.includes(a.tag));
  return f.length ? f : list;
}
const without = (list: Anchor[], ...tags: string[]) => list.filter((a) => !a.tag || !tags.includes(a.tag));

function lists(kind: RoomKind): Lists | null {
  const asset = ROOMS[kind].asset;
  let l = byAsset.get(asset);
  if (!l) {
    if (kind === 'lobby' || kind === 'skyLobby' || kind === 'carPark' || kind === 'metro') return null;
    l = fallback(kind);
    byAsset.set(asset, l);
  }
  return l;
}

/** Room "group" for life rules: offices and homes of every size behave alike (hotel guests live like residents). */
const group = (kind: RoomKind): RoomKind => (isOffice(kind) ? 'office' : isHome(kind) || isHotelRoom(kind) ? 'apartment' : ROOMS[kind].category === 'retail' ? 'shop' : kind);
/** Kids' furniture is for children; adults don't sit there. */
const adult = (list: Anchor[]) => without(list, 'KID');
/** Customer spots (not staff, not kids) with one of these tags. */
const spots = (l: Lists, tags: string[]) => l.all.filter((a) => a.type !== 'staff' && a.tag !== undefined && tags.includes(a.tag));

/** Spots sized for kids (daycare, the family home's kids' room). */
export function kidSpots(kind: RoomKind): Anchor[] {
  const l = lists(kind);
  return l ? l.all.filter((a) => a.tag === 'KID') : [];
}

/** Where dogs stand in a Pet Relief Room or Dog Run (world metres); a row across the room if the model has no 'dog' spots. */
export function dogSpots(r: Room): { x: number; y: number; z: number }[] {
  const l = lists(r.kind);
  const s = l ? l.all.filter((a) => a.tag === 'dog') : [];
  if (s.length) return s.map((a) => ({ x: r.x * T + a.x, y: r.level * F + a.y, z: a.z }));
  return [0.25, 0.5, 0.75].map((f) => ({ x: (r.x + r.w * f) * T, y: r.level * F, z: -3.5 }));
}

/** Where a household's pet hangs about at home: the open floor near the front of the flat. */
export function petSpot(r: Room, cat: boolean): { x: number; z: number } {
  const f = 0.2 + 0.6 * hash(r.id * 13 + (cat ? 5 : 0));
  return { x: (r.x + r.w * f) * T, z: cat ? -1.9 : -2.4 };
}

/** Rooms where people are drawn inside. */
export function hasLife(kind: RoomKind): boolean { return lists(kind) !== null; }

/**
 * The spots people in this room are "based" at right now (desk, sofa, table, rack).
 * The tower view hands them out one per person, keeping each person on the same spot.
 */
export function homePool(r: Room, t: number): Anchor[] {
  const l = lists(r.kind);
  if (!l) return [];
  const vl = VENUE_LIFE[r.kind];
  if (vl) { const s = spots(l, vl.home); if (s.length) return s; }
  switch (group(r.kind)) {
    case 'office': return l.seat.length ? tagged(l.seat, 'desk') : l.stand;
    case 'apartment': {
      const h = hourOf(t);
      const morning = h >= SLEEP.to && h < 9;
      // breakfast at the kitchen counter; the rest of the day on the sofa, armchairs and dining chairs
      return morning ? (l.stand.length ? tagged(l.stand, 'kitchen') : adult(l.seat)) : (l.seat.length ? adult(l.seat) : l.stand);
    }
    case 'shop': return l.browse.length ? l.browse : l.stand;
    default: return l.seat.length ? adult(l.seat) : adult(l.stand);
  }
}

/** Overflow spots when everyone's home spot is taken: meeting chairs in offices, the queue in cafés and shops. */
export function spillPool(r: Room): Anchor[] {
  const l = lists(r.kind);
  if (!l) return [];
  if (isOffice(r.kind)) { const extra = without(l.seat, 'desk'); if (extra.length && extra.length < l.seat.length) return [...extra, ...l.stand]; }
  if (isHome(r.kind)) return l.stand.length ? adult(l.stand) : adult(l.all);
  const vl = VENUE_LIFE[r.kind];
  if (vl?.spill) { const s = spots(l, vl.spill); if (s.length) return s; }
  return l.stand.length ? tagged(adult(l.stand), 'queue') : adult(l.all).filter((a) => a.type !== 'staff');
}

/** Someone waiting for a ride at a room's waiting spots (a Drone Port's departure gate); null if it has none. */
export function waitPose(r: Room, pid: number): Pose | null {
  const l = lists(r.kind);
  const s = l ? spots(l, ['waiting', 'queue']) : [];
  if (!s.length) return null;
  const k = Math.floor(hash(pid * 11) * s.length) % s.length;
  const a = s[k];
  const lap = hash(pid * 17) > 0.5 ? 1 : 0; // two to a spot when it's busy, a step apart
  return still(r, lap ? { ...a, type: 'stand', x: a.x + (hash(pid * 23) - 0.5) * 1.1 } : a);
}

function still(r: Room, a: Anchor, busy = 0): Pose {
  return { x: r.x * T + a.x, y: r.level * F + a.y, z: a.z, yaw: a.yaw * DEG, sit: a.type === 'seat', moving: false, busy: a.type === 'seat' ? busy : 0 };
}

function walking(r: Room, a: Anchor, b: Anchor, f: number): Pose {
  const dx = b.x - a.x, dz = b.z - a.z;
  return { x: r.x * T + a.x + dx * f, y: r.level * F, z: a.z + dz * f, yaw: Math.atan2(dx, dz), sit: false, moving: true, busy: 0 };
}

/** Sit or stand at `home`; once per cycle walk to a spot in `away`, stay a while, and come back. */
function visit(r: Room, pid: number, t: number, home: Anchor, away: Anchor[], cycle: number, share: number, busy: number): Pose {
  if (!away.length) return still(r, home, busy);
  const P = cycle * (0.7 + hash(pid * 13) * 0.6);
  const s = t + hash(pid) * P;
  const k = Math.floor(s / P), ph = s - k * P;
  const dst = away[Math.floor(hash(pid * 31 + k) * away.length)];
  if (dst === home) return still(r, home, busy);
  const wt = Math.hypot(dst.x - home.x, dst.z - home.z) / LIFE.walk;
  const a0 = P * (1 - share - 0.03), a1 = P * 0.97;
  if (ph < a0 || a1 - a0 < 2 * wt + 1) return still(r, home, busy);
  if (ph < a0 + wt) return walking(r, home, dst, (ph - a0) / wt);
  if (ph < a1 - wt) return still(r, dst, busy);
  if (ph < a1) return walking(r, dst, home, (ph - (a1 - wt)) / wt);
  return still(r, home, busy);
}

/** Shoppers: stay at a rack, then stroll to another one. */
function hop(r: Room, pid: number, t: number, home: Anchor, pool: Anchor[], every = LIFE.shopHop): Pose {
  if (pool.length < 2) return still(r, home);
  const P = every * (0.7 + hash(pid * 7) * 0.6);
  const s = t + hash(pid * 3) * P;
  const k = Math.floor(s / P), ph = s - k * P;
  const pick = (n: number) => (n <= 0 ? home : pool[Math.floor(hash(pid * 17 + n) * pool.length)]);
  const from = pick(k - 1), to = pick(k);
  const wt = Math.hypot(to.x - from.x, to.z - from.z) / LIFE.walk;
  if (ph < wt) return walking(r, from, to, ph / wt);
  return still(r, to);
}

/**
 * Pose for a person inside room `r`, given the home spot the tower view assigned them.
 * Returns null when they shouldn't be drawn (asleep).
 */
export function personPose(r: Room, pid: number, home: Anchor, t: number): Pose | null {
  const l = lists(r.kind);
  if (!l) return null;
  const vl = VENUE_LIFE[r.kind];
  if (vl?.hop) return hop(r, pid, t, home, spots(l, vl.home), r.kind === 'pharmacy' ? LIFE.shopHop : LIFE.stationHop);
  // Ballroom: after 6pm guests get up from their table to dance now and then
  if (r.kind === 'skyArena' && home.tag === 'table') return visit(r, pid, t, home, spots(l, ['dance']), LIFE.danceCycle, LIFE.danceShare * 0.6, 0);
  if (r.kind === 'ballroom' && home.tag === 'table') return visit(r, pid, t, home, hourOf(t) >= 18 ? spots(l, ['dance']) : [], LIFE.danceCycle, LIFE.danceShare, LIFE.eating);
  if (r.kind === 'conferenceRoom') return still(r, home, LIFE.typing);
  switch (group(r.kind)) {
    // workers leave their desk now and then for the whiteboard, the water cooler or a meeting chair
    case 'office': return visit(r, pid, t, home, [...l.stand, ...tagged(without(l.seat, 'desk'), 'meeting', 'lounge')].filter((a) => a !== home), LIFE.officeCycle, LIFE.officeAway, LIFE.typing);
    case 'apartment': {
      const h = hourOf(t);
      if (h >= SLEEP.from || h < SLEEP.to) return null;
      const morning = h < 9;
      return visit(r, pid, t, home, morning ? tagged(adult(l.seat), 'dining') : adult(l.stand), LIFE.homeCycle, LIFE.homeAway, 0);
    }
    case 'shop': return hop(r, pid, t, home, l.browse.length ? l.browse : l.stand);
    default: return still(r, home, LIFE.eating);
  }
}

/**
 * Shop and restaurant staff, drawn while a venue is open. For a business you run, pass how many
 * employees are on duty: only that many staff spots are filled.
 */
export function staffPoses(r: Room, t: number, open: boolean, onDuty?: number, tags?: string[]): { pose: Pose; seed: number }[] {
  if ((!isVenue(r.kind) && r.kind !== 'frontDesk' && !isFunctionRoom(r.kind)) || r.status === 'vacant' || !open) return [];
  const l = lists(r.kind);
  if (!l) return [];
  const crew = tags ? l.staff.filter((a) => a.tag !== undefined && tags.includes(a.tag)) : l.staff;
  const spots = onDuty === undefined ? crew : crew.slice(0, onDuty);
  return spots.map((a, k) => {
    // staff behind a counter shuffle along it; a waiter between tables only shifts their weight
    const seed = r.id * 31 + k;
    const reach = !a.tag || a.tag === 'counter' || a.tag === 'bar' || a.tag === 'till' ? 0.5 : 0.12;
    const sway = Math.sin(t * 0.35 + hash(seed) * 6.28) * reach;
    const b: Anchor = { ...a, x: a.x + sway };
    return { pose: still(r, b), seed };
  });
}

/**
 * A cleaner at work: pushes their cart slowly along the front of the room (or a lobby span
 * x0..x1 in metres), stopping now and then to scrub a spot.
 */
export function cleanerPose(pid: number, t: number, level: number, x0: number, x1: number): { pose: Pose; facing: 1 | -1 } {
  const span = Math.max(0.5, x1 - x0 - 1.6);
  const speed = 0.45;
  const P = (span / speed) * 2 + 8; // there and back, with two 4-second stops
  const s = (t + hash(pid) * P) % P;
  const leg = span / speed;
  let f: number, facing: 1 | -1 = 1, moving = true;
  if (s < 4) { f = 0; moving = false; }
  else if (s < 4 + leg) { f = (s - 4) / leg; }
  else if (s < 8 + leg) { f = 1; moving = false; facing = -1; }
  else { f = 1 - (s - 8 - leg) / leg; facing = -1; }
  const z = -1.4 - hash(pid * 5) * 1.6;
  return { pose: { x: x0 + 0.8 + f * span, y: level * F, z, yaw: moving ? (facing > 0 ? Math.PI / 2 : -Math.PI / 2) : 0, sit: false, moving, busy: moving ? 0 : 0.5 }, facing };
}

/** A kid at the k-th kid spot of a room (drawn at KID_SCALE), fidgeting a little. */
export function kidPose(r: Room, k: number, t: number): Pose | null {
  const s = kidSpots(r.kind);
  if (!s.length || k >= s.length) return null;
  const a = s[k];
  const p = still(r, a, 0.3);
  if (a.type !== 'seat') p.x += Math.sin(t * 0.6 + hash(r.id * 7 + k) * 6.28) * 0.15;
  return p;
}

/**
 * A kid out of the house (the Tower School, the Kids' Club, a Playground): at the k-th kid spot,
 * or dashing between them on a playground. Null if the room has no kid spots (they're drawn at an adult spot, kid-sized).
 */
export function kidVenuePose(r: Room, pid: number, k: number, t: number): Pose | null {
  const s = kidSpots(r.kind);
  if (!s.length) return null;
  if (r.kind === 'playground' && s.length > 1) return hop(r, pid, t, s[k % s.length], s, LIFE.kidHop);
  if (k < s.length) return kidPose(r, k, t);
  // more kids than spots: they stand about by one of them, a step to the side
  const a = s[k % s.length];
  return still(r, { ...a, type: 'stand', x: a.x + (hash(pid * 13 + 1) - 0.5) * 1.2, z: a.z + 0.4 });
}

/** Someone resting at their base (a cleaner in the janitor's room): the k-th spot of the room's anchors. */
export function restPose(r: Room, k: number): Pose | null {
  const l = lists(r.kind);
  if (!l || !l.all.length) return null;
  return still(r, l.all[k % l.all.length]);
}

/**
 * Who works an event: a presenter in the Conference Room; in the Ballroom a speaker at the lectern
 * for daytime events, or the band for evening ones, plus bar staff and waiters.
 */
export function eventStaffTags(kind: RoomKind, t: FunctionType | undefined): string[] {
  if (kind === 'conferenceRoom') return ['presenter'];
  if (kind === 'expoHall') return ['exhibitor', 'registration'];
  if (kind === 'skyArena') return t?.dancing ? ['band', 'bar', 'usher', 'merch'] : ['speaker', 'bar', 'usher', 'merch'];
  return t?.dancing ? ['band', 'bar', 'waiter'] : ['speaker', 'bar', 'waiter'];
}
