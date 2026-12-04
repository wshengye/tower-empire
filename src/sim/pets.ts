/**
 * Pets: the Pet-Friendly Certificate, pet floors, pet owners, mess and complaints.
 * Numbers and wording live in data/pets.ts. Wired in where each thing happens: rent and happiness
 * (economy.ts), who moves in (economy.ts, units.ts), dog walks and pet-care trips (people.ts),
 * the hourly tick (world.ts) and the nightly one (economy.ts).
 */
import { DISLIKE, OWNERS, PETS, PET_TIERS, type PetKind, type PetTier } from '../data/pets';
import { ROOMS, isHome, isPetSpot, isTenantRoom, type RoomKind } from '../data/rooms';
import { inShift, shiftDef } from '../data/cleaning';
import { likelyTenant, tenantById } from '../data/tenants';
import { DAY, HOUR, hourOf } from './time';
import type { Room } from './types';
import { levelName, type World } from './world';
import * as progress from './progress';
import * as business from './business';

export interface CheckLine { label: string; ok: boolean; detail: string }
export interface PetReport { t: number; tier: number; renewal: boolean; passed: boolean; checks: CheckLine[] }
export interface Complaint { t: number; level: number; kind: 'mess' | 'bark'; why: string }

export interface PetState {
  /** 0 = no certificate, 1 Bronze, 2 Silver, 3 Gold. */
  tier: 0 | 1 | 2 | 3;
  /** Pet floors, in the order they were marked (the newest lose their status first after a downgrade). */
  floors: number[];
  /** An inspection you applied for: the tier, and when the inspector comes. */
  visit?: { tier: number; t: number };
  /** When the inspector comes back to renew the certificate (0 = not due). */
  nextCheck: number;
  /** The renewal warning has gone out. */
  warned?: boolean;
  complaints: Complaint[];
  /** Corridor mess on each pet floor, 0–100. */
  mess: Record<number, number>;
  /** The last inspection. */
  report?: PetReport;
}

export const fresh = (): PetState => ({ tier: 0, floors: [], nextCheck: 0, complaints: [], mess: {} });

export function fromSave(d: Partial<PetState> | undefined): PetState {
  const s = fresh();
  if (!d) return s;
  s.tier = ([0, 1, 2, 3] as const).find((t) => t === d.tier) ?? 0;
  s.floors = (d.floors ?? []).filter((l) => Number.isInteger(l) && l >= 1);
  if (d.visit && PET_TIERS.some((t) => t.tier === d.visit!.tier)) s.visit = { ...d.visit };
  s.nextCheck = d.nextCheck ?? 0;
  s.warned = d.warned;
  s.complaints = (d.complaints ?? []).map((c) => ({ ...c }));
  for (const [l, v] of Object.entries(d.mess ?? {})) s.mess[Number(l)] = v;
  if (d.report) s.report = { ...d.report, checks: d.report.checks.map((c) => ({ ...c })) };
  return s;
}

/** Nothing pet-related has happened yet (so the save can leave it out). */
export const isDefault = (s: PetState) => !s.tier && !s.floors.length && !s.visit && !s.complaints.length && !s.report;

export const tierDef = (tier: number): PetTier | undefined => PET_TIERS.find((t) => t.tier === tier);
export const nextTier = (w: World) => tierDef(w.pets.tier + 1);
/** How many pet floors the certificate allows. */
export const cap = (w: World) => tierDef(w.pets.tier)?.floors ?? 0;
export const isOpen = (w: World) => w.sandbox || w.stars >= PETS.OPEN_STAR;
export const isPetFloor = (w: World, level: number) => w.pets.floors.includes(level);
export const tierName = (tier: number) => tierDef(tier)?.name ?? 'None';

/** The tenant type renting this unit, or the likeliest one if it's empty. */
const tenantId = (r: Room) => r.tenant ?? likelyTenant(r.kind)?.id ?? '';
/** How much this unit's tenant dislikes pets (0 … 1). */
export const dislike = (r: Room) => DISLIKE[tenantId(r)] ?? 0;

