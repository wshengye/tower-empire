/**
 * LEVELS — how a tower grows: XP fills a level bar, each level opens something new, and each star
 * (the big milestones) switches on new systems that make the game harder.
 *
 * HOW IT WORKS
 *   • You earn XP by playing (`XP` below): tenants moving in, the first of each kind of room you
 *     build, each day's profit and visitors, reviews, emergencies dealt with, decisions made, and the
 *     getting-started steps.
 *   • `LEVELS` lists what each level opens and the total XP it takes. Levels come in tiers of five,
 *     one tier per star. The first level of a tier (`starUp: true`) needs that star instead of XP:
 *     you can't pass the last level of a tier until the tower is promoted (data/stars.ts). XP you
 *     earn while waiting is kept, so the next levels can come quickly after a promotion.
 *   • `STAR_CHANGES` says what each new star switches on (the systems themselves are gated by
 *     `FEATURE_STAR`).
 *
 * TO EDIT
 *   • Move a room to another level by moving its name between `unlocks` lists. Every room and
 *     transport must appear exactly once (a test checks this). Names are the keys in data/rooms.ts
 *     and data/transport.ts.
 *   • `xp` is the total from the start, so each level's number must be bigger than the one before
 *     (a star-up level repeats the one before it).
 *
 * PACING (the rule: by a tier's last level, the next star should be within reach)
 *   Tuned with a bot that plays a sensible game (2 offices : 1 home, venues, lift cars as needed):
 *   • ★1: about 650 XP on day 1 (the starting money fills ~50 units), then ~70 a day. Level 3 by the
 *     end of day 1, level 4 around day 6, level 5 around day 12 — when ★2's checklist is met.
 *     ★2 came on day 15.
 *   • ★2: ~100–300 XP a day as the tower grows; levels 7–10 spread over roughly days 20–50.
 *   • ★3 and up are estimates (about 700–900 XP a day once profit XP hits its cap), set low enough
 *     that the level shouldn't be what holds a promotion back. Retune once they've been play-tested.
 */
import type { RoomKind } from './rooms';
import type { TransportKind } from './transport';

export type Unlock = RoomKind | TransportKind;

export interface LevelDef {
  level: number;
  /** Total XP needed (from the start of the game). */
  xp: number;
  /** The star tier this level belongs to. */
  star: number;
  /** The first level of a star's tier: reached by the promotion, not by XP. */
  starUp?: boolean;
  unlocks: Unlock[];
}

/** Where XP comes from. */
export const XP = {
  /** A tenant signs a lease: a home, an office, a shop or a venue. (Kept small: the starting money
   *  fills ~50 units on day 1, and a big tenant bonus would hand out the whole first tier at once.) */
  TENANT: 10,
  /** The first of each kind of room or transport you build. */
  FIRST_BUILD: 15,
  /** A getting-started step done. */
  GOAL: 20,
  /** At midnight: 1 XP per this many dollars of the day's profit … */
  PROFIT_PER: 50,
  /** … up to this much a day. */
  PROFIT_MAX: 400,
  /** At midnight: 1 XP per this many visitors that day. */
  VISITORS_PER: 5,
  /** A review: this many XP for each star it gave. */
  REVIEW_PER_STAR: 20,
  /** An emergency dealt with. */
  EMERGENCY: 15,
  /** An event card decided. */
  EVENT: 5,
};

