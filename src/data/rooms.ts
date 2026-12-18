/**
 * ROOMS — every buildable room type. Tweak costs, rents, sizes and unlocks here.
 *
 * Money is in dollars, at real-world prices for rent and running costs. Build costs are kept low
 * (fit-out only, roughly) so a unit pays for itself in about 3–4 game weeks.
 * "Per day" values are paid or charged at midnight. Hours use a 24h clock (8.5 = 08:30).
 * What businesses sell, and their staff, are in business.ts.
 */

import { CLEARANCE } from './clearance';

export type RoomKind =
  | 'lobby'
  | 'skyLobby'
  | 'skyLink'
  | 'concourse'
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
  | 'bakery'
  | 'bubbleTea'
  | 'noodleBar'
  | 'fastFood'
  | 'fineDining'
  | 'trattoria'
  | 'sushiBar'
  | 'curryHouse'
  | 'steakhouse'
  | 'koreanBbq'
  | 'bar'
  | 'convenience'
  | 'pharmacy'
  | 'bookshop'
  | 'florist'
  | 'electronics'
  | 'supermarket'
  | 'gym'
  | 'salon'
  | 'clinic'
  | 'laundromat'
  | 'daycare'
  | 'spa'
  | 'cinema'
  | 'arcade'
  | 'karaoke'
  | 'rooftopBar'
  | 'carPark'
  | 'metro'
  | 'janitor'
  | 'maintenance'
  | 'security'
  | 'securityHq'
  | 'medicalBay'
  | 'hotelStandard'
  | 'hotelTwin'
  | 'hotelSuite'
  | 'frontDesk'
  | 'linenRoom'
  | 'conferenceRoom'
  | 'ballroom'
  | 'substation'
  | 'waterPumps'
  | 'commsRoom'
  | 'generator'
  | 'binStore'
  // Milestone 4: destinations
  | 'observationDeck'
  | 'skyGarden'
  | 'expoHall'
  | 'skyArena'
  | 'dronePort'
  | 'cargoHub'
  // Structure (data/structure.ts)
  | 'outrigger'
  | 'windDamper'
  | 'skyBridge'
  | 'skyPavilion'
  // Milestone 8: outdoors (open to the sky; see OUTDOOR in data/seasons.ts)
  | 'pocketPark'
  | 'marketStalls'
  | 'terraceCafe'
  | 'terraceGarden'
  | 'rooftopPool'
  | 'openAirCinema'
  // Milestone 9: pets (see data/pets.ts)
  | 'petRelief'
  | 'dogRun'
  | 'school'
  | 'kidsClub'
  | 'playground'
  | 'petShop'
  | 'vet'
  | 'groomer'
  // the venue round: more kinds of food and shops (tenants bring their own brands: data/brands.ts)
  | 'dimSum'
  | 'thaiKitchen'
  | 'taqueria'
  | 'dessertParlour'
  | 'sportsStore'
  | 'toyStore'
  | 'jewellery'
  | 'beautyStore'
  | 'departmentStore'
  // racing (data/racing.ts)
  | 'stableBlock';

export type RoomCategory = 'core' | 'work' | 'living' | 'hotel' | 'food' | 'retail' | 'services' | 'leisure' | 'transit' | 'utility';