function homesOn(w: World, level: number): Room[] {
  const out: Room[] = [];
  for (const r of w.rooms.values()) if (r.level === level && isHome(r.kind)) out.push(r);
  return out;
}

const focusOf = (w: World, level: number) => {
  const s = w.strips.get(level);
  return s ? { level, x: (s.x0 + s.x1) / 2 } : undefined;
};

// ───────────────────────── the inspector's checklist ─────────────────────────
/** Is this pet-care business open for trade? */
function trading(r: Room): boolean {
  if (r.status === 'vacant' || r.noAccess) return false;
  return !(business.isRun(r) && r.closed);
}

function cleanersOf(w: World): { inHouse: number; contract: number } {
  let inHouse = 0;
  for (const c of w.cleaners.values()) if (w.rooms.get(c.roomId)?.kind === 'janitor') inHouse++;
  return { inHouse, contract: w.contract.count };
}

/** Homes on pet floors that are lived in, and their average happiness. */
export function petFloorHomes(w: World): { n: number; avg: number; dogs: number; cats: number } {
  let n = 0, sum = 0, dogs = 0, cats = 0;
  for (const r of w.rooms.values()) {
    if (!isHome(r.kind) || r.status !== 'occupied' || !isPetFloor(w, r.level)) continue;
    n++; sum += r.sat;
    if (r.pet === 'dog') dogs++; else if (r.pet === 'cat') cats++;
  }
  return { n, avg: n ? sum / n : 0, dogs, cats };
}

/** Complaints in the last few days. */
export const recentComplaints = (w: World) => w.pets.complaints.filter((c) => c.t > w.t - PETS.COMPLAINT_DAYS * DAY);

