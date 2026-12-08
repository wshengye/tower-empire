/**
 * CLEANING — how fast places get dirty and how fast cleaners clean them.
 *
 * Dirt runs from 0 (spotless) to 100 (filthy). Homes are cleaned by their residents, so only
 * offices, shops, cafés, restaurants, lobbies, car parks and the metro collect dirt.
 * Dirty places put people off: see NOTICE_FROM and the *_PENALTY values.
 *
 * SENDING SOMEONE YOURSELF (a room's Cleanliness section, or a floor's lobby)
 *   • "Clean now": the nearest cleaner on shift (in-house or contract) drops what they're doing and
 *     goes there first. Offered once it's at least NOW_FROM dirty.
 *   • "Call a cleaner": when nobody's on shift, a cleaning firm sends someone for that one job. They
 *     take CALL_OUT_MIN to get here, cost CALL_OUT_FEE (paid when you call), and leave once it's clean.
 */
import { isOffice, type RoomKind } from './rooms';

export interface Shift { id: 'night' | 'early' | 'late'; name: string; from: number; to: number }

export const CLEANING = {
  /** Dirt each customer leaves behind, by business type. A busy café gets about 60 dirtier a day. */
  PER_CUSTOMER: {
    cafe: 0.8, restaurant: 0.6, shop: 0.4, foodCourt: 0.3,
    bakery: 1, bubbleTea: 1, noodleBar: 1, fastFood: 0.6, fineDining: 1.5, bar: 1.2,
    curryHouse: 0.8, trattoria: 0.7, sushiBar: 0.6, steakhouse: 0.9, koreanBbq: 1.1,
    convenience: 0.5, pharmacy: 0.6, bookshop: 0.8, florist: 1.5, electronics: 0.8, supermarket: 0.35,
    gym: 1.1, salon: 2.5, clinic: 1.6, laundromat: 1.2, daycare: 5, spa: 2.2,
    cinema: 0.35, arcade: 0.6, karaoke: 1.2, rooftopBar: 0.9,
    // function rooms: per event guest (a full Ballroom after a wedding is about 60)
    conferenceRoom: 2, ballroom: 0.8,
    // Milestone 4: per visitor (a busy Expo day or a full arena leaves a real mess)
    observationDeck: 0.4, skyGarden: 0.6, expoHall: 0.35, skyArena: 0.3, skyPavilion: 0.4,
    // outdoors: leaves, crumbs and wet footprints
    pocketPark: 0.5, marketStalls: 0.6, terraceCafe: 0.8, terraceGarden: 0.5, rooftopPool: 0.5, openAirCinema: 0.4,
    // pets: muddy paws, fur and the odd accident (a Pet Relief Room needs hosing down often)
    petRelief: 3, dogRun: 1, petShop: 0.7, vet: 1.5, groomer: 2.5,
    // kids: muddy shoes, crumbs and crayons (a pupil is there all day)
    school: 0.6, kidsClub: 1.5, playground: 0.6,
    // the venue round
    dimSum: 0.8, thaiKitchen: 0.8, taqueria: 0.9, dessertParlour: 1.1,
    sportsStore: 0.6, toyStore: 0.9, jewellery: 0.8, beautyStore: 0.7, departmentStore: 0.25,
  } as Partial<Record<RoomKind, number>>,
  /** Offices: dirt per worker for each hour they're at their desk (6 workers × 9 h ≈ 50 a day). */
  PER_WORKER_HOUR: 0.9,
  /** Ground-floor lobby: dirt per person walking in or out, for a 30-tile lobby. Smaller lobbies get dirty faster. */
  LOBBY_PER_PERSON: 0.12,
  /** Places that get dirty on their own, per day. */
  PER_DAY: { carPark: 25, metro: 30, skyLobby: 12 } as Partial<Record<RoomKind, number>>,

  /** How fast a cleaner works: dirt removed per game minute in a 4-tile room (a 12-tile room takes 3× as long). */
  RATE_PER_MIN: 2.5,
  /** Cleaners only bother with places dirtier than this. */
  MIN_DIRT: 12,
  /** "Clean now" and "Call a cleaner" are offered from this much dirt. */
  NOW_FROM: 5,
  /** "Call a cleaner": the fee for one job, and how long they take to get here (game minutes, from, to). */
  CALL_OUT_FEE: 120,
  CALL_OUT_MIN: [10, 20] as [number, number],
  /** People start to notice dirt above this level. */
  NOTICE_FROM: 25,
  /** Satisfaction lost per point of dirt above NOTICE_FROM (offices, businesses), and for a grubby lobby (everyone). */
  ROOM_PENALTY: 0.35,
  LOBBY_PENALTY: 0.15,
  /** Customers avoid dirty places: at 100 dirt, half as many choose it. */
  FOOTFALL_LOSS: 0.5,

  /** In-house cleaners (need a Janitor's Room): wage per hour on shift, and how many one room can hold. */
  WAGE: 16,
  PER_ROOM: 4,
  /** Letting a cleaner go costs this many hours of their wage. */
  SEVERANCE_HOURS: 8,
  /** Contract cleaners: charged per cleaner for every hour of their shift. */
  CONTRACT_RATE: 28,
  CONTRACT_MAX: 12,
  /** Shifts (24h clock). Night shifts clean while offices and shops are empty. */
  SHIFTS: [
    { id: 'night', name: 'Night 22–06', from: 22, to: 6 },
    { id: 'early', name: 'Early 06–14', from: 6, to: 14 },
    { id: 'late', name: 'Late 14–22', from: 14, to: 22 },
  ] as Shift[],
};

/** Does this room collect dirt? */
export function getsDirty(k: RoomKind): boolean {
  return isOffice(k) || k === 'lobby' || k in CLEANING.PER_CUSTOMER || k in CLEANING.PER_DAY;
}

export function shiftDef(id: Shift['id']): Shift {
  return CLEANING.SHIFTS.find((s) => s.id === id) ?? CLEANING.SHIFTS[0];
}

/** Is hour h inside the shift (shifts can wrap past midnight)? */
export function inShift(s: Shift, h: number): boolean {
  return s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to;
}
