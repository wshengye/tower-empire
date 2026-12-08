/**
 * TRANSPORT — stairs, escalators and lifts. Tweak costs, speeds and capacities here.
 */

export type TransportKind = 'stairs' | 'escalator' | 'liftStd' | 'liftService' | 'liftExpress' | 'maglev';

export interface TransportDef {
  kind: TransportKind;
  name: string;
  blurb: string;
  isLift: boolean;
  /** Tiles wide (for lifts: tiles per car; each extra car widens the bank). */
  tiles: number;
  unlockStar: number;
  /** Build cost: base + perFloor × floors spanned + perCar × (cars − 1). */
  cost: number;
  costPerFloor: number;
  costPerCar: number;
  /** Upkeep per day (lifts: per car). */
  upkeep: number;
  /** Lifts only. */
  capacity: number;
  /** Top speed in floors per sim second, and acceleration in floors/s². */
  speed: number;
  accel: number;
  /** Most floors a single lift can span. */
  maxSpan: number;
  maxCars: number;
  /** Seconds to open or close the doors, and per person boarding/leaving. */
  doorS: number;
  boardS: number;
  /** Express lifts only stop at lobby, sky-lobby and transit floors. */
  expressOnly: boolean;
  /** Service lifts carry staff, cleaners, housekeepers and emergency crews only: guests, tenants and visitors never use them. */
  staffOnly?: boolean;
  /** Maglev: all the cabins share two shafts and circulate (up one, down the other), so more cabins don't widen it
   *  (sim/lifts.ts, MaglevLoop). `tiles` is the width of both shafts together. */
  sharedShafts?: boolean;
  color: string;
  asset: string;
}

export const TRANSPORT: Record<TransportKind, TransportDef> = {
  stairs: {
    kind: 'stairs', name: 'Stairs', blurb: 'Links a floor to the one above. Free to run, but people only climb a few floors.',
    isLift: false, tiles: 2, unlockStar: 1, cost: 600, costPerFloor: 0, costPerCar: 0, upkeep: 0,
    capacity: 0, speed: 0, accel: 0, maxSpan: 1, maxCars: 1, doorS: 0, boardS: 0, expressOnly: false,
    color: '#8a9bb0', asset: 'stairs',
  },
  escalator: {
    kind: 'escalator', name: 'Escalator', blurb: 'High-capacity link between two floors. Great for lobbies and food floors. It runs in front of the shopfronts, so a shop or café can sit right behind it.',
    isLift: false, tiles: 3, unlockStar: 2, cost: 3_000, costPerFloor: 0, costPerCar: 0, upkeep: 20,
    capacity: 0, speed: 0, accel: 0, maxSpan: 1, maxCars: 1, doorS: 0, boardS: 0, expressOnly: false,
    color: '#7fb0a8', asset: 'escalator',
  },
  liftStd: {
    kind: 'liftStd', name: 'Lift', blurb: 'Stops at every floor in its span (toggle stops in the inspector). 14 people, up to 30 floors, 6 cars, standing up to 3 deep. Build one on top of another lift and it goes in behind it.',
    isLift: true, tiles: 2, unlockStar: 1, cost: 5_000, costPerFloor: 150, costPerCar: 2_500, upkeep: 15,
    capacity: 14, speed: 4, accel: 3, maxSpan: 30, maxCars: 6, doorS: 0.5, boardS: 0.15, expressOnly: false,
    color: '#cfd8e3', asset: 'elevator_cabin',
  },
  liftService: {
    kind: 'liftService', name: 'Service Lift', blurb: 'Staff only: cleaners, housekeepers, venue staff and emergency crews. Cheaper and slower, and keeps your guest lifts clear. 10 people, up to 30 floors.',
    isLift: true, tiles: 2, unlockStar: 2, cost: 3_500, costPerFloor: 100, costPerCar: 1_800, upkeep: 10,
    capacity: 10, speed: 2.5, accel: 2, maxSpan: 30, maxCars: 4, doorS: 0.7, boardS: 0.2, expressOnly: false, staffOnly: true,
    color: '#9fb59a', asset: 'elevator_cabin_service',
  },
  liftExpress: {
    kind: 'liftExpress', name: 'Express Lift', blurb: 'Fast, 24 people, any height. Only stops at lobbies, sky lobbies and transit floors.',
    isLift: true, tiles: 2, unlockStar: 2, cost: 12_000, costPerFloor: 300, costPerCar: 5_000, upkeep: 30,
    capacity: 24, speed: 9, accel: 4.5, maxSpan: 200, maxCars: 6, doorS: 0.6, boardS: 0.12, expressOnly: true,
    color: '#e6c36a', asset: 'elevator_cabin_express',
  },
  // Milestone 5: future transit
  maglev: {
    kind: 'maglev', name: 'Maglev Lift',
    blurb: 'Ropeless cabins that circulate like a loop: up one shaft, across the top, down the other. 20 people a cabin, and up to 12 cabins share the two shafts, each stopping only where someone gets on or off. Huge capacity at any height, and no cables to wear out.',
    isLift: true, tiles: 4, unlockStar: 5, cost: 40_000, costPerFloor: 600, costPerCar: 6_000, upkeep: 40,
    capacity: 20, speed: 8, accel: 4, maxSpan: 200, maxCars: 12, doorS: 0.35, boardS: 0.1, expressOnly: false, sharedShafts: true,
    color: '#7fdbe6', asset: 'maglev_cabin',
  },
};

