/**
 * Security HQ: guards out on patrol, and what having an HQ does to crime (numbers in data/security.ts).
 *
 * Patrols are people from the HQ walking between the tower's public places (lobbies, sky lobbies,
 * shops and venues, the car park, the metro), a different floor each time, stopping a few minutes
 * at each. They ride the lifts like everyone else. They aren't saved: they set out again on load.
 */
import { SECURITY } from '../data/security';
import { ROOMS, isHall, isVenue } from '../data/rooms';
import { MIN } from './time';
import type { Person, Room } from './types';
import { levelName, type World } from './world';
import * as people from './people';
import * as progress from './progress';
import * as upg from './upgrades';

/** Security HQs that people can get to. */
export const hqs = (w: World) => [...w.rooms.values()].filter((r) => r.kind === 'securityHq' && !r.noAccess);
export const hasHq = (w: World) => hqs(w).length > 0;
/** Bar trouble and thefts come this much as often: an HQ cuts them (its `safety` upgrades cut them more, at most 60% more), and from ★4 there's more crime about. */
export const crimeMul = (w: World) => {
  const list = hqs(w);
  const safety = Math.min(0.6, Math.max(0, ...list.map((r) => upg.bonus(r, 'safety'))));
  return (list.length ? SECURITY.CRIME_MUL * (1 - safety) : 1) * progress.crimeWave(w);
};

const isPublic = (r: Room) => !r.noAccess && (isHall(r.kind) || isVenue(r.kind) || r.kind === 'carPark' || r.kind === 'metro' || r.kind === 'frontDesk');

/** Where to patrol next: a public place, on another floor when there is one. */
function nextStop(w: World, p: Person): Room | undefined {
  const here = p.roomId !== undefined ? w.rooms.get(p.roomId)?.level : undefined;
  const byLevel = new Map<number, Room[]>();
  for (const r of w.rooms.values()) {
    if (!isPublic(r)) continue;
    const a = byLevel.get(r.level);
    if (a) a.push(r); else byLevel.set(r.level, [r]);
  }
  let levels = [...byLevel.keys()];
  if (levels.length > 1 && here !== undefined) levels = levels.filter((l) => l !== here);
  if (!levels.length) return undefined;
  const rooms = byLevel.get(levels[Math.floor(w.rng.next() * levels.length)])!;
  return rooms[Math.floor(w.rng.next() * rooms.length)];
}

function sendOut(w: World, hq: Room, k: number) {
  const p = people.newPerson(w, 'responder', { mode: 'walk', crew: 'security', work: hq.id, patrol: true });
  w.patrolPids.add(p.id);
  people.enterRoom(w, p, hq);
  p.task = hq.id;
  p.stayUntil = w.t + (2 + k * 6) * MIN; // they set off one after the other
}

/** Once a game second or so: keep each HQ's patrols going. */
export function update(w: World) {
  if (w.t < w.patrolT) return;
  w.patrolT = w.t + 1;
  const bases = hqs(w);
  // guards whose HQ is gone (or who got stuck outside) leave; the HQ sends someone else
  for (const pid of [...w.patrolPids]) {
    const p = w.persons.get(pid);
    if (!p) { w.patrolPids.delete(pid); continue; }
    if (!bases.some((b) => b.id === p.work) || p.where === 'outside') { people.removePerson(w, pid); w.patrolPids.delete(pid); }
  }
  for (const hq of bases) {
    let n = 0;
    for (const pid of w.patrolPids) if (w.persons.get(pid)?.work === hq.id) n++;
    for (let k = 0; n < SECURITY.PATROLLERS; n++, k++) sendOut(w, hq, k);
  }
  for (const pid of w.patrolPids) {
    const p = w.persons.get(pid)!;
    if (p.where !== 'room') continue; // on the move
    if (p.task !== p.roomId) { p.task = p.roomId; p.stayUntil = w.t + w.rng.range(SECURITY.STOP_MIN[0], SECURITY.STOP_MIN[1]) * MIN; continue; }
    if ((p.stayUntil ?? 0) > w.t) continue;
    const to = nextStop(w, p);
    if (to && to.id !== p.roomId && people.goTo(w, p, to, 'arrive')) continue;
    p.stayUntil = w.t + 10 * MIN; // nowhere to go right now: look again later
  }
}

/** After loading: the patrols set out again. */
export function resync(w: World) {
  for (const pid of w.patrolPids) if (w.persons.has(pid)) people.removePerson(w, pid);
  w.patrolPids.clear();
  w.patrolT = 0;
}

/** Where an HQ's patrols are, for its panel ("Lobby · Ground"). */
export function patrolSpots(w: World, hq: Room): string[] {
  const out: string[] = [];
  for (const pid of w.patrolPids) {
    const p = w.persons.get(pid);
    if (!p || p.work !== hq.id) continue;
    const r = p.roomId !== undefined ? w.rooms.get(p.roomId) : undefined;
    out.push(p.where === 'moving' || !r ? 'between floors' : r.id === hq.id ? 'here, about to set off' : `${ROOMS[r.kind].name} · ${levelName(r.level)}`);
  }
  return out;
}
