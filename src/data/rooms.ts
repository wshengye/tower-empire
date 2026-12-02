/**
 * ROOMS — every buildable room type. Tweak costs, rents, sizes and unlocks here.
 *
 * Money is in dollars. "Per day" values are paid or charged at midnight.
 * Hours use a 24h clock as decimals (8.5 = 08:30).
 */

export type RoomKind =
  | 'lobby'
  | 'skyLobby'
  | 'office'
  | 'apartment'
  | 'cafe'
  | 'restaurant'
  | 'shop'
  | 'foodCourt'
  | 'carPark'
  | 'metro';

export type RoomCategory = 'core' | 'work' | 'living' | 'food' | 'retail' | 'transit';

/** Where a room may be built. */
export type FloorRule =
  | 'ground' // floor 0 only
  | 'skyLobby' // floors 15, 30, 45 …
  | 'upper' // floor 1 and up
  | 'commercial' // floor 1 and up, basements, or floor 0 from ★2
  | 'basement'; // B1 and below

export interface RoomDef {
  kind: RoomKind;
  name: string;
  blurb: string;
  category: RoomCategory;
  /** Model file name in public/assets/models (without .glb). */
  asset: string;
  /** Width in tiles (1 tile = 2 m). Paintable rooms are placed one tile at a time. */
  tiles: number;
  /** Paint tool: drag to place a run of 1-tile segments. */
  paint?: boolean;
  unlockStar: number;
  floorRule: FloorRule;
  /** Build cost (per tile for paintable rooms). */
  cost: number;
  /** Running cost per day (per tile for paintable rooms). */
  upkeep: number;
  /** Rent paid per day while occupied, at Standard tier. */
  rent: number;
  /** Workers (office), max residents (apartment), seats/customers (venues), bays (car park). */
  capacity: number;
  /** Venues: money each customer spends, share of sales you keep, opening hours, minutes a visit lasts. */
  spend?: number;
  salesShare?: number;
  hours?: [number, number];
  stayMinutes?: number;
  /** Customers per day this venue needs to stay healthy. */
  targetCustomers?: number;
  /** How much noise it makes for neighbours (0 = silent). */
  noise: number;
  /** How much noise bothers its tenants (0 = not at all, 1 = a lot). */
  noiseSensitivity: number;
  /** How much this room draws outside visitors to the tower. */
  draw: number;
  /** Badge colour in the UI and placeholder colour before models load. */
  color: string;
}

