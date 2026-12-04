/**
 * BRANDS — who moves into your shops, cafés and restaurants.
 *
 * You still build generic units (a Café, a Boutique, a Dim Sum House). When a tenant leases one,
 * they bring their own brand: a name, a shop sign in their colours, and a VENDOR LEVEL from 1 to 4.
 * (Places you run yourself get a house brand you can rename in the inspector.)
 *
 *   Level   Food & drink             Shops                What it means
 *   1       Quick & cheap            Discount             less rent, easy-going, a bit less pull
 *   2       Neighbourhood favourite  High street          the baseline
 *   3       Acclaimed                Premium              more rent and pull; fussier; wants a ★3 tower
 *   4       Star chef (varies)       Luxury flagship      lots more rent and pull; very fussy; wants ★4; leaves sooner
 *
 * Which level moves in depends on your tower's star rank (LEVEL_ODDS), your reputation
 * (REP_SHIFT), the unit's rent level (RENT_SHIFT: Premium rent attracts posh tenants, Low rent
 * bargain ones) and the kind of unit (`lean` in BRAND_KINDS: a fine-dining room leans posh,
 * a burger joint leans cheap).
 *
 * Every name here is made up. None is meant to be a real company.
 */
import type { RoomKind } from './rooms';

export type SignStyle = 'bold' | 'clean' | 'serif' | 'script';

export interface VendorLevel {
  level: 1 | 2 | 3 | 4;
  /** What the level is called for food & drink places, and for shops. */
  food: string;
  retail: string;
  /** Rent × this (on top of the usual footfall rent). */
  rent: number;
  /** How strongly it pulls visitors to the tower (× the unit's usual draw). */
  draw: number;
  /** How much more often customers already in the tower pick it over a rival. */
  pull: number;
  /** Food quality before staff, cleanliness and luck (0–100, see data/guide.ts). */
  quality: number;
  /** Customers it expects each day (× the unit's usual target). */
  expect: number;
  /** How much dirt and fed-up customers bother it (× the usual penalty). */
  fussy: number;
  /** The star rank it expects of the tower; each star short costs it STAR_SHORT_SAT happiness. */
  wantStar: number;
  /** Leaves after this many unhappy days in a row (the usual is 3). */
  patience: number;
  /** Sign lettering. */
  style: SignStyle;
}

export const VENDOR_LEVELS: VendorLevel[] = [
  { level: 1, food: 'Quick & cheap', retail: 'Discount', rent: 0.75, draw: 0.9, pull: 1, quality: 48, expect: 0.9, fussy: 0.7, wantStar: 1, patience: 3, style: 'bold' },
  { level: 2, food: 'Neighbourhood favourite', retail: 'High street', rent: 1, draw: 1, pull: 1, quality: 62, expect: 1, fussy: 1, wantStar: 1, patience: 3, style: 'clean' },
  { level: 3, food: 'Acclaimed', retail: 'Premium', rent: 1.35, draw: 1.2, pull: 1.05, quality: 76, expect: 1.1, fussy: 1.4, wantStar: 3, patience: 3, style: 'serif' },
  { level: 4, food: 'Star chef', retail: 'Luxury flagship', rent: 1.85, draw: 1.5, pull: 1.1, quality: 88, expect: 1.2, fussy: 1.8, wantStar: 4, patience: 2, style: 'script' },
];

export const BRAND = {
  /**
   * Chance of each level (1, 2, 3, 4) moving in, by the tower's star rank. Each row should add up to 1.
   * Higher stars bring posher tenants.
   */
  LEVEL_ODDS: {
    1: [0.45, 0.45, 0.1, 0],
    2: [0.3, 0.45, 0.22, 0.03],
    3: [0.2, 0.4, 0.3, 0.1],
    4: [0.12, 0.33, 0.37, 0.18],
    5: [0.08, 0.27, 0.4, 0.25],
  } as Record<number, number[]>,
  /** Reputation: at 100, level 4 is (1 + 1.5 × this) times as likely and level 1 much less; at 0 the reverse. */
  REP_SHIFT: 0.4,
  /** Rent level: each step above Standard tilts the odds posh by this much (and each step below, cheap). */
  RENT_SHIFT: 0.25,
  /** `lean` in BRAND_KINDS tilts the odds by this much per point. */
  LEAN_SHIFT: 0.35,
  /** Happiness a level-3 or level-4 tenant loses for each star the tower is short of what it wants. */
  STAR_SHORT_SAT: 6,
  /** Each brand gets a little flair of its own: food quality ± this. */
  FLAIR: 6,
  /** Longest name you can give a business you run. */
  NAME_MAX: 24,
};