export const LEVELS: LevelDef[] = [
  // ★1 Startup Tower
  { level: 1, xp: 0, star: 1, unlocks: ['lobby', 'stairs', 'liftStd', 'officeSmall', 'aptStudio', 'cafe'] },
  { level: 2, xp: 100, star: 1, unlocks: ['convenience', 'janitor', 'pocketPark'] },
  { level: 3, xp: 450, star: 1, unlocks: ['apt1Bed', 'bubbleTea'] },
  { level: 4, xp: 900, star: 1, unlocks: ['office', 'bakery', 'marketStalls', 'taqueria'] },
  { level: 5, xp: 1350, star: 1, unlocks: ['apartment', 'fastFood', 'laundromat', 'playground'] },
  // ★2 Rising Tower
  { level: 6, xp: 1350, star: 2, starUp: true, unlocks: ['binStore', 'maintenance', 'security', 'carPark', 'petRelief', 'dogRun', 'outrigger'] },
  { level: 7, xp: 2400, star: 2, unlocks: ['restaurant', 'florist', 'shop', 'terraceCafe', 'petShop', 'dessertParlour'] },
  { level: 8, xp: 4000, star: 2, unlocks: ['apt3Bed', 'officeExec', 'liftService', 'toyStore', 'beautyStore'] },
  { level: 9, xp: 6000, star: 2, unlocks: ['curryHouse', 'noodleBar', 'pharmacy', 'salon', 'terraceGarden', 'vet', 'kidsClub'] },
  { level: 10, xp: 8500, star: 2, unlocks: ['substation', 'waterPumps', 'commsRoom', 'escalator', 'thaiKitchen'] },
  // ★3 City Landmark
  { level: 11, xp: 8500, star: 3, starUp: true, unlocks: ['medicalBay', 'generator', 'bar', 'gym', 'dimSum', 'skyLink', 'concourse', 'stableBlock'] },
  { level: 12, xp: 12000, star: 3, unlocks: ['frontDesk', 'hotelStandard', 'hotelTwin', 'linenRoom', 'groomer'] },
  { level: 13, xp: 16000, star: 3, unlocks: ['skyLobby', 'liftExpress', 'coworking', 'trattoria', 'sushiBar', 'rooftopPool', 'school'] },
  { level: 14, xp: 21000, star: 3, unlocks: ['metro', 'bookshop', 'clinic', 'daycare', 'sportsStore'] },
  { level: 15, xp: 27000, star: 3, unlocks: ['securityHq', 'arcade', 'karaoke', 'foodCourt', 'openAirCinema'] },
  // ★4 Supertall
  { level: 16, xp: 27000, star: 4, starUp: true, unlocks: ['hotelSuite', 'conferenceRoom', 'electronics', 'windDamper'] },
  { level: 17, xp: 33000, star: 4, unlocks: ['penthouse', 'officeHq', 'supermarket', 'observationDeck'] },
  { level: 18, xp: 40000, star: 4, unlocks: ['fineDining', 'steakhouse', 'koreanBbq', 'expoHall', 'jewellery'] },
  { level: 19, xp: 48000, star: 4, unlocks: ['spa', 'cinema', 'skyGarden', 'departmentStore'] },
  { level: 20, xp: 57000, star: 4, unlocks: ['rooftopBar', 'ballroom', 'skyArena'] },
  // ★5 Megatall: future transit (Milestone 5), then the twin tower and its crown (Milestone 6)
  { level: 21, xp: 57000, star: 5, starUp: true, unlocks: ['maglev'] },
  { level: 22, xp: 66000, star: 5, unlocks: ['dronePort'] },
  { level: 23, xp: 76000, star: 5, unlocks: ['cargoHub'] },
  { level: 24, xp: 87000, star: 5, unlocks: ['skyBridge'] },
  { level: 25, xp: 99000, star: 5, unlocks: ['skyPavilion'] },
  // ★6 Icon is the top rank: no levels after 25
];

/** Systems that switch on at a star. */
export type Feature = 'events' | 'emergencies' | 'rubbish' | 'liftWear' | 'weather' | 'shortages' | 'powerCuts' | 'collapse' | 'theft' | 'crimeWave' | 'doubleDeck' | 'economy' | 'planning' | 'racing';

