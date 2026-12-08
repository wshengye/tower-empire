/**
 * RACING — racehorses you buy, train and race up the leagues (from ★3). Logic in sim/racing.ts,
 * the panel and the race you watch in ui/RacingView.tsx.
 *
 * HOW IT WORKS
 *   1. Build a Stable Block on the street beside your tower (Build → Leisure → Racing). It has stalls
 *      for STALLS horses. How many you may own goes by your division (MAX_HORSES): one at the bottom,
 *      two from Division 3, three in Division 1. Its own upgrades (data/upgrades.ts) help training: a
 *      horse walker (hard work tires less), all-weather gallops (hard work goes ahead in storms and
 *      snow, which otherwise turn it into a canter) and a vet box with a pool (fewer injuries, quicker
 *      healing).
 *   2. Buy a horse at the AUCTION (Racing panel). A few horses come up every AUCTION.EVERY_DAYS days.
 *      You see what each one can do now (Speed, Stamina, Nerve, 0–100). How good it could become is
 *      hidden: the scout's report gives a range for each, which narrows every time it races. The price
 *      goes by what it shows now and the scout's guess, so a cheap horse can turn out a star, and a
 *      dear one a dud.
 *   3. Train it. Each horse has a weekly plan, one SESSION a day (Rest, Canter, Gallops, Long work,
 *      Schooling). Hard work builds a stat faster but tires the horse, and a tired horse on hard work
 *      can get hurt (INJURY): out for weeks, with a vet bill. Gains slow down as a stat nears its
 *      ceiling. Fitness rises with work and falls with too much rest. Your TRAINER runs the plan; hire
 *      one for their speciality (each has a quirk), or let the head groom do it for nothing.
 *   4. Race it. The league season is the game season (30 days): a race every RACES.EVERY_DAYS days,
 *      RACES_PER_SEASON in all, at RACES.HOUR o'clock at Skyline Park. The race card is out
 *      RACES.EVERY_DAYS days ahead: the distance, the ground (the weather that day: rain makes it soft)
 *      and the runners, with their recent form and how they like to run. Enter (ENTRY_FEE), pick a
 *      TACTIC, then watch it (or skip to the result). Places score POINTS in your division's table, and
 *      the first four win prize money (PRIZE_SHARE of the PURSE).
 *   5. How a runner goes: its stats, weighted for the distance (DISTANCES), × how well the distance
 *      and ground suit it (FIT), × its fitness, less its tiredness, × its form on the day (DAY_FORM,
 *      luck), with a little more luck in each stretch. The tactic and the pace matter: lots of
 *      front-runners make a fast pace, which tires them and suits a late run (PACE). Nerve helps at the
 *      start and in traffic. The best horse wins often, not always.
 *   6. Everything here is site-wide (it's your stable, not one tower's) and runs at your first tower.
 *
 * DIVISIONS: five, from Division 5 (where you start) up to Division 1. Each has DIVISION.STABLES
 * stables: yours and made-up rivals (RIVALS). When a season ends, the top LEAGUE.UP go up a division
 * and the bottom LEAGUE.DOWN go down: bigger purses, tougher rivals and dearer entry fees the higher
 * you climb. In Division 1 the last race of winter is the CUP, for CUP.PURSE_MUL × the purse.
 *
 * WHAT IT GIVES THE TOWER
 *   • Fans: on a race day when you have a runner, more visitors come to every tower on your site
 *     (FANS.RACE_DAY, by division), and the day after a win there's a party (FANS.WIN_PARTY; double
 *     after a title or the Cup).
 *   • Sponsors: from Division SPONSORS.FROM_DIVISION up, a (made-up) company sponsors your stable each
 *     season: SPONSORS.PER_DAY every day, and SPONSORS.BONUS if you finish in the top half.
 *   • Trophies: winning your division (a title) or the Cup puts a trophy in the cabinet in your first
 *     tower's lobby.
 *   • Reputation: wins, titles, the Cup and promotion lift every tower's reputation a little
 *     (REPUTATION); relegation costs some.
 *   • Race reports: PAPER's racing column (Press panel) covers your wins, titles, promotions and the drop.
 *
 * AGEING: a horse is a year older every AGEING.YEAR_DAYS days. Young horses learn faster (AGE_GAIN);
 * from AGEING.DECLINE ages they slowly lose what they have, and at AGEING.RETIRE_AT they retire (a
 * riding school pays AGEING.RIDING_SCHOOL of what they'd fetch). Retired horses stay in your stable's
 * record.
 *
 * TO EDIT: change the numbers below. Money is in dollars, times in game days and hours.
 */