/**
 * VARIETY — people like choice. Counts the different KINDS of food and shops trading in the tower
 * (two Burger Joints are one kind).
 *   Tenants (homes and offices): a happiness line from TENANT_MIN (no choice) to TENANT_MAX (the
 *     mix their tower's star rank expects: FOOD_GOAL / SHOP_GOAL kinds at ★1, PER_STAR more each star).
 *   Leased shops and restaurants: a little happiness from a good mix (MIX_SAT), and a little less for
 *     each rival of the same kind (RIVAL_SAT, up to RIVAL_MAX): they share the same customers.
 *   Visitors: +VISITOR_PER_KIND more of them for each kind (up to VISITOR_MAX), a better visit score
 *     (up to VISITOR_SCORE), and each extra unit of a kind pulls fewer new visitors (DUPLICATE_FALLOFF).
 */
export const VARIETY = {
  FOOD_GOAL: 3,
  SHOP_GOAL: 2,
  PER_STAR: 2,
  TENANT_MIN: -2,
  TENANT_MAX: 6,
  MIX_SAT: 4,
  RIVAL_SAT: 3,
  RIVAL_MAX: 9,
  VISITOR_PER_KIND: 0.015,
  VISITOR_MAX: 0.3,
  VISITOR_SCORE: 6,
  DUPLICATE_FALLOFF: 0.8,
};

export interface BrandKind {
  /** Names for levels 1–2 … */
  names: string[];
  /** … and for levels 3–4. */
  posh: string[];
  /** Sign colours [background, lettering] for levels 1–2 (levels 3–4 use LEVEL3_COLORS / LEVEL4_COLORS). */
  colors: [string, string][];
  /** −1 leans cheap … +1 leans posh (see BRAND.LEAN_SHIFT). */
  lean?: number;
  /** Never below this level (a fine-dining room is always at least Acclaimed). */
  minLevel?: number;
  /** What level 4 is called for this kind (instead of "Star chef" / "Luxury flagship"). */
  top?: string;
  /** Level 4 is sometimes named after its chef or founder (from CHEF_FIRST / CHEF_LAST). */
  founder?: boolean;
}

/** Signs for level 3 (smart, understated) and level 4 (black and gold, deep jewel colours). */
export const LEVEL3_COLORS: [string, string][] = [
  ['#1f2a2e', '#e9d8a6'], ['#2b2d42', '#edf2f4'], ['#3d2c2e', '#f2e9e4'], ['#14342b', '#f1f7ed'], ['#f4f1ea', '#2f3e46'], ['#283845', '#f2c57c'],
];
export const LEVEL4_COLORS: [string, string][] = [
  ['#0d0d0d', '#d4af37'], ['#102a23', '#e8d9a8'], ['#3b0d11', '#e6c47a'], ['#0f1c2e', '#cfd8e3'], ['#f7f3ea', '#1b1b1b'], ['#1a1423', '#e0c3fc'],
];

