/**
 * TENANTS — who rents homes and offices, and what they want nearby.
 *
 * When a unit is leased, a tenant type is picked from `units` (weights per unit kind).
 * `wants` says how much each kind of amenity matters to them (0–1). Amenities count fully when
 * they're a short trip away (AMENITY.FULL_S) and fade out by AMENITY.NONE_S.
 * Rent levels hurt rent-sensitive tenants more (`rentSensitivity`).
 */
import type { RoomKind } from './rooms';

/** What a tower can offer its tenants. Each shop, café or restaurant counts toward one or more (see AMENITY_OF). */
export type Amenity = 'coffee' | 'food' | 'shops' | 'groceries' | 'fitness' | 'health' | 'childcare' | 'nightlife' | 'services' | 'green'
  // pet owners only (see data/pets.ts)
  | 'petCare' | 'dogWalk'
  // families' kids (bonus lines, not wants: see data/kids.ts)
  | 'school' | 'afterSchool' | 'play';

export const AMENITY_NAMES: Record<Amenity, string> = {
  coffee: 'Coffee', food: 'Places to eat', shops: 'Shops', groceries: 'Groceries', fitness: 'Gym',
  health: 'Clinic or pharmacy', childcare: 'Childcare', nightlife: 'Nightlife', services: 'Salon, spa or laundry', green: 'Green space',
  petCare: 'Pet shop or vet', dogWalk: 'Somewhere to walk the dog',
  school: 'Tower School', afterSchool: 'Kids\' Club', play: 'Somewhere for kids to play',
};

/**
 * Which amenities each business counts as. People also use this to decide where to go: someone
 * heading out for groceries picks an open Convenience Store or Supermarket.
 */
export const AMENITY_OF: Partial<Record<RoomKind, Amenity[]>> = {
  cafe: ['coffee', 'food'],
  bakery: ['coffee', 'food'],
  bubbleTea: ['coffee'],
  restaurant: ['food', 'nightlife'],
  noodleBar: ['food'],
  fastFood: ['food'],
  foodCourt: ['food'],
  fineDining: ['food', 'nightlife'],
  curryHouse: ['food'],
  trattoria: ['food', 'nightlife'],
  sushiBar: ['food'],
  steakhouse: ['food', 'nightlife'],
  koreanBbq: ['food', 'nightlife'],
  bar: ['nightlife'],
  shop: ['shops'],
  bookshop: ['shops'],
  florist: ['shops'],
  electronics: ['shops'],
  convenience: ['groceries'],
  supermarket: ['groceries', 'shops'],
  pharmacy: ['health', 'shops'],
  clinic: ['health'],
  gym: ['fitness'],
  salon: ['services'],
  spa: ['services', 'fitness'],
  laundromat: ['services'],
  daycare: ['childcare'],
  cinema: ['nightlife'],
  arcade: ['nightlife', 'play'],
  karaoke: ['nightlife'],
  rooftopBar: ['nightlife'],
  skyGarden: ['green'],
  observationDeck: ['nightlife'],
  skyPavilion: ['nightlife'],
  // Milestone 8: outdoors
  pocketPark: ['green'],
  terraceGarden: ['green'],
  marketStalls: ['groceries', 'shops'],
  terraceCafe: ['coffee', 'food'],
  rooftopPool: ['fitness'],
  openAirCinema: ['nightlife'],
  // the venue round
  dimSum: ['food'],
  thaiKitchen: ['food'],
  taqueria: ['food'],
  dessertParlour: ['coffee'],
  sportsStore: ['shops'],
  toyStore: ['shops'],
  jewellery: ['shops'],
  beautyStore: ['shops'],
  departmentStore: ['shops'],
  // Milestone 9: pets (only pet owners want these)
  petShop: ['petCare'],
  vet: ['petCare'],
  groomer: ['petCare'],
  petRelief: ['dogWalk'],
  dogRun: ['dogWalk'],
  // Milestone 10: kids (only families' kids use these)
  school: ['school'],
  kidsClub: ['afterSchool'],
  playground: ['play'],
};

/** Business kinds that count as this amenity. */
export function venuesFor(a: Amenity): RoomKind[] {
  return (Object.keys(AMENITY_OF) as RoomKind[]).filter((k) => AMENITY_OF[k]!.includes(a));
}

export const AMENITY = {
  /** Route time (sim seconds) within which an amenity counts fully, and beyond which it doesn't count. */
  FULL_S: 60,
  NONE_S: 180,
  /** Satisfaction for each amenity, × how much the tenant wants it: present (up to) and missing. */
  SAT_HAVE: 8,
  SAT_MISSING: 3,
  /** Limits on the total amenity effect on satisfaction. */
  SAT_MIN: -15,
  SAT_MAX: 20,
  /** Rent: an amenity score of 0 … 1 moves rent from −RENT_SPREAD × 0.4 to +RENT_SPREAD × 0.6. */
  RENT_SPREAD: 0.15,
};