export const FEATURE_STAR: Record<Feature, number> = {
  /** Event cards: tenant drama, city news, offers and gambles. */
  events: 2,
  /** Fires, stuck lifts, burst pipes, rowdy crowds. */
  emergencies: 2,
  /** Rubbish piles up unless you have a Bin Store (before this, the city takes it all). */
  rubbish: 2,
  /** Lift cars wear out and jam more (data/liftService.ts). */
  liftWear: 2,
  /** The weather brings trouble: fewer visitors in rain and snow, grounded air taxis, more power in heatwaves (data/seasons.ts). */
  weather: 2,
  /** The city's power, water and data only reach `UTILITIES.CITY_REACH` floors (before this, they reach every floor). */
  shortages: 3,
  /** Power cut emergencies. */
  powerCuts: 3,
  /** "Someone collapsed" emergencies. */
  collapse: 3,
  /** Theft event cards (a shoplifter, stolen laptops). */
  theft: 3,
  /** Trouble and thefts come `CRIME_WAVE_MUL` × as often. */
  crimeWave: 4,
  /** Lifts and Express Lifts can switch to double-deck cars (data/transport.ts DOUBLE_DECK). */
  doubleDeck: 4,
  /** The city's booms and slumps (data/city.ts). */
  economy: 3,
  /** Planning permission above 40 floors (data/city.ts). */
  planning: 3,
  /** Racehorses: a Stable Block, the auction, training and races (data/racing.ts). */
  racing: 3,
};

/** From ★4, bar trouble and thefts come this many times as often (a Security HQ still cuts them). */
export const CRIME_WAVE_MUL = 2;

/** What each new star switches on, for the star-up screen and the Rank panel (the floor limit is added for you). */
export const STAR_CHANGES: Record<number, string[]> = {
  2: [
    'Emergencies begin: fires, stuck lifts and burst pipes. A Maintenance Room or Security Office sends your own crew.',
    'Event cards begin: tenant drama, city news, offers and gambles.',
    'Rubbish is yours to deal with now: build a Bin Store, or bags pile up at the kerb.',
    'Lift cars wear out as they work, and worn cars get stuck more often.',
    'The weather turns: rain and snow keep visitors away, storms ground air taxis and shut outdoor places for the day, heatwaves and cold snaps push power use up.',
    'Season goals begin: three goals each season, paid in cash and XP when it ends.',
    'Shops can open on the ground floor.',
    'Pets: apply for a Pet-Friendly Certificate (Pets panel), then choose pet floors. Pet owners pay more, but not every tenant likes pets.',
  ],
  3: [
    'The city\'s power, water and data only reach 10 floors up. Higher floors need your own plant rooms.',
    'Power cuts can happen, more often when the tower runs short.',
    'Someone may collapse in a busy place. A Medical Bay keeps medics on call.',
    'Thefts begin: shoplifters, and laptops stolen from offices.',
    'Festivals: once a season the city invites your tower to join its festival, for crowds of visitors.',
    'Booms and slumps: the city\'s economy rises and falls, moving rents, tenants and visitors. The Metro Ledger warns you a few days ahead (Press panel).',
    'Planning permission: above 40 floors the city wants a public plaza, affordable homes or a transit upgrade first (Rank panel).',
    'Racing: build a Stable Block, buy a racehorse at the auction, train it and race it at Skyline Park (Racing panel).',
  ],
  4: [
    'Crime grows: trouble at the bar and thefts come twice as often. A Security HQ cuts them back.',
    'Double-deck lifts: tap a Lift or Express Lift to switch it to cars with two decks. Each stop serves two floors at once, so a car carries twice the people.',
    'Destinations open as you level up: an Observation Deck, an Expo Hall, a Sky Garden and the Sky Arena. Promoters start offering shows.',
  ],
  5: [
    'Future transit opens as you level up: the Maglev Lift (many cabins circulating in two shafts), the Drone Port (air taxis fly visitors in) and the Cargo Hub (cargo tubes to every floor).',
    'At level 24 you can raise a twin tower: lay Empty Floor (Build → Lobbies) at least 6 tiles from your tower to start a second one, and join them with Sky Bridges. At level 25 a Sky Pavilion can crown the tower.',
  ],
  6: [
    'Your tower is an Icon of the skyline: the top rank. Keep growing it, and keep the reviews glowing.',
  ],
};
