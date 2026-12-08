/**
 * Kids (Milestone 10): who they are, school days and the summer holidays, and what families think
 * of the Tower School, the Kids' Club and somewhere to play. Numbers and wording live in data/kids.ts;
 * the school run itself (setting off, coming home, play trips) is in people.ts.
 */
import { KIDS } from '../data/kids';
import { isHome } from '../data/rooms';
import type { Amenity } from '../data/tenants';
import { at, dayOf, HOUR, isWeekend } from './time';
import type { Person, Room } from './types';
import type { World } from './world';
import * as seasons from './seasons';
import * as upg from './upgrades';

/** A family home with kids in it (everyone after the two parents is a kid). */
export const hasKids = (r: Room | undefined): r is Room => !!r && isHome(r.kind) && r.tenant === KIDS.TENANT && r.occupants.length > KIDS.PARENTS;
/** How many school-age kids live here. */
export const kidsIn = (r: Room | undefined) => (hasKids(r) ? r.occupants.length - KIDS.PARENTS : 0);

/** Is this person a kid: in a family home, anyone after the two parents. */
export function isKid(w: World, p: Person): boolean {
  if (p.kind !== 'resident' || p.home === undefined) return false;
  const r = w.rooms.get(p.home);
  return !!r && r.tenant === KIDS.TENANT && r.occupants.indexOf(p.id) >= KIDS.PARENTS;
}

/** Every grown-up in this home works outside the tower, so the kids need somewhere to go after school. */
export function working(w: World, r: Room): boolean {
  const ps = r.occupants.slice(0, KIDS.PARENTS);
  return ps.length > 0 && ps.every((pid) => w.persons.get(pid)?.commuter);
}

/** A school day: a weekday outside the summer holidays. */
export const schoolDay = (w: World, day = dayOf(w.t)) => !isWeekend(at(day, 12)) && !seasons.holidays(w, day);

/**
 * The parent who leaves with the kids on the school run: one who works outside the tower (the
 * second parent first, since the first one does the daycare drop). Undefined if neither commutes.
 */
export function escortOf(w: World, r: Room): number | undefined {
  if (!hasKids(r)) return undefined;
  const [a, b] = r.occupants;
  if (b !== undefined && w.persons.get(b)?.commuter) return b;
  if (a !== undefined && w.persons.get(a)?.commuter) return a;
  return undefined;
}

/** Route time from this home's floor to the nearest place of this kind (Infinity if none is open). */
function cost(w: World, r: Room, a: Amenity): number {
  return w.amenity.get(w.amenityKey(r.level, r.x))?.[a] ?? Infinity;
}
export const schoolInReach = (w: World, r: Room) => cost(w, r, 'school') <= KIDS.SCHOOL_MAX_COST;
export const clubInReach = (w: World, r: Room) => cost(w, r, 'afterSchool') <= KIDS.CLUB_MAX_COST;
export const playInReach = (w: World, r: Room) => cost(w, r, 'play') <= KIDS.PLAY_MAX_COST;

let seats = { w: null as World | null, hour: -1, share: 1, seats: 0, kids: 0 };
/** Seats at the Tower Schools against the kids who live within reach of one (cached for the hour). */
export function seatCount(w: World): { seats: number; kids: number; share: number } {
  const hour = Math.floor(w.t / HOUR);
  if (seats.w === w && seats.hour === hour) return seats;
  let n = 0, k = 0;
  for (const r of w.rooms.values()) {
    if (r.kind === 'school' && r.status !== 'vacant' && !r.noAccess) n += upg.capacity(r);
    else if (hasKids(r) && r.status === 'occupied' && schoolInReach(w, r)) k += kidsIn(r);
  }
  seats = { w, hour, seats: n, kids: k, share: k ? Math.min(1, n / k) : 1 };
  return seats;
}

/** Happiness lines for a family home with kids: a short school run, after-school care, somewhere to play. */
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  if (!hasKids(r) || r.status !== 'occupied') return [];
  const out: { label: string; value: number }[] = [];
  const summer = seasons.holidays(w);
  if (!summer && schoolInReach(w, r)) {
    const share = seatCount(w).share;
    out.push({ label: share < 1 ? 'Tower School nearby (full: some kids go to school in town)' : 'Tower School nearby: a short school run', value: Math.round(KIDS.SAT.school * share) });
  }
  if (working(w, r) && clubInReach(w, r)) out.push({ label: summer ? 'Kids\' Club holiday camp' : 'Kids\' Club after school', value: KIDS.SAT.club });
  if (playInReach(w, r)) out.push({ label: 'Somewhere for the kids to play', value: KIDS.SAT.play });
  else if (summer) out.push({ label: 'Bored kids: nowhere to play this summer', value: KIDS.SAT.bored });
  return out.filter((p) => p.value);
}

/** The inspector's note on a family home's kids: where they go on school days, after school, and in the holidays. */
export function homeNote(w: World, r: Room): string | null {
  const n = kidsIn(r);
  if (!n || r.status !== 'occupied') return null;
  const kids = n === 1 ? '1 kid' : `${n} kids`;
  const summer = seasons.holidays(w);
  const school = schoolInReach(w, r) ? 'the Tower School' : 'a school in town';
  const after = working(w, r) ? (clubInReach(w, r) ? 'the Kids\' Club until a parent is home' : 'home (both parents work, and there\'s no Kids\' Club in reach)') : 'home';
  const play = playInReach(w, r) ? 'They go out to play when they can.' : 'There\'s nowhere for them to play nearby.';
  if (summer) return `${kids}, on their summer holidays: ${working(w, r) && clubInReach(w, r) ? 'at the Kids\' Club camp on weekdays' : 'at home all day'}. ${play}`;
  return `${kids}. School days: ${school}, then ${after}. ${play}`;
}
