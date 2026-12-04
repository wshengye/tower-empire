/**
 * Brands: the tenant who leases a shop, café or restaurant brings a name, a sign and a vendor level
 * (1–4); a place you run gets a house brand you can rename. Also variety: how many kinds of food and
 * shops the tower has, which tenants and visitors care about. Numbers are in data/brands.ts.
 */
import { BALANCE, RENT_TIERS } from '../data/balance';
import { BRAND, BRAND_KINDS, CHEF_FIRST, CHEF_LAST, FOUNDER_FOOD, FOUNDER_SHOP, LEVEL3_COLORS, LEVEL4_COLORS, VARIETY, VENDOR_LEVELS, type VendorLevel } from '../data/brands';
import { GUIDE } from '../data/guide';
import { ROOMS, isHome, isTenantRoom, type RoomKind } from '../data/rooms';
import type { Brand, Room } from './types';
import { levelName as floorName, type World } from './world';

export const isBrandable = (k: RoomKind) => !!BRAND_KINDS[k];
/** Food and drink (cafés, restaurants, bars): these have a food quality and can win Brass Spoons. */
export const isFood = (k: RoomKind) => isBrandable(k) && (ROOMS[k].category === 'food' || k === 'rooftopBar');
export const isShop = (k: RoomKind) => isBrandable(k) && ROOMS[k].category === 'retail';

export function levelDef(r: Room): VendorLevel | undefined {
  const l = r.brand?.level;
  return l ? VENDOR_LEVELS[l - 1] : undefined;
}

/** "Neighbourhood favourite", "Luxury flagship", "Master baker" … */
export function levelNameFor(kind: RoomKind, level: number): string {
  const d = VENDOR_LEVELS[level - 1];
  if (!d) return '';
  if (level === 4 && BRAND_KINDS[kind]?.top) return BRAND_KINDS[kind]!.top!;
  return isFood(kind) ? d.food : d.retail;
}
export const levelName = (r: Room) => (r.brand?.level ? levelNameFor(r.kind, r.brand.level) : '');

/** The name on the sign, or the kind of room if nobody's there. */
export const title = (r: Room) => r.brand?.name ?? ROOMS[r.kind].name;
/** "Bao & Co., the Dim Sum House on 3F" (or "the Dim Sum House on 3F"). */
export function placeName(r: Room): string {
  const where = `the ${ROOMS[r.kind].name} on ${floorName(r.level)}`;
  return r.brand ? `${r.brand.name}, ${where}` : where;
}

// ───────────────────────── who moves in ─────────────────────────
/** Chance of each level (index 0 = level 1) for this unit right now. */
export function levelOdds(w: World, r: Room): number[] {
  const bk = BRAND_KINDS[r.kind];
  const rows = BRAND.LEVEL_ODDS;
  const base = rows[Math.min(Math.max(1, w.stars), Math.max(...Object.keys(rows).map(Number)))];
  const rep = (w.reputation - 50) / 50; // −1 … +1
  const rent = (r.tier ?? 1) - 1; // −1 (Low) … +2 (Premium)
  const lean = bk?.lean ?? 0;
  const out = base.map((p, i) => {
    const tilt = i + 1 - 2.5; // −1.5 … +1.5
    let v = p;
    v *= Math.max(0.05, 1 + BRAND.REP_SHIFT * rep * tilt);
    v *= Math.max(0.05, 1 + BRAND.RENT_SHIFT * rent * tilt);
    v *= Math.max(0.05, 1 + BRAND.LEAN_SHIFT * lean * tilt);
    if (bk?.minLevel && i + 1 < bk.minLevel) v = 0;
    return v;
  });
  // a unit that can only be posh (fine dining) still needs somebody when the row has no posh odds
  if (bk?.minLevel && !out.some((v) => v > 0)) out[bk.minLevel - 1] = 1;
  const sum = out.reduce((a, b) => a + b, 0) || 1;
  return out.map((v) => v / sum);
}

function pickLevel(w: World, r: Room): 1 | 2 | 3 | 4 {
  const odds = levelOdds(w, r);
  let x = w.rng.next();
  for (let i = 0; i < 4; i++) { x -= odds[i]; if (x <= 0) return (i + 1) as 1 | 2 | 3 | 4; }
  return 2;
}

/** A name nobody else in the tower uses, if the list allows (otherwise a second branch of a chain). */
function freshName(w: World, pool: string[]): string {
  const used = new Set<string>();
  for (const o of w.rooms.values()) if (o.brand) used.add(o.brand.name);
  const free = pool.filter((n) => !used.has(n));
  return w.rng.pick(free.length ? free : pool);
}

