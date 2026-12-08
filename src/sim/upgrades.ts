/**
 * What a room's installed upgrades add up to (data/upgrades.ts). Kept apart from units.ts, with no
 * imports from other sim modules, so any system (hotel, cleaning, utilities …) can read it.
 */
import { ROOMS } from '../data/rooms';
import { upgradeById, type BonusKey, type UpgradeDef } from '../data/upgrades';
import type { Room } from './types';

export function installed(r: Room): UpgradeDef[] {
  if (!r.upgrades?.length) return [];
  return r.upgrades.map(upgradeById).filter((u): u is UpgradeDef => !!u);
}

/** Sum of one effect over the room's installed upgrades (0 with none). */
export function bonus(r: Room, key: BonusKey): number {
  if (!r.upgrades?.length) return 0;
  let v = 0;
  for (const u of installed(r)) v += u[key] ?? 0;
  return v;
}

/** Combined noise multiplier from upgrades (soundproofing). */
export function noiseFactor(r: Room): number {
  let m = 1;
  for (const u of installed(r)) if (u.noise !== undefined) m *= u.noise;
  return m;
}

/** How many the room holds at once (customers, seats, places, bays, guests), with any `cap` upgrades. */
export function capacity(r: Room): number {
  const c = ROOMS[r.kind].capacity;
  const up = bonus(r, 'cap');
  return up ? Math.round(c * (1 + up)) : c;
}

/** Multiply by this for a share effect: 1 + the summed bonus. */
export const mul = (r: Room, key: BonusKey) => 1 + bonus(r, key);