/** Where a room may be built. */
export type FloorRule =
  | 'ground' // floor 0 only
  | 'skyLobby' // floors 15, 30, 45 …
  | 'upper' // floor 1 and up
  | 'commercial' // floor 1 and up, basements, or floor 0 from ★2
  | 'lobbyLevel' // the ground floor or a sky lobby floor (15, 30, 45 …)
  | 'basement' // B1 and below
  | 'street' // the ground floor or a basement (the rubbish truck has to reach it)
  | 'roof' // floor 1 and up, with open sky above (a terrace; floors can go higher up, data/clearance.ts)
  | 'plaza' // the street plaza: the ground floor beside the tower, with open sky above (from ★1)
  | 'open' // either of the two above: the street plaza or any roof (a Dog Run)
  | 'bridge'; // only across the open air between twin towers (data/twin.ts)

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
   * Hotel rooms: the nightly rate at the Standard level (see data/hotel.ts for the other levels).
   */
  rent: number;
  rentPerCustomer?: number;
  /** Workers (office), max residents (homes), max guests (hotel rooms), seats/customers (venues), bays (car park), cleaners (janitor's room). */
  capacity: number;
  /** Metro: what you earn per passenger. (Car parks charge by the hour: see data/parking.ts.) */
  spend?: number;
  /** Venues: opening hours, and minutes a visit lasts. */
  hours?: [number, number];
  /** Closed at weekends. */
  weekdaysOnly?: boolean;
  stayMinutes?: number;
  /** Customers per day this venue needs to stay healthy. */
  targetCustomers?: number;
  /** How much noise it makes for neighbours (0 = silent). */
  noise: number;
  /** How much noise bothers its tenants (0 = not at all, 1 = a lot). */
  noiseSensitivity: number;
  /** How much this room draws outside visitors to the tower. */
  draw: number;
  /** Extra draw for each floor above the street (0.05 = +5% a floor, up to 3×). */
  drawPerFloor?: number;
  /** Badge colour in the UI and placeholder colour before models load. */
  color: string;
  /** A heading in its Build tab (e.g. "Restaurants"); rooms with the same heading are listed together. */
  group?: string;
  /** Open-air: busier in summer, quieter in winter, and shut in storms (see OUTDOOR in data/seasons.ts). */
  outdoor?: boolean;
  /** Shut in the summer holidays (when seasons are on): the Tower School. */
  termOnly?: boolean;
  /** Customers stay until it closes, not `stayMinutes` (pupils at the Tower School, kids at the Kids' Club: data/kids.ts). */
  stayToClose?: boolean;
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
    kind: 'cafe', name: 'Café', group: 'Quick bites', blurb: 'Coffee and light lunches. Busy at breakfast and lunch.',
    category: 'food', asset: 'cafe', tiles: 4, unlockStar: 1, floorRule: 'commercial',
    cost: 2_000, upkeep: 3, rent: 40, rentPerCustomer: 0.9, capacity: 8, hours: [7, 20], stayMinutes: 30,
    targetCustomers: 30, noise: 8, noiseSensitivity: 0, draw: 1, color: '#b07a4f',
  },
  restaurant: {
    kind: 'restaurant', name: 'Restaurant', blurb: 'Sit-down dining. Peaks at lunch and dinner. Draws evening visitors.', group: 'Restaurants',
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
    kind: 'foodCourt', name: 'Food Court', group: 'Quick bites', blurb: 'Big, fast and cheap. Feeds the lunch rush and pulls in lots of visitors.',
    category: 'food', asset: 'food_court', tiles: 12, unlockStar: 3, floorRule: 'commercial',
    cost: 9_000, upkeep: 12, rent: 150, rentPerCustomer: 0.8, capacity: 30, hours: [10, 22], stayMinutes: 35,
    targetCustomers: 90, noise: 15, noiseSensitivity: 0, draw: 4, color: '#e0663a',
  },
  // ── more food ──
  bakery: {
    kind: 'bakery', name: 'Bakery', group: 'Quick bites', blurb: 'Fresh bread, pastries and coffee from early morning. Residents pick up breakfast on the way out.',
    category: 'food', asset: 'bakery', tiles: 4, unlockStar: 1, floorRule: 'commercial',
    cost: 2_200, upkeep: 3, rent: 45, rentPerCustomer: 0.8, capacity: 6, hours: [7, 19], stayMinutes: 15,
    targetCustomers: 40, noise: 6, noiseSensitivity: 0, draw: 1, color: '#d9a066',
  },
  bubbleTea: {
    kind: 'bubbleTea', name: 'Bubble Tea Bar', group: 'Quick bites', blurb: 'A tiny counter selling milk tea and fruit tea. Cheap to build, popular in the afternoon.',
    category: 'food', asset: 'bubble_tea', tiles: 2, unlockStar: 1, floorRule: 'commercial',
    cost: 1_400, upkeep: 2, rent: 30, rentPerCustomer: 0.7, capacity: 5, hours: [12, 21], stayMinutes: 10,
    targetCustomers: 30, noise: 5, noiseSensitivity: 0, draw: 2, color: '#e7a1c4',
  },
  noodleBar: {
    kind: 'noodleBar', name: 'Noodle Bar', group: 'Quick bites', blurb: 'Ramen and dumplings at the counter. Quick lunches and late dinners.',
    category: 'food', asset: 'noodle_bar', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 3_800, upkeep: 4, rent: 70, rentPerCustomer: 1.4, capacity: 12, hours: [11, 22], stayMinutes: 35,
    targetCustomers: 45, noise: 9, noiseSensitivity: 0, draw: 1.6, color: '#c8553d',
  },
  fastFood: {
    kind: 'fastFood', name: 'Burger Joint', group: 'Quick bites', blurb: 'Burgers, fries and shakes, fast. Huge lunch crowds and thin margins.',
    category: 'food', asset: 'fast_food', tiles: 6, unlockStar: 1, floorRule: 'commercial',
    cost: 4_000, upkeep: 5, rent: 75, rentPerCustomer: 0.6, capacity: 16, hours: [8, 23], stayMinutes: 20,
    targetCustomers: 80, noise: 10, noiseSensitivity: 0, draw: 2, color: '#e94f37',
  },
  fineDining: {
    kind: 'fineDining', name: 'Fine Dining', group: 'Restaurants', blurb: 'Tasting menus and a sommelier, dinner only. Few covers, big bills, and a classy address.',
    category: 'food', asset: 'fine_dining', tiles: 12, unlockStar: 3, floorRule: 'commercial',
    cost: 14_000, upkeep: 18, rent: 260, rentPerCustomer: 3.5, capacity: 18, hours: [17, 23.5], stayMinutes: 100,
    targetCustomers: 30, noise: 6, noiseSensitivity: 0, draw: 4, color: '#6d2e46',
  },
  // ── more restaurants ──
  curryHouse: {
    kind: 'curryHouse', name: 'Curry House', group: 'Restaurants',
    blurb: 'Curries from a clay tandoor, naan and biryani. Good value at lunch and busy at dinner; families love it.',
    category: 'food', asset: 'curry_house', tiles: 8, unlockStar: 1, floorRule: 'commercial',
    cost: 4_600, upkeep: 5, rent: 90, rentPerCustomer: 1.3, capacity: 16, hours: [11, 23], stayMinutes: 55,
    targetCustomers: 50, noise: 10, noiseSensitivity: 0, draw: 2, color: '#e0a526',
  },
  trattoria: {
    kind: 'trattoria', name: 'Trattoria', group: 'Restaurants',
    blurb: 'Pizza from a wood-fired oven, fresh pasta and house wine under string lights. A crowd-pleaser at lunch and dinner.',
    category: 'food', asset: 'trattoria', tiles: 8, unlockStar: 2, floorRule: 'commercial',
    cost: 5_200, upkeep: 6, rent: 105, rentPerCustomer: 1.5, capacity: 16, hours: [11, 23], stayMinutes: 60,
    targetCustomers: 45, noise: 12, noiseSensitivity: 0, draw: 2.4, color: '#c8553d',
  },
  sushiBar: {
    kind: 'sushiBar', name: 'Sushi Bar', group: 'Restaurants',
    blurb: 'Plates go round on a conveyor while the chefs work in front of you. Quiet, quick and a little pricey.',
    category: 'food', asset: 'sushi_bar', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 4_800, upkeep: 5, rent: 95, rentPerCustomer: 2, capacity: 12, hours: [11.5, 22], stayMinutes: 45,
    targetCustomers: 40, noise: 6, noiseSensitivity: 0, draw: 2.2, color: '#2f6f8f',
  },
  steakhouse: {
    kind: 'steakhouse', name: 'Steakhouse', group: 'Restaurants',
    blurb: 'Leather booths, a charcoal grill and a dry-ageing cabinet. Long dinners and big bills; business crowds love it.',
    category: 'food', asset: 'steakhouse', tiles: 10, unlockStar: 3, floorRule: 'commercial',
    cost: 9_500, upkeep: 12, rent: 200, rentPerCustomer: 2.8, capacity: 18, hours: [12, 23.5], stayMinutes: 85,
    targetCustomers: 32, noise: 9, noiseSensitivity: 0, draw: 3, color: '#7a2e22',
  },
  koreanBbq: {
    kind: 'koreanBbq', name: 'Korean BBQ', group: 'Restaurants',
    blurb: 'Groups grill their own meat at tables with built-in grills, until midnight. Loud, smoky and a big draw.',
    category: 'food', asset: 'korean_bbq', tiles: 10, unlockStar: 3, floorRule: 'commercial',
    cost: 8_800, upkeep: 11, rent: 180, rentPerCustomer: 2.2, capacity: 20, hours: [11.5, 24], stayMinutes: 90,
    targetCustomers: 40, noise: 14, noiseSensitivity: 0, draw: 3.2, color: '#d1495b',
  },
  bar: {
    kind: 'bar', name: 'Bar', group: 'Bars', blurb: 'After-work drinks until midnight. Busy and loud in the evening.',
    category: 'food', asset: 'bar', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 4_500, upkeep: 5, rent: 90, rentPerCustomer: 1.4, capacity: 11, hours: [16, 24], stayMinutes: 60,
    targetCustomers: 40, noise: 16, noiseSensitivity: 0, draw: 2.2, color: '#8c5e3c',
  },
  // ── the venue round: more kinds of food ──
  dimSum: {
    kind: 'dimSum', name: 'Dim Sum House', group: 'Restaurants',
    blurb: 'Steamer baskets on trolleys, round tables and endless tea. Busy from brunch to dinner, and families come in groups.',
    category: 'food', asset: 'dim_sum', tiles: 6, unlockStar: 3, floorRule: 'commercial',
    cost: 4_400, upkeep: 5, rent: 85, rentPerCustomer: 1.4, capacity: 14, hours: [8, 22], stayMinutes: 50,
    targetCustomers: 45, noise: 11, noiseSensitivity: 0, draw: 2.2, color: '#c0392b',
  },
  thaiKitchen: {
    kind: 'thaiKitchen', name: 'Thai Kitchen', group: 'Restaurants',
    blurb: 'Curries, noodles and a wok station with real flames. Good value at lunch, lively at dinner.',
    category: 'food', asset: 'thai_kitchen', tiles: 5, unlockStar: 2, floorRule: 'commercial',
    cost: 3_900, upkeep: 4, rent: 75, rentPerCustomer: 1.3, capacity: 12, hours: [11, 22.5], stayMinutes: 45,
    targetCustomers: 42, noise: 9, noiseSensitivity: 0, draw: 1.9, color: '#2a9d8f',
  },
  taqueria: {
    kind: 'taqueria', name: 'Taqueria', group: 'Quick bites',
    blurb: 'Tacos and burritos from the counter, a salsa bar and window stools. Cheap, quick and open late.',
    category: 'food', asset: 'taqueria', tiles: 4, unlockStar: 1, floorRule: 'commercial',
    cost: 2_600, upkeep: 3, rent: 55, rentPerCustomer: 0.9, capacity: 9, hours: [11, 23], stayMinutes: 20,
    targetCustomers: 50, noise: 9, noiseSensitivity: 0, draw: 1.6, color: '#f4a261',
  },
  dessertParlour: {
    kind: 'dessertParlour', name: 'Dessert Parlour', group: 'Quick bites',
    blurb: 'Gelato, cakes under glass domes and sundaes. Quiet at lunch, packed on warm evenings and weekends.',
    category: 'food', asset: 'dessert_parlour', tiles: 3, unlockStar: 2, floorRule: 'commercial',
    cost: 2_100, upkeep: 3, rent: 40, rentPerCustomer: 0.8, capacity: 6, hours: [12, 22.5], stayMinutes: 20,
    targetCustomers: 38, noise: 5, noiseSensitivity: 0, draw: 1.7, color: '#f7a8c4',
  },
  // ── more retail ──
  convenience: {
    kind: 'convenience', name: 'Convenience Store', blurb: 'Snacks, drinks and basics from 7am to 10pm. Residents pop in all day.',
    category: 'retail', asset: 'convenience', tiles: 3, unlockStar: 1, floorRule: 'commercial',
    cost: 2_000, upkeep: 4, rent: 50, rentPerCustomer: 0.6, capacity: 6, hours: [7, 22], stayMinutes: 8,
    targetCustomers: 60, noise: 3, noiseSensitivity: 0, draw: 1.3, color: '#3aa76d',
  },
  pharmacy: {
    kind: 'pharmacy', name: 'Pharmacy', blurb: 'Prescriptions and health basics. Families and retirees want one nearby.',
    category: 'retail', asset: 'pharmacy', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 3_200, upkeep: 4, rent: 70, rentPerCustomer: 1.2, capacity: 6, hours: [9, 20], stayMinutes: 12,
    targetCustomers: 35, noise: 2, noiseSensitivity: 0, draw: 0.8, color: '#4fb3bf',
  },
  bookshop: {
    kind: 'bookshop', name: 'Bookshop', blurb: 'Shelves to browse and a reading chair. Quiet, and people linger.',
    category: 'retail', asset: 'bookshop', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 2_600, upkeep: 3, rent: 50, rentPerCustomer: 1, capacity: 8, hours: [10, 20], stayMinutes: 30,
    targetCustomers: 28, noise: 1, noiseSensitivity: 0, draw: 1.2, color: '#7a5c3e',
  },
  florist: {
    kind: 'florist', name: 'Florist', blurb: 'Bouquets and pot plants in a tiny unit. Cheap and cheerful.',
    category: 'retail', asset: 'florist', tiles: 2, unlockStar: 1, floorRule: 'commercial',
    cost: 1_500, upkeep: 2, rent: 35, rentPerCustomer: 0.9, capacity: 4, hours: [8, 19], stayMinutes: 10,
    targetCustomers: 22, noise: 1, noiseSensitivity: 0, draw: 0.6, color: '#e86f9a',
  },
  electronics: {
    kind: 'electronics', name: 'Electronics Store', blurb: 'Phones, headphones and repairs. Few sales, but big ones.',
    category: 'retail', asset: 'electronics', tiles: 6, unlockStar: 3, floorRule: 'commercial',
    cost: 6_000, upkeep: 6, rent: 110, rentPerCustomer: 2, capacity: 10, hours: [10, 21], stayMinutes: 25,
    targetCustomers: 30, noise: 4, noiseSensitivity: 0, draw: 2, color: '#3b6fd4',
  },
  supermarket: {
    kind: 'supermarket', name: 'Supermarket', blurb: 'The weekly shop: aisles, chillers and a deli. Families depend on it.',
    category: 'retail', asset: 'supermarket', tiles: 12, unlockStar: 3, floorRule: 'commercial',
    cost: 12_000, upkeep: 14, rent: 210, rentPerCustomer: 0.5, capacity: 24, hours: [7, 23], stayMinutes: 25,
    targetCustomers: 140, noise: 6, noiseSensitivity: 0, draw: 2, color: '#2f9e44',
  },
  // ── the venue round: more kinds of shops ──
  sportsStore: {
    kind: 'sportsStore', name: 'Sports Store',
    blurb: 'Trainers, jerseys, bikes and a treadmill to try. Busy at weekends and when the season changes.',
    category: 'retail', asset: 'sports_store', tiles: 6, unlockStar: 3, floorRule: 'commercial',
    cost: 5_200, upkeep: 5, rent: 95, rentPerCustomer: 1.6, capacity: 10, hours: [10, 21], stayMinutes: 25,
    targetCustomers: 32, noise: 4, noiseSensitivity: 0, draw: 1.8, color: '#ef476f',
  },
  toyStore: {
    kind: 'toyStore', name: 'Toy Store',
    blurb: 'Shelves of toys, a giant teddy and a train set to play with. Families can\'t walk past it.',
    category: 'retail', asset: 'toy_store', tiles: 5, unlockStar: 2, floorRule: 'commercial',
    cost: 3_600, upkeep: 4, rent: 70, rentPerCustomer: 1.2, capacity: 10, hours: [10, 20], stayMinutes: 20,
    targetCustomers: 32, noise: 6, noiseSensitivity: 0, draw: 1.6, color: '#ffd166',
  },
  jewellery: {
    kind: 'jewellery', name: 'Jewellery Store',
    blurb: 'Glass cases, velvet and a sparkle. A handful of customers a day, and each spends a fortune.',
    category: 'retail', asset: 'jewellery', tiles: 3, unlockStar: 4, floorRule: 'commercial',
    cost: 6_500, upkeep: 5, rent: 120, rentPerCustomer: 4, capacity: 5, hours: [10, 20], stayMinutes: 20,
    targetCustomers: 14, noise: 1, noiseSensitivity: 0, draw: 1.6, color: '#c9a227',
  },
  beautyStore: {
    kind: 'beautyStore', name: 'Beauty Store',
    blurb: 'Make-up counters, lit mirrors and walls of skincare. People pop in on the way home.',
    category: 'retail', asset: 'beauty_store', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 3_400, upkeep: 4, rent: 70, rentPerCustomer: 1.4, capacity: 8, hours: [10, 21], stayMinutes: 20,
    targetCustomers: 30, noise: 3, noiseSensitivity: 0, draw: 1.5, color: '#f28ab2',
  },
  departmentStore: {
    kind: 'departmentStore', name: 'Department Store',
    blurb: 'Fashion, perfume, homewares and a grand stair under one roof. A huge draw for visitors, but it needs crowds to pay its way.',
    category: 'retail', asset: 'department_store', tiles: 16, unlockStar: 4, floorRule: 'commercial',
    cost: 22_000, upkeep: 22, rent: 380, rentPerCustomer: 0.9, capacity: 40, hours: [10, 22], stayMinutes: 45,
    targetCustomers: 160, noise: 8, noiseSensitivity: 0, draw: 5, color: '#5e548e',
  },
  // ── services for the people in the tower ──
  gym: {
    kind: 'gym', name: 'Gym', blurb: 'Treadmills, bikes and weights. Busy before and after work.',
    category: 'services', asset: 'gym', tiles: 8, unlockStar: 2, floorRule: 'commercial',
    cost: 8_000, upkeep: 8, rent: 120, rentPerCustomer: 1, capacity: 12, hours: [6, 23], stayMinutes: 60,
    targetCustomers: 45, noise: 9, noiseSensitivity: 0, draw: 0.8, color: '#ff7b29',
  },
  salon: {
    kind: 'salon', name: 'Hair Salon', blurb: 'Cuts and colour. Few customers, but each pays well.',
    category: 'services', asset: 'salon', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 3_500, upkeep: 4, rent: 65, rentPerCustomer: 1.6, capacity: 5, hours: [9, 20], stayMinutes: 45,
    targetCustomers: 18, noise: 4, noiseSensitivity: 0, draw: 0.8, color: '#c77dff',
  },
  clinic: {
    kind: 'clinic', name: 'Medical Clinic', blurb: 'A GP practice for the tower and the neighbourhood. Families and retirees want a doctor nearby.',
    category: 'services', asset: 'clinic', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 7_000, upkeep: 6, rent: 120, rentPerCustomer: 2.5, capacity: 7, hours: [8, 19], stayMinutes: 30,
    targetCustomers: 25, noise: 1, noiseSensitivity: 0, draw: 0.7, color: '#e63946',
  },
  laundromat: {
    kind: 'laundromat', name: 'Laundromat', blurb: 'Self-service washers and dryers: no staff needed. Students, young renters and the neighbours use it.',
    category: 'services', asset: 'laundromat', tiles: 3, unlockStar: 1, floorRule: 'commercial',
    cost: 2_400, upkeep: 4, rent: 40, rentPerCustomer: 0.6, capacity: 5, hours: [7, 22], stayMinutes: 40,
    targetCustomers: 30, noise: 6, noiseSensitivity: 0, draw: 0.5, color: '#5ea4d6',
  },
  daycare: {
    kind: 'daycare', name: 'Daycare', group: 'Kids', blurb: 'Weekdays only. Families in the tower, and office workers with kids, drop them off in the morning. Families want one close by. Noisy!',
    category: 'services', asset: 'daycare', tiles: 8, unlockStar: 2, floorRule: 'commercial',
    cost: 6_500, upkeep: 6, rent: 110, rentPerCustomer: 2, capacity: 4, hours: [7.5, 18.5], weekdaysOnly: true, stayMinutes: 10,
    targetCustomers: 10, noise: 10, noiseSensitivity: 0, draw: 0, color: '#ffd166',
  },
  spa: {
    kind: 'spa', name: 'Day Spa', blurb: 'Massages, facials and a quiet lounge. Wealthy residents love it.',
    category: 'services', asset: 'spa', tiles: 8, unlockStar: 3, floorRule: 'commercial',
    cost: 9_000, upkeep: 8, rent: 140, rentPerCustomer: 2.5, capacity: 6, hours: [10, 21], stayMinutes: 70,
    targetCustomers: 16, noise: 1, noiseSensitivity: 0, draw: 1.2, color: '#8ecae6',
  },
  // ── leisure ──
  cinema: {
    kind: 'cinema', name: 'Cinema', blurb: 'One big screen and 42 seats. Draws crowds from across the city in the evening.',
    category: 'leisure', asset: 'cinema', tiles: 16, unlockStar: 3, floorRule: 'commercial',
    cost: 20_000, upkeep: 20, rent: 300, rentPerCustomer: 0.8, capacity: 44, hours: [12, 24], stayMinutes: 120,
    targetCustomers: 160, noise: 14, noiseSensitivity: 0, draw: 6, color: '#9d4edd',
  },
  arcade: {
    kind: 'arcade', name: 'Arcade', blurb: 'Racing games, claw machines and air hockey. Loud, and a big draw for visitors.',
    category: 'leisure', asset: 'arcade', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 6_000, upkeep: 8, rent: 100, rentPerCustomer: 0.8, capacity: 13, hours: [11, 24], stayMinutes: 40,
    targetCustomers: 70, noise: 18, noiseSensitivity: 0, draw: 2.5, color: '#f72585',
  },
  karaoke: {
    kind: 'karaoke', name: 'Karaoke Lounge', blurb: 'Sing until midnight. The loudest thing you can build.',
    category: 'leisure', asset: 'karaoke', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 7_000, upkeep: 7, rent: 110, rentPerCustomer: 1.6, capacity: 14, hours: [16, 24], stayMinutes: 90,
    targetCustomers: 45, noise: 22, noiseSensitivity: 0, draw: 2.2, color: '#7209b7',
  },
  rooftopBar: {
    kind: 'rooftopBar', name: 'Sky Bar', blurb: 'Cocktails with a skyline view. Draws more visitors the higher you build it.',
    category: 'leisure', asset: 'rooftop_bar', tiles: 10, unlockStar: 3, floorRule: 'upper',
    cost: 15_000, upkeep: 14, rent: 220, rentPerCustomer: 2.2, capacity: 16, hours: [16, 24], stayMinutes: 75,
    targetCustomers: 60, noise: 14, noiseSensitivity: 0, draw: 4, drawPerFloor: 0.05, color: '#f4a261',
  },
  carPark: {
    kind: 'carPark', name: 'Car Park', blurb: '40 bays in the basement. Lets workers, residents and visitors drive in. You set the hourly fee (tap it once built).',
    category: 'transit', asset: 'car_park', tiles: 10, unlockStar: 2, floorRule: 'basement',
    cost: 6_000, upkeep: 8, rent: 0, capacity: 40, noise: 4, noiseSensitivity: 0, draw: 1.5, color: '#6b7a8f',
  },
  janitor: {
    kind: 'janitor', name: "Janitor's Room", blurb: 'Base for up to 4 in-house cleaners, cheaper than hiring contract cleaners by the hour. Hire them here and pick their shifts.',
    category: 'services', asset: 'janitor', tiles: 2, unlockStar: 1, floorRule: 'commercial',
    cost: 1_500, upkeep: 3, rent: 0, capacity: 4, noise: 1, noiseSensitivity: 0, draw: 0, color: '#4f9d9a',
  },
  // Optional: on-call crews for emergencies (see data/emergencies.ts). Their pay is in the upkeep.
  maintenance: {
    kind: 'maintenance', name: 'Maintenance Room', blurb: 'Workshop for an on-call crew of 2. When a pipe bursts, a lift jams or the power goes, they get there sooner than call-out services, and for free. At night they service worn lifts so they jam less. Their pay is in the upkeep.',
    category: 'services', asset: 'maintenance', tiles: 3, unlockStar: 2, floorRule: 'commercial',
    cost: 3_000, upkeep: 40, rent: 0, capacity: 2, noise: 2, noiseSensitivity: 0, draw: 0, color: '#d98a3a',
  },
  security: {
    kind: 'security', name: 'Security Office', blurb: 'CCTV room for an on-call team of 2. They tackle kitchen fires with extinguishers and show troublemakers out of your venues, sooner than calling for help, and for free. Their pay is in the upkeep. Handy, never required.',
    category: 'services', asset: 'security', tiles: 3, unlockStar: 2, floorRule: 'commercial',
    cost: 3_000, upkeep: 40, rent: 0, capacity: 2, noise: 0, noiseSensitivity: 0, draw: 0, color: '#3b5b8a',
  },
  securityHq: {
    kind: 'securityHq', name: 'Security HQ', blurb: 'A control room for a team of 4: two watch the camera wall while two patrol your lobbies, shops and venues. Far fewer troublemakers and thefts, and a bigger, faster team when something happens. Their pay is in the upkeep.',
    category: 'services', asset: 'security_hq', tiles: 8, unlockStar: 3, floorRule: 'commercial',
    cost: 24_000, upkeep: 160, rent: 0, capacity: 4, noise: 1, noiseSensitivity: 0, draw: 0, color: '#24365c',
  },
  medicalBay: {
    kind: 'medicalBay', name: 'Medical Bay', blurb: 'A first-aid room with two medics on call, day and night. When someone collapses in a venue, the lobby or by a lift, your medics get there in minutes, for free, instead of waiting for an ambulance. Their pay is in the upkeep.',
    category: 'services', asset: 'medical_bay', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 6_000, upkeep: 70, rent: 0, capacity: 2, noise: 0, noiseSensitivity: 0, draw: 0, color: '#3f9e6b',
  },
  // Hotel (see data/hotel.ts): guests book rooms, check in at a Front Desk, and need their room made up after they leave.
  hotelStandard: {
    kind: 'hotelStandard', name: 'Standard Room', blurb: 'A double bed, a desk and a shower room for 1–2 guests. Guests stay 1–3 nights, eat in your restaurants, and need the room made up after they leave.',
    category: 'hotel', asset: 'hotel_standard', tiles: 4, unlockStar: 3, floorRule: 'upper',
    cost: 4_000, upkeep: 6, rent: 140, capacity: 2, noise: 1, noiseSensitivity: 1.2, draw: 0, color: '#b48ead',
  },
  hotelTwin: {
    kind: 'hotelTwin', name: 'Twin / Family Room', blurb: 'Two beds and a sofa bed for up to 4: friends travelling together and families.',
    category: 'hotel', asset: 'hotel_twin', tiles: 6, unlockStar: 3, floorRule: 'upper',
    cost: 5_500, upkeep: 8, rent: 200, capacity: 4, noise: 2, noiseSensitivity: 1.2, draw: 0, color: '#a07aa0',
  },
  hotelSuite: {
    kind: 'hotelSuite', name: 'Suite', blurb: 'A bedroom, a lounge and a bath with a view for 1–2 guests. Pays the most, and guests expect quiet and good restaurants.',
    category: 'hotel', asset: 'hotel_suite', tiles: 10, unlockStar: 3, floorRule: 'upper',
    cost: 14_000, upkeep: 16, rent: 450, capacity: 2, noise: 1, noiseSensitivity: 1.6, draw: 0, color: '#8a5f94',
  },
  frontDesk: {
    kind: 'frontDesk', name: 'Front Desk', blurb: 'Reception for your hotel: guests check in here when they arrive and check out when they leave. Every hotel needs one, on the ground floor or a sky lobby floor. Two clerks work it day and night; their pay is in the upkeep.',
    category: 'hotel', asset: 'front_desk', tiles: 6, unlockStar: 3, floorRule: 'lobbyLevel',
    cost: 8_000, upkeep: 220, rent: 0, capacity: 2, noise: 2, noiseSensitivity: 0, draw: 0, color: '#c08552',
  },
  linenRoom: {
    kind: 'linenRoom', name: 'Linen Room', blurb: 'Base for up to 4 in-house housekeepers, who make up hotel rooms after guests leave. Cheaper than contract housekeepers by the hour.',
    category: 'hotel', asset: 'linen_room', tiles: 2, unlockStar: 3, floorRule: 'commercial',
    cost: 1_800, upkeep: 4, rent: 0, capacity: 4, noise: 1, noiseSensitivity: 0, draw: 0, color: '#7f9cb0',
  },
  conferenceRoom: {
    kind: 'conferenceRoom', name: 'Conference Room', group: 'Function rooms', blurb: 'A boardroom table for 20. Companies book it for meetings, training days and launches, mostly on weekdays. They want somewhere to eat nearby.',
    category: 'hotel', asset: 'conference_room', tiles: 8, unlockStar: 3, floorRule: 'commercial',
    cost: 12_000, upkeep: 20, rent: 0, capacity: 20, noise: 3, noiseSensitivity: 0, draw: 0, color: '#5c6b8a',
  },
  ballroom: {
    kind: 'ballroom', name: 'Ballroom', group: 'Function rooms', blurb: 'A grand hall for 80, with a stage, a dance floor and a bar. Weddings and galas at weekends, conferences in the week. Guests arrive all at once, and some stay in your hotel.',
    category: 'hotel', asset: 'ballroom', tiles: 20, unlockStar: 3, floorRule: 'commercial',
    cost: 60_000, upkeep: 70, rent: 0, capacity: 80, noise: 12, noiseSensitivity: 0, draw: 0, color: '#b08d57',
  },
  metro: {
    kind: 'metro', name: 'Metro Station', blurb: 'A train every 20 minutes delivers crowds. Big boost to visitors, and big rush-hour surges.',
    category: 'transit', asset: 'metro_station', tiles: 24, unlockStar: 3, floorRule: 'basement',
    cost: 60_000, upkeep: 150, rent: 0, capacity: 0, spend: 0.5, noise: 20, noiseSensitivity: 0, draw: 8, color: '#2fb3a3',
  },
  // Plant rooms: power, water and data for a band of floors around them (see data/utilities.ts for supply and reach).
  substation: {
    kind: 'substation', name: 'Substation', group: 'Plant rooms',
    blurb: 'Transformers and switchgear. Supplies 160 power a day to floors up to 25 above and 25 below it, cheaper than city power. Hums loudly.',
    category: 'utility', asset: 'substation', tiles: 6, unlockStar: 1, floorRule: 'commercial',
    cost: 6_000, upkeep: 22, rent: 0, capacity: 0, noise: 6, noiseSensitivity: 0, draw: 0, color: '#c9a227',
  },
  waterPumps: {
    kind: 'waterPumps', name: 'Water Tanks & Pumps', group: 'Plant rooms',
    blurb: 'Storage tanks and booster pumps. Supplies 120 water a day, pushing it up to 30 floors above and feeding 10 floors below. Noisy.',
    category: 'utility', asset: 'water_pumps', tiles: 6, unlockStar: 1, floorRule: 'commercial',
    cost: 5_000, upkeep: 16, rent: 0, capacity: 0, noise: 8, noiseSensitivity: 0, draw: 0, color: '#3d8fd6',
  },
  commsRoom: {
    kind: 'commsRoom', name: 'Comms Room', group: 'Plant rooms',
    blurb: 'Network switches and fibre. Supplies 140 data a day to floors up to 20 above and 20 below it. Offices hate slow internet.',
    category: 'utility', asset: 'comms_room', tiles: 4, unlockStar: 1, floorRule: 'commercial',
    cost: 5_000, upkeep: 14, rent: 0, capacity: 0, noise: 2, noiseSensitivity: 0, draw: 0, color: '#8a63d2',
  },
  generator: {
    kind: 'generator', name: 'Backup Generator', group: 'Plant rooms',
    blurb: 'A diesel generator that starts by itself when the power fails. In a power cut it keeps up to 8 lift cars running at full speed, for lifts within 30 floors of it. It doesn\'t supply power day to day. Very loud.',
    category: 'utility', asset: 'generator_room', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 7_000, upkeep: 12, rent: 0, capacity: 0, noise: 10, noiseSensitivity: 0, draw: 0, color: '#d39b22',
  },
  // Rubbish (see data/waste.ts): where bags wait for the collection truck each morning.
  binStore: {
    kind: 'binStore', name: 'Bin Store', group: 'Rubbish',
    blurb: 'Big wheelie bins where the tower\'s rubbish waits for the truck that comes every morning. Holds 80 bags, about a day\'s worth for 40 homes. Without enough room, rubbish piles up on the pavement and people grumble. Ground floor or basement.',
    category: 'utility', asset: 'bin_store', tiles: 3, unlockStar: 1, floorRule: 'street',
    cost: 1_500, upkeep: 3, rent: 0, capacity: 0, noise: 2, noiseSensitivity: 0, draw: 0, color: '#4f7a52',
  },
  // Milestone 4: destinations. Attractions draw visitors all day; the Expo Hall and Sky Arena are booked for big events
  // (data/functions.ts), and promoters offer shows (data/events.ts).
  observationDeck: {
    kind: 'observationDeck', name: 'Observation Deck', group: 'Destinations',
    blurb: 'A ticketed viewing deck with telescopes and a souvenir counter. Visitors come all day, and the higher you build it, the more come. Lease it out or run it yourself.',
    category: 'leisure', asset: 'observation_deck', tiles: 12, unlockStar: 4, floorRule: 'upper',
    cost: 40_000, upkeep: 30, rent: 320, rentPerCustomer: 2.5, capacity: 30, hours: [10, 22], stayMinutes: 40,
    targetCustomers: 140, noise: 3, noiseSensitivity: 0, draw: 5, drawPerFloor: 0.06, color: '#7fc8f8',
  },
  skyGarden: {
    kind: 'skyGarden', name: 'Sky Garden', group: 'Destinations',
    blurb: 'Trees, planters and a winding path, free to all. Draws visitors, and homes and offices that can reach it count it as green space. You pay for the gardeners.',
    category: 'leisure', asset: 'sky_garden', tiles: 16, unlockStar: 4, floorRule: 'upper',
    cost: 30_000, upkeep: 45, rent: 0, capacity: 24, hours: [7, 22], stayMinutes: 30,
    noise: 1, noiseSensitivity: 0, draw: 3, drawPerFloor: 0.03, color: '#6fbf73',
  },
  expoHall: {
    kind: 'expoHall', name: 'Expo Hall', group: 'Destinations',
    blurb: 'A hall for trade fairs, careers fairs and fan expos, up to 240 visitors. Organisers book days ahead and pay per visitor; visitors drift in and out all day and eat in your restaurants.',
    category: 'leisure', asset: 'expo_hall', tiles: 30, unlockStar: 4, floorRule: 'commercial',
    cost: 120_000, upkeep: 120, rent: 0, capacity: 240, noise: 8, noiseSensitivity: 0, draw: 0, color: '#c9a24a',
  },
  skyArena: {
    kind: 'skyArena', name: 'Sky Arena', group: 'Destinations',
    blurb: 'An arena for 450: concerts, fight nights, esports finals and comedy galas. Fans arrive together and leave together, so you\'ll need serious lifts. Very loud.',
    category: 'leisure', asset: 'sky_arena', tiles: 40, unlockStar: 4, floorRule: 'upper',
    cost: 250_000, upkeep: 220, rent: 0, capacity: 450, noise: 22, noiseSensitivity: 0, draw: 0, color: '#d4574e',
  },
  // Milestone 5: future transit. Air taxis (data/drones.ts) and cargo tubes (data/cargo.ts); the Maglev Lift is in data/transport.ts.
  dronePort: {
    kind: 'dronePort', name: 'Drone Port',
    blurb: 'An air-taxi terminal with a landing pad on its roof. Air taxis fly visitors straight in from across the city and take them home again, so they skip the lobby and the lifts up. Each passenger pays a landing fee. Needs open sky: nothing can be built above it.',
    category: 'transit', asset: 'drone_port', tiles: 10, unlockStar: 5, floorRule: 'roof',
    cost: 150_000, upkeep: 250, rent: 0, capacity: 0, noise: 12, noiseSensitivity: 0, draw: 0, color: '#8fd3ff',
  },
  cargoHub: {
    kind: 'cargoHub', name: 'Cargo Hub', group: 'Rubbish',
    blurb: 'Pneumatic cargo tubes from the basement to every floor. Rubbish goes down the tubes and is compacted, so every Bin Store holds twice as much, and deliveries for the businesses you run come up by tube, so their stock costs 15% less. One serves the whole tower. Basement only.',
    category: 'utility', asset: 'cargo_hub', tiles: 8, unlockStar: 5, floorRule: 'basement',
    cost: 80_000, upkeep: 120, rent: 0, capacity: 0, noise: 6, noiseSensitivity: 0, draw: 0, color: '#c7a76b',
  },
  // Structure (data/structure.ts): what keeps a tall tower steady.
  outrigger: {
    kind: 'outrigger', name: 'Outrigger Truss', group: 'Structure',
    blurb: 'Giant steel trusses that tie the core to the outer columns. Your tower\'s frame can rise 25 floors above the street, or above an Outrigger Truss, before the floors start to sway and people there grumble. Build one every 25 floors or so. Its floor becomes a plant floor: Substations, Water Tanks & Pumps and Comms Rooms on it supply a quarter more and reach 5 floors further.',
    category: 'utility', asset: 'outrigger', tiles: 4, unlockStar: 2, floorRule: 'upper',
    cost: 15_000, upkeep: 5, rent: 0, capacity: 0, noise: 1, noiseSensitivity: 0, draw: 0, color: '#e0b43a',
  },
  windDamper: {
    kind: 'windDamper', name: 'Wind Damper', group: 'Structure',
    blurb: 'A huge steel ball hung on cables near the top, swinging against the wind to hold the tower still. A tower over 60 floors needs one within 15 floors of its top, or the floors above 60 sway in the wind (badly in storms, when the lifts up there also slow down).',
    category: 'utility', asset: 'wind_damper', tiles: 6, unlockStar: 4, floorRule: 'upper',
    cost: 120_000, upkeep: 40, rent: 0, capacity: 0, noise: 2, noiseSensitivity: 0, draw: 0, color: '#9aa6b2',
  },
  // Milestone 6: the twin tower (data/twin.ts)
  skyLink: {
    kind: 'skyLink', name: 'Sky Link',
    blurb: 'A covered link to another tower on your site (Site → Add a tower). Nobody actually walks across: the other tower\'s shops, cafés, gyms and green space count as in reach for this tower\'s people, with the crossing time added (further apart takes longer). Tap it to pick which tower it goes to.',
    category: 'core', asset: 'sky_bridge_segment', tiles: 2, unlockStar: 3, floorRule: 'upper',
    cost: 25_000, upkeep: 40, rent: 0, capacity: 0, noise: 0, noiseSensitivity: 0, draw: 0, color: '#9fd8ff',
  },
  // connections & depth round: the walkway under the lawn (data/site.ts)
  concourse: {
    kind: 'concourse', name: 'Underground Concourse',
    blurb: 'A bright walkway under the lawn to another tower on your site, on any basement floor. Moving walkways and no weather, so the other tower\'s shops, cafés, gyms and green space count for more than the walk across the lawn. It shares stations and parking too: if this tower has no Metro Station or Car Park and the other one does, people arrive and leave through the concourse. Tap it to pick which tower it goes to.',
    category: 'core', asset: 'concourse', tiles: 8, unlockStar: 3, floorRule: 'basement',
    cost: 40_000, upkeep: 60, rent: 0, capacity: 0, noise: 2, noiseSensitivity: 0, draw: 0, color: '#9fc4d8',
  },
  skyBridge: {
    kind: 'skyBridge', name: 'Sky Bridge',
    blurb: 'A glass walkway across the open air between your twin towers. Paint it across the whole gap on a floor and people can walk from one tower to the other there. To start a twin tower, lay Empty Floor at least 6 tiles away from your tower, on floor 1 or higher.',
    category: 'core', asset: 'sky_bridge_segment', tiles: 1, paint: true, unlockStar: 5, floorRule: 'bridge',
    cost: 3_000, upkeep: 4, rent: 0, capacity: 0, noise: 0, noiseSensitivity: 0, draw: 0, color: '#bfe6ff',
  },
  skyPavilion: {
    kind: 'skyPavilion', name: 'Sky Pavilion', group: 'Destinations',
    blurb: 'A sculptural glass crown for the very top of your tower: a viewing lounge and bar that makes the skyline yours. A landmark that draws visitors from all over the city, more the higher it is, and the landmark Icon (★6) asks for. Needs open sky: nothing can be built above it.',
    category: 'leisure', asset: 'sky_pavilion', tiles: 20, unlockStar: 5, floorRule: 'roof',
    cost: 400_000, upkeep: 260, rent: 1_400, rentPerCustomer: 4, capacity: 60, hours: [10, 24], stayMinutes: 60,
    targetCustomers: 260, noise: 6, noiseSensitivity: 0, draw: 12, drawPerFloor: 0.04, color: '#e9d8a6',
  },
  // Milestone 8: outdoors. Open to the sky, so the season and the weather matter (OUTDOOR in data/seasons.ts):
  // busier in summer, quieter in winter, shut in storms. The plaza is the ground floor beside the tower;
  // terraces and rooftop rooms go on any roof or setback. The 3 floors above them stay empty (data/clearance.ts).
  pocketPark: {
    kind: 'pocketPark', name: 'Pocket Park', group: 'Outdoors', outdoor: true,
    blurb: 'A patch of lawn, trees and benches on the street beside your tower, free to all. Homes and offices nearby count it as green space, and passers-by stop in. Ground floor, out in the open: the 3 floors above it stay empty, but you can build over it higher up. You pay for the gardener.',
    category: 'leisure', asset: 'pocket_park', tiles: 6, unlockStar: 1, floorRule: 'plaza',
    cost: 2_500, upkeep: 10, rent: 0, capacity: 14, hours: [6, 22], stayMinutes: 20,
    noise: 1, noiseSensitivity: 0, draw: 0.6, color: '#7cc576',
  },
  marketStalls: {
    kind: 'marketStalls', name: 'Market Stalls', group: 'Outdoors', outdoor: true,
    blurb: 'Three stalls under striped awnings selling fruit, flowers and street food on the plaza beside your tower. Counts as groceries and shops for the tower. Busy at weekends and in summer, quiet in the rain. Ground floor, out in the open.',
    category: 'retail', asset: 'market_stalls', tiles: 6, unlockStar: 1, floorRule: 'plaza',
    cost: 2_800, upkeep: 3, rent: 45, rentPerCustomer: 0.8, capacity: 12, hours: [8, 18], stayMinutes: 15,
    targetCustomers: 45, noise: 6, noiseSensitivity: 0, draw: 1.4, color: '#e9a23b',
  },
  terraceCafe: {
    kind: 'terraceCafe', name: 'Terrace Café', group: 'Outdoors', outdoor: true,
    blurb: 'Bistro tables under parasols on a roof terrace, with a coffee cart. Lovely in summer, quiet in winter, and empty in the rain. Build it on any roof or setback: it needs open sky, so the 3 floors above it stay empty. Draws more visitors the higher it is.',
    category: 'food', asset: 'terrace_cafe', tiles: 6, unlockStar: 2, floorRule: 'roof',
    cost: 4_500, upkeep: 4, rent: 55, rentPerCustomer: 1.1, capacity: 12, hours: [8, 21], stayMinutes: 40,
    targetCustomers: 35, noise: 8, noiseSensitivity: 0, draw: 1.4, drawPerFloor: 0.04, color: '#d98b5f',
  },
  terraceGarden: {
    kind: 'terraceGarden', name: 'Terrace Garden', group: 'Outdoors', outdoor: true,
    blurb: 'Raised planters, a pergola and sun loungers on a roof terrace, free to all. Homes and offices that can reach it count it as green space. Needs open sky (the 3 floors above it stay empty): build it on a roof or setback. You pay for the gardener.',
    category: 'leisure', asset: 'terrace_garden', tiles: 6, unlockStar: 2, floorRule: 'roof',
    cost: 5_000, upkeep: 16, rent: 0, capacity: 12, hours: [7, 21], stayMinutes: 25,
    noise: 1, noiseSensitivity: 0, draw: 0.8, drawPerFloor: 0.03, color: '#5fae6b',
  },
  rooftopPool: {
    kind: 'rooftopPool', name: 'Rooftop Pool', group: 'Outdoors', outdoor: true,
    blurb: 'A pool with a view, sun loungers and a cabana bar. Packed in summer (even more in a heatwave), and closed all winter. Counts as a gym for the tower. Needs open sky (the 3 floors above it stay empty): build it on a roof. Draws more visitors the higher it is.',
    category: 'leisure', asset: 'rooftop_pool', tiles: 14, unlockStar: 3, floorRule: 'roof',
    cost: 22_000, upkeep: 20, rent: 170, rentPerCustomer: 1.4, capacity: 28, hours: [8, 21], stayMinutes: 75,
    targetCustomers: 70, noise: 10, noiseSensitivity: 0, draw: 3.5, drawPerFloor: 0.04, color: '#4cc3e0',
  },
  openAirCinema: {
    kind: 'openAirCinema', name: 'Open-Air Cinema', group: 'Outdoors', outdoor: true,
    blurb: 'A big screen, deck chairs and string lights on the roof: one film every evening. A summer favourite; rain or snow cancels the show. Needs open sky (the 3 floors above it stay empty): build it on a roof.',
    category: 'leisure', asset: 'open_air_cinema', tiles: 16, unlockStar: 3, floorRule: 'roof',
    cost: 16_000, upkeep: 12, rent: 150, rentPerCustomer: 0.9, capacity: 36, hours: [19, 24], stayMinutes: 120,
    targetCustomers: 80, noise: 12, noiseSensitivity: 0, draw: 3, drawPerFloor: 0.03, color: '#6a5acd',
  },
  // Milestone 9: pets. Places for dogs to go (the tower runs them, free to use), and pet businesses.
  // Only pet owners use them; you need them for a Pet-Friendly Certificate (data/pets.ts).
  petRelief: {
    kind: 'petRelief', name: 'Pet Relief Room', group: 'Pets',
    blurb: 'A little turfed room with a hydrant, bags and a wash-down hose, so dogs don\'t have to go all the way down to the street. Dog owners walk their dogs here morning and evening; without somewhere in reach, there are accidents in the corridors. Counts toward a Pet-Friendly Certificate. You pay for the cleaning.',
    category: 'services', asset: 'pet_relief', tiles: 2, unlockStar: 2, floorRule: 'commercial',
    cost: 1_800, upkeep: 6, rent: 0, capacity: 3, hours: [5, 24], stayMinutes: 8,
    noise: 3, noiseSensitivity: 0, draw: 0, color: '#9ccf6a',
  },
  stableBlock: {
    kind: 'stableBlock', name: 'Stable Block', group: 'Racing', outdoor: true,
    blurb: 'Stalls for up to 3 racehorses, a tack room and a sand paddock, on the street beside your tower. Buy horses at the auction, train them and race them up the leagues in the Racing panel. Ground floor, out in the open.',
    category: 'leisure', asset: 'stable_block', tiles: 10, unlockStar: 3, floorRule: 'plaza',
    cost: 60_000, upkeep: 80, rent: 0, capacity: 3,
    noise: 2, noiseSensitivity: 0, draw: 0, color: '#a8763e',
  },
  dogRun: {
    kind: 'dogRun', name: 'Dog Run', group: 'Pets', outdoor: true,
    blurb: 'A fenced run with turf, agility jumps, a tunnel and a water fountain, free to all dog owners. Dogs walked here are happy dogs. Build it on the street plaza or any roof: it needs open sky. Counts toward a Pet-Friendly Certificate (Gold needs one). Busier in summer, shut in storms.',
    category: 'leisure', asset: 'dog_run', tiles: 8, unlockStar: 2, floorRule: 'open',
    cost: 4_000, upkeep: 12, rent: 0, capacity: 10, hours: [6, 22], stayMinutes: 20,
    noise: 8, noiseSensitivity: 0, draw: 0, color: '#a3c45a',
  },
  petShop: {
    kind: 'petShop', name: 'Pet Shop', group: 'Pets',
    blurb: 'Pet food, toys, beds and a fish-tank wall. Pet owners in the tower shop here, and so do pet owners from the neighbourhood. Counts toward a Pet-Friendly Certificate.',
    category: 'retail', asset: 'pet_shop', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 3_000, upkeep: 4, rent: 60, rentPerCustomer: 1.1, capacity: 6, hours: [9, 20], stayMinutes: 12,
    targetCustomers: 25, noise: 3, noiseSensitivity: 0, draw: 0.5, color: '#f2a541',
  },
  vet: {
    kind: 'vet', name: 'Vet Clinic', group: 'Pets',
    blurb: 'Check-ups, jabs and the odd swallowed sock. Few customers, but each pays well. Pet owners want one nearby. Counts toward a Pet-Friendly Certificate.',
    category: 'services', asset: 'vet', tiles: 4, unlockStar: 2, floorRule: 'commercial',
    cost: 5_500, upkeep: 6, rent: 95, rentPerCustomer: 2.2, capacity: 5, hours: [8, 19], stayMinutes: 30,
    targetCustomers: 16, noise: 4, noiseSensitivity: 0, draw: 0.2, color: '#4fb0a5',
  },
  groomer: {
    kind: 'groomer', name: 'Pet Groomer', group: 'Pets',
    blurb: 'Baths, trims and bows. A treat for pampered pets, and a Gold certificate needs one.',
    category: 'services', asset: 'pet_groomer', tiles: 3, unlockStar: 3, floorRule: 'commercial',
    cost: 3_800, upkeep: 4, rent: 70, rentPerCustomer: 1.8, capacity: 4, hours: [9, 19], stayMinutes: 40,
    targetCustomers: 14, noise: 5, noiseSensitivity: 0, draw: 0.4, color: '#e48fb5',
  },
  // ── Milestone 10: kids (the school run, the holidays and play: data/kids.ts) ──
  school: {
    kind: 'school', name: 'Tower School', group: 'Kids',
    blurb: 'A primary school for the tower\'s kids: classrooms, a reading corner and a little gym. On school days the kids from the tower\'s family homes come here instead of trekking to a school in town, and stay until 15:30. Families love a short school run. Shut for the summer holidays. Noisy at drop-off!',
    category: 'services', asset: 'tower_school', tiles: 12, unlockStar: 3, floorRule: 'commercial',
    cost: 16_000, upkeep: 14, rent: 160, rentPerCustomer: 2.5, capacity: 30, hours: [7, 15.5], weekdaysOnly: true, termOnly: true, stayToClose: true,
    targetCustomers: 18, noise: 9, noiseSensitivity: 0, draw: 0, color: '#4fa3e0',
  },
  kidsClub: {
    kind: 'kidsClub', name: 'Kids\' Club', group: 'Kids',
    blurb: 'Games, crafts and homework help. Kids whose grown-ups all work outside the tower come here after school until a parent is home, and in the summer holidays it runs a day camp. Working families are glad of one.',
    category: 'services', asset: 'kids_club', tiles: 6, unlockStar: 2, floorRule: 'commercial',
    cost: 5_500, upkeep: 6, rent: 90, rentPerCustomer: 2, capacity: 14, hours: [8, 18.5], weekdaysOnly: true, stayToClose: true,
    targetCustomers: 5, noise: 8, noiseSensitivity: 0, draw: 0, color: '#ff9f43',
  },
  playground: {
    kind: 'playground', name: 'Playground', group: 'Kids', outdoor: true,
    blurb: 'Slide, swings, a climbing frame and a sandpit, free for the tower\'s kids. They come after school, at weekends and all summer long. Without somewhere to play, kids get bored in the summer holidays. Build it on the street plaza or any roof: it needs open sky. Shut in storms.',
    category: 'leisure', asset: 'playground', tiles: 8, unlockStar: 1, floorRule: 'open',
    cost: 3_000, upkeep: 8, rent: 0, capacity: 12, hours: [8, 20], stayMinutes: 45,
    noise: 10, noiseSensitivity: 0, draw: 0, color: '#ffd23f',
  },
};

