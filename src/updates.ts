/**
 * Update notices. Each build publishes its notes as version.json next to the game (see vite.config.ts).
 * A game left open checks that file now and then; if it lists newer notes than the ones this copy of
 * the game was built with, the player gets a pop-up offering to update. On load, notes the player
 * hasn't seen yet are shown once.
 */
import { UPDATES, type Update } from './data/updates';

const SEEN_KEY = 'tower-empire:seenUpdate';
/** The newest notes this copy of the game knows about. */
export const LATEST = UPDATES[0]?.id ?? 0;
/** How often a game left open looks for an update (ms). */
export const CHECK_EVERY_MS = 5 * 60 * 1000;

function seen(): number { return Number(localStorage.getItem(SEEN_KEY) ?? 0) || 0; }
export function markSeen(id: number) { localStorage.setItem(SEEN_KEY, String(Math.max(id, seen()))); }

/** Notes to show when the game opens: the ones not seen yet (newest 3). Brand-new players start caught up. */
export function unseenOnLoad(newPlayer: boolean): Update[] {
  if (newPlayer) { markSeen(LATEST); return []; }
  return UPDATES.filter((u) => u.id > seen()).slice(0, 3);
}

/** Notes newer than this copy of the game, from the live site ([] if none, offline, or on error). */
export async function fetchNewer(): Promise<Update[]> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return [];
    const d = (await r.json()) as { updates?: Update[] };
    return (d.updates ?? []).filter((u) => typeof u.id === 'number' && u.id > LATEST && Array.isArray(u.items)).slice(0, 3);
  } catch {
    return [];
  }
}