/** A chef's or founder's name, with a surname no other chef in the tower has (so two signs don't share it). */
export function chefName(w: World): string {
  const taken = new Set<string>();
  for (const o of w.rooms.values()) if (o.brand?.chef) taken.add(o.brand.chef.split(' ').pop()!);
  const free = CHEF_LAST.filter((n) => !taken.has(n));
  return `${w.rng.pick(CHEF_FIRST)} ${w.rng.pick(free.length ? free : CHEF_LAST)}`;
}

/** Build a brand for this unit at this level (optionally named after a given chef). */
export function makeBrand(w: World, r: Room, level: 1 | 2 | 3 | 4, chef?: string): Brand {
  const bk = BRAND_KINDS[r.kind]!;
  const lv = VENDOR_LEVELS[level - 1];
  let name: string;
  if (level === 4 && (chef || (bk.founder && w.rng.chance(0.5)))) {
    chef ??= chefName(w);
    const [first, last] = chef.split(' ');
    const pattern = w.rng.pick(isFood(r.kind) ? FOUNDER_FOOD : FOUNDER_SHOP);
    name = pattern.replace('{first}', first).replace('{last}', last);
  } else name = freshName(w, level >= 3 ? bk.posh : bk.names);
  const palette = level === 4 ? LEVEL4_COLORS : level === 3 ? LEVEL3_COLORS : bk.colors;
  const [bg, fg] = w.rng.pick(palette);
  const flair = Math.round(w.rng.range(-BRAND.FLAIR, BRAND.FLAIR));
  return { name, level, bg, fg, style: lv.style, ...(chef ? { chef } : {}), flair };
}

/** A tenant has leased this unit: they bring their brand. `level` and `chef` force one (event cards). */
export function onLease(w: World, r: Room, level?: 1 | 2 | 3 | 4, chef?: string, quiet = false) {
  if (!isBrandable(r.kind)) return;
  r.brand = makeBrand(w, r, level ?? pickLevel(w, r), chef);
  if (quiet) return;
  const b = r.brand;
  const what = `${levelNameFor(r.kind, b.level!).toLowerCase()} ${ROOMS[r.kind].name.toLowerCase()}`;
  const focus = { roomId: r.id, focus: { level: r.level, x: r.x + r.w / 2 } };
  if (b.level === 4 && b.chef && isFood(r.kind)) w.notify('good', `${b.chef}, a celebrated chef, opened ${b.name} on ${floorName(r.level)}. Expect crowds, and very high standards.`, focus);
  else if ((b.level ?? 0) >= 3) w.notify('good', `${b.name} (${what}) opened on ${floorName(r.level)}.`, focus);
  else w.notify('info', `${b.name} (${what}) opened on ${floorName(r.level)}.`, focus);
}

/** The tenant left: their brand goes with them. */
export function onVacate(r: Room) { r.brand = undefined; }

/** You run it now: a house brand (rename it any time). */
export function onRun(w: World, r: Room) {
  const bk = BRAND_KINDS[r.kind];
  if (!bk) return;
  const [bg, fg] = w.rng.pick(bk.colors);
  r.brand = { name: freshName(w, bk.names), bg, fg, style: 'clean' };
}

export function rename(w: World, r: Room, name: string): string | null {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, BRAND.NAME_MAX);
  if (!r.brand) return 'Nothing to rename';
  if (!n) return 'Give it a name';
  r.brand.name = n;
  r.brand.custom = true;
  w.version++; // the sign is redrawn
  w.emit('changed');
  return null;
}

/** Saves from before brands: every trading shop and restaurant gets one (no announcements). */
export function migrate(w: World) {
  for (const r of w.rooms.values()) {
    if (!isBrandable(r.kind) || r.status === 'vacant' || r.brand) continue;
    if (r.mode === 'run') onRun(w, r);
    else onLease(w, r, undefined, undefined, true);
  }
}

// ───────────────────────── what the level and spoons do ─────────────────────────
const spoons = (r: Room) => r.brand?.spoons ?? 0;

/** Pull on visitors from outside (× the unit's draw). */
export function drawMul(r: Room): number {
  return (levelDef(r)?.draw ?? 1) * (1 + GUIDE.DRAW_PER_SPOON * spoons(r));
}

/** Customers it expects each day (× the unit's target). */
export function expectMul(r: Room): number {
  return (levelDef(r)?.expect ?? 1) * (1 + GUIDE.EXPECT_PER_SPOON * spoons(r));
}

/** How much dirt and fed-up customers bother it. */
export const fussy = (r: Room) => levelDef(r)?.fussy ?? 1;
/** Unhappy days in a row before it leaves. */
export const patience = (r: Room) => levelDef(r)?.patience ?? BALANCE.MOVE_OUT_DAYS;

/** Extra rent lines for a leased venue: its vendor level and its spoons, as dollars on top of `sub`. */
export function rentParts(r: Room, sub: number): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [];
  const lv = levelDef(r);
  if (lv && lv.rent !== 1) out.push({ label: `${levelName(r)} tenant`, value: sub * (lv.rent - 1) });
  const n = spoons(r);
  if (n) out.push({ label: `${n} ${GUIDE.SPOON}${n > 1 ? 's' : ''}`, value: sub * (lv?.rent ?? 1) * GUIDE.RENT_PER_SPOON * n });
  return out;
}

