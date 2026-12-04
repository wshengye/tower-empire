/**
 * STAR RANKS — what you need to reach each rank. Index 0 is unused; rank 6 is "Icon".
 * A requirement with `future: true` belongs to a later milestone and blocks that rank for now.
 *
 * `visitorsPerDay` is the average over the last 3 days (weekends, weather and busy or quiet days
 * make it swing; see VISITOR_DAYS in data/balance.ts).
 *
 * BALANCE (4 Dec 2026, from play-testing): population targets were halved (a ★2 tower tops out
 * around 500–700 people before its 40-floor limit gets in the way) and the visitor targets raised
 * instead, so drawing a crowd is the stretch goal. The pace bot reaches level 10 at about 500
 * people with ~450 visitors a day, and 600 a few days later. ★4 and up are estimates.
 * `review` is the score a mystery shopper must give. Their visit is arranged once every other item
 * on the list is met; see data/reviews.ts for timings.
 */
import type { RoomKind } from './rooms';
import { TWIN } from './twin';

export interface StarRequirement {
  label: string;
  population?: number;
  avgSatisfaction?: number;
  hasRoom?: RoomKind;
  /** Any one of these rooms. */
  anyRoom?: RoomKind[];
  foodTypes?: number;
  minFloors?: number;
  visitorsPerDay?: number;
  /** Mystery shopper score needed (1–5★). */
  review?: number;
  /** A hotel: a Front Desk and at least this many hotel rooms. */
  hotelRooms?: number;
  /** Every floor's power, water and data from your own plant rooms (no city top-up, no shortages). */
  utilities?: boolean;
  /** The tower's level (data/levels.ts): the last level of the tier below. */
  level?: number;
  /** Twin towers: at least this many floors with both towers side by side, and a Sky Bridge joining them (data/twin.ts). */
  twin?: number;
  future?: boolean;
}

export interface StarRank {
  stars: number;
  title: string;
  requirements: StarRequirement[];
}

export const STAR_RANKS: StarRank[] = [
  { stars: 0, title: '', requirements: [] },
  { stars: 1, title: 'Startup Tower', requirements: [] },
  {
    stars: 2, title: 'Rising Tower',
    requirements: [
      { label: 'Reach level 5', level: 5 },
      { label: 'Population 200', population: 200 },
      { label: 'Visitors a day 100', visitorsPerDay: 100 },
      { label: 'Average satisfaction 50+', avgSatisfaction: 50 },
      { label: 'Mystery shopper review 2.5★+', review: 2.5 },
    ],
  },
  {
    stars: 3, title: 'City Landmark',
    requirements: [
      { label: 'Reach level 10', level: 10 },
      { label: 'Population 500', population: 500 },
      { label: 'Visitors a day 600', visitorsPerDay: 600 },
      { label: '2 kinds of food venue', foodTypes: 2 },
      { label: 'A car park', hasRoom: 'carPark' },
      { label: 'Average satisfaction 55+', avgSatisfaction: 55 },
      { label: 'Mystery shopper review 3★+', review: 3 },
    ],
  },
  {
    stars: 4, title: 'Supertall',
    requirements: [
      { label: 'Reach level 15', level: 15 },
      { label: 'Population 1,500', population: 1500 },
      { label: 'Visitors a day 1,500', visitorsPerDay: 1500 },
      { label: 'A metro station', hasRoom: 'metro' },
      { label: 'A hotel: Front Desk + 10 rooms', hotelRooms: 10 },
      { label: 'A Security HQ', hasRoom: 'securityHq' },
      { label: 'Mystery shopper review 3.5★+', review: 3.5 },
    ],
  },
  {
    stars: 5, title: 'Megatall',
    requirements: [
      { label: 'Reach level 20', level: 20 },
      { label: 'Population 3,000', population: 3000 },
      { label: 'Visitors a day 3,000', visitorsPerDay: 3000 },
      { label: 'An event venue: Expo Hall or Sky Arena', anyRoom: ['expoHall', 'skyArena'] },
      { label: 'Utility networks: all power, water and data from your own plant rooms', utilities: true },
      { label: 'Mystery shopper review 4★+', review: 4 },
    ],
  },
  {
    stars: 6, title: 'Icon',
    requirements: [
      { label: 'Reach level 25', level: 25 },
      { label: 'Population 6,000', population: 6000 },
      { label: 'Visitors a day 6,000', visitorsPerDay: 6000 },
      { label: '100+ floors', minFloors: 100 },
      { label: 'A twin tower: 20 floors side by side, joined by a Sky Bridge', twin: TWIN.ICON_FLOORS },
      { label: 'A landmark: the Sky Pavilion', hasRoom: 'skyPavilion' },
      { label: 'Mystery shopper review 4.5★+', review: 4.5 },
    ],
  },
];
