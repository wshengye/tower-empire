/**
 * UPGRADES — add-on renovations you can buy for a room.
 *
 * Two lists:
 *  - SHARED: the general ones, offered to every home, every office, every food place, every shop or
 *    every other venue (`for`).
 *  - BY_KIND: each kind of room's own upgrades, 2–3 a kind (a Café's espresso machine, a Car Park's
 *    car stackers, a Substation's bigger transformer …). Their ids are `kind.name`, e.g. 'cafe.espresso'.
 *
 * When they install: quick jobs any time. Big jobs need homes, offices and leased shops empty (no
 * tenant), a business you run closed, a hotel room with no guests staying, and a function room with
 * no event today. Rooms the tower runs itself (plant rooms, staff rooms, transit, links, parks) take
 * big jobs any time: the crew works around them.
 * `star` (optional): the upgrade opens at that star rank.
 *
 * Effects (leave out what an upgrade doesn't change). Shares are fractions: 0.05 = +5%.
 *   rent      share of rent (homes, offices, leased shops and venues)
 *   sat       happiness points: the tenant's; customers' at a business you run; guests' in a hotel
 *             room (more bookings, better reviews); organisers' in a function room (more bookings)
 *   noise     multiplies the noise that reaches the room (0.5 = half)
 *   speed     share: a business you run serves faster; staff based in a Janitor's Room, Linen Room,
 *             Maintenance Room, Security Office, Security HQ or Medical Bay work faster; a Front Desk
 *             checks guests in faster
 *   price     share: what the room charges. A business you run (customers accept higher prices), a
 *             hotel room's nightly rate, a function room's fee, Metro tickets, air-taxi fares.
 *             A leased shop's tenant pays it as rent instead.
 *   footfall  share: how many customers choose the place
 *   quality   food quality points (cafés, restaurants, bars: the Brass Spoon Guide judges this)
 *   draw      share: visitors the room brings to the tower (venues with a pull, the Metro Station,
 *             the Car Park and the Drone Port)
 *   cap       share: how many it holds at once (customers, seats, places, bays, guests, air-taxi seats)
 *   output    share: what a plant room supplies (power, water, data), the lift cars a Backup
 *             Generator keeps going, the bags a Bin Store holds, a Cargo Hub's savings
 *   reach     share: the place counts as nearer for homes, offices and hotel rooms (route time ÷
 *             (1 + reach)); for a Sky Link or Underground Concourse, the crossing is quicker
 *   weather   share of an outdoor place's bad-weather or quiet-season loss won back (0.5 = half)
 *   safety    share: a Security HQ cuts bar trouble and thefts this much more
 *   tiring    share: a Stable Block's horses tire this much less from hard work (data/racing.ts)
 *   injury    share: … get hurt this much less often
 *   heal      share: … heal this much sooner when hurt
 *   allWeather  1: hard work goes ahead in storms and snow
 *   upkeep    extra running cost a day ($); below 0 saves that much
 *
 * `look`: what you see in the room once it's in (render/upgradefx.ts): potted plants, warm pendant
 * lights, a wall screen, framed art, a neon strip, an equipment rack, a canopy or a fountain.
 */
import { ROOMS, isOperated, type RoomKind } from './rooms';

export type UpgradeFor = 'home' | 'office' | 'food' | 'shop' | 'venue';
export type UpgradeLook = 'plants' | 'lights' | 'screen' | 'art' | 'neon' | 'tech' | 'canopy' | 'fountain';

export interface UpgradeEffects {
  rent?: number;
  sat?: number;
  noise?: number;
  speed?: number;
  price?: number;
  footfall?: number;
  quality?: number;
  draw?: number;
  cap?: number;
  output?: number;
  reach?: number;
  weather?: number;
  safety?: number;
  tiring?: number;
  injury?: number;
  heal?: number;
  allWeather?: number;
}

export interface UpgradeDef extends UpgradeEffects {
  id: string;
  name: string;
  blurb: string;
  /** Shared upgrades: the groups of rooms that get it. */
  for?: UpgradeFor[];
  /** A kind's own upgrade: the kind (set from BY_KIND). */
  kind?: RoomKind;
  cost: number;
  /** Extra running cost per day (below 0: a saving). */
  upkeep: number;
  big: boolean;
  /** Opens at this star rank. */
  star?: number;
  look?: UpgradeLook;
}

/** Keys that add up over a room's upgrades (noise multiplies instead: see sim/upgrades.ts). */
export type BonusKey = Exclude<keyof UpgradeEffects, 'noise'> | 'upkeep';

// ───────────────────────── shared ─────────────────────────
const SHARED: UpgradeDef[] = [
  { id: 'smartHome', name: 'Smart home', blurb: 'App-controlled lights, heating and locks.', for: ['home'], cost: 600, upkeep: 0.5, big: false, sat: 3, rent: 0.03 },
  { id: 'soundproofing', name: 'Soundproofing', blurb: 'Halves the noise from neighbours.', for: ['home', 'office'], cost: 900, upkeep: 0, big: false, noise: 0.5 },
  { id: 'kitchen', name: 'Designer kitchen', blurb: 'Stone worktops and new appliances.', for: ['home'], cost: 1_800, upkeep: 0.5, big: true, sat: 4, rent: 0.06 },
  { id: 'bathroom', name: 'Spa bathroom', blurb: 'Rain shower and heated floors.', for: ['home'], cost: 1_500, upkeep: 0.5, big: true, sat: 3, rent: 0.05 },
  { id: 'fibre', name: 'Fibre internet', blurb: 'Gigabit connection and fast Wi-Fi.', for: ['office'], cost: 800, upkeep: 1, big: false, sat: 5, rent: 0.04 },
  { id: 'ergonomic', name: 'Ergonomic fit-out', blurb: 'Standing desks and proper chairs.', for: ['office'], cost: 1_600, upkeep: 0.5, big: true, sat: 5, rent: 0.03 },
  { id: 'meetingSuite', name: 'Meeting suite', blurb: 'Video-call rooms and a pantry.', for: ['office'], cost: 2_200, upkeep: 1, big: true, sat: 3, rent: 0.07 },
  { id: 'fastPay', name: 'Contactless tills', blurb: 'Faster checkout: staff serve 8% more customers.', for: ['food', 'shop', 'venue'], cost: 400, upkeep: 0.5, big: false, speed: 0.08 },
  { id: 'decor', name: 'Interior redesign', blurb: 'Lighting and décor: customers accept 5% higher prices, tenants pay 5% more rent.', for: ['food', 'shop', 'venue'], cost: 1_500, upkeep: 0.5, big: true, price: 0.05, rent: 0.05, sat: 3, look: 'lights' },
  { id: 'kitchenPro', name: 'Pro kitchen', blurb: 'Better equipment: staff serve 20% more customers.', for: ['food'], cost: 2_000, upkeep: 1.5, big: true, speed: 0.2 },
  { id: 'windows', name: 'Display windows', blurb: 'Eye-catching displays draw 10% more shoppers.', for: ['shop'], cost: 700, upkeep: 0.5, big: false, footfall: 0.1 },
];