export const ROOM_ORDER: RoomKind[] = [
  'lobby', 'officeSmall', 'office', 'officeExec', 'coworking', 'officeHq', 'aptStudio', 'apt1Bed', 'apartment', 'apt3Bed', 'penthouse',
  'frontDesk', 'hotelStandard', 'hotelTwin', 'hotelSuite', 'linenRoom', 'conferenceRoom', 'ballroom',
  'cafe', 'bakery', 'bubbleTea', 'dessertParlour', 'taqueria', 'fastFood', 'noodleBar', 'foodCourt',
  'curryHouse', 'thaiKitchen', 'restaurant', 'trattoria', 'dimSum', 'sushiBar', 'steakhouse', 'koreanBbq', 'fineDining', 'bar',
  'florist', 'convenience', 'shop', 'beautyStore', 'toyStore', 'bookshop', 'pharmacy', 'sportsStore', 'electronics', 'jewellery', 'supermarket', 'departmentStore',
  'marketStalls', 'terraceCafe', 'petShop',
  'laundromat', 'janitor', 'maintenance', 'security', 'securityHq', 'medicalBay', 'salon', 'gym', 'clinic', 'daycare', 'kidsClub', 'school', 'spa',
  'petRelief', 'vet', 'groomer',
  'arcade', 'karaoke', 'rooftopBar', 'cinema',
  'pocketPark', 'terraceGarden', 'rooftopPool', 'openAirCinema', 'dogRun', 'playground', 'stableBlock',
  'observationDeck', 'skyGarden', 'expoHall', 'skyArena', 'skyPavilion',
  'skyLobby', 'skyBridge', 'skyLink', 'concourse', 'carPark', 'metro', 'dronePort',
  'substation', 'waterPumps', 'commsRoom', 'generator', 'binStore', 'cargoHub',
  'outrigger', 'windDamper',
];

