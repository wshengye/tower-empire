/**
 * STRUCTURE & AGEING — what keeps a tall tower steady, and what wears out.
 *
 * OUTRIGGERS (every SPAN floors)
 *   A tower's frame can rise SPAN floors above the street before it needs an Outrigger Truss: a
 *   room of steel trusses that ties the core to the outer columns. Each one lets the frame rise
 *   another SPAN floors above it. Floors further than that above the last outrigger (or the street)
 *   sway: homes, offices, hotel rooms and function rooms there lose happiness, SWAY_PER_FLOOR for
 *   every floor past the span, at most SWAY_MAX.
 *   An outrigger's floor is a "plant floor": plant rooms on it (Substation, Water Tanks & Pumps,
 *   Comms Room) supply PLANT_FLOOR_OUTPUT more and reach PLANT_FLOOR_REACH floors further each way.
 *   The trusses carry the heavy kit and the risers.
 *
 * WIND DAMPER (towers taller than DAMPER.FROM floors)
 *   A tower with more than DAMPER.FROM floors above the street needs a Wind Damper within
 *   DAMPER.TOP_BAND floors of its top. Without one, floors above DAMPER.FROM sway in the wind.
 *   People there lose happiness: DAMPER.SAT × the day's wind (DAMPER.WIND, by weather). In a storm,
 *   lifts that reach above DAMPER.FROM slow to DAMPER.STORM_LIFT of their speed.
 *
 * AGEING (data AGEING below)
 *   Rooms wear out: 0 is like new, 100 is worn out. Each day a room gains WEAR_PER_DAY for its kind,
 *   plus PER_CUSTOMER for every customer it had (busy places age faster). An empty unit ages at
 *   VACANT_MUL of that.
 *   From TIRED_FROM, people notice: tenants, hotel guests, organisers and the customers of a
 *   business you run lose up to WEAR_SAT happiness at 100. Worn plant rooms supply up to
 *   PLANT_LOSS less.
 *   Refurbish a room from its inspector. It costs REFURB_SHARE of its build cost × how worn it is,
 *   and makes the room like new. Its tenants are pleased: FRESH_SAT for FRESH_DAYS. Upgrades stay.
 *
 * Towers saved before this update get GRACE_DAYS before swaying and wear start to count.
 */
import type { Weather } from './seasons';

export const STRUCTURE = {
  /** Floors the frame can rise above the street, or above an Outrigger Truss, before it needs (another) one. */
  SPAN: 25,
  /** Happiness lost for each floor past the span (homes, offices, hotel rooms, function rooms). */
  SWAY_PER_FLOOR: 0.6,
  SWAY_MAX: 12,
  /** Plant rooms on an outrigger's floor: this much more supply … */
  PLANT_FLOOR_OUTPUT: 0.25,
  /** … and this many floors more reach, up and down. */
  PLANT_FLOOR_REACH: 5,
  DAMPER: {
    /** Towers with more than this many floors above the street need a Wind Damper. */
    FROM: 60,
    /** It must be within this many floors of the top (its `output` upgrades stretch this). */
    TOP_BAND: 15,
    /** Happiness lost above FROM floors at a wind of 1 (no damper). */
    SAT: 10,
    /** The day's wind, by weather (seasons on). */
    WIND: { clear: 0.3, cloudy: 0.5, rain: 0.7, storm: 1.6, heat: 0.2, snow: 0.8 } as Record<Weather, number>,
    /** With seasons off: an ordinary day's wind. */
    CALM_WIND: 0.5,
    /** In a storm, lifts reaching above FROM run at this share of their speed (no damper). */
    STORM_LIFT: 0.6,
  },
  /** Days of grace for towers saved before structure and ageing. */
  GRACE_DAYS: 10,
};

export type WearGroup = 'home' | 'office' | 'venue' | 'hotel' | 'function' | 'plant';

export const AGEING = {
  /** Wear a day, by kind of room (100 = worn out). A game year is 120 days. */
  WEAR_PER_DAY: { home: 0.3, office: 0.35, venue: 0.45, hotel: 0.5, function: 0.4, plant: 0.35 } as Record<WearGroup, number>,
  /** Extra wear for each customer a venue had today. */
  PER_CUSTOMER: 0.004,
  /** An empty unit ages at this share of the rate. */
  VACANT_MUL: 0.3,
  /** People start to notice from here ("A bit tired") … */
  TIRED_FROM: 35,
  /** … and call it worn out from here (the advisor says so). */
  WORN_FROM: 70,
  /** Happiness lost at 100 wear (scaled from TIRED_FROM). */
  WEAR_SAT: 14,
  /** A plant room at 100 wear supplies this much less (scaled from TIRED_FROM). */
  PLANT_LOSS: 0.3,
  /** Refurbishing costs this share of the room's build cost × wear / 100 … */
  REFURB_SHARE: 0.4,
  /** … but at least this much. */
  REFURB_MIN: 200,
  /** Too fresh to refurbish below this wear. */
  REFURB_FROM: 10,
  /** Tenants of a just-refurbished room: this much happier for this many days. */
  FRESH_SAT: 4,
  FRESH_DAYS: 7,
};
