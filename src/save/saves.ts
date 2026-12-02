/**
 * Save slots. Every slot lives in the browser (IndexedDB). When signed in to Supabase,
 * slots also sync to the cloud: the newer revision wins, and the player is asked if both changed.
 */
import { ROOMS, isTenantRoom } from '../data/rooms';
import { get, set, del } from 'idb-keyval';
import type { SaveData } from '../sim/world';
import { compress, decompress } from './codec';
import { cloud, type CloudSlot } from './cloud';

export interface SlotMeta {
  slot: number;
  name: string;
  stars: number;
  population: number;
  funds: number;
  day: number;
  savedAt: number;
  revision: number;
  /** Revision last known to match the cloud copy. */
  syncedRevision: number;
}

interface LocalRecord { meta: SlotMeta; data: SaveData }

const key = (slot: number) => `tower-empire:slot:${slot}`;
const LAST = 'tower-empire:last-slot';

export function metaFrom(slot: number, d: SaveData, revision: number, syncedRevision: number): SlotMeta {
  let pop = 0;
  for (const r of d.rooms) if (ROOMS[r.kind] && isTenantRoom(r.kind)) pop += r.occupants.length;
  return { slot, name: d.name, stars: d.stars, population: pop, funds: Math.round(d.funds), day: Math.floor(d.t / 720) + 1, savedAt: d.savedAt, revision, syncedRevision };
}

export async function listLocal(slots: number): Promise<(SlotMeta | null)[]> {
  const out: (SlotMeta | null)[] = [];
  for (let s = 1; s <= slots; s++) {
    const rec = (await get(key(s))) as LocalRecord | undefined;
    out.push(rec?.meta ?? null);
  }
  return out;
}

export async function saveLocal(slot: number, data: SaveData): Promise<SlotMeta> {
  const prev = (await get(key(slot))) as LocalRecord | undefined;
  const revision = (prev?.meta.revision ?? 0) + 1;
  const meta = metaFrom(slot, data, revision, prev?.meta.syncedRevision ?? 0);
  await set(key(slot), { meta, data } satisfies LocalRecord);
  localStorage.setItem(LAST, String(slot));
  return meta;
}

export async function loadLocal(slot: number): Promise<LocalRecord | null> {
  return ((await get(key(slot))) as LocalRecord | undefined) ?? null;
}

export async function deleteLocal(slot: number) { await del(key(slot)); }

export function lastSlot(): number | null {
  const v = localStorage.getItem(LAST);
  return v ? Number(v) : null;
}

// ───────────────────────── cloud sync ─────────────────────────
export type SyncResult =
  | { kind: 'uploaded' }
  | { kind: 'downloaded'; data: SaveData }
  | { kind: 'same' }
  | { kind: 'conflict'; local: SlotMeta; remote: CloudSlot }
  | { kind: 'offline'; reason: string };

/** Push the local slot up, or pull a newer cloud copy down. */
export async function syncSlot(slot: number, force?: 'local' | 'cloud'): Promise<SyncResult> {
  if (!cloud.enabled || !cloud.user) return { kind: 'offline', reason: 'Not signed in' };
  try {
    const local = await loadLocal(slot);
    const remote = await cloud.getSlot(slot);
    const localChanged = local && local.meta.revision !== local.meta.syncedRevision;
    const remoteNewer = remote && (!local || remote.revision > local.meta.syncedRevision);
    if (force === 'cloud' || (remoteNewer && !localChanged)) {
      if (!remote) return { kind: 'same' };
      const data = JSON.parse(await decompress(remote.payload)) as SaveData;
      const meta = metaFrom(slot, data, remote.revision, remote.revision);
      await set(key(slot), { meta, data } satisfies LocalRecord);
      return { kind: 'downloaded', data };
    }
    if (remoteNewer && localChanged && force !== 'local') return { kind: 'conflict', local: local!.meta, remote: remote! };
    if (local && (localChanged || !remote || force === 'local')) {
      const rev = Math.max(local.meta.revision, (remote?.revision ?? 0) + 1);
      await cloud.putSlot(slot, local.meta, rev, await compress(JSON.stringify(local.data)));
      local.meta.revision = rev;
      local.meta.syncedRevision = rev;
      await set(key(slot), local);
      return { kind: 'uploaded' };
    }
    return { kind: 'same' };
  } catch (e) {
    return { kind: 'offline', reason: e instanceof Error ? e.message : String(e) };
  }
}

/** Export a slot as a downloadable file. */
export async function exportFile(data: SaveData) {
  const payload = await compress(JSON.stringify(data));
  const blob = new Blob([JSON.stringify({ game: 'tower-empire', v: data.v, payload })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${data.name.replace(/[^\w-]+/g, '_') || 'tower'}.tower.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function importFile(file: File): Promise<SaveData> {
  const txt = await file.text();
  const obj = JSON.parse(txt);
  if (obj.game !== 'tower-empire' || typeof obj.payload !== 'string') throw new Error('Not a Tower Empire save file');
  const data = JSON.parse(await decompress(obj.payload)) as SaveData;
  if (!data.rooms || !data.strips) throw new Error('Save file is damaged');
  return data;
}