import type { Weather } from './seasons';

export type Stat = 'speed' | 'stamina' | 'nerve';
export type DistanceId = 'sprint' | 'mile' | 'long';
export type GroundId = 'firm' | 'good' | 'soft';
/** What ground a horse likes: firm, soft, or it doesn't mind. */
export type GroundPref = 'firm' | 'soft' | 'any';
export type SessionId = 'rest' | 'canter' | 'gallops' | 'long' | 'school';
export type TacticId = 'front' | 'stalk' | 'late';
export type TrainerId = 'groom' | 'quill' | 'wren' | 'okafor' | 'halloran';

export interface SessionDef {
  id: SessionId;
  name: string;
  short: string;
  blurb: string;
  /** Tiredness change (0–100 scale; negative recovers). */
  tired: number;
  /** Fitness change (0–100 scale). */
  fitness: number;
  /** Points gained per stat at a fresh horse far from its ceiling (scaled down near the ceiling). */
  gains: Partial<Record<Stat, number>>;
  /** Hard work: can cause an injury when the horse is tired. */
  hard?: boolean;
}

export interface TrainerDef {
  id: TrainerId;
  name: string;
  /** Their speciality and quirk, in a line each. */
  good: string;
  bad: string;
  wage: number;
  /** × gains from each session. */
  gain: Partial<Record<SessionId, number>>;
  /** × all gains. */
  allGain: number;
  /** × tiredness from hard work. */
  hardTired: number;
  /** × injury risk. */
  injury: number;
  /** × tiredness recovered on a rest day. */
  rest: number;
  /** + to a runner's form on race day (0.02 = 2%). */
  raceDay: number;
}

