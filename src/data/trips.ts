/**
 * TRIPS — when people in the tower go out to its shops, cafés, gyms and bars.
 *
 * Each errand is for an amenity (see AMENITY_OF in tenants.ts): someone going for `groceries`
 * walks to the nearest open Convenience Store or Supermarket. If nothing of that kind is open
 * within `maxCost` (route time, sim seconds), they stay put.
 *
 * Chances are per person per day. They're scaled by how much the tenant cares about that
 * amenity: × (INTEREST_BASE + INTEREST_PER_WANT × want), so a family (groceries 1) shops far
 * more often than a student (groceries 0.5).
 */
import type { Amenity } from './tenants';

export interface TripDef {
  amenity: Amenity;
  /** Daily chance on a weekday / at the weekend, before the tenant's interest. */
  weekday: number;
  weekend: number;
  /** A random time in this window (24h clock). */
  window: [number, number];
  /** Residents who work outside the tower go in this window on weekdays instead (none = they don't). */
  afterWork?: [number, number];
  maxCost: number;
}

export const RESIDENT_TRIPS: TripDef[] = [
  { amenity: 'coffee', weekday: 0.25, weekend: 0.3, window: [8.5, 11], maxCost: 100 },
  { amenity: 'food', weekday: 0.28, weekend: 0.35, window: [18.8, 20.8], afterWork: [18.9, 20.8], maxCost: 120 },
  { amenity: 'shops', weekday: 0.15, weekend: 0.45, window: [10, 18], afterWork: [18.7, 20.5], maxCost: 120 },
  { amenity: 'groceries', weekday: 0.22, weekend: 0.4, window: [9, 19], afterWork: [18.6, 20.5], maxCost: 120 },
  { amenity: 'fitness', weekday: 0.14, weekend: 0.2, window: [7, 10.5], afterWork: [18.8, 21], maxCost: 120 },
  { amenity: 'health', weekday: 0.04, weekend: 0.02, window: [9, 17], maxCost: 140 },
  { amenity: 'services', weekday: 0.06, weekend: 0.12, window: [10, 18], afterWork: [18.6, 19.6], maxCost: 120 },
  { amenity: 'nightlife', weekday: 0.07, weekend: 0.25, window: [20, 22.5], afterWork: [20, 22.5], maxCost: 120 },
  // pet owners only: pet food, a check-up, a trim (dog walks are separate: see data/pets.ts)
  { amenity: 'petCare', weekday: 0.06, weekend: 0.12, window: [10, 18], afterWork: [18.6, 19.8], maxCost: 160 },
];

export const TRIPS = {
  INTEREST_BASE: 0.4,
  INTEREST_PER_WANT: 0.9,
  /** Families: one parent drops the kids at daycare on weekday mornings (around this hour), if there is one. */
  DAYCARE_DROP: 7.6,
  /** If the daycare isn't open yet, parents try again until this hour. */
  DAYCARE_LAST: 10.5,
  DAYCARE_CHANCE: 0.85,
  /** Parents will go further for daycare than for a coffee (route time, sim seconds). */
  DAYCARE_MAX_COST: 400,
  /** Office workers: chance (× their company's interest) of going for a drink or to the gym after work. */
  AFTER_WORK: { nightlife: 0.1, fitness: 0.08 } as Partial<Record<Amenity, number>>,
  /** Office workers' morning coffee on the way in. */
  MORNING_COFFEE: 0.15,
  /** Share of office workers with a small child, dropped at the tower's daycare soon after they arrive. */
  WORKER_DAYCARE: 0.06,
};