export const ROOMS: Record<RoomKind, RoomDef> = {
  lobby: {
    kind: 'lobby', name: 'Lobby', blurb: 'The ground-floor entrance hall. People enter from both ends. Lifts and stairs can sit on lobby tiles.',
    category: 'core', asset: 'lobby_segment', tiles: 1, paint: true, unlockStar: 1, floorRule: 'ground',
    cost: 3_000, upkeep: 15, rent: 0, capacity: 0, noise: 0, noiseSensitivity: 0, draw: 0, color: '#c9b79c',
  },
  skyLobby: {
    kind: 'skyLobby', name: 'Sky Lobby', blurb: 'A transfer hub high up the tower. Express lifts stop here; local lifts take over.',
    category: 'core', asset: 'sky_lobby_segment', tiles: 1, paint: true, unlockStar: 3, floorRule: 'skyLobby',
    cost: 6_000, upkeep: 25, rent: 0, capacity: 0, noise: 0, noiseSensitivity: 0, draw: 0, color: '#9fd3e6',
  },
  office: {
    kind: 'office', name: 'Office Suite', blurb: '6 workers commute in on weekdays, about 08:30–17:30. They want food nearby at lunch.',
    category: 'work', asset: 'office', tiles: 6, unlockStar: 1, floorRule: 'upper',
    cost: 40_000, upkeep: 120, rent: 3_000, capacity: 6, noise: 2, noiseSensitivity: 0.5, draw: 0, color: '#5b8def',
  },
  apartment: {
    kind: 'apartment', name: 'Apartment', blurb: 'Home to 1–4 residents. Hates noisy neighbours, loves height and nearby shops.',
    category: 'living', asset: 'apartment', tiles: 8, unlockStar: 1, floorRule: 'upper',
    cost: 60_000, upkeep: 120, rent: 3_500, capacity: 4, noise: 1, noiseSensitivity: 1, draw: 0, color: '#e8a54b',
  },
  cafe: {
    kind: 'cafe', name: 'Café', blurb: 'Coffee and light lunches. Busy at breakfast and lunch.',
    category: 'food', asset: 'cafe', tiles: 4, unlockStar: 1, floorRule: 'commercial',
    cost: 30_000, upkeep: 60, rent: 1_200, capacity: 8, spend: 15, salesShare: 0.25, hours: [7, 20], stayMinutes: 30,
    targetCustomers: 30, noise: 8, noiseSensitivity: 0, draw: 1, color: '#b07a4f',
  },
  restaurant: {
    kind: 'restaurant', name: 'Restaurant', blurb: 'Sit-down dining. Peaks at lunch and dinner. Draws evening visitors.',
    category: 'food', asset: 'restaurant', tiles: 8, unlockStar: 2, floorRule: 'commercial',
    cost: 90_000, upkeep: 150, rent: 2_000, capacity: 16, spend: 45, salesShare: 0.25, hours: [11, 23], stayMinutes: 70,
    targetCustomers: 40, noise: 12, noiseSensitivity: 0, draw: 2.5, color: '#c4453c',
  },
  shop: {
    kind: 'shop', name: 'Boutique', blurb: 'Retail store. Residents and visitors browse here, more at weekends.',
    category: 'retail', asset: 'shop', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 50_000, upkeep: 80, rent: 1_600, capacity: 10, spend: 35, salesShare: 0.25, hours: [10, 21], stayMinutes: 25,
    targetCustomers: 35, noise: 6, noiseSensitivity: 0, draw: 2, color: '#b55fd6',
  },
  foodCourt: {
    kind: 'foodCourt', name: 'Food Court', blurb: 'Big, fast and cheap. Feeds the lunch rush and pulls in lots of visitors.',
    category: 'food', asset: 'food_court', tiles: 12, unlockStar: 3, floorRule: 'commercial',
    cost: 150_000, upkeep: 300, rent: 3_500, capacity: 30, spend: 20, salesShare: 0.25, hours: [10, 22], stayMinutes: 35,
    targetCustomers: 90, noise: 15, noiseSensitivity: 0, draw: 4, color: '#e0663a',
  },
  carPark: {
    kind: 'carPark', name: 'Car Park', blurb: '40 bays in the basement. Lets workers, residents and visitors drive in.',
    category: 'transit', asset: 'car_park', tiles: 10, unlockStar: 2, floorRule: 'basement',
    cost: 80_000, upkeep: 200, rent: 0, capacity: 40, spend: 8, salesShare: 1, noise: 4, noiseSensitivity: 0, draw: 1.5, color: '#6b7a8f',
  },
  metro: {
    kind: 'metro', name: 'Metro Station', blurb: 'A train every 20 minutes delivers crowds. Big boost to visitors, and big rush-hour surges.',
    category: 'transit', asset: 'metro_station', tiles: 24, unlockStar: 3, floorRule: 'basement',
    cost: 1_000_000, upkeep: 2_000, rent: 0, capacity: 0, spend: 2, salesShare: 1, noise: 20, noiseSensitivity: 0, draw: 8, color: '#2fb3a3',
  },
};

export const ROOM_ORDER: RoomKind[] = [
  'lobby', 'office', 'apartment', 'cafe', 'restaurant', 'shop', 'foodCourt', 'skyLobby', 'carPark', 'metro',
];

export const isVenue = (k: RoomKind) => k === 'cafe' || k === 'restaurant' || k === 'shop' || k === 'foodCourt';
export const isHall = (k: RoomKind) => k === 'lobby' || k === 'skyLobby';
