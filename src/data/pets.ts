/**
 * PETS — the Pet-Friendly Certificate, pet floors, and the trouble pets bring.
 *
 * HOW IT WORKS
 *   1. Build somewhere for dogs to go (a Pet Relief Room or a Dog Run) and a Pet Shop or Vet.
 *   2. Apply for a certificate in the Pets panel (it costs the tier's `fee`). An inspector visits
 *      PETS.INSPECT_DAYS later and checks that tier's list (`checks` below). Pass: you get the tier.
 *      Fail: the report says what was missing, and you can apply again.
 *   3. Each tier lets you mark more floors as PET FLOORS (tap a floor → "Pet floor"). Some households
 *      on pet floors keep a dog or a cat (OWNERS, by tenant type). Pet owners pay PETS.PET_RENT more
 *      and are happier (PETS.OWNER_SAT); empty homes on pet floors lease faster (PETS.LEASE_MUL).
 *   4. Not everyone likes pets (DISLIKE, by tenant type): those tenants lose happiness on a pet floor,
 *      and a little on the floors either side. They're also less likely to move onto one.
 *   5. Pets make a mess in the corridors (MESS). Dogs are walked to a relief spot morning and
 *      evening; with none in reach there are accidents. Your cleaners (in-house or contract) also
 *      clean the pet floors. A messy corridor, or barking, brings complaints.
 *   6. The inspector comes back every PETS.REINSPECT_DAYS. Fail and you drop a tier: pet floors over
 *      the new limit lose their status, and those households have to rehome their pets.
 *
 * Times are in game days and hours (24h clock). Mess runs from 0 (clean) to 100 (awful).
 */
import type { RoomKind } from './rooms';
import type { Amenity } from './tenants';

export type PetKind = 'dog' | 'cat';

export interface PetChecks {
  /** Places for dogs to go: Pet Relief Rooms and Dog Runs, reachable from the street. */
  spots: number;
  /** One of them must be a Dog Run. */
  dogRun?: boolean;
  /** Pet care: each inner list needs at least one of these, open for trade ([['petShop', 'vet']] = either one). */
  care: RoomKind[][];
  /** Cleaners: 'any' = in-house or contract; 'inHouse' = a Janitor's Room with its own cleaners. */
  cleaners: 'any' | 'inHouse';
  /** Most complaints allowed in the last PETS.COMPLAINT_DAYS days. */
  maxComplaints: number;
  /** Average happiness of the homes on your pet floors (needs at least one occupied home there). */
  minPetSat?: number;
  /** Tower star rank needed. */
  star?: number;
}

export interface PetTier {
  tier: 1 | 2 | 3;
  name: string;
  icon: string;
  /** How many floors can be pet floors at this tier. */
  floors: number;
  /** What applying costs (the inspector's fee). */
  fee: number;
  checks: PetChecks;
}

export const PET_TIERS: PetTier[] = [
  {
    tier: 1, name: 'Bronze', icon: '🥉', floors: 2, fee: 2_000,
    checks: { spots: 1, care: [['petShop', 'vet']], cleaners: 'any', maxComplaints: 3 },
  },
  {
    tier: 2, name: 'Silver', icon: '🥈', floors: 5, fee: 6_000,
    checks: { spots: 2, care: [['petShop'], ['vet']], cleaners: 'any', maxComplaints: 2, minPetSat: 55 },
  },
  {
    tier: 3, name: 'Gold', icon: '🥇', floors: 12, fee: 15_000,
    checks: { spots: 3, dogRun: true, care: [['petShop'], ['vet'], ['groomer']], cleaners: 'inHouse', maxComplaints: 1, minPetSat: 65, star: 3 },
  },
];

/** Share of households on a pet floor that keep a pet, by tenant type (ids from tenants.ts). */
export const OWNERS: Record<string, number> = {
  student: 0.25, professional: 0.35, couple: 0.45, family: 0.55, retirees: 0.35, wealthy: 0.45,
};