export interface TenantType {
  id: string;
  name: string;
  group: 'home' | 'office';
  /** Which units they take, with relative weights. */
  units: Partial<Record<RoomKind, number>>;
  /** Homes: how many live there. Offices use the unit's capacity. */
  people?: [number, number];
  /** Homes: share of residents who commute out on weekdays. */
  commuters?: number;
  /** Offices: usual arrival and leaving hours. */
  hours?: [number, number];
  wants: Partial<Record<Amenity, number>>;
  /** How much noise bothers them (× the unit's own sensitivity). */
  noise: number;
  /** How strongly High and Premium rent levels upset them (× the level's satisfaction effect). */
  rentSensitivity: number;
}

export const TENANTS: TenantType[] = [
  // ── homes ──
  { id: 'student', name: 'Student', group: 'home', units: { aptStudio: 3, apt1Bed: 1 }, people: [1, 1], commuters: 0.8,
    wants: { coffee: 1, food: 0.8, nightlife: 0.6, groceries: 0.5 }, noise: 0.5, rentSensitivity: 1.5 },
  { id: 'professional', name: 'Young professional', group: 'home', units: { aptStudio: 2, apt1Bed: 3, apartment: 1 }, people: [1, 1], commuters: 0.9,
    wants: { food: 0.8, fitness: 0.8, coffee: 0.6, nightlife: 0.4 }, noise: 1, rentSensitivity: 1 },
  { id: 'couple', name: 'Couple', group: 'home', units: { apt1Bed: 2, apartment: 3, apt3Bed: 0.5 }, people: [2, 2], commuters: 0.8,
    wants: { food: 0.8, shops: 0.6, groceries: 0.6, fitness: 0.4, nightlife: 0.3, green: 0.3 }, noise: 1, rentSensitivity: 1 },
  { id: 'family', name: 'Family', group: 'home', units: { apartment: 2, apt3Bed: 4 }, people: [3, 5], commuters: 0.45,
    wants: { groceries: 1, childcare: 1, health: 0.6, shops: 0.5, food: 0.4, green: 0.6 }, noise: 1.3, rentSensitivity: 1.2 },
  { id: 'retirees', name: 'Retirees', group: 'home', units: { apt1Bed: 1, apartment: 2 }, people: [1, 2], commuters: 0,
    wants: { health: 1, groceries: 0.8, coffee: 0.6, food: 0.4, green: 0.7 }, noise: 1.4, rentSensitivity: 1.1 },
  { id: 'wealthy', name: 'Wealthy household', group: 'home', units: { penthouse: 4, apt3Bed: 0.3 }, people: [2, 4], commuters: 0.6,
    wants: { food: 1, services: 0.8, fitness: 0.6, nightlife: 0.4, green: 0.5 }, noise: 1.2, rentSensitivity: 0.5 },
  // ── offices ──
  { id: 'startup', name: 'Startup', group: 'office', units: { officeSmall: 3, coworking: 3, office: 1 }, hours: [9.5, 19],
    wants: { coffee: 1, food: 0.6, fitness: 0.5, nightlife: 0.4 }, noise: 0.6, rentSensitivity: 1.4 },
  { id: 'agency', name: 'Creative agency', group: 'office', units: { officeSmall: 1, office: 3, officeExec: 1, coworking: 1 }, hours: [9, 18],
    wants: { coffee: 0.8, food: 0.8, shops: 0.3 }, noise: 1, rentSensitivity: 1 },
  { id: 'law', name: 'Law firm', group: 'office', units: { office: 1, officeExec: 3, officeHq: 1 }, hours: [8.5, 18.5],
    wants: { food: 1, coffee: 0.5, services: 0.3 }, noise: 1.4, rentSensitivity: 0.7 },
  { id: 'tech', name: 'Tech company', group: 'office', units: { office: 2, coworking: 1, officeHq: 2 }, hours: [9.5, 18.5],
    wants: { coffee: 0.8, food: 0.8, fitness: 0.8, green: 0.3 }, noise: 1, rentSensitivity: 0.9 },
  { id: 'corporate', name: 'Corporation', group: 'office', units: { officeHq: 4, officeExec: 1 }, hours: [8.5, 17.5],
    wants: { food: 1, coffee: 0.6, fitness: 0.5, health: 0.3, green: 0.4 }, noise: 1.2, rentSensitivity: 0.6 },
];

export const tenantById = (id: string | undefined) => TENANTS.find((t) => t.id === id);

/** Tenant types that might take this unit, with weights. */
export function tenantsFor(kind: RoomKind): { t: TenantType; w: number }[] {
  return TENANTS.filter((t) => (t.units[kind] ?? 0) > 0).map((t) => ({ t, w: t.units[kind]! }));
}

/** The most likely tenant for a unit (used to judge an empty one). */
export function likelyTenant(kind: RoomKind): TenantType | undefined {
  return tenantsFor(kind).sort((a, b) => b.w - a.w)[0]?.t;
}