/** Happiness lines for a leased venue: wants a classier tower, proud of its spoons, rivals and the mix around it. */
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [];
  const lv = levelDef(r);
  if (lv && w.stars < lv.wantStar) out.push({ label: `Expected a ★${lv.wantStar} tower (this is ★${w.stars})`, value: -BRAND.STAR_SHORT_SAT * (lv.wantStar - w.stars) });
  const n = spoons(r);
  if (n) out.push({ label: `Proud of its ${n} ${GUIDE.SPOON}${n > 1 ? 's' : ''}`, value: GUIDE.PRIDE_PER_SPOON * n });
  const v = variety(w);
  const rivals = (v.counts.get(r.kind) ?? 1) - 1;
  if (rivals > 0) out.push({ label: `${rivals} other ${ROOMS[r.kind].name}${rivals > 1 ? 's' : ''} in the tower`, value: -Math.min(VARIETY.RIVAL_MAX, VARIETY.RIVAL_SAT * rivals) });
  const mix = Math.round(VARIETY.MIX_SAT * v.score(w));
  if (mix) out.push({ label: `A good mix of food and shops (${v.food.size} kinds of food, ${v.shops.size} of shops)`, value: mix });
  return out;
}

// ───────────────────────── variety ─────────────────────────
export interface Variety {
  food: Set<RoomKind>;
  shops: Set<RoomKind>;
  /** Trading units of each kind. */
  counts: Map<RoomKind, number>;
  /** 0 … 1: how close the tower is to the mix its star rank expects. */
  score: (w: World) => number;
}

/** Kinds of food and shops a tower of this star rank is expected to have. */
export const goals = (stars: number) => ({ food: VARIETY.FOOD_GOAL + VARIETY.PER_STAR * Math.max(0, stars - 1), shops: VARIETY.SHOP_GOAL + VARIETY.PER_STAR * Math.max(0, stars - 1) });

let vcache: { w: World | null; key: string; v: Variety | null } = { w: null, key: '', v: null };
export function variety(w: World): Variety {
  const key = `${w.version}:${w.stateVersion}`;
  if (vcache.w === w && vcache.key === key && vcache.v) return vcache.v;
  const food = new Set<RoomKind>(), shops = new Set<RoomKind>(), counts = new Map<RoomKind, number>();
  for (const r of w.rooms.values()) {
    if (!isBrandable(r.kind) || r.status === 'vacant' || r.noAccess) continue;
    counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
    if (isFood(r.kind)) food.add(r.kind); else shops.add(r.kind);
  }
  const v: Variety = {
    food, shops, counts,
    score: (ww) => { const g = goals(ww.stars); return (Math.min(1, food.size / g.food) + Math.min(1, shops.size / g.shops)) / 2; },
  };
  vcache = { w, key, v };
  return v;
}

/** The variety line in a home's or office's happiness. */
export function tenantSat(w: World, r: Room): { label: string; value: number } | null {
  if (!isTenantRoom(r.kind)) return null;
  const v = variety(w);
  const g = goals(w.stars);
  const value = Math.round(VARIETY.TENANT_MIN + (VARIETY.TENANT_MAX - VARIETY.TENANT_MIN) * v.score(w));
  if (!value) return null;
  const who = isHome(r.kind) ? 'Residents' : 'Workers';
  const label = v.score(w) >= 0.999
    ? `${who} love the choice: ${v.food.size} kinds of food, ${v.shops.size} of shops`
    : `Choice of food and shops: ${v.food.size} / ${g.food} kinds of food, ${v.shops.size} / ${g.shops} of shops`;
  return { label, value };
}

/** Visitors: more come to a tower with lots of different places (+VISITOR_PER_KIND each, up to VISITOR_MAX). */
export function visitorMul(w: World): number {
  const v = variety(w);
  return 1 + Math.min(VARIETY.VISITOR_MAX, VARIETY.VISITOR_PER_KIND * (v.food.size + v.shops.size));
}

/** A visitor's trip score bonus for a varied tower (0 … VISITOR_SCORE). */
export function visitorScore(w: World): number {
  return VARIETY.VISITOR_SCORE * variety(w).score(w);
}

/** The nth unit of the same kind pulls fewer extra visitors (DUPLICATE_FALLOFF^(n−1)). */
export function duplicateMul(nth: number): number { return Math.pow(VARIETY.DUPLICATE_FALLOFF, Math.max(0, nth - 1)); }

/** Rent levels as a word (Low … Premium), for the inspector. */
export const rentTierName = (r: Room) => RENT_TIERS[r.tier].name;
