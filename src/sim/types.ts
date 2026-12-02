import type { RoomKind } from '../data/rooms';
import type { TransportKind } from '../data/transport';

export type RentTier = 0 | 1 | 2 | 3;

/** A floor is one continuous strip of tiles [x0, x1). */
export interface Strip { x0: number; x1: number }

export type RoomStatus = 'vacant' | 'occupied' | 'leaving';

export interface Room {
  id: number;
  kind: RoomKind;
  level: number;
  x: number;
  w: number;
  tier: RentTier;
  status: RoomStatus;
  /** Satisfaction 0–100 (venues: business health). */
  sat: number;
  /** Consecutive days below the move-out threshold. */
  lowDays: number;
  /** Rolling score of how good its people's trips have been (0–100). */
  tripScore: number;
  /** Person ids of workers or residents. */
  occupants: number[];
  customersToday: number;
  salesToday: number;
  customersYesterday: number;
  salesYesterday: number;
  builtDay: number;
  /** Player has taken this room off the market: it won't lease until reopened. */
  closed?: boolean;
  // runtime (not saved)
  inside?: number;
  noAccess?: boolean;
  parked?: number;
}

export interface Transport {
  id: number;
  kind: TransportKind;
  /** Left tile of the bank. */
  x: number;
  /** Width in tiles (lifts: 2 × cars). */
  w: number;
  bottom: number;
  top: number;
  cars: number;
  /** Levels where the player switched the stop off. */
  disabledStops: number[];
  homeLevel: number;
  builtCost: number;
}

export type PersonKind = 'worker' | 'resident' | 'visitor';
export type ArrivalMode = 'walk' | 'car' | 'metro';

export type Leg =
  | { t: 'walk'; level: number; x: number }
  | { t: 'lift'; tr: number; from: number; to: number }
  | { t: 'stair'; tr: number; from: number; to: number };

export type Purpose = 'arrive' | 'home' | 'leave' | 'toVenue' | 'fromVenue' | 'moveIn';

export type Dest =
  | { kind: 'room'; roomId: number }
  | { kind: 'exit'; via: ArrivalMode; roomId?: number };

/** A person moving around the building right now. Never saved. */
export interface Agent {
  level: number;
  /** Position in metres. */
  x: number;
  lane: number;
  legs: Leg[];
  li: number;
  phase: 'walk' | 'wait' | 'ride' | 'stairs' | 'platform';
  facing: 1 | -1;
  purpose: Purpose;
  dest: Dest;
  startT: number;
  waitSince: number;
  waited: number;
  bank?: number;
  car?: number;
  /** Stair/escalator animation. */
  sFromX?: number;
  sToX?: number;
  sT?: number;
  sDur?: number;
  sFrom?: number;
  sTo?: number;
}

export interface Person {
  id: number;
  kind: PersonKind;
  name: string;
  home?: number;
  work?: number;
  mode: ArrivalMode;
  /** Seed for clothes / skin colours. */
  look: number;
  stress: number;
  /** Residents: commutes out on weekdays. */
  commuter: boolean;
  where: 'outside' | 'room' | 'moving';
  roomId?: number;
  /** Car park where this person's car is parked. */
  parkedAt?: number;
  // runtime
  ag?: Agent;
  /** Venue visit ends at this time. */
  stayUntil?: number;
  /** An action that fired while the person was busy. */
  pending?: string;
  /** Visitors: venues still to visit. */
  plan?: number;
  fails?: number;
}

export interface DayStats {
  day: number;
  income: number;
  expenses: number;
  population: number;
  avgSat: number;
  visitors: number;
  avgWait: number;
  breakdown: Record<string, number>;
}

export interface Notice {
  id: number;
  t: number;
  level: 'info' | 'good' | 'warn' | 'bad';
  text: string;
  /** Optional focus target. */
  focus?: { level: number; x: number };
  roomId?: number;
}