/** How much each tenant type dislikes living or working near pets (0 = doesn't mind, 1 = can't stand them). */
export const DISLIKE: Record<string, number> = {
  // homes
  student: 0.2, professional: 0.3, couple: 0.2, family: 0, retirees: 0.8, wealthy: 0.5,
  // offices
  startup: 0, agency: 0.1, law: 0.6, tech: 0, corporate: 0.4,
};

/** What a pet owner wants nearby, on top of their usual wants (0–1, like `wants` in tenants.ts). */
export const PET_WANTS: Record<PetKind, Partial<Record<Amenity, number>>> = {
  dog: { dogWalk: 1, petCare: 0.6 },
  cat: { petCare: 0.6 },
};

export const PETS = {
  /** The Pets panel opens at this star. */
  OPEN_STAR: 2,
  /** Days from applying to the inspector's visit; days between routine re-inspections; warning this many days before. */
  INSPECT_DAYS: 2,
  REINSPECT_DAYS: 14,
  WARN_DAYS: 2,
  /** Complaints count for this many days. */
  COMPLAINT_DAYS: 7,

  /** Share of new pets that are dogs (the rest are cats). */
  DOG_SHARE: 0.6,
  /** Pet owners: extra rent (0.15 = +15%) and happiness. */
  PET_RENT: 0.15,
  OWNER_SAT: 6,
  /** Empty homes on a pet floor lease this much faster. */
  LEASE_MUL: 1.3,
  /** On a pet floor, a tenant type is this much less likely to move in for each point of dislike (0.6 × 0.8 = 48% less for retirees). */
  PICK_DISLIKE: 0.6,
  /** Happiness lost by tenants who dislike pets, × their dislike: on a pet floor, and on a floor next to one. */
  DISLIKE_ON: 10,
  DISLIKE_NEAR: 4,
  /** A household that had to give up its pet (the floor lost its status): unhappy for a while. */
  REHOMED_SAT: 15,
  REHOMED_DAYS: 7,

  /** Mess added to a pet floor's corridor each hour, per dog and per cat. */
  MESS_DOG_HOUR: 0.7,
  MESS_CAT_HOUR: 0.25,
  /** Dogs with no relief spot in reach (route time over WALK_MAX_COST) make this many times the mess. */
  NO_SPOT_MUL: 3,
  /** A dog walk that found nowhere to go: an accident in the corridor. */
  ACCIDENT: 6,
  /** Each cleaner on shift clears this much mess an hour, shared between the pet floors that need it. */
  CLEAN_PER_CLEANER_HOUR: 8,
  /** People notice mess above this; each point above costs this much happiness on that floor (× 1 + dislike). */
  MESS_NOTICE: 25,
  MESS_SAT: 0.25,
  /** Mess this bad brings a complaint (at most one per floor every MESS_COMPLAINT_GAP hours). */
  MESS_COMPLAIN: 50,
  MESS_COMPLAINT_GAP: 12,
  /** Each night, a tenant who dislikes pets this much (or more), on or next to a pet floor and unhappy (below BARK_SAT), complains with this chance. */
  BARK_DISLIKE: 0.5,
  BARK_SAT: 55,
  BARK_CHANCE: 0.15,

  /** Dog walks: route time (sim seconds) a dog walker will go to a relief spot, and when (24h clock). */
  WALK_MAX_COST: 160,
  WALK_MORNING: [6.6, 7.4] as [number, number],
  WALK_WEEKEND_MORNING: [8, 9.5] as [number, number],
  WALK_EVENING: [19, 21] as [number, number],

  /** What the mystery shopper writes: about the certificate ({tier} is filled in), and about a week with several complaints. */
  CRITIC_TIER: 'A {tier} Pet-Friendly Certificate hangs by the door, and a very happy dog trotted past me in the lobby.',
  CRITIC_MESS: 'Not every dog owner here cleans up: I had to step around a mess in one corridor.',
  CRITIC_MESS_AT: 3,
  /** XP for winning each tier (× the tier number). */
  XP_PER_TIER: 60,
};