/**
 * BUILDING DEPTH — the tower is 8 m deep, and a lift car only needs about a third of that, so lifts
 * share space front to back:
 *  - a lift bank stands its cars one behind another (up to ROWS deep) before it gets any wider, so
 *    a 6-car bank is 2 shafts (4 m) wide instead of 6 (12 m). The inspector sets how deep (1–3).
 *  - another lift can stand in the rows behind one: build it on top of the first (an express behind
 *    a local, say).
 *  - escalators run in the front atrium, in front of the shopfronts, so a shop, café or office can
 *    sit right behind one. Stairs and maglevs still take the full depth.
 */
export const DEPTH = {
  /** Cars that fit one behind another in a shaft. */
  ROWS: 3,
  /** Depth of each row (the 8 m tower ÷ 3), in metres. */
  ROW_M: 8 / 3,
  /** Gap between the front of the shaft and the first car, in metres. */
  FRONT_GAP_M: 0.25,
  /** How deep a car is drawn in its row (the model is 3.5 m deep; it's squeezed to fit), in metres. */
  CAR_M: 2.3,
  /** Escalators: how far in front of the shopfronts the moving stairs run (the middle of the walkway), in metres. */
  ESCALATOR_Z_M: 1.0,
  /** How wide an escalator is, front to back, balustrades included (the model is this deep), in metres. */
  ESCALATOR_W_M: 1.6,
};

/** Can this lift share its shaft's depth (standard, service and express lifts; not maglevs)? */
export const sharesDepth = (def: TransportDef) => def.isLift && !def.sharedShafts;

/**
 * How many tiles a transport takes: a lift bank's cars stand `rows` deep, then it widens by a shaft
 * for each further row of cars (a maglev's cabins share its two shafts).
 */
export function transportWidth(def: TransportDef, cars: number, rows = 1): number {
  return sharesDepth(def) ? def.tiles * Math.ceil(cars / Math.max(1, Math.min(rows, cars))) : def.tiles;
}

/**
 * DOUBLE-DECK CARS (from ★4). A Lift or Express Lift can switch to cars with two decks, one above the
 * other. Each stop serves two floors at once (floors 1 and 2 together, 3 and 4, and so on, counted from
 * the bottom of the lift), so a car makes half the stops and carries twice the people (`capacity` on
 * each deck). The bank is no wider: it's the same shafts, with taller cars.
 */
export const DOUBLE_DECK = {
  /** The star that opens them. */
  STAR: 4,
  /** Lifts that can have them. */
  KINDS: ['liftStd', 'liftExpress'] as TransportKind[],
  /** Converting costs this much per car (and each car added later costs this on top of the usual price). */
  COST_PER_CAR: 12_000,
  /** Extra upkeep per car a day. */
  UPKEEP_PER_CAR: 12,
};

/** Can this lift have double-deck cars? */
export const canDoubleDeck = (kind: TransportKind) => DOUBLE_DECK.KINDS.includes(kind);

/** Upkeep a day: lifts per car (more for double-deck cars), everything else per flight. */
export function transportUpkeep(tr: { kind: TransportKind; cars: number; decks?: number }): number {
  const def = TRANSPORT[tr.kind];
  if (!def.isLift) return def.upkeep;
  return (def.upkeep + (tr.decks === 2 ? DOUBLE_DECK.UPKEEP_PER_CAR : 0)) * tr.cars;
}

export const TRANSPORT_ORDER: TransportKind[] = ['stairs', 'escalator', 'liftStd', 'liftService', 'liftExpress', 'maglev'];