/** Chefs and founders for level-4 places named after a person (all made up). */
export const CHEF_FIRST = ['Ines', 'Marco', 'Aiko', 'Rafael', 'Noor', 'Theo', 'Lucia', 'Kenji', 'Amara', 'Soren', 'Priya', 'Mateo', 'Yara', 'Felix', 'Hana', 'Idris', 'Céline', 'Tomás'];
export const CHEF_LAST = ['Marlowe', 'Castellane', 'Okonkwo', 'Varenne', 'Takeda', 'Lindgren', 'Moreira', 'Haddad', 'Ashworth', 'Vasquez', 'Ferrand', 'Kovač', 'Aldana', 'Rousset', 'Nakashima', 'Bellweather'];
/** How a place named after its chef or founder is written ({first} {last}). */
export const FOUNDER_FOOD = ['{last}', 'Maison {last}', '{first}', 'Table {last}', '{last}\'s'];
export const FOUNDER_SHOP = ['Maison {last}', 'House of {last}', '{last} Atelier', '{first} {last}'];

export const BRAND_KINDS: Partial<Record<RoomKind, BrandKind>> = {
  // ── quick bites ──
  cafe: {
    names: ['Bean There', 'The Morning Cup', 'Kettle & Crumb', 'Little Steam', 'Corner Brew', 'Two Sugars', 'Mugshot Coffee', 'Half Past Eight'],
    posh: ['Ember & Oak Roasters', 'Atelier Café', 'Silverleaf Coffee House', 'Northlight Roasters', 'Café Verlaine', 'Slow Pour Society'],
    colors: [['#2f5d50', '#f1e3c8'], ['#b07a4f', '#fff8ee'], ['#1d3557', '#f1faee']], top: 'Champion barista',
  },
  bakery: {
    names: ['Rise & Shine Bakery', 'The Bread Box', 'Butter & Bloom', 'Knead to Know', 'Morning Loaf', 'Flour Hour'],
    posh: ['Fournil Lumière', 'Maison Briochette', 'The Sourdough Atelier', 'Levain & Co.', 'Crème Fraîche Bakehouse'],
    colors: [['#d9a066', '#3b2414'], ['#f1e3c8', '#6b3e1f'], ['#8c3b2a', '#fbe9d0']], top: 'Master baker', founder: true,
  },
  bubbleTea: {
    names: ['Pearl Up', 'Tapioca Town', 'Boba Breeze', 'Chewy Cloud', 'Sip & Pop', 'Milky Moon'],
    posh: ['Jade Leaf Tea Bar', 'Oolong Atelier', 'Silk Pearl Tea House', 'Moonlit Brew'],
    colors: [['#e7a1c4', '#4a1d34'], ['#7bd3c6', '#0f3d3a'], ['#ffd6a5', '#5a2d0c']], lean: -0.5, top: 'Cult favourite',
  },
  noodleBar: {
    names: ['Slurp Station', 'Noodle Lantern', 'Twelve Bowls', 'Broth & Bun', 'Ramen Rapids', 'Steam & Slurp'],
    posh: ['Kintsugi Ramen', 'Tsuki Noodle Atelier', 'Black Garlic House', 'The Umami Room'],
    colors: [['#c8553d', '#fff1e6'], ['#2b2b2b', '#ffcf56'], ['#f6f1e9', '#b5312a']], founder: true,
  },
  fastFood: {
    names: ['Big Bun Burgers', 'Patty Wagon', 'Griddle Brothers', 'The Chomp', 'Double Decker Diner', 'Flip & Fry', 'Bunwise', 'Sizzle City'],
    posh: ['Brioche & Brisket', 'The Gilded Patty', 'Smoke & Crown Burgers', 'Wagyu Works'],
    colors: [['#e94f37', '#fff3b0'], ['#ffbe0b', '#3a0ca3'], ['#1b4332', '#ffd60a']], lean: -1, top: 'Gourmet burger star',
  },
  foodCourt: {
    names: ['The Food Hall', 'Hawker Lane', 'Twelve Kitchens', 'Market Street Eats', 'Lunchbox Arcade'],
    posh: ['The Grand Larder', 'Provisions Hall', 'Copper Pot Market'],
    colors: [['#e0663a', '#fff4e6'], ['#264653', '#e9c46a'], ['#f4a261', '#2a1a0a']], lean: -0.5, top: 'Celebrated food hall',
  },
  taqueria: {
    names: ['Taco Libre', 'El Comal', 'Salsa Verde', 'Casa Cilantro', 'Tortilla Town', 'Lime & Chili'],
    posh: ['Maíz Azul', 'Agave Moon', 'La Mesa Dorada'],
    colors: [['#f4a261', '#2b2d42'], ['#2a9d8f', '#fff3b0'], ['#e63946', '#fefae0']], lean: -0.5, founder: true,
  },
  dessertParlour: {
    names: ['Scoop Dreams', 'Sundae Best', 'Sugar Cloud', 'Sprinkle Society', 'Cone Zone', 'Melt & Swirl'],
    posh: ['Pâtisserie Opaline', 'Glacé Royale', 'Maison Meringue'],
    colors: [['#f7a8c4', '#5a1e3c'], ['#a0e7e5', '#2b4162'], ['#ffeedd', '#d1495b']], top: 'Star pâtissier', founder: true,
  },
  // ── restaurants ──
  restaurant: {
    names: ['The Family Table', 'Sunday Kitchen', 'Lantern & Ladle', 'Plate & Fork', 'The Hungry Heron', 'Brick Lane Bistro'],
    posh: ['Aurelia', 'Juniper Room', 'Marigold & Thyme', 'Ostra', 'Saffron Hall', 'The Glass Orchard'],
    colors: [['#c4453c', '#fff1e6'], ['#355070', '#f6f4d2'], ['#6b705c', '#ffe8d6']], founder: true,
  },
  fineDining: {
    names: ['Lumen & Salt', 'Vesperine', 'Maison Célestine', 'Ondine Noir', 'Nine Courses North', 'Halcyon Table'],
    posh: ['Lumen & Salt', 'Vesperine', 'Maison Célestine', 'Ondine Noir', 'Nine Courses North', 'Halcyon Table'],
    colors: [['#6d2e46', '#f5e6e8']], lean: 1, minLevel: 3, founder: true,
  },
  curryHouse: {
    names: ['Spice Route Kitchen', 'Tandoor Corner', 'Masala Junction', 'The Saffron Pot', 'Curry Leaf Canteen', 'Chilli & Cumin'],
    posh: ['Royal Tandoor Room', 'Saffron Courtyard', 'The Spice Atelier', 'Marigold Durbar'],
    colors: [['#e0a526', '#3d1308'], ['#0f6b6b', '#ffe8a3'], ['#9e2a2b', '#fff3b0']], founder: true,
  },
  trattoria: {
    names: ['Nonna\'s Table', 'Pasta Piccola', 'Forno Felice', 'Little Lucca', 'Pizza Luna', 'Mangia Mangia'],
    posh: ['Osteria del Ponte', 'Vigna Rossa', 'Il Giardino Segreto', 'Trattoria Amalfina'],
    colors: [['#c8553d', '#fdf0d5'], ['#386641', '#f2e8cf'], ['#f4f1ea', '#a4161a']], founder: true,
  },
  sushiBar: {
    names: ['Sushi Spin', 'Maki Go Round', 'Salmon Sunrise', 'Roll Call Sushi', 'Wasabi Wheel'],
    posh: ['Omakase Kiri', 'Hinoki Counter', 'Shiro Sushi Room', 'Kaze no Sushi'],
    colors: [['#2f6f8f', '#f2efe6'], ['#f2efe6', '#c1121f'], ['#1b263b', '#e0e1dd']], founder: true,
  },
  steakhouse: {
    names: ['Prime Cut Grill', 'Ember Ranch', 'The Brand Iron', 'T-Bone Tavern', 'Rib & Rail'],
    posh: ['Oak & Ember Chophouse', 'The Cellar Grill', 'Marrow & Rye', 'Charred Crown'],
    colors: [['#7a2e22', '#f5e6cc'], ['#1f1b18', '#d4a373'], ['#432818', '#ffe6a7']], lean: 0.5, founder: true,
  },
  koreanBbq: {
    names: ['Grill Gang BBQ', 'Seoul Smoke', 'Galbi Garden', 'Sizzle & Ssam', 'Charcoal Alley'],
    posh: ['Hanok Grill House', 'Jade Ember', 'Moonjar Galbi', 'Sora BBQ Room'],
    colors: [['#d1495b', '#fff1d0'], ['#2b2d42', '#ef233c'], ['#edae49', '#2b2d42']], founder: true,
  },
  dimSum: {
    names: ['Steam Basket', 'Dumpling Junction', 'Bao & Co.', 'Little Lotus Dim Sum', 'Har Gow House', 'Golden Steamer'],
    posh: ['Jade Pavilion', 'Imperial Lotus', 'Ruby Lantern Tea House', 'Celestial Crane'],
    colors: [['#c0392b', '#ffe8a3'], ['#7a1712', '#f6d58e'], ['#fdf0d5', '#9b2226']], founder: true,
  },
  thaiKitchen: {
    names: ['Basil & Lime', 'Tuk Tuk Kitchen', 'Lemongrass Corner', 'Pad Thai Palace', 'Chilli Padi'],
    posh: ['Orchid Silk', 'Golden Elephant Room', 'Mango Moon', 'Lotus & Tamarind'],
    colors: [['#2a9d8f', '#fefae0'], ['#6a4c93', '#ffd166'], ['#f6bd60', '#3d1e6d']], founder: true,
  },
  bar: {
    names: ['The Tipsy Tram', 'Last Orders', 'The Crooked Pint', 'Happy Hour Club', 'Hops & Hounds'],
    posh: ['The Velvet Ledger', 'Copper Still', 'Bramble & Bitters', 'Midnight Atlas', 'The Gilded Olive'],
    colors: [['#8c5e3c', '#f8edeb'], ['#14213d', '#fca311'], ['#3a2e26', '#e9c46a']], top: 'Award-winning bar',
  },
  rooftopBar: {
    names: ['Skyline Lounge', 'Cloud Nine Bar', 'The High Note', 'Top Deck'],
    posh: ['Altitude Club', 'Stratos', 'The Starlit Terrace', 'Nimbus Room'],
    colors: [['#14213d', '#e5e5e5'], ['#3c096c', '#ffd60a']], lean: 0.5, top: 'Award-winning bar',
  },
  terraceCafe: {
    names: ['Sunny Side Terrace', 'Al Fresco Café', 'The Sun Deck', 'Parasol Café'],
    posh: ['Terrazza Bianca', 'Skylark Terrace', 'The Orangery'],
    colors: [['#ffb703', '#023047'], ['#8ecae6', '#023047']], top: 'Champion barista',
  },
  // ── shops ──
  shop: {
    names: ['Threadline', 'Style Spot', 'Basics & Co.', 'Hanger Street', 'Denim Dept', 'Stitch & Co.'],
    posh: ['Atelier Noor', 'Linen & Ivory', 'Maison Verre', 'The Silk Room'],
    colors: [['#b55fd6', '#ffffff'], ['#111111', '#ffffff'], ['#f1faee', '#e63946']], founder: true,
  },
  convenience: {
    names: ['QuickStop', 'Corner Mart', 'Grab & Go', 'Night Owl Mart', 'Handy Mart'],
    posh: ['Pantry Select', 'The Daily Larder'],
    colors: [['#3aa76d', '#ffffff'], ['#ff7b00', '#ffffff'], ['#0077b6', '#ffd60a']], lean: -1,
  },
  pharmacy: {
    names: ['WellPoint Pharmacy', 'Mint Leaf Pharmacy', 'Remedy Corner', 'CareWay Pharmacy'],
    posh: ['Apothecary Lane', 'The Wellness Dispensary'],
    colors: [['#4fb3bf', '#ffffff'], ['#2d6a4f', '#ffffff']], lean: -0.5,
  },
  bookshop: {
    names: ['Dog-Eared Books', 'Page Turners', 'The Book Nook', 'Paperback Alley', 'Chapter & Verse'],
    posh: ['Folio & Quill', 'The Gilded Spine', 'Marginalia'],
    colors: [['#7a5c3e', '#fdf6e3'], ['#264653', '#e9c46a']],
  },
  florist: {
    names: ['Petal Pushers', 'Bloom Box', 'Stem & Stalk', 'Daisy Chain'],
    posh: ['Fleur Atelier', 'The Peony Room'],
    colors: [['#e86f9a', '#ffffff'], ['#6a994e', '#f2e8cf']],
  },
  electronics: {
    names: ['Gadget Depot', 'Plug & Play', 'Volt Corner', 'Byte Bazaar', 'PixelPoint'],
    posh: ['Lumen Tech Gallery', 'Halo Studio', 'Graphite Gallery'],
    colors: [['#3b6fd4', '#ffffff'], ['#111827', '#22d3ee'], ['#ef4444', '#ffffff']], founder: false,
  },
  supermarket: {
    names: ['FreshMart', 'Value Basket', 'Green Basket', 'Market Fresh', 'ThriftCart'],
    posh: ['The Provisioner', 'Gourmet Larder', 'Hearth & Harvest Grocers'],
    colors: [['#2f9e44', '#ffffff'], ['#e63946', '#ffffff'], ['#ffb703', '#023047']], lean: -0.5, top: 'Luxury food hall',
  },
  marketStalls: {
    names: ['Lantern Lane Market', 'Saturday Square Stalls', 'Corner Market', 'The Pop-Up Row'],
    posh: ['The Artisan Market', 'Makers\' Yard'],
    colors: [['#bc6c25', '#fefae0'], ['#606c38', '#fefae0']], lean: -0.5, top: 'Celebrated market',
  },
  petShop: {
    names: ['Paws & Claws', 'Happy Tails Pet Supplies', 'Fetch!', 'Whisker Corner'],
    posh: ['The Pampered Paw', 'Maison Chien'],
    colors: [['#f2a541', '#3d2b1f'], ['#457b9d', '#f1faee']],
  },
  sportsStore: {
    names: ['Sprint Sports', 'Game Day Gear', 'Active Zone', 'Kickstart Sports', 'Fast Lane Sports'],
    posh: ['Podium Performance', 'Summit & Stride', 'Peak Form Athletics'],
    colors: [['#ef476f', '#ffffff'], ['#073b4c', '#06d6a0'], ['#111111', '#ffd166']],
  },
  toyStore: {
    names: ['Toy Box Junction', 'Playtime Palace', 'Bricks & Blocks', 'Wind-Up World', 'Giggle Garage'],
    posh: ['The Wooden Horse', 'Wonderwhistle Workshop', 'Marvellous Toy Emporium'],
    colors: [['#ffd166', '#ef476f'], ['#118ab2', '#ffd166'], ['#ef476f', '#ffffff']], lean: -0.5, top: 'Flagship toy emporium',
  },
  jewellery: {
    names: ['Sparkle Street', 'Gold Rush Jewellers', 'Silver Lining Jewellery', 'Charm & Chain'],
    posh: ['Maison Aurèle', 'Halden & Vey', 'Lumière Joaillerie', 'The Diamond Vault'],
    colors: [['#c9a227', '#1b1b1b'], ['#1b1b1b', '#e5e5e5']], lean: 1, founder: true,
  },
  beautyStore: {
    names: ['Glow Up Beauty', 'Blush & Brush', 'Lip Service', 'Pretty Penny Cosmetics'],
    posh: ['Atelier Éclat', 'Velour Beauty House', 'Rosewater & Rouge'],
    colors: [['#f28ab2', '#ffffff'], ['#ffe5ec', '#c9184a'], ['#111111', '#ffafcc']], founder: true,
  },
  departmentStore: {
    names: ['Bradley & Moss', 'The Big Store', 'Everyday Emporium', 'Marlow\'s'],
    posh: ['Halcyon & Hart', 'Ashcombe & Vine', 'The Grand Arcade Store', 'Whitlock\'s of the City'],
    colors: [['#5e548e', '#ffffff'], ['#1d3557', '#f1faee'], ['#9d0208', '#ffffff']], lean: 0.5,
  },
};
