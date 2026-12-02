/**
 * ROOMS — every buildable room type. Tweak costs, rents, sizes and unlocks here.
 *
 * Money is in dollars, at real-world prices for rent and running costs. Build costs are kept low
 * (fit-out only, roughly) so a unit pays for itself in about 3–4 game weeks.
 * "Per day" values are paid or charged at midnight. Hours use a 24h clock (8.5 = 08:30).
 * What businesses sell, and their staff, are in business.ts.
 */

export type RoomKind =
  | 'lobby'
  | 'skyLobby'
  | 'officeSmall'
  | 'office'
  | 'officeExec'
  | 'coworking'
  | 'officeHq'
  | 'aptStudio'
  | 'apt1Bed'
  | 'apartment'
  | 'apt3Bed'
  | 'penthouse'
  | 'cafe'
  | 'restaurant'
  | 'shop'
  | 'foodCourt'
  | 'carPark'
  | 'metro'
  | 'janitor';

export type RoomCategory = 'core' | 'work' | 'living' | 'food' | 'retail' | 'transit' | 'services';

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
  /**
   * Fair rent per day at the Standard level, before location (height, amenities, noise, prestige).
   * Shops and restaurants you lease out pay this plus `rentPerCustomer` for each customer they had yesterday.
   */
  rent: number;
  rentPerCustomer?: number;
  /** Workers (office), max residents (homes), seats/customers (venues), bays (car park), cleaners (janitor's room). */
  capacity: number;
  /** Car park and metro: what you earn per car or passenger. */
  spend?: number;
  /** Venues: opening hours, and minutes a visit lasts. */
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
    cost: 120, upkeep: 1, rent: 0, capacity: 0, noise: 0, noiseSensitivity: 0, draw: 0, color: '#c9b79c',
  },
  skyLobby: {
    kind: 'skyLobby', name: 'Sky Lobby', blurb: 'A transfer hub high up the tower. Express lifts stop here; local lifts take over.',
    category: 'core', asset: 'sky_lobby_segment', tiles: 1, paint: true, unlockStar: 3, floorRule: 'skyLobby',
    cost: 250, upkeep: 2, rent: 0, capacity: 0, noise: 0, noiseSensitivity: 0, draw: 0, color: '#9fd3e6',
  },
  officeSmall: {
    kind: 'officeSmall', name: 'Small Office', blurb: 'Four desks for a startup or a small agency. Cheap to fill, quick to lease.',
    category: 'work', asset: 'office_small', tiles: 4, unlockStar: 1, floorRule: 'upper',
    cost: 1_800, upkeep: 3, rent: 80, capacity: 4, noise: 1, noiseSensitivity: 0.5, draw: 0, color: '#7aa2f0',
  },
  office: {
    kind: 'office', name: 'Office Suite', blurb: 'Six desks and a meeting table. Agencies and tech firms; their workers commute in on weekdays and want food nearby at lunch.',
    category: 'work', asset: 'office', tiles: 6, unlockStar: 1, floorRule: 'upper',
    cost: 2_600, upkeep: 4, rent: 125, capacity: 6, noise: 2, noiseSensitivity: 0.5, draw: 0, color: '#5b8def',
  },
  officeExec: {
    kind: 'officeExec', name: 'Executive Suite', blurb: 'Private glass offices and a reception desk. Law firms and consultancies pay well for a prestige address.',
    category: 'work', asset: 'office_exec', tiles: 8, unlockStar: 2, floorRule: 'upper',
    cost: 4_200, upkeep: 6, rent: 200, capacity: 7, noise: 1, noiseSensitivity: 0.8, draw: 0, color: '#4a74c9',
  },
  coworking: {
    kind: 'coworking', name: 'Coworking Space', blurb: 'Hot desks for 12, phone booths and a coffee bar. Startups love it; it gets busy and a bit loud.',
    category: 'work', asset: 'coworking', tiles: 10, unlockStar: 2, floorRule: 'upper',
    cost: 4_800, upkeep: 7, rent: 240, capacity: 12, noise: 4, noiseSensitivity: 0.3, draw: 0, color: '#6d8ff5',
  },
  officeHq: {
    kind: 'officeHq', name: 'Company HQ', blurb: 'A whole company of 20: boardroom, reception and open-plan desks. Wants restaurants, a gym and a classy tower.',
    category: 'work', asset: 'office_hq', tiles: 16, unlockStar: 3, floorRule: 'upper',
    cost: 9_500, upkeep: 12, rent: 560, capacity: 20, noise: 3, noiseSensitivity: 0.6, draw: 0, color: '#3a5fb0',
  },
  aptStudio: {
    kind: 'aptStudio', name: 'Studio', blurb: 'One room with a kitchenette. Students and young professionals; 1–2 residents.',
    category: 'living', asset: 'apt_studio', tiles: 4, unlockStar: 1, floorRule: 'upper',
    cost: 1_400, upkeep: 2, rent: 65, capacity: 2, noise: 1, noiseSensitivity: 0.8, draw: 0, color: '#f0b865',
  },
  apt1Bed: {
    kind: 'apt1Bed', name: '1-Bed Apartment', blurb: 'A bedroom and a living room. Singles and couples; 1–2 residents.',
    category: 'living', asset: 'apt_1bed', tiles: 6, unlockStar: 1, floorRule: 'upper',
    cost: 1_800, upkeep: 3, rent: 85, capacity: 2, noise: 1, noiseSensitivity: 1, draw: 0, color: '#eba955',
  },
  apartment: {
    kind: 'apartment', name: '2-Bed Apartment', blurb: 'Home to 1–4 residents: couples and small families. Hates noisy neighbours, loves height and nearby shops.',
    category: 'living', asset: 'apartment', tiles: 8, unlockStar: 1, floorRule: 'upper',
    cost: 2_200, upkeep: 4, rent: 100, capacity: 4, noise: 1, noiseSensitivity: 1, draw: 0, color: '#e8a54b',
  },
  apt3Bed: {
    kind: 'apt3Bed', name: '3-Bed Family Home', blurb: 'Room for a family of 3–5, with a kids\' room. Families want groceries, a clinic and childcare nearby.',
    category: 'living', asset: 'apt_3bed', tiles: 10, unlockStar: 2, floorRule: 'upper',
    cost: 3_000, upkeep: 5, rent: 150, capacity: 5, noise: 2, noiseSensitivity: 1.2, draw: 0, color: '#d9953f',
  },
  penthouse: {
    kind: 'penthouse', name: 'Penthouse', blurb: 'A grand home with a piano and a view. Wealthy residents pay a fortune, and expect fine dining, a spa and quiet.',
    category: 'living', asset: 'penthouse', tiles: 16, unlockStar: 3, floorRule: 'upper',
    cost: 9_000, upkeep: 12, rent: 420, capacity: 4, noise: 1, noiseSensitivity: 1.5, draw: 0, color: '#c98a3a',
  },
  cafe: {
    kind: 'cafe', name: 'Café', blurb: 'Coffee and light lunches. Busy at breakfast and lunch.',
    category: 'food', asset: 'cafe', tiles: 4, unlockStar: 1, floorRule: 'commercial',
    cost: 2_000, upkeep: 3, rent: 40, rentPerCustomer: 0.9, capacity: 8, hours: [7, 20], stayMinutes: 30,
    targetCustomers: 30, noise: 8, noiseSensitivity: 0, draw: 1, color: '#b07a4f',
  },
  restaurant: {
    kind: 'restaurant', name: 'Restaurant', blurb: 'Sit-down dining. Peaks at lunch and dinner. Draws evening visitors.',
    category: 'food', asset: 'restaurant', tiles: 8, unlockStar: 2, floorRule: 'commercial',
    cost: 5_000, upkeep: 6, rent: 100, rentPerCustomer: 1.5, capacity: 16, hours: [11, 23], stayMinutes: 70,
    targetCustomers: 40, noise: 12, noiseSensitivity: 0, draw: 2.5, color: '#c4453c',
  },
  shop: {
    kind: 'shop', name: 'Boutique', blurb: 'Retail store. Residents and visitors browse here, more at weekends.',
    category: 'retail', asset: 'shop', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 2_400, upkeep: 4, rent: 60, rentPerCustomer: 1.2, capacity: 10, hours: [10, 21], stayMinutes: 25,
    targetCustomers: 35, noise: 6, noiseSensitivity: 0, draw: 2, color: '#b55fd6',
  },
  foodCourt: {
    kind: 'foodCourt', name: 'Food Court', blurb: 'Big, fast and cheap. Feeds the lunch rush and pulls in lots of visitors.',
    category: 'food', asset: 'food_court', tiles: 12, unlockStar: 3, floorRule: 'commercial',
    cost: 9_000, upkeep: 12, rent: 150, rentPerCustomer: 0.8, capacity: 30, hours: [10, 22], stayMinutes: 35,
    targetCustomers: 90, noise: 15, noiseSensitivity: 0, draw: 4, color: '#e0663a',
  },
  carPark: {
    kind: 'carPark', name: 'Car Park', blurb: '40 bays in the basement. Lets workers, residents and visitors drive in.',
    category: 'transit', asset: 'car_park', tiles: 10, unlockStar: 2, floorRule: 'basement',
    cost: 6_000, upkeep: 8, rent: 0, capacity: 40, spend: 6, noise: 4, noiseSensitivity: 0, draw: 1.5, color: '#6b7a8f',
  },
  janitor: {
    kind: 'janitor', name: "Janitor's Room", blurb: 'Base for up to 4 in-house cleaners, cheaper than hiring contract cleaners by the hour. Hire them here and pick their shifts.',
    category: 'services', asset: 'janitor', tiles: 2, unlockStar: 1, floorRule: 'commercial',
    cost: 1_500, upkeep: 3, rent: 0, capacity: 4, noise: 1, noiseSensitivity: 0, draw: 0, color: '#4f9d9a',
  },
  metro: {
    kind: 'metro', name: 'Metro Station', blurb: 'A train every 20 minutes delivers crowds. Big boost to visitors, and big rush-hour surges.',
    category: 'transit', asset: 'metro_station', tiles: 24, unlockStar: 3, floorRule: 'basement',
    cost: 60_000, upkeep: 150, rent: 0, capacity: 0, spend: 0.5, noise: 20, noiseSensitivity: 0, draw: 8, color: '#2fb3a3',
  },
};

export const ROOM_ORDER: RoomKind[] = [
  'lobby', 'officeSmall', 'office', 'officeExec', 'coworking', 'officeHq', 'aptStudio', 'apt1Bed', 'apartment', 'apt3Bed', 'penthouse',
  'cafe', 'restaurant', 'shop', 'foodCourt', 'skyLobby', 'carPark', 'metro', 'janitor',
];

export const isVenue = (k: RoomKind) => k === 'cafe' || k === 'restaurant' || k === 'shop' || k === 'foodCourt';
/** Homes (residents live there) and offices (workers commute in). */
export const isHome = (k: RoomKind) => ROOMS[k].category === 'living';
export const isOffice = (k: RoomKind) => ROOMS[k].category === 'work';
export const isTenantRoom = (k: RoomKind) => isHome(k) || isOffice(k);
export const isHall = (k: RoomKind) => k === 'lobby' || k === 'skyLobby';
/** Rooms the tower runs itself (no tenants, never for lease). */
export const isOperated = (k: RoomKind) => isHall(k) || k === 'carPark' || k === 'metro' || k === 'janitor';