/** Shops, cafés, restaurants, gyms, cinemas …: anything with opening hours that customers visit. */
export const isVenue = (k: RoomKind) => ROOMS[k].hours !== undefined;
/** Homes (residents live there) and offices (workers commute in). */
export const isHome = (k: RoomKind) => ROOMS[k].category === 'living';
export const isOffice = (k: RoomKind) => ROOMS[k].category === 'work';
export const isTenantRoom = (k: RoomKind) => isHome(k) || isOffice(k);
export const isHall = (k: RoomKind) => k === 'lobby' || k === 'skyLobby';
/** Hotel rooms guests stay in (not the Front Desk or Linen Room). */
export const isHotelRoom = (k: RoomKind) => k === 'hotelStandard' || k === 'hotelTwin' || k === 'hotelSuite';
/** Conference Room, Ballroom, Expo Hall and Sky Arena: booked by groups for events (see data/functions.ts). */
export const isFunctionRoom = (k: RoomKind) => k === 'conferenceRoom' || k === 'ballroom' || k === 'expoHall' || k === 'skyArena';
/** The big event venues (Milestone 4): one of them is needed for ★5. */
export const isEventVenue = (k: RoomKind) => k === 'expoHall' || k === 'skyArena';
/** Needs open sky above it (a landing pad, the glass crown, terraces, the plaza): see skyClearance. */
export const needsSky = (k: RoomKind) => ROOMS[k].floorRule === 'roof' || ROOMS[k].floorRule === 'plaza' || ROOMS[k].floorRule === 'open';
/**
 * Empty floors a room needs above it (data/clearance.ts): 0 for indoor rooms, CLEARANCE.FLOORS for
 * outdoor rooms (floors can be built higher up), Infinity for the Drone Port and Sky Pavilion.
 */