// ───────────────────────── each kind's own ─────────────────────────
// Rough sizes: quick jobs cost 10–30% of the room, big ones 30–70%. Lobbies and sky lobbies have
// their looks and features instead (data/lobby.ts); Sky Bridges are just floor.
type Own = Omit<UpgradeDef, 'kind' | 'for'>;
const BY_KIND: Partial<Record<RoomKind, Own[]>> = {
  // ── homes ──
  aptStudio: [
    { id: 'murphyBed', name: 'Fold-away bed', blurb: 'A wall bed that folds up into a sofa: the studio feels twice the size.', cost: 700, upkeep: 0, big: true, sat: 3, rent: 0.04 },
    { id: 'storageWall', name: 'Storage wall', blurb: 'Floor-to-ceiling cupboards with a fold-down desk.', cost: 350, upkeep: 0, big: false, sat: 2, rent: 0.02 },
  ],
  apt1Bed: [
    { id: 'homeOffice', name: 'Home office nook', blurb: 'A desk, good light and a door that shuts, for working from home.', cost: 800, upkeep: 0, big: true, sat: 3, rent: 0.04 },
    { id: 'wardrobe', name: 'Walk-in wardrobe', blurb: 'The box room becomes a dressing room.', cost: 900, upkeep: 0, big: true, rent: 0.05 },
    { id: 'blinds', name: 'Blackout blinds', blurb: 'Proper sleep, even in midsummer.', cost: 250, upkeep: 0, big: false, sat: 2 },
  ],
  apartment: [
    { id: 'openPlan', name: 'Open-plan living', blurb: 'The kitchen knocked through to the living room.', cost: 1_100, upkeep: 0, big: true, sat: 3, rent: 0.05 },
    { id: 'ensuite', name: 'Second bathroom', blurb: 'An en-suite: no more queue in the morning.', cost: 1_300, upkeep: 0.5, big: true, sat: 4, rent: 0.04 },
    { id: 'planters', name: 'Window planters', blurb: 'Herbs and flowers in boxes along the glass.', cost: 300, upkeep: 0.5, big: false, sat: 2, look: 'plants' },
  ],
  apt3Bed: [
    { id: 'bunkRoom', name: "Kids' bunk room", blurb: 'Bunks, a play mat and a reading corner.', cost: 1_200, upkeep: 0, big: true, sat: 5 },
    { id: 'utility', name: 'Utility room', blurb: 'Washer, dryer and a boot rack, out of the way.', cost: 1_100, upkeep: 0.5, big: true, sat: 3, rent: 0.03 },
    { id: 'childSafe', name: 'Child-safe fittings', blurb: 'Window locks, socket covers and soft corners.', cost: 400, upkeep: 0, big: false, sat: 2 },
  ],
  penthouse: [
    { id: 'plungePool', name: 'Plunge pool', blurb: 'A heated pool on the private terrace.', cost: 6_000, upkeep: 3, big: true, star: 3, sat: 4, rent: 0.1 },
    { id: 'wineCellar', name: 'Wine cellar', blurb: 'A climate-controlled cellar with a tasting table.', cost: 3_500, upkeep: 1, big: true, rent: 0.06 },
    { id: 'butler', name: 'Butler service', blurb: 'A butler on call for shopping, dry cleaning and dinner parties.', cost: 1_500, upkeep: 8, big: false, sat: 6, rent: 0.05, look: 'art' },
  ],

  // ── offices ──
  officeSmall: [
    { id: 'phoneBooth', name: 'Phone booths', blurb: 'Soundproof booths for calls.', cost: 500, upkeep: 0, big: false, sat: 3, noise: 0.8 },
    { id: 'glassFront', name: 'Glass frontage', blurb: "Frosted glass walls with the company's name.", cost: 450, upkeep: 0, big: false, rent: 0.03, sat: 1 },
  ],
  office: [
    { id: 'breakout', name: 'Breakout lounge', blurb: 'Sofas, a games table and a coffee machine.', cost: 1_300, upkeep: 0.5, big: true, sat: 4, rent: 0.02, look: 'plants' },
    { id: 'deskBooking', name: 'Desk booking', blurb: 'Book a desk from your phone: the floor fits more people.', cost: 600, upkeep: 0.5, big: false, rent: 0.04 },
  ],
  officeExec: [
    { id: 'boardroom', name: 'Boardroom', blurb: 'A long table, a big screen and a city view.', cost: 2_500, upkeep: 0.5, big: true, rent: 0.07, look: 'screen' },
    { id: 'execWash', name: 'Executive washroom', blurb: 'Marble, a shower and fresh towels.', cost: 1_800, upkeep: 0.5, big: true, sat: 4, rent: 0.03 },
    { id: 'artWorks', name: 'Art collection', blurb: 'Original paintings in reception.', cost: 900, upkeep: 0, big: false, sat: 2, rent: 0.02, look: 'art' },
  ],
  coworking: [
    { id: 'barista', name: "Members' coffee bar", blurb: 'A barista on the house every morning.', cost: 2_400, upkeep: 2, big: true, sat: 4, rent: 0.05, look: 'lights' },
    { id: 'podcast', name: 'Podcast studio', blurb: 'A soundproofed booth with mics; members book it by the hour.', cost: 2_200, upkeep: 0.5, big: true, rent: 0.06, noise: 0.8 },
    { id: 'events', name: 'Event nights', blurb: 'Talks and drinks on Thursdays; members bring friends.', cost: 600, upkeep: 1, big: false, sat: 3, rent: 0.02 },
  ],
  officeHq: [
    { id: 'companyGym', name: 'Company gym', blurb: 'Showers, weights and a spin room for staff.', cost: 5_000, upkeep: 3, big: true, star: 3, sat: 6 },
    { id: 'screenWall', name: 'Screen wall', blurb: 'A wall of live dashboards.', cost: 4_500, upkeep: 1, big: true, rent: 0.08, look: 'screen' },
    { id: 'reception', name: 'Branded reception', blurb: 'The logo in lights and a living wall behind the desk.', cost: 1_800, upkeep: 1, big: false, rent: 0.03, sat: 2, look: 'plants' },
  ],

  // ── food ──
  cafe: [
    { id: 'espresso', name: 'Specialty espresso machine', blurb: 'A twin-group machine and single-origin beans.', cost: 500, upkeep: 0.5, big: false, quality: 5, price: 0.03 },
    { id: 'windowBar', name: 'Window bar', blurb: 'Stools along the glass for people-watching: more seats.', cost: 900, upkeep: 0, big: true, cap: 0.3, footfall: 0.04 },
  ],
  restaurant: [
    { id: 'openKitchen', name: 'Open kitchen', blurb: 'Diners watch the chefs at work.', cost: 2_500, upkeep: 1, big: true, quality: 5, footfall: 0.05 },
    { id: 'wineList', name: 'Wine list', blurb: 'A proper list, with a few bottles by the glass.', cost: 900, upkeep: 1, big: false, price: 0.06 },
    { id: 'privateRoom', name: 'Private dining room', blurb: 'A room for birthdays and business dinners.', cost: 2_200, upkeep: 0.5, big: true, cap: 0.2, price: 0.02 },
  ],
  foodCourt: [
    { id: 'kiosks', name: 'Self-order kiosks', blurb: 'Order on a screen, collect at the counter.', cost: 1_800, upkeep: 1, big: false, speed: 0.15, look: 'screen' },
    { id: 'seatingIsland', name: 'Seating island', blurb: 'A central island of tables among the plants.', cost: 4_000, upkeep: 1, big: true, cap: 0.3, look: 'plants' },
  ],
  bakery: [
    { id: 'deckOven', name: 'Stone deck oven', blurb: 'Crustier loaves, baked through the day.', cost: 1_200, upkeep: 1, big: true, quality: 6 },
    { id: 'coffeeCounter', name: 'Morning coffee counter', blurb: 'Coffee to go with the croissants.', cost: 500, upkeep: 0.5, big: false, footfall: 0.08 },
  ],
  bubbleTea: [
    { id: 'orderAhead', name: 'Order-ahead app', blurb: 'Order on the way and skip the queue.', cost: 350, upkeep: 0.5, big: false, speed: 0.15 },
    { id: 'neonSign', name: 'Neon sign', blurb: 'A glowing sign people stop to photograph.', cost: 400, upkeep: 0.5, big: false, footfall: 0.08, look: 'neon' },
  ],
  noodleBar: [
    { id: 'handPull', name: 'Hand-pulled noodle station', blurb: 'The chef stretches noodles in the window.', cost: 1_800, upkeep: 0.5, big: true, quality: 5, footfall: 0.05 },
    { id: 'counterStools', name: 'Counter stools', blurb: 'Slurp at the counter: more seats.', cost: 600, upkeep: 0, big: false, cap: 0.25 },
  ],
  fastFood: [
    { id: 'orderScreens', name: 'Order screens', blurb: 'Touch screens by the door: no queue at the till.', cost: 800, upkeep: 0.5, big: false, speed: 0.15, look: 'screen' },
    { id: 'fryerLine', name: 'Double fryer line', blurb: 'Two lines of fryers for the lunch rush.', cost: 1_800, upkeep: 1, big: true, speed: 0.2 },
  ],
  fineDining: [
    { id: 'chefsTable', name: "Chef's table", blurb: 'Six seats by the pass for the tasting menu.', cost: 6_000, upkeep: 1, big: true, star: 3, price: 0.08, quality: 4 },
    { id: 'sommelier', name: 'Sommelier', blurb: 'Wine pairings poured at the table.', cost: 2_500, upkeep: 6, big: false, price: 0.06, quality: 2 },
    { id: 'chandelier', name: 'Crystal lighting', blurb: 'Low light, crystal and linen.', cost: 3_500, upkeep: 1, big: true, price: 0.04, sat: 3, look: 'lights' },
  ],
  curryHouse: [
    { id: 'tandoor', name: 'Tandoor oven', blurb: 'Clay-oven breads and grills.', cost: 2_000, upkeep: 1, big: true, quality: 6 },
    { id: 'takeaway', name: 'Takeaway hatch', blurb: 'A hatch onto the corridor for orders to go.', cost: 700, upkeep: 0, big: false, footfall: 0.06, speed: 0.05 },
  ],
  trattoria: [
    { id: 'pizzaOven', name: 'Wood-fired oven', blurb: 'Pizza in ninety seconds, blistered and smoky.', cost: 2_400, upkeep: 1, big: true, quality: 5, footfall: 0.05 },
    { id: 'pastaBench', name: 'Fresh pasta bench', blurb: 'Pasta rolled every morning.', cost: 800, upkeep: 0.5, big: false, quality: 3 },
    { id: 'stringLights', name: 'String lights', blurb: 'Warm bulbs across the ceiling, like a summer evening.', cost: 400, upkeep: 0.5, big: false, footfall: 0.04, look: 'lights' },
  ],
  sushiBar: [
    { id: 'conveyor', name: 'Conveyor belt', blurb: 'Plates glide past: take what you like.', cost: 2_600, upkeep: 1, big: true, speed: 0.2, footfall: 0.05 },
    { id: 'omakase', name: 'Omakase counter', blurb: "The chef chooses; you pay for the privilege.", cost: 1_200, upkeep: 0.5, big: false, price: 0.07 },
  ],
  steakhouse: [
    { id: 'dryAge', name: 'Dry-ageing cabinet', blurb: 'Beef ages behind glass for 30 days.', cost: 4_000, upkeep: 1.5, big: true, quality: 6, price: 0.04 },
    { id: 'charcoal', name: 'Charcoal grill', blurb: 'A proper flame for the crust.', cost: 1_800, upkeep: 1, big: false, quality: 3, speed: 0.05 },
  ],
  koreanBbq: [
    { id: 'smokeless', name: 'Smokeless table grills', blurb: 'Extractors in every table: no smoky clothes.', cost: 4_000, upkeep: 1, big: true, quality: 4, sat: 3 },
    { id: 'banchan', name: 'Banchan bar', blurb: 'Free side dishes, refilled all night.', cost: 1_200, upkeep: 1, big: false, footfall: 0.07 },
  ],
  bar: [
    { id: 'cocktails', name: 'Cocktail station', blurb: 'A bartender who can shake more than a gin and tonic.', cost: 900, upkeep: 1, big: false, price: 0.06 },
    { id: 'liveMusic', name: 'Live music corner', blurb: 'A small stage for bands at the weekend.', cost: 2_200, upkeep: 2, big: true, footfall: 0.08, draw: 0.1, look: 'lights' },
  ],
  dimSum: [
    { id: 'trolleys', name: 'Dim sum trolleys', blurb: 'Steaming baskets wheeled round the tables.', cost: 800, upkeep: 0.5, big: false, speed: 0.1, footfall: 0.03 },
    { id: 'steamerWall', name: 'Steamer wall', blurb: 'Stacks of bamboo steamers, all going at once.', cost: 2_000, upkeep: 1, big: true, quality: 5 },
  ],
  thaiKitchen: [
    { id: 'wokLine', name: 'Wok burner line', blurb: 'Three roaring burners for the lunch rush.', cost: 1_800, upkeep: 1, big: true, speed: 0.15 },
    { id: 'streetCounter', name: 'Street-food counter', blurb: 'Skewers and noodles to grab on the way past.', cost: 600, upkeep: 0, big: false, footfall: 0.06 },
  ],
  taqueria: [
    { id: 'tortillaPress', name: 'Tortilla press', blurb: 'Fresh corn tortillas, pressed to order.', cost: 500, upkeep: 0, big: false, quality: 4 },
    { id: 'salsaBar', name: 'Salsa bar', blurb: 'Six salsas, from mild to "are you sure?".', cost: 450, upkeep: 0.5, big: false, footfall: 0.06 },
  ],
  dessertParlour: [
    { id: 'gelatoCase', name: 'Gelato display', blurb: 'Twenty flavours behind curved glass.', cost: 500, upkeep: 0.5, big: false, footfall: 0.08 },
    { id: 'pastryChef', name: 'Pastry chef', blurb: 'Plated desserts worth crossing town for.', cost: 1_100, upkeep: 2, big: true, quality: 5, price: 0.04 },
  ],
  terraceCafe: [
    { id: 'heaters', name: 'Heaters and awning', blurb: 'Warm and dry when the weather turns.', cost: 2_000, upkeep: 1, big: true, weather: 0.45, look: 'canopy' },
    { id: 'umbrellas', name: 'Market umbrellas', blurb: 'Shade on hot days, cover from showers.', cost: 500, upkeep: 0, big: false, weather: 0.15, footfall: 0.03 },
  ],

  // ── shops ──
  shop: [
    { id: 'fittingRooms', name: 'Fitting rooms', blurb: 'Try it on: people buy more.', cost: 1_100, upkeep: 0, big: true, price: 0.05 },
    { id: 'stylist', name: 'Personal stylist', blurb: 'Outfits put together for you, by appointment.', cost: 600, upkeep: 1, big: false, price: 0.03, footfall: 0.04 },
  ],
  convenience: [
    { id: 'hotFood', name: 'Hot food counter', blurb: 'Pies, sausage rolls and coffee.', cost: 500, upkeep: 0.5, big: false, footfall: 0.08 },
    { id: 'selfCheckout', name: 'Self-checkout', blurb: 'Scan and go.', cost: 600, upkeep: 0.5, big: false, speed: 0.15 },
  ],
  pharmacy: [
    { id: 'consultRoom', name: 'Consultation room', blurb: 'Quick health checks and advice from the pharmacist.', cost: 1_500, upkeep: 0.5, big: true, footfall: 0.08 },
    { id: 'robot', name: 'Dispensing robot', blurb: 'Prescriptions picked in seconds.', cost: 1_800, upkeep: 1, big: true, speed: 0.2 },
  ],
  bookshop: [
    { id: 'readingCafe', name: 'Reading café corner', blurb: 'Armchairs and coffee among the shelves.', cost: 1_200, upkeep: 0.5, big: true, footfall: 0.1, look: 'plants' },
    { id: 'authorEvenings', name: 'Author evenings', blurb: 'Readings and signings once a week.', cost: 500, upkeep: 1, big: false, draw: 0.12 },
  ],
  florist: [
    { id: 'coldRoom', name: 'Cold room', blurb: 'Flowers last longer, so they sell for more.', cost: 400, upkeep: 0.5, big: false, price: 0.04 },
    { id: 'weddings', name: 'Wedding flowers', blurb: 'Bouquets and arches made to order.', cost: 450, upkeep: 0, big: false, footfall: 0.06 },
  ],
  electronics: [
    { id: 'demoTables', name: 'Try-it tables', blurb: 'Every gadget out and switched on.', cost: 2_600, upkeep: 1, big: true, footfall: 0.1, look: 'screen' },
    { id: 'repairDesk', name: 'Repair desk', blurb: 'Cracked screens fixed while you wait.', cost: 1_200, upkeep: 0.5, big: false, price: 0.04 },
  ],
  supermarket: [
    { id: 'selfCheckout', name: 'Self-checkout lanes', blurb: 'Eight lanes, one attendant.', cost: 2_500, upkeep: 1, big: false, speed: 0.15 },
    { id: 'bakery', name: 'In-store bakery', blurb: 'The smell of bread by the door.', cost: 4_500, upkeep: 1, big: true, footfall: 0.1 },
  ],
  sportsStore: [
    { id: 'climbWall', name: 'Climbing test wall', blurb: 'Try the shoes on a real wall.', cost: 2_400, upkeep: 1, big: true, draw: 0.12, footfall: 0.05 },
    { id: 'gaitLab', name: 'Running gait lab', blurb: 'A treadmill and a camera: the right shoe, first time.', cost: 1_000, upkeep: 0.5, big: false, price: 0.05 },
  ],
  toyStore: [
    { id: 'playTable', name: 'Play table', blurb: 'A train set kids refuse to leave.', cost: 600, upkeep: 0, big: false, footfall: 0.08 },
    { id: 'partyOrders', name: 'Party orders', blurb: 'Party bags and presents, wrapped and ready.', cost: 600, upkeep: 0.5, big: false, price: 0.04 },
  ],
  jewellery: [
    { id: 'viewingRoom', name: 'Private viewing room', blurb: 'Champagne and a velvet tray.', cost: 3_000, upkeep: 1, big: true, price: 0.08 },
    { id: 'engraving', name: 'Engraving bench', blurb: 'Names and dates engraved while you wait.', cost: 1_200, upkeep: 0, big: false, price: 0.04 },
  ],
  beautyStore: [
    { id: 'testerBar', name: 'Tester bar', blurb: 'Try everything, mirrors all round.', cost: 600, upkeep: 0.5, big: false, footfall: 0.08 },
    { id: 'makeover', name: 'Makeover chair', blurb: 'A free makeover, and you leave with the lipstick.', cost: 1_500, upkeep: 1, big: true, price: 0.05 },
  ],
  departmentStore: [
    { id: 'atrium', name: 'Atrium displays', blurb: 'Window displays people come to see.', cost: 8_000, upkeep: 2, big: true, footfall: 0.1, draw: 0.1, look: 'lights' },
    { id: 'personalShopper', name: 'Personal shoppers', blurb: 'Someone to fetch every size in every colour.', cost: 3_500, upkeep: 3, big: false, price: 0.05 },
    { id: 'foodHall', name: 'Food hall', blurb: 'A floor of delis and counters.', cost: 9_000, upkeep: 2, big: true, cap: 0.25, footfall: 0.05 },
  ],
  marketStalls: [
    { id: 'canopies', name: 'Stall canopies', blurb: 'Striped canopies over every stall.', cost: 600, upkeep: 0, big: false, weather: 0.4, look: 'canopy' },
    { id: 'streetFood', name: 'Street-food stall', blurb: 'Something hot to eat while you browse.', cost: 700, upkeep: 0.5, big: false, footfall: 0.08 },
  ],
  petShop: [
    { id: 'aquarium', name: 'Aquarium wall', blurb: 'A wall of tanks, glowing blue.', cost: 700, upkeep: 0.5, big: false, footfall: 0.08, look: 'screen' },
    { id: 'deliveries', name: 'Pet food deliveries', blurb: 'Big bags to the door every month.', cost: 500, upkeep: 0.5, big: false, price: 0.04 },
  ],

  // ── services ──
  gym: [
    { id: 'spinStudio', name: 'Spin studio', blurb: 'A dark room, loud music, thirty bikes.', cost: 3_500, upkeep: 1, big: true, cap: 0.3, look: 'neon' },
    { id: 'sauna', name: 'Sauna and steam room', blurb: 'Somewhere to recover.', cost: 3_000, upkeep: 2, big: true, price: 0.05, footfall: 0.04 },
  ],
  salon: [
    { id: 'nailBar', name: 'Nail bar', blurb: 'Two more chairs for manicures.', cost: 800, upkeep: 0.5, big: false, cap: 0.25 },
    { id: 'colourLab', name: 'Colour lab', blurb: 'Balayage, toners and a colourist who knows.', cost: 1_500, upkeep: 0.5, big: true, price: 0.06 },
  ],
  clinic: [
    { id: 'imaging', name: 'Imaging suite', blurb: 'Scans on site: no trip to hospital.', cost: 3_500, upkeep: 2, big: true, star: 3, price: 0.08 },
    { id: 'onlineBooking', name: 'Online booking', blurb: 'Appointments from your phone.', cost: 900, upkeep: 0.5, big: false, speed: 0.1 },
  ],
  laundromat: [
    { id: 'bigWashers', name: 'Big-load washers', blurb: 'Duvets and sleeping bags in one go.', cost: 1_100, upkeep: 0.5, big: true, cap: 0.3 },
    { id: 'washFold', name: 'Wash and fold', blurb: 'Drop it off, pick it up folded.', cost: 500, upkeep: 1, big: false, price: 0.05 },
  ],
  daycare: [
    { id: 'sensoryRoom', name: 'Sensory room', blurb: 'Soft lights, bubble tubes and beanbags.', cost: 2_800, upkeep: 1, big: true, footfall: 0.06, sat: 3 },
    { id: 'extraCarers', name: 'Extra carers', blurb: 'More hands: more places.', cost: 1_200, upkeep: 4, big: false, cap: 0.3 },
  ],
  spa: [
    { id: 'hammam', name: 'Hammam', blurb: 'Steam, marble and a scrub.', cost: 4_000, upkeep: 2, big: true, price: 0.06 },
    { id: 'relaxPool', name: 'Relaxation pool', blurb: 'Warm water, low light, no phones.', cost: 4_500, upkeep: 2, big: true, cap: 0.25, look: 'fountain' },
  ],
  vet: [
    { id: 'xray', name: 'X-ray room', blurb: 'Broken paws seen on the spot.', cost: 2_500, upkeep: 1, big: true, price: 0.06 },
    { id: 'petTaxi', name: 'Pet taxi', blurb: 'A van that collects nervous patients.', cost: 900, upkeep: 2, big: false, footfall: 0.08 },
  ],
  groomer: [
    { id: 'hydroBath', name: 'Hydro bath', blurb: 'A walk-in bath with jets: quicker washes.', cost: 800, upkeep: 0.5, big: false, speed: 0.15 },
    { id: 'spaPackage', name: 'Pet spa packages', blurb: 'Blueberry facials. Yes, really.', cost: 1_500, upkeep: 0.5, big: true, price: 0.06 },
  ],
  school: [
    { id: 'scienceLab', name: 'Science lab', blurb: 'Benches, gas taps and a skeleton called Gerald.', cost: 6_000, upkeep: 1, big: true, sat: 4, rent: 0.05 },
    { id: 'extraClassroom', name: 'Extra classroom', blurb: 'Another class of seats.', cost: 5_500, upkeep: 2, big: true, cap: 0.3 },
  ],
  kidsClub: [
    { id: 'homework', name: 'Homework club', blurb: 'A quiet table and someone to help.', cost: 800, upkeep: 1, big: false, sat: 3 },
    { id: 'climbingFrame', name: 'Climbing frame', blurb: 'Ropes, nets and a slide indoors.', cost: 2_000, upkeep: 0.5, big: true, cap: 0.25 },
  ],
  petRelief: [
    { id: 'selfCleanTurf', name: 'Self-cleaning turf', blurb: 'It rinses itself: owners don\'t mind walking further to it.', cost: 400, upkeep: 0.5, big: false, reach: 0.25 },
    { id: 'dogWash', name: 'Dog wash station', blurb: 'A tub and a hose for muddy paws.', cost: 500, upkeep: 0.5, big: false, cap: 0.5 },
  ],

  // ── leisure ──
  cinema: [
    { id: 'recliners', name: 'Recliner seats', blurb: 'Leather recliners with cup holders.', cost: 8_000, upkeep: 1, big: true, price: 0.08, sat: 3 },
    { id: 'bigScreen', name: 'Giant screen', blurb: 'A screen four storeys tall, with sound you feel.', cost: 9_000, upkeep: 3, big: true, star: 4, draw: 0.15 },
    { id: 'snackBar', name: 'Snack bar', blurb: 'Popcorn, nachos and a slushie machine.', cost: 2_000, upkeep: 1, big: false, price: 0.04 },
  ],
  arcade: [
    { id: 'vrPods', name: 'VR pods', blurb: 'Four pods with full-body tracking.', cost: 2_800, upkeep: 2, big: true, draw: 0.1, price: 0.05, look: 'neon' },
    { id: 'prizeCounter', name: 'Prize counter', blurb: 'Trade tickets for giant teddies.', cost: 900, upkeep: 0.5, big: false, footfall: 0.08 },
  ],
  karaoke: [
    { id: 'privateBooths', name: 'Private booths', blurb: 'Rooms for groups who sing badly in private.', cost: 3_000, upkeep: 1, big: true, cap: 0.25 },
    { id: 'songLibrary', name: 'Song library', blurb: 'Fifty thousand songs, lyrics on a big screen.', cost: 900, upkeep: 1, big: false, footfall: 0.07, look: 'screen' },
  ],
  rooftopBar: [
    { id: 'firePits', name: 'Fire pits', blurb: 'Gas fire pits and blankets by the glass.', cost: 5_000, upkeep: 2, big: true, footfall: 0.08, look: 'lights' },
    { id: 'djBooth', name: 'DJ booth', blurb: 'A DJ from Thursday to Saturday.', cost: 2_500, upkeep: 3, big: false, draw: 0.1 },
  ],
  observationDeck: [
    { id: 'skywalk', name: 'Glass skywalk', blurb: 'A glass floor out over the edge.', cost: 15_000, upkeep: 2, big: true, star: 4, draw: 0.2 },
    { id: 'telescopes', name: 'Telescopes and audio guides', blurb: 'Find your house; hear the city\'s story.', cost: 4_000, upkeep: 1, big: false, price: 0.05 },
  ],
  skyGarden: [
    { id: 'waterGarden', name: 'Water garden', blurb: 'Pools, stepping stones and a waterfall.', cost: 9_000, upkeep: 3, big: true, reach: 0.25, draw: 0.1, look: 'fountain' },
    { id: 'guidedTours', name: 'Guided tours', blurb: 'A gardener shows people round twice a day.', cost: 3_000, upkeep: 2, big: false, draw: 0.1 },
  ],
  expoHall: [
    { id: 'riggingGrid', name: 'Rigging grid', blurb: 'Hang lights, screens and banners from the roof.', cost: 40_000, upkeep: 4, big: true, price: 0.1 },
    { id: 'loadingDock', name: 'Loading dock', blurb: 'Lorries straight to the hall floor: organisers love it.', cost: 15_000, upkeep: 2, big: false, sat: 4 },
  ],
  skyArena: [
    { id: 'centreScreen', name: 'Centre-hung screen', blurb: 'Four giant screens over the stage.', cost: 80_000, upkeep: 20, big: true, price: 0.08, sat: 3, look: 'screen' },
    { id: 'extraTier', name: 'Extra seating tier', blurb: 'Another ring of seats up in the gods.', cost: 100_000, upkeep: 10, big: true, cap: 0.2 },
  ],
  skyPavilion: [
    { id: 'lightShow', name: 'Crown light show', blurb: 'The crown lights up in colour every evening.', cost: 120_000, upkeep: 30, big: true, draw: 0.2, look: 'neon' },
    { id: 'skyDining', name: 'Sky dining', blurb: 'A tasting menu at the top of the city.', cost: 50_000, upkeep: 10, big: false, price: 0.06 },
  ],
  pocketPark: [
    { id: 'fountain', name: 'Fountain', blurb: 'A splashing fountain to sit by.', cost: 900, upkeep: 1, big: false, reach: 0.2, look: 'fountain' },
    { id: 'shadeTrees', name: 'Shade trees and benches', blurb: 'Somewhere to sit out of the sun and the drizzle.', cost: 700, upkeep: 0.5, big: false, weather: 0.3, look: 'plants' },
  ],
  terraceGarden: [
    { id: 'pergola', name: 'Pergola', blurb: 'A vine-covered frame over the paths.', cost: 1_200, upkeep: 0.5, big: false, weather: 0.35, look: 'canopy' },
    { id: 'allotments', name: 'Allotments', blurb: 'Raised beds residents can grow vegetables in.', cost: 2_000, upkeep: 1, big: true, reach: 0.2, look: 'plants' },
  ],
  rooftopPool: [
    { id: 'heating', name: 'Pool heating', blurb: 'Swim on chilly days too.', cost: 8_000, upkeep: 6, big: true, weather: 0.5 },
    { id: 'cabanas', name: 'Cabanas', blurb: 'Shaded day beds you can book.', cost: 3_000, upkeep: 1, big: false, price: 0.06, look: 'canopy' },
  ],
  openAirCinema: [
    { id: 'rainCanopy', name: 'Rain canopy', blurb: 'A sail over the seats: showers don\'t stop the film.', cost: 6_000, upkeep: 1, big: true, weather: 0.45, look: 'canopy' },
    { id: 'deckChairs', name: 'Deck chairs and blankets', blurb: 'More seats, and warm ones.', cost: 1_500, upkeep: 0.5, big: false, cap: 0.2 },
  ],
  stableBlock: [
    { id: 'walker', name: 'Horse walker', blurb: 'A covered carousel that walks horses cool after hard work.', cost: 12_000, upkeep: 8, big: false, tiring: 0.2, look: 'canopy' },
    { id: 'gallops', name: 'All-weather gallops', blurb: 'A synthetic track that never freezes or floods.', cost: 28_000, upkeep: 15, big: true, allWeather: 1 },
    { id: 'vetBox', name: 'Vet box and pool', blurb: 'A treatment room and a horse pool for gentle work.', cost: 22_000, upkeep: 12, big: true, injury: 0.3, heal: 0.3, look: 'tech' },
  ],
  dogRun: [
    { id: 'agility', name: 'Agility course', blurb: 'Jumps, tunnels and weave poles: owners come from further away.', cost: 900, upkeep: 0.5, big: false, reach: 0.2 },
    { id: 'shadeWater', name: 'Shade and water bowls', blurb: 'A sail for shade and a tap for the bowls.', cost: 600, upkeep: 0.5, big: false, weather: 0.35, look: 'canopy' },
  ],
  playground: [
    { id: 'splashPad', name: 'Splash pad', blurb: 'Fountains in the ground for summer.', cost: 1_500, upkeep: 1, big: true, cap: 0.3, look: 'fountain' },
    { id: 'softSurface', name: 'Soft surfacing', blurb: 'Rubber underfoot: parents happily walk further to it.', cost: 600, upkeep: 0, big: false, reach: 0.15 },
  ],

  // ── hotel ──
  hotelStandard: [
    { id: 'rainShower', name: 'Rain shower', blurb: 'A big shower head and good water pressure.', cost: 700, upkeep: 0.5, big: false, price: 0.04, sat: 2 },
    { id: 'smartTv', name: 'Smart TV', blurb: 'Stream your own shows on a big screen.', cost: 500, upkeep: 0.5, big: false, sat: 3, look: 'screen' },
  ],
  hotelTwin: [
    { id: 'sofaBed', name: 'Sofa bed', blurb: 'Room for one more.', cost: 1_500, upkeep: 0, big: true, cap: 0.25, price: 0.04 },
    { id: 'familyPack', name: 'Family welcome pack', blurb: 'Colouring books, a night light and a cot on request.', cost: 500, upkeep: 1, big: false, sat: 3 },
  ],
  hotelSuite: [
    { id: 'hotTub', name: 'Hot tub', blurb: 'A tub by the window.', cost: 5_000, upkeep: 2, big: true, price: 0.08, sat: 2 },
    { id: 'panorama', name: 'Floor-to-ceiling windows', blurb: 'The whole city from the bed.', cost: 6_000, upkeep: 0, big: true, star: 4, price: 0.06, sat: 3 },
  ],
  frontDesk: [
    { id: 'kiosks', name: 'Self check-in kiosks', blurb: 'Key cards from a screen.', cost: 2_500, upkeep: 1, big: false, speed: 0.3, look: 'screen' },
    { id: 'bellDesk', name: 'Bell desk', blurb: 'Porters take the bags: the clerks get on with checking in.', cost: 4_000, upkeep: 6, big: true, speed: 0.2 },
  ],
  linenRoom: [
    { id: 'washers', name: 'Industrial washers', blurb: 'Clean sheets ready faster.', cost: 1_200, upkeep: 1, big: true, speed: 0.2, look: 'tech' },
    { id: 'chute', name: 'Laundry chute', blurb: 'Dirty linen down the chute instead of the lift.', cost: 500, upkeep: 0, big: false, speed: 0.1 },
  ],
  conferenceRoom: [
    { id: 'av', name: 'AV system', blurb: 'A projector, mics and video calls that just work.', cost: 4_000, upkeep: 1, big: true, price: 0.1, look: 'screen' },
    { id: 'pantry', name: 'Catering pantry', blurb: 'Coffee and lunch served next door.', cost: 2_000, upkeep: 0.5, big: false, sat: 4 },
  ],
  ballroom: [
    { id: 'chandeliers', name: 'Chandeliers', blurb: 'Three crystal chandeliers.', cost: 18_000, upkeep: 2, big: true, price: 0.08, sat: 3, look: 'lights' },
    { id: 'danceFloor', name: 'Sprung dance floor', blurb: 'A floor that bounces back: weddings book it.', cost: 8_000, upkeep: 0.5, big: false, sat: 4 },
  ],

  // ── staff rooms ──
  janitor: [
    { id: 'scrubber', name: 'Ride-on scrubber', blurb: 'Cleaners based here clean a quarter faster.', cost: 1_500, upkeep: 1, big: true, speed: 0.25 },
    { id: 'ecoSupplies', name: 'Eco supplies', blurb: 'Refills and concentrates: cheaper to run.', cost: 300, upkeep: -1, big: false },
  ],
  maintenance: [
    { id: 'diagnostics', name: 'Diagnostics kit', blurb: 'A laptop that talks to the lifts: quicker servicing and repairs.', cost: 1_200, upkeep: 0.5, big: false, speed: 0.15, look: 'tech' },
    { id: 'parts', name: 'Spare parts store', blurb: 'The part is already on the shelf.', cost: 3_000, upkeep: 1, big: true, speed: 0.2 },
  ],
  security: [
    { id: 'cctv', name: 'CCTV upgrade', blurb: 'Cameras on every floor: guards know where to go.', cost: 1_500, upkeep: 1, big: false, speed: 0.15, look: 'screen' },
    { id: 'radios', name: 'Digital radios', blurb: 'Clear radios that work in the lifts.', cost: 800, upkeep: 0.5, big: false, speed: 0.1 },
  ],
  securityHq: [
    { id: 'controlRoom', name: 'Control room wall', blurb: 'Every camera on one wall: trouble spotted early.', cost: 8_000, upkeep: 3, big: true, safety: 0.2, speed: 0.1, look: 'screen' },
    { id: 'patrolDrones', name: 'Patrol drones', blurb: 'Quiet drones that fly the corridors at night.', cost: 12_000, upkeep: 6, big: true, star: 4, safety: 0.2 },
  ],
  medicalBay: [
    { id: 'defibs', name: 'Defibrillators on every floor', blurb: 'Medics have help waiting wherever they go.', cost: 2_000, upkeep: 1, big: false, speed: 0.2 },
    { id: 'triage', name: 'Triage room', blurb: 'A proper room for treatment: patients seen faster.', cost: 3_500, upkeep: 1, big: true, speed: 0.15 },
  ],

  // ── utilities ──
  substation: [
    { id: 'smartGrid', name: 'Smart switchgear', blurb: 'Balances the load: 15% more power.', cost: 1_500, upkeep: 0.5, big: false, output: 0.15, look: 'tech' },
    { id: 'transformer', name: 'Bigger transformer', blurb: '35% more power from the same room.', cost: 4_000, upkeep: 4, big: true, output: 0.35 },
  ],
  waterPumps: [
    { id: 'vsdPumps', name: 'Variable-speed pumps', blurb: 'More water, less electricity.', cost: 1_200, upkeep: -1, big: false, output: 0.15 },
    { id: 'rainwater', name: 'Rainwater tanks', blurb: 'Roof rainwater for the toilets: 30% more supply.', cost: 3_500, upkeep: 0.5, big: true, output: 0.3 },
  ],
  commsRoom: [
    { id: 'fibreBackbone', name: 'Fibre backbone', blurb: '35% more data capacity.', cost: 3_500, upkeep: 1, big: true, output: 0.35, look: 'tech' },
    { id: 'cooling', name: 'Precision cooling', blurb: 'Cooler racks run harder: 15% more.', cost: 1_200, upkeep: 1, big: false, output: 0.15 },
  ],
  generator: [
    { id: 'fuelTank', name: 'Bigger fuel tank', blurb: 'Keeps a quarter more lift cars going.', cost: 1_800, upkeep: 0.5, big: false, output: 0.25 },
    { id: 'secondEngine', name: 'Second engine', blurb: 'Keeps half as many lift cars again going.', cost: 5_000, upkeep: 2, big: true, output: 0.5 },
  ],
  binStore: [
    { id: 'compactor', name: 'Compactor', blurb: 'Squashes the bags: holds half as much again.', cost: 1_500, upkeep: 1, big: true, output: 0.5, look: 'tech' },
    { id: 'recycling', name: 'Recycling sorter', blurb: 'Less goes in the bins, and the council pays for the rest.', cost: 400, upkeep: -0.5, big: false, output: 0.15 },
  ],
  outrigger: [
    { id: 'ducting', name: 'Service ducting', blurb: 'Risers threaded through the trusses: plant rooms on this floor supply 15% more on top.', cost: 6_000, upkeep: 1, big: true, output: 0.15, look: 'tech' },
    { id: 'coating', name: 'Anti-rust coating', blurb: 'Fewer inspections and repaints.', cost: 2_500, upkeep: -2, big: false },
  ],
  windDamper: [
    { id: 'activeDamping', name: 'Active damping', blurb: 'Motors push the ball against the sway: it steadies the top from further down (a 24-floor reach instead of 15), so the tower can keep growing above it.', cost: 40_000, upkeep: 12, big: true, output: 0.6, look: 'tech' },
    { id: 'sensors', name: 'Sway sensors', blurb: 'Tuned by sensors on every floor: a 19-floor reach.', cost: 15_000, upkeep: 4, big: false, output: 0.25, look: 'screen' },
  ],
  cargoHub: [
    { id: 'sorter', name: 'Automated sorter', blurb: 'Parcels sorted by robot arms: bigger savings on stock.', cost: 25_000, upkeep: 10, big: true, output: 0.3, look: 'tech' },
    { id: 'robots', name: 'Delivery robots', blurb: 'Little robots take the boxes to the shop door.', cost: 10_000, upkeep: 5, big: false, output: 0.15 },
  ],

  // ── transit ──
  carPark: [
    { id: 'stackers', name: 'Car stackers', blurb: 'Two cars in every bay: 40% more spaces.', cost: 4_000, upkeep: 2, big: true, cap: 0.4 },
    { id: 'evChargers', name: 'EV chargers', blurb: 'Drivers with electric cars choose your tower.', cost: 1_500, upkeep: 1, big: false, draw: 0.15 },
  ],
  metro: [
    { id: 'widerPlatform', name: 'Wider platform', blurb: 'Room for the crowds: more visitors come by train.', cost: 20_000, upkeep: 4, big: true, draw: 0.15 },
    { id: 'contactless', name: 'Contactless gates', blurb: 'Tap in, tap out: a better fare deal for the tower.', cost: 8_000, upkeep: 2, big: false, price: 0.25, look: 'screen' },
  ],
  dronePort: [
    { id: 'secondPad', name: 'Second landing pad', blurb: 'Half as many seats again on every flight.', cost: 50_000, upkeep: 20, big: true, cap: 0.5 },
    { id: 'radar', name: 'Weather radar', blurb: 'Better forecasts: more people trust the air taxis, and pay more.', cost: 20_000, upkeep: 5, big: false, draw: 0.1, price: 0.1, look: 'tech' },
  ],

  // ── links between towers ──
  skyLink: [
    { id: 'walkway', name: 'Moving walkway', blurb: 'The crossing takes far less time.', cost: 8_000, upkeep: 3, big: true, reach: 0.4 },
    { id: 'glassFloor', name: 'Glass floor', blurb: 'People enjoy the walk over: it feels shorter.', cost: 3_000, upkeep: 0, big: false, reach: 0.15 },
  ],
  concourse: [
    { id: 'travelator', name: 'Travelator', blurb: 'A long moving walkway under the lawn.', cost: 12_000, upkeep: 4, big: true, reach: 0.4 },
    { id: 'wayfinding', name: 'Wayfinding and kiosks', blurb: 'Clear signs and a coffee kiosk on the way.', cost: 4_000, upkeep: 1, big: false, reach: 0.15, look: 'screen' },
  ],
};

export const UPGRADES: UpgradeDef[] = [
  ...SHARED,
  ...(Object.entries(BY_KIND) as [RoomKind, Own[]][]).flatMap(([kind, list]) => list.map((u) => ({ ...u, id: `${kind}.${u.id}`, kind }))),
];

const byId = new Map(UPGRADES.map((u) => [u.id, u]));
export const upgradeById = (id: string) => byId.get(id);

/** Which shared upgrades a room can take. */
export function upgradeGroup(kind: RoomKind, category: string): UpgradeFor | null {
  if (category === 'living') return 'home';
  if (category === 'work') return 'office';
  if (category === 'food') return 'food';
  if (category === 'retail') return 'shop';
  if (ROOMS[kind].hours && !isOperated(kind)) return 'venue'; // gyms, salons, cinemas … (not the free parks the tower runs)
  return null;
}

/** Every upgrade a kind of room can take: its own first, then the shared ones. */
export function upgradesForKind(kind: RoomKind): UpgradeDef[] {
  const g = upgradeGroup(kind, ROOMS[kind].category);
  return [...UPGRADES.filter((u) => u.kind === kind), ...(g ? UPGRADES.filter((u) => u.for?.includes(g)) : [])];
}
