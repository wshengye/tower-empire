/**
 * TRANSPORT — stairs, escalators and lifts. Tweak costs, speeds and capacities here.
 */

export type TransportKind = 'stairs' | 'escalator' | 'liftStd' | 'liftExpress';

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
  color: string;
  asset: string;
}

export const TRANSPORT: Record<TransportKind, TransportDef> = {
  stairs: {
    kind: 'stairs', name: 'Stairs', blurb: 'Links a floor to the one above. Free to run, but people only climb a few floors.',
    isLift: false, tiles: 2, unlockStar: 1, cost: 8_000, costPerFloor: 0, costPerCar: 0, upkeep: 0,
    capacity: 0, speed: 0, accel: 0, maxSpan: 1, maxCars: 1, doorS: 0, boardS: 0, expressOnly: false,
    color: '#8a9bb0', asset: 'stairs',
  },
  escalator: {
    kind: 'escalator', name: 'Escalator', blurb: 'High-capacity link between two floors. Great for lobbies and food floors.',
    isLift: false, tiles: 3, unlockStar: 2, cost: 30_000, costPerFloor: 0, costPerCar: 0, upkeep: 300,
    capacity: 0, speed: 0, accel: 0, maxSpan: 1, maxCars: 1, doorS: 0, boardS: 0, expressOnly: false,
    color: '#7fb0a8', asset: 'escalator',
  },
  liftStd: {
    kind: 'liftStd', name: 'Lift', blurb: 'Stops at every floor in its span (toggle stops in the inspector). 14 people, up to 30 floors, 6 cars.',
    isLift: true, tiles: 2, unlockStar: 1, cost: 60_000, costPerFloor: 2_000, costPerCar: 30_000, upkeep: 250,
    capacity: 14, speed: 4, accel: 3, maxSpan: 30, maxCars: 6, doorS: 0.5, boardS: 0.15, expressOnly: false,
    color: '#cfd8e3', asset: 'elevator_cabin',
  },
  liftExpress: {
    kind: 'liftExpress', name: 'Express Lift', blurb: 'Fast, 24 people, any height. Only stops at lobbies, sky lobbies and transit floors.',
    isLift: true, tiles: 2, unlockStar: 2, cost: 150_000, costPerFloor: 4_000, costPerCar: 60_000, upkeep: 500,
    capacity: 24, speed: 9, accel: 4.5, maxSpan: 200, maxCars: 6, doorS: 0.6, boardS: 0.12, expressOnly: true,
    color: '#e6c36a', asset: 'elevator_cabin_express',
  },
};

export const TRANSPORT_ORDER: TransportKind[] = ['stairs', 'escalator', 'liftStd', 'liftExpress'];