export const RACING = {
  /** The star rank racing opens at (also in data/levels.ts FEATURE_STAR). */
  STAR: 3,
  /** Stalls in a Stable Block, and how many horses you may own in Division 1 … 5. */
  STALLS: 3,
  MAX_HORSES: [3, 2, 2, 1, 1],
  /** When a season ends: how many go up and how many go down. */
  LEAGUE: { UP: 2, DOWN: 2 },
  /** Division 1's last race of winter. */
  CUP: { NAME: 'Skyline Cup', PURSE_MUL: 3, SEASON: 'winter' },
  AGEING: {
    YEAR_DAYS: 120,
    /** Points lost from each stat a day, by age (from 6). */
    DECLINE: { 6: 0.03, 7: 0.06 } as Record<number, number>,
    RETIRE_AT: 8,
    RIDING_SCHOOL: 0.25,
  },
  FANS: {
    /** + visitors to every tower on a race day you have a runner, in Division 1 … 5 (0.3 = +30%). */
    RACE_DAY: [0.3, 0.22, 0.15, 0.1, 0.06],
    /** + visitors the day after a win (double after a title or the Cup). */
    WIN_PARTY: [0.25, 0.18, 0.12, 0.08, 0.05],
  },
  SPONSORS: {
    FROM_DIVISION: 3,
    /** What a sponsor pays a day, and the bonus for a top-half finish, in Division 1 … 3. */
    PER_DAY: [1_500, 800, 400],
    BONUS: [60_000, 30_000, 12_000],
    NAMES: ['Thistlecombe Insurance', 'Orrin Motors', 'Pellucid Water', 'Corvane Bank', 'Hartwell & Sloane', 'Brindle Coffee Co.', 'Quaymark Shipping', 'Sable & Finch'],
  },
  /** Reputation points for every tower on the site. */
  REPUTATION: { WIN: 1, CUP: 4, TITLE: 3, PROMOTED: 2, RELEGATED: -2 },
  /** The paper with the racing column (one of the made-up papers in data/reviews.ts). */
  PAPER: 'The Daily Skyline',
  /** Weather that stops hard work outdoors (it becomes a canter) without all-weather gallops. */
  NO_HARD_WORK_IN: ['storm', 'snow'] as Weather[],
  /** The racecourse (made up). */
  COURSE: 'Skyline Park',
  /** Each horse's care (feed, farrier, vet checks) per day. */
  CARE_PER_DAY: 40,

  HORSE: {
    /** A horse's stats are 0–100. Ceilings (hidden) go up to MAX. */
    MAX: 100,
    /** The scout's range for a ceiling starts this wide either side of it, and narrows by NARROW each race, to at least MIN_SPREAD. */
    SPREAD: 18,
    NARROW: 3,
    MIN_SPREAD: 3,
    /** Races at a distance before the horse's best distance is known; its ground preference shows after a race on firm or soft. */
    LEARN_DISTANCE: 2,
    /** A new horse's fitness and tiredness. */
    FITNESS: 55,
    TIRED: 10,
    /** Fitness lost on a rest day when the horse has had REST_RUST rest days in a row (it gets rusty). */
    REST_RUST: 2,
    RUST: 4,
    /** Young horses learn faster: × gains by age (2, 3, 4, 5, 6, 7+). */
    AGE_GAIN: [1.25, 1.15, 1.0, 0.9, 0.75, 0.6],
    /** Tired horses learn less: × gains = 1 − tiredness / TIRED_GAIN_DIV. */
    TIRED_GAIN_DIV: 160,
  },

  SESSIONS: [
    { id: 'rest', name: 'Rest', short: 'Rest', blurb: 'A day off in the paddock. Recovers tiredness; too many in a row and fitness slips.', tired: -25, fitness: -1, gains: {} },
    { id: 'canter', name: 'Canter', short: 'Cant', blurb: 'Light work: keeps the horse ticking over and recovers a little.', tired: -8, fitness: 3, gains: { speed: 0.2, stamina: 0.2, nerve: 0.15 } },
    { id: 'gallops', name: 'Gallops', short: 'Gall', blurb: 'Fast work: builds Speed. Hard, so it tires the horse.', tired: 18, fitness: 5, gains: { speed: 1.5 }, hard: true },
    { id: 'long', name: 'Long work', short: 'Long', blurb: 'Long, steady miles: builds Stamina. Hard, so it tires the horse.', tired: 16, fitness: 6, gains: { stamina: 1.5 }, hard: true },
    { id: 'school', name: 'Schooling', short: 'Schl', blurb: 'The starting stalls, crowds and traffic: builds Nerve. Not tiring.', tired: 5, fitness: 1, gains: { nerve: 1.3 } },
  ] as SessionDef[],
  /** The plan a new horse starts with, Monday to Sunday. */
  DEFAULT_PLAN: ['gallops', 'canter', 'long', 'rest', 'school', 'gallops', 'rest'] as SessionId[],
  /** Ready-made plans to pick from. */
  PLANS: [
    { name: 'Balanced', plan: ['gallops', 'canter', 'long', 'rest', 'school', 'gallops', 'rest'] },
    { name: 'Speed', plan: ['gallops', 'rest', 'gallops', 'canter', 'gallops', 'school', 'rest'] },
    { name: 'Stamina', plan: ['long', 'canter', 'long', 'rest', 'long', 'school', 'rest'] },
    { name: 'Easy week', plan: ['canter', 'rest', 'school', 'canter', 'rest', 'canter', 'rest'] },
  ] as { name: string; plan: SessionId[] }[],

  INJURY: {
    /** Chance a hard session hurts the horse = HARD × (tiredness / 100)². */
    HARD: 0.12,
    /** Chance a race hurts the horse = RACE_BASE + RACE_TIRED × (tiredness / 100)². */
    RACE_BASE: 0.015,
    RACE_TIRED: 0.12,
    /** Days out (from, to), and the vet's bill (from, to). */
    DAYS: [7, 42] as [number, number],
    VET: [1_500, 6_000] as [number, number],
    /** While it heals: tiredness falls to 0 and fitness drops this much a day. */
    FITNESS_LOSS: 2,
  },

  TRAINERS: [
    { id: 'groom', name: 'Your head groom', good: 'Follows the plan, no fuss.', bad: 'Gets a bit less out of each session.', wage: 0, gain: {}, allGain: 0.85, hardTired: 1, injury: 1, rest: 1, raceDay: 0 },
    { id: 'quill', name: 'Moira Quill', good: 'Sprint specialist: Gallops build 35% more Speed.', bad: 'Pushes hard: hard work tires horses 15% more.', wage: 90, gain: { gallops: 1.35 }, allGain: 1, hardTired: 1.15, injury: 1, rest: 1, raceDay: 0 },
    { id: 'wren', name: 'Tobias Wren', good: 'Trains stayers: Long work builds 35% more Stamina.', bad: 'Old school: Schooling builds 25% less Nerve.', wage: 80, gain: { long: 1.35, school: 0.75 }, allGain: 1, hardTired: 1, injury: 1, rest: 1, raceDay: 0 },
    { id: 'okafor', name: 'Priya Okafor', good: 'Careful: half the injury risk, and rest days recover 20% more.', bad: 'Cautious: every session builds 5% less.', wage: 100, gain: {}, allGain: 0.95, hardTired: 1, injury: 0.5, rest: 1.2, raceDay: 0 },
    { id: 'halloran', name: 'Dex Halloran', good: 'Race-day magic: his runners go 2% better on the day.', bad: 'Expensive.', wage: 170, gain: {}, allGain: 1, hardTired: 1, injury: 1, rest: 1, raceDay: 0.02 },
  ] as TrainerDef[],

  AUCTION: {
    /** A new set of horses comes up every EVERY_DAYS days (and when racing opens). */
    EVERY_DAYS: 5,
    LOTS: 3,
    /** Ages of horses for sale (from, to). */
    AGE: [2, 4] as [number, number],
    /** What a Division 5 horse can do now (from, to), and how much better it could get (from, to). */
    NOW: [26, 46] as [number, number],
    ROOM: [6, 44] as [number, number],
    /** Price = PRICE_K × value ^ PRICE_POW × (1 ± NOISE), where value is 60% what it shows now and 40% the scout's guess. */
    PRICE_K: 60,
    PRICE_POW: 1.6,
    NOISE: [0.85, 1.2] as [number, number],
    /** Selling: this share of what a buyer would pay for it now. */
    SELL_SHARE: 0.85,
  },

  RACES: {
    /** A race every EVERY_DAYS days of the season (day 3, 6 … 30), at HOUR o'clock. */
    EVERY_DAYS: 3,
    HOUR: 15,
    RUNNERS: 8,
    /** How a race's distance is picked (relative odds). */
    DISTANCE_ODDS: { sprint: 1, mile: 1.4, long: 1 } as Record<DistanceId, number>,
    /** Stretches a race is run in (for the luck along the way, and the race you watch). */
    STRETCHES: 12,
  },
  /** Each distance: its length, and how much each stat counts. */
  DISTANCES: {
    sprint: { name: 'Sprint', metres: 1000, weights: { speed: 0.6, stamina: 0.15, nerve: 0.25 } },
    mile: { name: 'Mile', metres: 1600, weights: { speed: 0.45, stamina: 0.37, nerve: 0.18 } },
    long: { name: 'Long', metres: 2400, weights: { speed: 0.3, stamina: 0.57, nerve: 0.13 } },
  } as Record<DistanceId, { name: string; metres: number; weights: Record<Stat, number> }>,
  /** The ground on a race day, by that day's weather. */
  GROUND: { clear: 'firm', heat: 'firm', cloudy: 'good', rain: 'soft', storm: 'soft', snow: 'soft' } as Record<Weather, GroundId>,
  GROUND_NAME: { firm: 'Firm', good: 'Good', soft: 'Soft' } as Record<GroundId, string>,
  /** × a runner's ability: its best distance, one step off, two steps off; the ground it likes, doesn't mind, dislikes. */
  FIT: { distance: [1, 0.96, 0.9], groundLikes: 1.04, groundDislikes: 0.95 },
  /** × ability from fitness: 1 − FITNESS_SPAN × (1 − fitness / 100); and from tiredness: 1 − TIRED_SPAN × tiredness / 100. */
  FITNESS_SPAN: 0.1,
  TIRED_SPAN: 0.14,
  /** Luck: a runner's form on the day (spread either side of 1), and in each stretch. */
  DAY_FORM: 0.014,
  STRETCH_LUCK: 0.008,
  /** Nerve: the chance of a slow start = (1 − nerve / 100) × SLOW_START, losing SLOW_START_LOSS of a stretch. Late runners get stuck in traffic: (1 − nerve / 100) × TRAFFIC, losing TRAFFIC_LOSS. */
  SLOW_START: 0.25,
  SLOW_START_LOSS: 0.14,
  TRAFFIC: 0.3,
  TRAFFIC_LOSS: 0.12,
  /**
   * Tactics. `early` and `late`: × speed in the first and last third. A fast pace (more front-runners
   * than PACE.EVEN) tires the front: front-runners lose PACE.PER of their late speed for each one over,
   * and late runners gain it; a slow pace does the opposite.
   */
  TACTICS: [
    { id: 'front', name: 'Lead from the front', short: 'Front', blurb: 'Go off fast and try to stay there. Strong if the pace is slow.', early: 1.02, late: 0.984 },
    { id: 'stalk', name: 'Sit just behind', short: 'Stalk', blurb: 'Track the leaders, then go past. The safe choice.', early: 1.0, late: 1.0 },
    { id: 'late', name: 'Hold back for a late run', short: 'Late', blurb: 'Save it for the finish. Strong if the pace is fast, but can get stuck in traffic.', early: 0.984, late: 1.02 },
  ] as { id: TacticId; name: string; short: string; blurb: string; early: number; late: number }[],
  PACE: { EVEN: 2, PER: 0.005, MAX: 4 },

  /** Points for 1st to 8th, and the share of the purse the first four win. */
  POINTS: [10, 8, 6, 5, 4, 3, 2, 1],
  PRIZE_SHARE: [0.6, 0.2, 0.12, 0.08],
  /** One horse length, in metres (for "wins by a length"). */
  LENGTH_M: 2.4,

  DIVISION: {
    STABLES: 10,
    /** Division 1 … 5: the race purse, the entry fee, and how good the rivals' horses are now (from, to). */
    PURSE: [120_000, 60_000, 30_000, 16_000, 9_000],
    ENTRY_FEE: [5_000, 2_500, 1_200, 700, 400],
    RIVAL: [[70, 88], [60, 78], [50, 68], [42, 58], [34, 50]] as [number, number][],
    /** Rivals' horses improve this much a day through the season. */
    RIVAL_GAIN: 0.08,
  },

  /** Made-up rival stables and their racing colours (body, sleeves/cap). */
  RIVALS: [
    { name: 'Ashgrove Racing', silks: ['#1f6f4a', '#f2d16b'] },
    { name: 'Hollin Brook', silks: ['#7a2a3a', '#f0ede6'] },
    { name: 'Merrow Fields', silks: ['#2b4d9b', '#e8792b'] },
    { name: 'Corvel Stables', silks: ['#111317', '#c9a14a'] },
    { name: 'Pennant Hill', silks: ['#d8d2c4', '#2f6fd0'] },
    { name: 'Larkmoor', silks: ['#e5b52a', '#1d1f24'] },
    { name: 'Tansy Lane', silks: ['#b23a6b', '#8fd0e8'] },
    { name: 'Brackenridge', silks: ['#6a4a2b', '#7cc576'] },
    { name: 'Quillon Yard', silks: ['#3c8f8a', '#f4f1e8'] },
    { name: 'Fenmore Park', silks: ['#ef6b4f', '#2b3a55'] },
    { name: 'Wychcombe', silks: ['#5b3f8c', '#f2c12e'] },
    { name: 'Saltmarsh Racing', silks: ['#9aa3ad', '#b2242f'] },
  ],
  /** Your racing colours: pick a pair in the Racing panel. */
  SILKS: [
    ['#2f7bea', '#ffffff'], ['#d63c3c', '#ffd34d'], ['#1c8a5a', '#ffffff'], ['#f08a24', '#14161a'],
    ['#7c4dff', '#9fe3ff'], ['#e94f8a', '#1a2b4c'], ['#14161a', '#e8c35a'], ['#f2f2f0', '#2a6b3f'],
  ] as [string, string][],

  /** Horse names are made from two parts (or a part and a place). */
  NAME_A: ['Copper', 'Midnight', 'Velvet', 'Silver', 'Northern', 'Lucky', 'Quiet', 'Golden', 'Scarlet', 'Paper', 'Iron', 'Morning',
    'Dancing', 'Little', 'Brave', 'Hidden', 'Rapid', 'Amber', 'Winter', 'Summer', 'Electric', 'Gentle', 'Wild', 'Polished', 'Hasty', 'Sky'],
  NAME_B: ['Lantern', 'Ledger', 'Whisper', 'Thunder', 'Harbour', 'Spire', 'Echo', 'Comet', 'Meadow', 'Arrow', 'Rumour', 'Penny',
    'Skyline', 'Tempo', 'Riddle', 'Compass', 'Lark', 'Quarry', 'Sparrow', 'Verdict', 'Rascal', 'Ember', 'Kite', 'Mirage', 'Banner', 'Cobble'],
};

export const SESSION = (id: SessionId) => RACING.SESSIONS.find((s) => s.id === id)!;
export const TRAINER = (id: TrainerId) => RACING.TRAINERS.find((t) => t.id === id) ?? RACING.TRAINERS[0];
export const TACTIC = (id: TacticId) => RACING.TACTICS.find((t) => t.id === id)!;
export const STATS: Stat[] = ['speed', 'stamina', 'nerve'];
export const STAT_NAME: Record<Stat, string> = { speed: 'Speed', stamina: 'Stamina', nerve: 'Nerve' };
export const DISTANCE_IDS: DistanceId[] = ['sprint', 'mile', 'long'];
/** Races in a league season. */
export const RACES_PER_SEASON = 10;
