/**
 * UTILITIES — power, water and data, and the plant rooms that supply them.
 *
 * HOW IT WORKS
 *   • Every room needs some power, water and data each day: `DEMAND` (per tile, by category) with
 *     `DEMAND_OVERRIDE` for rooms that need much more or less. Lifts and escalators need power.
 *   • Plant rooms supply a set amount to a band of floors around them (zones by height): a
 *     Substation powers 25 floors up and down, pumps push water 30 floors up (and feed 10 below),
 *     a Comms Room's cables reach 20 floors each way. Tall towers need plant floors higher up.
 *   • Whatever your plant rooms don't cover, the city supplies at a higher price ("Utility bills"),
 *     but only up to `CITY_REACH` floors above the street (and every basement). Above that, uncovered
 *     floors run short.
 *   • Running short is gentle: grumbling tenants, and slower lifts in a brownout. Nothing shuts down.
 *   • Power cuts (an emergency card) come more often when floors run short of power or a Substation
 *     runs flat out, and less often when every floor is on your own supply (`CUT_RISK`).
 *   • A Backup Generator doesn't supply power day to day. In a power cut it keeps the lifts in its
 *     reach running at full speed (`GENERATOR`), instead of crawling on batteries.
 *
 * Units are "a tile's worth": an office tile needs 1 power, 0.3 water and 1 data a day.
 */
import type { RoomCategory, RoomKind } from './rooms';

export type Network = 'power' | 'water' | 'data';
export const NETWORK_ORDER: Network[] = ['power', 'water', 'data'];

export interface NetworkDef {
  name: string;
  /** Plain word for the unit in the UI ("120 power"). */
  unit: string;
  /** Satisfaction line for a room that's running short. */
  shortLabel: string;
  /** Most satisfaction a room loses when it gets none of this at all (scaled by how short it is). */
  shortSat: number;
  /** What the city charges per unit per day for whatever your plant rooms don't cover. */
  cityPrice: number;
  /** Colour in the Utilities view legend. */
  color: string;
}

export const NETWORKS: Record<Network, NetworkDef> = {
  power: { name: 'Power', unit: 'power', shortLabel: 'Power shortage', shortSat: 10, cityPrice: 0.35, color: '#f2c12e' },
  water: { name: 'Water', unit: 'water', shortLabel: 'Low water pressure', shortSat: 10, cityPrice: 0.3, color: '#4aa8ff' },
  data: { name: 'Data', unit: 'data', shortLabel: 'Slow internet', shortSat: 8, cityPrice: 0.3, color: '#b07cff' },
};

export interface PlantDef {
  network: Network;
  /** Units a day it can supply. */
  supply: number;
  /** Floors it reaches above and below its own floor. */
  up: number;
  down: number;
}

/** The plant rooms (their cost, size and look are in data/rooms.ts). */
export const PLANTS: Partial<Record<RoomKind, PlantDef>> = {
  substation: { network: 'power', supply: 160, up: 25, down: 25 },
  waterPumps: { network: 'water', supply: 120, up: 30, down: 10 },
  commsRoom: { network: 'data', supply: 140, up: 20, down: 20 },
};

type Need = [power: number, water: number, data: number];

export const UTILITIES = {
  /** The city mains reach this many floors above the street; every basement is in reach too. */
  CITY_REACH: 10,
  /** Per tile, by category: [power, water, data]. */
  DEMAND: {
    core: [0.3, 0.1, 0.1],
    work: [1, 0.3, 1],
    living: [0.6, 0.8, 0.5],
    hotel: [0.7, 0.9, 0.4],
    food: [1.4, 1.2, 0.2],
    retail: [0.8, 0.1, 0.3],
    services: [0.5, 0.3, 0.3],
    leisure: [1, 0.4, 0.3],
    transit: [0.1, 0, 0],
    utility: [0, 0, 0],
  } as Record<RoomCategory, Need>,
  /** Rooms that differ from their category. */
  DEMAND_OVERRIDE: {
    metro: [0, 0, 0], // the city runs the trains
    spa: [1, 1.6, 0.2],
    gym: [1, 0.7, 0.3],
    laundromat: [1.2, 1.6, 0.1],
    cinema: [1.6, 0.2, 0.5],
    arcade: [1.6, 0.1, 0.6],
    playground: [0.1, 0.3, 0], // a drinking fountain and the evening lights
    school: [0.8, 0.8, 0.8],
    clinic: [0.8, 0.6, 0.6],
    conferenceRoom: [0.8, 0.2, 1.2],
    linenRoom: [0.8, 1.4, 0.1],
    security: [0.6, 0.1, 1],
  } as Partial<Record<RoomKind, Need>>,
  /** Power per lift car, and per escalator. */
  LIFT_POWER: 3,
  ESCALATOR_POWER: 1,
  /** Offices mind slow internet more than homes do: data shortage hits them this much harder. */
  DATA_OFFICE_MUL: 1.5,
  /** In a brownout, lifts slow toward this share of their speed (when the floors they serve get no power at all). */
  BROWNOUT_LIFT: 0.7,
  /** Towers built before utilities existed get this many game days before shortages start to bite. */
  GRACE_DAYS: 3,
  /** How likely a power cut is, compared with usual, by the state of your power supply. */
  CUT_RISK: {
    /** Every floor on your own supply: half as likely. */
    SELF: 0.5,
    /** Floors running short: up to this many times as likely (at a third of demand short, or more). */
    SHORT_MAX: 3,
    /** A Substation running at FLAT_OUT_LOAD or more of its supply: this much more likely on top. */
    FLAT_OUT: 1.5,
    FLAT_OUT_LOAD: 0.95,
  },
  /** A Backup Generator (data in rooms.ts: generator): lift cars it can keep going, and floors it reaches each way. */
  GENERATOR: { CARS: 8, UP: 30, DOWN: 30 },
};