/** How the tower does against a tier's checklist right now. */
export function evaluate(w: World, tier: PetTier): CheckLine[] {
  const c = tier.checks;
  const out: CheckLine[] = [];
  let spots = 0, runs = 0;
  for (const r of w.rooms.values()) if (isPetSpot(r.kind) && !r.noAccess) { spots++; if (r.kind === 'dogRun') runs++; }
  out.push({
    label: c.dogRun ? `${c.spots} places for dogs to go, one of them a Dog Run` : `${c.spots === 1 ? 'Somewhere' : `${c.spots} places`} for dogs to go`,
    ok: spots >= c.spots && (!c.dogRun || runs > 0),
    detail: spots ? [spots - runs ? `${spots - runs} Pet Relief Room${spots - runs === 1 ? '' : 's'}` : '', runs ? `${runs} Dog Run${runs === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') : 'None yet',
  });
  for (const any of c.care) {
    const have = [...w.rooms.values()].some((r) => any.includes(r.kind) && trading(r));
    out.push({ label: any.map((k: RoomKind) => `a ${ROOMS[k].name}`).join(' or ').replace(/^a/, 'A'), ok: have, detail: have ? 'Open for business' : 'None open' });
  }
  const cl = cleanersOf(w);
  if (c.cleaners === 'inHouse') out.push({ label: 'Your own cleaners (a Janitor\'s Room)', ok: cl.inHouse > 0, detail: cl.inHouse ? `${cl.inHouse} in-house` : 'No in-house cleaners' });
  else out.push({ label: 'Cleaners (in-house or contract)', ok: cl.inHouse + cl.contract > 0, detail: cl.inHouse + cl.contract ? `${cl.inHouse + cl.contract} cleaners` : 'No cleaners' });
  const n = recentComplaints(w).length;
  out.push({ label: c.maxComplaints ? `No more than ${c.maxComplaints} complaint${c.maxComplaints === 1 ? '' : 's'} about pets in a week` : 'No complaints about pets in a week', ok: n <= c.maxComplaints, detail: `${n} lately` });
  if (c.minPetSat !== undefined) {
    const h = petFloorHomes(w);
    out.push({ label: `Happy pet floors (homes average ${c.minPetSat}+)`, ok: h.n > 0 && h.avg >= c.minPetSat, detail: h.n ? `Average ${Math.round(h.avg)} over ${h.n} home${h.n === 1 ? '' : 's'}` : 'No one lives on a pet floor yet' });
  }
  if (c.star) out.push({ label: `A ★${c.star} tower`, ok: w.sandbox || w.stars >= c.star, detail: `★${w.stars} now` });
  return out;
}

// ───────────────────────── applying and inspections ─────────────────────────
/** Why you can't apply for the next tier right now (null = you can). */
export function applyProblem(w: World): string | null {
  const t = nextTier(w);
  if (!t) return 'Gold already: the top tier';
  if (!isOpen(w)) return `Opens at ★${PETS.OPEN_STAR}`;
  if (w.pets.visit) return 'An inspection is already booked';
  if (t.checks.star && !w.sandbox && w.stars < t.checks.star) return `${t.name} needs a ★${t.checks.star} tower`;
  if (t.fee > w.funds) return 'Not enough funds';
  return null;
}

export function apply(w: World): boolean {
  const t = nextTier(w);
  if (!t || applyProblem(w)) return false;
  w.charge(t.fee, 'Pet certificate');
  w.pets.visit = { tier: t.tier, t: w.t + PETS.INSPECT_DAYS * DAY };
  w.stateVersion++;
  w.notify('info', `🐾 You applied for a ${t.name} Pet-Friendly Certificate. The inspector visits in ${PETS.INSPECT_DAYS} days.`);
  w.emit('changed');
  return true;
}

const failText = (checks: CheckLine[]) => checks.filter((c) => !c.ok).map((c) => c.label.toLowerCase()).join('; ');

function inspect(w: World, tier: number, renewal: boolean) {
  const s = w.pets;
  const def = tierDef(tier);
  if (!def) { s.visit = undefined; return; }
  const checks = evaluate(w, def);
  const passed = checks.every((c) => c.ok);
  s.report = { t: w.t, tier, renewal, passed, checks };
  if (!renewal) {
    s.visit = undefined;
    if (passed) {
      s.tier = def.tier;
      s.nextCheck = w.t + PETS.REINSPECT_DAYS * DAY;
      s.warned = false;
      w.notify('good', `🐾 ${def.icon} ${def.name} Pet-Friendly Certificate! Up to ${def.floors} floors can now be pet floors: tap a floor with homes and choose "Pet floor".`);
      progress.gain(w, PETS.XP_PER_TIER * def.tier, `${def.name} pet certificate`);
    } else {
      w.notify('bad', `🐾 The pet inspector didn't award ${def.name}. Still missing: ${failText(checks)}. Fix those and apply again.`);
      // the visit still counts as a renewal of the tier you hold, if that one passes
      const cur = tierDef(s.tier);
      if (cur && evaluate(w, cur).every((c) => c.ok)) { s.nextCheck = w.t + PETS.REINSPECT_DAYS * DAY; s.warned = false; }
    }
  } else if (passed) {
    s.nextCheck = w.t + PETS.REINSPECT_DAYS * DAY;
    s.warned = false;
    w.notify('good', `🐾 The pet inspector renewed your ${def.name} certificate.`);
  } else {
    s.tier = (def.tier - 1) as PetState['tier'];
    let lost = 0, rehomed = 0;
    while (s.floors.length > cap(w)) { rehomed += unmarkFloor(w, s.floors[s.floors.length - 1], true); lost++; }
    s.nextCheck = s.tier ? w.t + PETS.REINSPECT_DAYS * DAY : 0;
    s.warned = false;
    const now = s.tier ? `down to ${tierName(s.tier)}` : 'taken away';
    w.notify('bad', `🐾 Your pet certificate was ${now}: ${failText(checks)}.${lost ? ` ${lost} pet floor${lost === 1 ? '' : 's'} lost ${lost === 1 ? 'its' : 'their'} status${rehomed ? `, and ${rehomed} household${rehomed === 1 ? '' : 's'} had to rehome ${rehomed === 1 ? 'its pet' : 'their pets'}` : ''}.` : ''}`);
  }
  w.stateVersion++;
  w.emit('changed');
}

function warn(w: World) {
  const s = w.pets;
  const def = tierDef(s.tier);
  if (!def) return;
  s.warned = true;
  const checks = evaluate(w, def);
  const ok = checks.filter((c) => c.ok).length;
  w.notify(ok === checks.length ? 'info' : 'warn', `🐾 The pet inspector comes back in ${PETS.WARN_DAYS} days to renew your ${def.name} certificate: ${ok} of ${checks.length} checks pass now.${ok < checks.length ? ` Failing: ${failText(checks)}.` : ''}`);
}

// ───────────────────────── pet floors ─────────────────────────
/** Why this floor can't be made a pet floor (null = it can). */
export function floorProblem(w: World, level: number): string | null {
  if (isPetFloor(w, level)) return 'Already a pet floor';
  if (!w.pets.tier) return 'Needs a Pet-Friendly Certificate first (Pets panel)';
  if (level < 1) return 'Floor 1 and above';
  if (!homesOn(w, level).length) return 'Only floors with homes';
  if (w.pets.floors.length >= cap(w)) return `${tierName(w.pets.tier)} allows ${cap(w)} pet floors: win the next certificate for more`;
  return null;
}

/** A household decides whether to get a pet (by tenant type). */
function adopt(w: World, r: Room): PetKind | undefined {
  if (!w.rng.chance(OWNERS[r.tenant ?? ''] ?? 0)) return undefined;
  r.pet = w.rng.chance(PETS.DOG_SHARE) ? 'dog' : 'cat';
  return r.pet;
}

export function markFloor(w: World, level: number): boolean {
  if (floorProblem(w, level)) return false;
  w.pets.floors.push(level);
  w.version++; // the renderer puts up the floor's "pets welcome" sign
  let n = 0;
  for (const r of homesOn(w, level)) if (r.status === 'occupied' && !r.pet && adopt(w, r)) n++;
  w.stateVersion++;
  w.notify('good', `🐾 ${levelName(level)} is now a pet floor.${n ? ` ${n} household${n === 1 ? '' : 's'} got a pet.` : ''} Pet owners pay ${Math.round(PETS.PET_RENT * 100)}% more rent; tenants who dislike pets won't be pleased.`, { focus: focusOf(w, level) });
  w.emit('changed');
  return true;
}

/** The floor stops being a pet floor: its pets have to go. Returns how many households rehomed a pet. */
export function unmarkFloor(w: World, level: number, quiet = false): number {
  const s = w.pets;
  if (!s.floors.includes(level)) return 0;
  s.floors = s.floors.filter((l) => l !== level);
  delete s.mess[level];
  w.version++;
  let n = 0;
  for (const r of homesOn(w, level)) if (r.pet) { r.pet = undefined; r.rehomedT = w.t + PETS.REHOMED_DAYS * DAY; n++; }
  w.stateVersion++;
  if (!quiet) w.notify(n ? 'warn' : 'info', `🐾 ${levelName(level)} is no longer a pet floor.${n ? ` ${n} household${n === 1 ? '' : 's'} had to rehome ${n === 1 ? 'its pet' : 'their pets'}, and ${n === 1 ? 'isn\'t' : 'aren\'t'} happy about it.` : ''}`, { focus: focusOf(w, level) });
  if (!quiet) w.emit('changed');
  return n;
}

// ───────────────────────── tenants ─────────────────────────
/** A new tenant has moved in: on a pet floor, they may bring a pet. */
export function onLease(w: World, r: Room) {
  r.pet = undefined;
  r.rehomedT = undefined;
  if (isHome(r.kind) && isPetFloor(w, r.level)) adopt(w, r);
}

/** The unit is empty now: no pet. */
export function onVacate(r: Room) {
  r.pet = undefined;
  r.rehomedT = undefined;
}

/** Empty homes on pet floors lease faster. */
export const leaseMul = (w: World, r: Room) => (isHome(r.kind) && isPetFloor(w, r.level) ? PETS.LEASE_MUL : 1);

/** On a pet floor, tenants who dislike pets are less likely to move in (× this weight). */
export const pickFactor = (w: World, r: Room, tenant: string) => (isPetFloor(w, r.level) ? Math.max(0.05, 1 - PETS.PICK_DISLIKE * (DISLIKE[tenant] ?? 0)) : 1);

/** Pet owners pay extra rent. */
export function rentPart(r: Room, base: number): { label: string; value: number } | null {
  return r.pet ? { label: `Pet rent (their ${r.pet})`, value: base * PETS.PET_RENT } : null;
}

/** Happiness lines for a home or office: owning a pet, disliking them nearby, mess, a pet they had to give up. */
export function satParts(w: World, r: Room): { label: string; value: number }[] {
  const s = w.pets;
  if (!isTenantRoom(r.kind) || (!s.floors.length && !r.rehomedT && !r.pet)) return [];
  const out: { label: string; value: number }[] = [];
  if (r.pet) out.push({ label: `Pets welcome: their ${r.pet} lives here`, value: PETS.OWNER_SAT });
  if (r.rehomedT && r.rehomedT > w.t) out.push({ label: 'Had to rehome their pet', value: -PETS.REHOMED_SAT });
  const d = r.pet ? 0 : dislike(r);
  const on = isPetFloor(w, r.level);
  if (d > 0) {
    const where = isHome(r.kind) ? 'lives' : 'works';
    if (on) out.push({ label: `Dislikes pets: ${where} on a pet floor`, value: -Math.round(PETS.DISLIKE_ON * d) });
    else if (isPetFloor(w, r.level - 1) || isPetFloor(w, r.level + 1)) out.push({ label: 'Dislikes pets: a pet floor next door', value: -Math.round(PETS.DISLIKE_NEAR * d) });
  }
  const mess = on ? s.mess[r.level] ?? 0 : 0;
  if (mess > PETS.MESS_NOTICE) out.push({ label: 'Pet mess in the corridor', value: -Math.round((mess - PETS.MESS_NOTICE) * PETS.MESS_SAT * (1 + d)) });
  return out.filter((p) => p.value);
}

// ───────────────────────── mess and complaints ─────────────────────────
/** A dog walk found nowhere to go. */
export function accident(w: World, level: number) {
  if (!isPetFloor(w, level)) return;
  w.pets.mess[level] = Math.min(100, (w.pets.mess[level] ?? 0) + PETS.ACCIDENT);
}

/** Can a dog walker on this home's floor reach somewhere for the dog to go? */
export function spotInReach(w: World, r: Room): boolean {
  const c = w.amenity.get(w.amenityKey(r.level, r.x))?.dogWalk;
  return c !== undefined && c <= PETS.WALK_MAX_COST;
}

function complain(w: World, level: number, kind: Complaint['kind'], why: string, quiet = false) {
  w.pets.complaints.push({ t: w.t, level, kind, why });
  if (!quiet) w.notify('warn', `🐾 Complaint: ${why}.`, { focus: focusOf(w, level) });
}

/** Cleaners on shift right now (in-house cleaners from a Janitor's Room, and contract cleaners). */
function cleanersOnShift(w: World): number {
  const h = hourOf(w.t);
  let n = 0;
  for (const c of w.cleaners.values()) if (w.rooms.get(c.roomId)?.kind === 'janitor' && inShift(shiftDef(c.shift), h)) n++;
  if (w.contract.count > 0 && inShift(shiftDef(w.contract.shift), h)) n += w.contract.count;
  return n;
}

/** Each hour: inspections that are due, mess building up and being cleaned, complaints. */
export function hourly(w: World) {
  const s = w.pets;
  if (s.visit && w.t >= s.visit.t) inspect(w, s.visit.tier, false);
  else if (s.tier && s.nextCheck && w.t >= s.nextCheck) inspect(w, s.tier, true);
  else if (s.tier && s.nextCheck && !s.warned && w.t >= s.nextCheck - PETS.WARN_DAYS * DAY) warn(w);
  // pets only live on pet floors, in homes that are lived in
  for (const r of w.rooms.values()) if (r.pet && (r.status === 'vacant' || !isPetFloor(w, r.level))) r.pet = undefined;
  if (!s.floors.length) return;
  for (const level of s.floors) {
    let add = 0;
    for (const r of homesOn(w, level)) {
      if (r.pet === 'dog') add += PETS.MESS_DOG_HOUR * (spotInReach(w, r) ? 1 : PETS.NO_SPOT_MUL);
      else if (r.pet === 'cat') add += PETS.MESS_CAT_HOUR;
    }
    if (add) s.mess[level] = Math.min(100, (s.mess[level] ?? 0) + add);
  }
  // cleaners on shift also do the pet floors' corridors: shared out evenly, and time left over from a
  // nearly clean floor goes to the messier ones
  const messy = s.floors.filter((l) => (s.mess[l] ?? 0) > 0).sort((a, b) => s.mess[a] - s.mess[b]);
  let clean = cleanersOnShift(w) * PETS.CLEAN_PER_CLEANER_HOUR;
  messy.forEach((l, i) => {
    const done = Math.min(s.mess[l], clean / (messy.length - i));
    s.mess[l] -= done;
    clean -= done;
  });
  for (const l of s.floors) {
    if ((s.mess[l] ?? 0) < PETS.MESS_COMPLAIN) continue;
    if (s.complaints.some((c) => c.level === l && c.kind === 'mess' && c.t > w.t - PETS.MESS_COMPLAINT_GAP * HOUR)) continue;
    complain(w, l, 'mess', `pet mess in the corridor on ${levelName(l)}`);
  }
}

/** At midnight: barking complaints from tenants who dislike pets, and old complaints forgotten. */
export function nightly(w: World) {
  const s = w.pets;
  s.floors = s.floors.filter((l) => w.strips.has(l));
  s.complaints = recentComplaints(w);
  if (!s.floors.length) return;
  const dogFloors = new Set<number>();
  for (const r of w.rooms.values()) if (r.pet === 'dog') dogFloors.add(r.level);
  const who: string[] = [];
  let first = 0;
  for (const r of w.rooms.values()) {
    if (!isTenantRoom(r.kind) || r.status !== 'occupied' || r.pet || r.sat >= PETS.BARK_SAT) continue;
    const d = dislike(r);
    if (d < PETS.BARK_DISLIKE) continue;
    const near = [r.level - 1, r.level, r.level + 1].some((l) => dogFloors.has(l) && isPetFloor(w, l));
    if (!near || !w.rng.chance(PETS.BARK_CHANCE)) continue;
    const name = `the ${(tenantById(r.tenant)?.name ?? 'tenant').toLowerCase()} on ${levelName(r.level)}`;
    complain(w, r.level, 'bark', `${name} can't stand the barking`, true);
    if (!who.length) first = r.level;
    who.push(name);
  }
  // one notice for the night's barking complaints
  if (who.length) w.notify('warn', `🐾 ${who.length === 1 ? 'A complaint' : `${who.length} complaints`} about barking: ${who.join(', ')}. Tenants who dislike pets are unhappy near pet floors.`, { focus: focusOf(w, first) });
}

/** Back from time away: an inspection that fell due happened (judged on the tower as it is now). */
export function afterAway(w: World) {
  const s = w.pets;
  s.complaints = recentComplaints(w);
  if (s.visit && w.t >= s.visit.t) inspect(w, s.visit.tier, false);
  else if (s.tier && s.nextCheck && w.t >= s.nextCheck) inspect(w, s.tier, true);
}

/** The panel's summary of a floor. */
export function floorInfo(w: World, level: number): { homes: number; dogs: number; cats: number; mess: number } {
  let homes = 0, dogs = 0, cats = 0;
  for (const r of homesOn(w, level)) {
    if (r.status === 'occupied') homes++;
    if (r.pet === 'dog') dogs++; else if (r.pet === 'cat') cats++;
  }
  return { homes, dogs, cats, mess: w.pets.mess[level] ?? 0 };
}
