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
    kind: 'escalator', name: 'Escalator', blurb: 'High-capacity link between two floors. Great for lobbies and food floors.',
    isLift: false, tiles: 3, unlockStar: 2, cost: 3_000, costPerFloor: 0, costPerCar: 0, upkeep: 20,
    capacity: 0, speed: 0, accel: 0, maxSpan: 1, maxCars: 1, doorS: 0, boardS: 0, expressOnly: false,
    color: '#7fb0a8', asset: 'escalator',
  },
  liftStd: {
    kind: 'liftStd', name: 'Lift', blurb: 'Stops at every floor in its span (toggle stops in the inspector). 14 people, up to 30 floors, 6 cars.',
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

/** How many tiles a transport takes: lifts widen with each car (a maglev's cabins share its two shafts). */
export function transportWidth(def: TransportDef, cars: number): number {
  return def.isLift && !def.sharedShafts ? def.tiles * cars : def.tiles;
}

export const TRANSPORT_ORDER: TransportKind[] = ['stairs', 'escalator', 'liftStd', 'liftService', 'liftExpress', 'maglev'];