export const skyClearance = (k: RoomKind): number => (!needsSky(k) ? 0 : CLEARANCE.FULL_SKY.includes(k) ? Infinity : CLEARANCE.FLOORS);
/** Open to the weather (terraces, the plaza, rooftop rooms). */
export const isOutdoor = (k: RoomKind) => !!ROOMS[k].outdoor;
/** Free green space the tower runs itself (Sky Garden, Pocket Park, Terrace Garden). */
export const isGreenSpace = (k: RoomKind) => k === 'skyGarden' || k === 'pocketPark' || k === 'terraceGarden';
/** Places for dogs to go (the tower runs them, free to use): see data/pets.ts. */
export const isPetSpot = (k: RoomKind) => k === 'petRelief' || k === 'dogRun';
/** Attractions: free-standing draws for visitors. */
export const isAttraction = (k: RoomKind) => k === 'observationDeck' || k === 'skyGarden' || k === 'skyPavilion';
/** Back-of-house rooms: only staff need to get there, so a Service Lift alone is enough to reach them. */
export const isBackOfHouse = (k: RoomKind) => k === 'janitor' || k === 'linenRoom' || k === 'maintenance' || k === 'security' || k === 'securityHq' || k === 'medicalBay' || isPlant(k);
/** Plant rooms: substations, pumps, comms rooms (see data/utilities.ts), and Bin Stores (data/waste.ts). */
export const isPlant = (k: RoomKind) => ROOMS[k].category === 'utility';
/** Rooms that join this tower to another on the site (data/site.ts): tap one to pick which tower. */
export const isTowerLink = (k: RoomKind) => k === 'skyLink' || k === 'concourse';
/** Rooms the tower runs itself (no tenants, never for lease). */
export const isOperated = (k: RoomKind) => k === 'stableBlock' || isHall(k) || isEventVenue(k) || isGreenSpace(k) || isPetSpot(k) || k === 'playground' || k === 'skyBridge' || k === 'skyLink' || k === 'concourse' || k === 'carPark' || k === 'metro' || k === 'dronePort' || k === 'janitor' || k === 'maintenance' || k === 'security' || k === 'securityHq' || k === 'medicalBay' || ROOMS[k].category === 'hotel' || ROOMS[k].category === 'utility';
