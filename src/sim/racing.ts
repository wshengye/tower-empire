/**
 * Racing (numbers in data/racing.ts): your racehorses, the auction, training, the race card, the race
 * itself and your division's table. Site-wide: the state lives on the first tower (`w.racing` points
 * there from any tower) and the clock runs it from there (`hourly`).
 *
 * Races are worked out the moment they start, from the site's seed and the race's number, so the same
 * race always runs the same way; the race you watch just plays the result back.
 */
import {
  RACING, RACES_PER_SEASON, SESSION, STATS, TACTIC, TRAINER, DISTANCE_IDS,
  type DistanceId, type GroundId, type GroundPref, type SessionId, type Stat, type TacticId, type TrainerId,
} from '../data/racing';
import { ROOMS } from '../data/rooms';
import type { Weather } from '../data/seasons';
import { SEASON } from '../data/seasons';
import { DAY, HOUR, at, dayOf, hourOf, weekdayOf, WEEKDAY_NAMES } from './time';
import { Rng } from './rng';
import type { World } from './world';
import * as progress from './progress';
import * as seasons from './seasons';
import * as upg from './upgrades';

// ───────────────────────── types ─────────────────────────
export type Stats = Record<Stat, number>;

export interface Horse {
  id: number;
  name: string;
  /** Its age when you bought it, and the day you did (it's a year older every game year). */
  age: number;
  boughtDay: number;
  stats: Stats;
  /** How good it could become (hidden from you: you see `scout`). */
  cap: Stats;
  /** The scout's range for each ceiling. */
  scout: Record<Stat, [number, number]>;
  /** Its best distance and the ground it likes (hidden until racing shows them). */
  dist: DistanceId;
  ground: GroundPref;
  distRuns: Record<DistanceId, number>;
  groundKnown: boolean;
  fitness: number;
  tired: number;
  /** Rest days in a row. */
  restRun: number;
  /** Out injured until this day. */
  injuredUntil?: number;
  plan: SessionId[];
  paid: number;
  runs: number;
  wins: number;
  earnings: number;
  /** Its last few finishing places, latest last. */
  form: number[];
  /** Yesterday's session, for the panel. */
  lastSession?: SessionId | 'race' | 'injured' | 'weather';
}

/** A rival stable's runner this season. */
export interface RivalHorse { stable: number; name: string; stats: Stats; dist: DistanceId; ground: GroundPref; tactic: TacticId; form: number[] }

export interface Lot { horse: Horse; price: number }

export interface RaceCard { id: number; season: number; n: number; day: number; distance: DistanceId; ground: GroundId; weather: Weather; rivals: number[] }

export interface Entry { race: number; horse: number; tactic: TacticId }

export interface RunnerResult {
  /** −1: yours; otherwise the rival stable's index. */
  stable: number;
  stableName: string;
  name: string;
  silks: [string, string];
  tactic: TacticId;
  place: number;
  /** Lengths behind the winner (0 for the winner). */
  behind: number;
  /** Sim time (race seconds) at the end of each stretch, from 0 at the start. */
  times: number[];
  slowStart?: boolean;
  traffic?: number;
  horse?: number;
}

export interface RaceResult {
  id: number; n: number; day: number; distance: DistanceId; ground: GroundId; weather: Weather;
  runners: RunnerResult[];
  /** You: your place, prize and fee (if you ran). */
  you?: { place: number; prize: number; fee: number; horse: number; injured?: boolean };
}

export interface TableRow { stable: number; points: number; runs: number; wins: number }

export interface RacingState {
  started: boolean;
  horses: Horse[];
  trainer: TrainerId;
  silks: number;
  division: number;
  season: number;
  rivals: RivalHorse[];
  table: TableRow[];
  entry?: Entry;
  lots: Lot[];
  auctionDay: number;
  /** The last day the stable's day was run (training, bills, the auction). */
  lastDay: number;
  /** Races already run (their ids), so none runs twice. */
  ran: number[];
  results: RaceResult[];
  /** How the last season went. */
  lastSeason?: { season: number; place: number; points: number; division: number; moved?: 'up' | 'down' };
  /** Horses that have retired: your stable's record. */
  retired: { name: string; runs: number; wins: number; earnings: number; age: number }[];
  /** Cups won: the season and the horse. */
  cups: { season: number; horse: string }[];
  /** Division titles won (finished first). */
  titles: { season: number; division: number }[];
  /** This season's sponsor, if any. */
  sponsor?: { name: string; perDay: number; bonus: number; season: number };
  /** Your last win, for the party the day after (a title or the Cup: a big one). */
  lastWin?: { day: number; big: boolean };
  /** The racing column's reports, newest last. */
  reports: { day: number; headline: string; text: string; good: boolean }[];
  nextId: number;
}

export const freshState = (): RacingState => ({
  started: false, horses: [], trainer: 'groom', silks: 0, division: 5, season: -1, rivals: [], table: [],
  lots: [], auctionDay: 0, lastDay: -1, ran: [], results: [], retired: [], cups: [], titles: [], reports: [], nextId: 1,
});
export const isDefault = (s: RacingState) => !s.started;
export const fromSave = (d?: Partial<RacingState>): RacingState => ({ ...freshState(), ...(d ? JSON.parse(JSON.stringify(d)) : {}) });
export const toSave = (s: RacingState): RacingState => JSON.parse(JSON.stringify({ ...s, results: s.results.slice(-RACES_PER_SEASON) }));

// ───────────────────────── helpers ─────────────────────────
/** Racing is open (★3, and not a guided first game's opening). */
export const on = (w: World) => progress.has(w, 'racing');
const st = (w: World) => w.racing;
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

function seedOf(w: World): number { return ((w.site.season?.seed ?? 0) ^ 0x7ace7ace) >>> 0; }
/** A fixed stream of luck for one thing (a race, an auction), so it always rolls the same. */
function rngFor(w: World, salt: number): Rng { return new Rng((seedOf(w) ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0); }

export const stablesBuilt = (w: World) => w.towers.reduce((n, t) => n + [...t.rooms.values()].filter((r) => r.kind === 'stableBlock' && !r.noAccess).length, 0);
/** How many horses you may own: by your division, and the stalls you've built. */
export const maxHorses = (w: World) => RACING.MAX_HORSES[div(w)];
export const stallsFree = (w: World) => Math.min(maxHorses(w), stablesBuilt(w) * RACING.STALLS) - st(w).horses.length;
export const ageOf = (w: World, h: Horse) => ageOn(h, dayOf(w.t));
const ageOn = (h: Horse, day: number) => h.age + Math.floor((day - h.boughtDay) / RACING.AGEING.YEAR_DAYS);
/** The best of an upgrade effect over your Stable Blocks (data/upgrades.ts: tiring, injury, heal, allWeather). */
export function stableBonus(w: World, key: 'tiring' | 'injury' | 'heal' | 'allWeather'): number {
  let best = 0;
  for (const t of w.towers) for (const r of t.rooms.values()) if (r.kind === 'stableBlock' && !r.noAccess) best = Math.max(best, upg.bonus(r, key));
  return best;
}
export const injured = (w: World, h: Horse) => h.injuredUntil !== undefined && h.injuredUntil > dayOf(w.t);
export const silksOf = (w: World): [string, string] => RACING.SILKS[st(w).silks] ?? RACING.SILKS[0];
export const youName = (w: World) => `${w.site.name} Racing`;
export const stableName = (w: World, i: number) => (i < 0 ? youName(w) : RACING.RIVALS[i]?.name ?? 'A rival');
export const rivalOf = (w: World, i: number) => st(w).rivals.find((r) => r.stable === i);
const div = (w: World) => clamp(st(w).division, 1, 5) - 1;
/** Division 1's last race of winter is the Cup. */
export const isCup = (w: World, card: { season: number; n: number }) => st(w).division === 1 && card.n === RACES_PER_SEASON && seasons.seasonOfIndex(card.season) === RACING.CUP.SEASON;
export const purse = (w: World, card?: { season: number; n: number }) => RACING.DIVISION.PURSE[div(w)] * (card && isCup(w, card) ? RACING.CUP.PURSE_MUL : 1);
export const entryFee = (w: World) => RACING.DIVISION.ENTRY_FEE[div(w)];

function horseName(rng: Rng, taken: Set<string>): string {
  for (let k = 0; k < 40; k++) {
    const n = `${rng.pick(RACING.NAME_A)} ${rng.pick(RACING.NAME_B)}`;
    if (!taken.has(n)) { taken.add(n); return n; }
  }
  return `${rng.pick(RACING.NAME_A)} ${rng.pick(RACING.NAME_B)} ${rng.int(2, 9)}`;
}
function takenNames(w: World): Set<string> {
  const s = st(w);
  return new Set([...s.horses.map((h) => h.name), ...s.rivals.map((r) => r.name), ...s.lots.map((l) => l.horse.name)]);
}
const pickWeighted = <T extends string>(rng: Rng, odds: Record<T, number>): T => {
  const keys = Object.keys(odds) as T[];
  let x = rng.next() * keys.reduce((t, k) => t + odds[k], 0);
  for (const k of keys) { x -= odds[k]; if (x < 0) return k; }
  return keys[keys.length - 1];
};

// ───────────────────────── the calendar ─────────────────────────
const seasonOf = (day: number) => seasons.indexOfDay(day);
/** The day (counted from 0) race n (1 … RACES_PER_SEASON) of a season is run. */
export const raceDay = (season: number, n: number) => season * SEASON.DAYS + n * RACING.RACES.EVERY_DAYS - 1;
export const raceId = (season: number, n: number) => season * 100 + n;
/** The race number run on this day, if any. */
function raceOnDay(day: number): number | null {
  const d = (day % SEASON.DAYS) + 1;
  return d % RACING.RACES.EVERY_DAYS === 0 && d / RACING.RACES.EVERY_DAYS <= RACES_PER_SEASON ? d / RACING.RACES.EVERY_DAYS : null;
}

/** The race card for race n of a season: distance, ground (that day's weather) and which rivals run. */
export function cardFor(w: World, season: number, n: number): RaceCard {
  const id = raceId(season, n), day = raceDay(season, n);
  const rng = rngFor(w, id * 7 + 3);
  const distance = pickWeighted(rng, RACING.RACES.DISTANCE_ODDS);
  const weather = seasons.weatherOn(w, day);
  const pool = st(w).rivals.map((r) => r.stable);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return { id, season, n, day, distance, ground: RACING.GROUND[weather], weather, rivals: pool.slice(0, RACING.RACES.RUNNERS) };
}

/** The next race that hasn't been run (its card is out as soon as the one before it is over). */
export function nextCard(w: World): RaceCard | null {
  const s = st(w);
  if (!s.started) return null;
  const day = dayOf(w.t);
  for (let season = seasonOf(day); season <= seasonOf(day) + 1; season++) {
    for (let n = 1; n <= RACES_PER_SEASON; n++) {
      const id = raceId(season, n), d = raceDay(season, n);
      if (s.ran.includes(id) || at(d, RACING.RACES.HOUR) < w.t - HOUR) continue;
      if (season !== s.season && season > seasonOf(day)) return null; // next season's rivals aren't drawn yet
      return cardFor(w, season, n);
    }
  }
  return null;
}

// ───────────────────────── starting up, seasons ─────────────────────────
function makeRivals(w: World, season: number): RivalHorse[] {
  const rng = rngFor(w, season * 13 + 1);
  const pool = RACING.RIVALS.map((_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const [lo, hi] = RACING.DIVISION.RIVAL[div(w)];
  const taken = new Set(st(w).horses.map((h) => h.name));
  return pool.slice(0, RACING.DIVISION.STABLES - 1).map((stable) => {
    const stats = { speed: rng.range(lo, hi), stamina: rng.range(lo, hi), nerve: rng.range(lo, hi) };
    return {
      stable, name: horseName(rng, taken), stats: { speed: r1(stats.speed), stamina: r1(stats.stamina), nerve: r1(stats.nerve) },
      dist: rng.pick(DISTANCE_IDS), ground: rng.pick(['firm', 'soft', 'any', 'any'] as GroundPref[]), tactic: rng.pick(['front', 'stalk', 'stalk', 'late'] as TacticId[]), form: [],
    };
  });
}

function startSeason(w: World, season: number) {
  const s = st(w);
  s.season = season;
  s.rivals = makeRivals(w, season);
  s.table = [{ stable: -1, points: 0, runs: 0, wins: 0 }, ...s.rivals.map((r) => ({ stable: r.stable, points: 0, runs: 0, wins: 0 }))];
  s.ran = s.ran.filter((id) => Math.floor(id / 100) >= season);
  s.entry = undefined;
  signSponsor(w, season);
}

/** The table, best first (points, then wins, then you ahead of a rival on a tie). */
export function standings(w: World): TableRow[] {
  return st(w).table.slice().sort((a, b) => b.points - a.points || b.wins - a.wins || a.stable - b.stable);
}
export const yourPlace = (w: World) => standings(w).findIndex((r) => r.stable === -1) + 1;

function endSeason(w: World, day: number) {
  const s = st(w);
  if (s.season < 0 || !s.table.length) return;
  const place = yourPlace(w), you = s.table.find((r) => r.stable === -1)!, n = s.table.length;
  const up = you.runs > 0 && place <= RACING.LEAGUE.UP && s.division > 1;
  const down = place > n - RACING.LEAGUE.DOWN && s.division < 5;
  s.lastSeason = { season: s.season, place, points: you.points, division: s.division, moved: up ? 'up' : down ? 'down' : undefined };
  const was = s.division;
  if (you.runs && s.sponsor && place <= Math.floor(n / 2)) {
    w.funds += s.sponsor.bonus;
    w.ledger.income['Racing'] = (w.ledger.income['Racing'] ?? 0) + s.sponsor.bonus;
    w.notify('good', `🏇 ${s.sponsor.name} paid a $${s.sponsor.bonus.toLocaleString()} bonus for a top-half finish.`, {});
  }
  if (you.runs && place === 1) {
    s.titles.push({ season: s.season, division: was });
    s.lastWin = { day: day - 1, big: true }; // the party is on the new season's first day
    fame(w, RACING.REPUTATION.TITLE);
    report(w, `${youName(w)} are Division ${was} champions`, `A season to remember: ${you.wins} win${you.wins === 1 ? '' : 's'} and ${you.points} points put ${youName(w)} top of Division ${was}. The trophy goes in the cabinet in the lobby.`);
  }
  if (up) { fame(w, RACING.REPUTATION.PROMOTED); if (place !== 1) report(w, `${youName(w)} going up`, `${ordinal(place)} in Division ${was} is enough: ${youName(w)} race in Division ${was - 1} next season.`); }
  if (down) { fame(w, RACING.REPUTATION.RELEGATED); report(w, `Down goes ${youName(w)}`, `A hard season ends ${ordinal(place)} of ${n} in Division ${was}, and in the drop to Division ${was + 1}.`, false); }
  if (up) s.division--;
  else if (down) s.division++;
  w.stateVersion++;
  const head = `🏇 The racing season is over: ${youName(w)} finished ${ordinal(place)} of ${n} in Division ${was}, with ${you.points} points.`;
  if (up) w.notify('good', `${head} Promoted to Division ${s.division}! Bigger purses, tougher rivals${maxHorses(w) > RACING.MAX_HORSES[was - 1] ? `, and room for ${maxHorses(w)} horses` : ''}.`, {});
  else if (down) w.notify('warn', `${head} Relegated to Division ${s.division}.${s.horses.length > maxHorses(w) ? ' You keep your horses, but can\'t buy more until you climb back.' : ''}`, {});
  else if (you.runs) w.notify(place <= 3 ? 'good' : 'info', `${head} A new season starts today.`, {});
}

/** Reputation for every tower on the site (racing fame is the site's). */
function fame(w: World, d: number) {
  if (!d) return;
  for (const t of w.towers) t.reputation = clamp(t.reputation + d);
}

/** A report in the racing column (kept to the last few). */
function report(w: World, headline: string, text: string, good = true) {
  const s = st(w);
  s.reports = [...s.reports, { day: dayOf(w.t), headline, text, good }].slice(-8);
}

/** From SPONSORS.FROM_DIVISION up, a sponsor signs on for the season. */
function signSponsor(w: World, season: number) {
  const s = st(w), S = RACING.SPONSORS;
  s.sponsor = undefined;
  if (s.division > S.FROM_DIVISION) return;
  const rng = rngFor(w, season * 19 + 5);
  const i = s.division - 1;
  s.sponsor = { name: rng.pick(S.NAMES), perDay: S.PER_DAY[i], bonus: S.BONUS[i], season };
  w.notify('good', `🏇 ${s.sponsor.name} is sponsoring ${youName(w)} this season: $${s.sponsor.perDay.toLocaleString()} a day, and $${s.sponsor.bonus.toLocaleString()} more if you finish in the top half.`, {});
}

/** How many trophies are in the lobby's cabinet: titles and cups. */
export const trophies = (w: World) => st(w).titles.length + st(w).cups.length;

/** The day's race, if you have a runner in it (entered, or it has run with yours). */
function runnerToday(w: World): boolean {
  const s = st(w), day = dayOf(w.t), n = raceOnDay(day);
  if (n === null || !s.started) return false;
  const id = raceId(seasonOf(day), n);
  return s.entry?.race === id || s.results.some((r) => r.id === id && !!r.you);
}

/** Extra visitors to every tower today from racing: fans on a race day you have a runner, and the party after a win. */
export function fans(w: World): { raceDay: number; party: number } {
  const s = st(w);
  if (!on(w) || !s.started) return { raceDay: 0, party: 0 };
  const i = div(w), day = dayOf(w.t);
  return {
    raceDay: runnerToday(w) ? RACING.FANS.RACE_DAY[i] : 0,
    party: s.lastWin && s.lastWin.day + 1 === day ? RACING.FANS.WIN_PARTY[i] * (s.lastWin.big ? 2 : 1) : 0,
  };
}
export const visitorMul = (w: World) => { const f = fans(w.site); return 1 + f.raceDay + f.party; };

/** Open the stable: first rivals, the first auction. */
export function start(w: World) {
  const s = st(w);
  if (s.started) return;
  s.started = true;
  s.lastDay = dayOf(w.t);
  startSeason(w, seasonOf(dayOf(w.t)));
  newLots(w, dayOf(w.t));
}

// ───────────────────────── the auction ─────────────────────────
function newHorse(w: World, rng: Rng, taken: Set<string>): Horse {
  const A = RACING.AUCTION, H = RACING.HORSE;
  const stats = {} as Stats, cap = {} as Stats, scout = {} as Record<Stat, [number, number]>;
  for (const k of STATS) {
    stats[k] = r1(rng.range(A.NOW[0], A.NOW[1]));
    // most have a little room to grow; a few have a lot
    cap[k] = r1(clamp(stats[k] + A.ROOM[0] + (A.ROOM[1] - A.ROOM[0]) * Math.pow(rng.next(), 1.4), 0, H.MAX));
    const centre = cap[k] + rng.range(-0.6, 0.6) * H.SPREAD;
    scout[k] = [Math.round(clamp(centre - H.SPREAD, stats[k], H.MAX)), Math.round(clamp(centre + H.SPREAD, stats[k], H.MAX))];
  }
  return {
    id: st(w).nextId++, name: horseName(rng, taken), age: rng.int(A.AGE[0], A.AGE[1]), boughtDay: dayOf(w.t),
    stats, cap, scout, dist: rng.pick(DISTANCE_IDS), ground: rng.pick(['firm', 'soft', 'any'] as GroundPref[]),
    distRuns: { sprint: 0, mile: 0, long: 0 }, groundKnown: false, fitness: H.FITNESS, tired: H.TIRED, restRun: 0,
    plan: RACING.DEFAULT_PLAN.slice(), paid: 0, runs: 0, wins: 0, earnings: 0, form: [],
  };
}

/** What a buyer would pay for a horse: what it shows now, and the scout's guess at its ceilings. */
export function valueOf(h: Horse, w?: World): number {
  const A = RACING.AUCTION;
  const now = STATS.reduce((t, k) => t + h.stats[k], 0) / 3;
  const guess = STATS.reduce((t, k) => t + (h.scout[k][0] + h.scout[k][1]) / 2, 0) / 3;
  const v = 0.6 * now + 0.4 * guess;
  const old = w ? Math.max(0, ageOf(w, h) - 5) * 0.12 : 0;
  return A.PRICE_K * Math.pow(v, A.PRICE_POW) * Math.max(0.3, 1 - old);
}
const roundPrice = (v: number) => Math.max(500, Math.round(v / 500) * 500);
export const sellPrice = (w: World, h: Horse) => roundPrice(valueOf(h, w) * RACING.AUCTION.SELL_SHARE * (injured(w, h) ? 0.6 : 1));

function newLots(w: World, day: number) {
  const s = st(w), rng = rngFor(w, day * 31 + 17), taken = takenNames(w);
  s.lots = Array.from({ length: RACING.AUCTION.LOTS }, () => {
    const horse = newHorse(w, rng, taken);
    return { horse, price: roundPrice(valueOf(horse) * rng.range(RACING.AUCTION.NOISE[0], RACING.AUCTION.NOISE[1])) };
  });
  s.auctionDay = day + RACING.AUCTION.EVERY_DAYS;
}

export function cannotBuy(w: World, i: number): string | null {
  const lot = st(w).lots[i];
  if (!lot) return 'Already sold';
  if (!stablesBuilt(w)) return 'Build a Stable Block first (Build → Leisure)';
  if (stallsFree(w) <= 0) {
    if (st(w).horses.length >= maxHorses(w)) return `Division ${st(w).division} stables can own ${maxHorses(w) === 1 ? 'one horse' : `${maxHorses(w)} horses`}${st(w).division > 1 ? ': climb the divisions for more' : ''}`;
    return 'Your stalls are full: build another Stable Block';
  }
  if (w.funds < lot.price) return 'Not enough funds';
  return null;
}

export function buy(w: World, i: number): string | null {
  const why = cannotBuy(w, i);
  if (why) return why;
  const s = st(w), lot = s.lots[i];
  w.charge(lot.price, 'Racing');
  lot.horse.paid = lot.price;
  lot.horse.boughtDay = dayOf(w.t);
  s.horses.push(lot.horse);
  s.lots.splice(i, 1);
  w.notify('good', `🏇 You bought ${lot.horse.name} for $${lot.price.toLocaleString()}. Set its training plan in the Racing panel.`, {});
  w.stateVersion++;
  return null;
}

export function sell(w: World, horseId: number): string | null {
  const s = st(w), h = s.horses.find((x) => x.id === horseId);
  if (!h) return 'No such horse';
  const price = sellPrice(w, h);
  w.funds += price;
  w.ledger.income['Racing'] = (w.ledger.income['Racing'] ?? 0) + price;
  s.horses = s.horses.filter((x) => x !== h);
  if (s.entry?.horse === h.id) s.entry = undefined;
  w.notify('info', `🏇 You sold ${h.name} for $${price.toLocaleString()}.`, {});
  w.stateVersion++;
  return null;
}

// ───────────────────────── your stable ─────────────────────────
export function setSession(w: World, horseId: number, day: number, s: SessionId) {
  const h = st(w).horses.find((x) => x.id === horseId);
  if (h && day >= 0 && day < 7) { h.plan[day] = s; w.stateVersion++; }
}
export function setPlan(w: World, horseId: number, plan: SessionId[]) {
  const h = st(w).horses.find((x) => x.id === horseId);
  if (h && plan.length === 7) { h.plan = plan.slice(); w.stateVersion++; }
}
export function setTrainer(w: World, id: TrainerId) { st(w).trainer = id; w.stateVersion++; }
export function setSilks(w: World, i: number) { if (RACING.SILKS[i]) { st(w).silks = i; w.stateVersion++; } }

/** What the stable costs a day: care for each horse and the trainer's wage. */
export const dailyCost = (w: World) => st(w).horses.length * RACING.CARE_PER_DAY + (st(w).horses.length ? TRAINER(st(w).trainer).wage : 0);

/** One day's session for a horse (or healing, or an easy morning before a race). */
function train(w: World, h: Horse, day: number, raceToday: boolean, rng: Rng) {
  const H = RACING.HORSE, T = TRAINER(st(w).trainer);
  if (h.injuredUntil !== undefined) {
    if (h.injuredUntil > day) { h.tired = 0; h.fitness = clamp(h.fitness - RACING.INJURY.FITNESS_LOSS * (1 - stableBonus(w, 'heal'))); h.lastSession = 'injured'; return; }
    h.injuredUntil = undefined;
    w.notify('good', `🏇 ${h.name} is fit again and back in training.`, {});
  }
  if (raceToday) { h.tired = clamp(h.tired - 10); h.lastSession = 'race'; h.restRun = 0; return; }
  let sess = SESSION(h.plan[weekdayOf(day * DAY)] ?? 'rest');
  h.lastSession = sess.id;
  // storms and snow stop hard work outdoors, unless you've all-weather gallops
  if (sess.hard && seasons.on(w) && RACING.NO_HARD_WORK_IN.includes(seasons.weatherOn(w, day)) && !stableBonus(w, 'allWeather')) { sess = SESSION('canter'); h.lastSession = 'weather'; }
  if (sess.id === 'rest') {
    h.restRun++;
    h.tired = clamp(h.tired + sess.tired * T.rest);
    h.fitness = clamp(h.fitness + sess.fitness - (h.restRun > H.REST_RUST ? H.RUST : 0));
    return;
  }
  h.restRun = 0;
  const ageMul = H.AGE_GAIN[Math.min(H.AGE_GAIN.length - 1, Math.max(0, ageOf(w, h) - 2))];
  const tiredMul = Math.max(0.2, 1 - h.tired / H.TIRED_GAIN_DIV);
  const mul = ageMul * tiredMul * T.allGain * (T.gain[sess.id] ?? 1);
  for (const k of STATS) {
    const g = sess.gains[k];
    if (!g) continue;
    const room = Math.max(0, h.cap[k] - h.stats[k]);
    h.stats[k] = r1(Math.min(h.cap[k], h.stats[k] + g * mul * Math.min(1, room / 12) * (0.75 + 0.5 * rng.next())));
  }
  h.fitness = clamp(h.fitness + sess.fitness);
  h.tired = clamp(h.tired + sess.tired * (sess.hard ? T.hardTired * (1 - stableBonus(w, 'tiring')) : 1));
  if (sess.hard && rng.chance(RACING.INJURY.HARD * T.injury * (1 - stableBonus(w, 'injury')) * Math.pow(h.tired / 100, 2))) hurt(w, h, day, rng, `in ${sess.name.toLowerCase()}`);
}

function hurt(w: World, h: Horse, day: number, rng: Rng, where: string) {
  const I = RACING.INJURY;
  const days = Math.max(3, Math.round(rng.int(I.DAYS[0], I.DAYS[1]) * (1 - stableBonus(w, 'heal')))), vet = Math.round(rng.range(I.VET[0], I.VET[1]) / 50) * 50;
  h.injuredUntil = day + days;
  w.charge(vet, 'Racing');
  if (st(w).entry?.horse === h.id) st(w).entry = undefined;
  const weeks = Math.max(1, Math.round(days / 7));
  w.notify('warn', `🏇 ${h.name} was hurt ${where}: out for about ${weeks} week${weeks === 1 ? '' : 's'}. The vet's bill was $${vet.toLocaleString()}. Tired horses on hard work get hurt more often.`, {});
}

/** Older horses slowly lose what they have, and retire at RETIRE_AT (a riding school takes them on). */
function age(w: World, day: number) {
  const s = st(w), A = RACING.AGEING;
  for (const h of [...s.horses]) {
    const years = ageOn(h, day);
    if (years >= A.RETIRE_AT) {
      const price = roundPrice(valueOf(h) * A.RIDING_SCHOOL);
      w.funds += price;
      w.ledger.income['Racing'] = (w.ledger.income['Racing'] ?? 0) + price;
      s.retired.push({ name: h.name, runs: h.runs, wins: h.wins, earnings: h.earnings, age: years });
      s.horses = s.horses.filter((x) => x !== h);
      if (s.entry?.horse === h.id) s.entry = undefined;
      w.notify('info', `🏇 ${h.name} has retired at ${years}, after ${h.runs} run${h.runs === 1 ? '' : 's'} and ${h.wins} win${h.wins === 1 ? '' : 's'}. A riding school paid $${price.toLocaleString()} to take it on.`, {});
      continue;
    }
    const loss = A.DECLINE[Math.min(years, A.RETIRE_AT - 1)] ?? 0;
    if (loss) for (const k of STATS) h.stats[k] = Math.round(Math.max(0, h.stats[k] - loss) * 100) / 100; // finer than r1, or the small daily loss rounds away
    if (ageOn(h, day - 1) < years && years === A.RETIRE_AT - 1) w.notify('info', `🏇 ${h.name} is ${years}: past its best now, and it retires at ${A.RETIRE_AT}.`, { toast: false });
  }
}

/** The stable's day, at midnight: bills, training, the auction, the race card. */
function newDay(w: World, day: number) {
  const s = st(w);
  if (seasonOf(day) !== s.season) { endSeason(w, day); startSeason(w, seasonOf(day)); }
  const cost = dailyCost(w);
  if (cost) w.charge(cost, 'Racing');
  if (s.sponsor && s.sponsor.season === s.season) { w.funds += s.sponsor.perDay; w.ledger.income['Racing'] = (w.ledger.income['Racing'] ?? 0) + s.sponsor.perDay; }
  age(w, day);
  const n = raceOnDay(day), rng = rngFor(w, day * 5 + 11);
  for (const h of s.horses) train(w, h, day, n !== null && s.entry?.race === raceId(seasonOf(day), n) && s.entry.horse === h.id, rng);
  if (day >= s.auctionDay) {
    newLots(w, day);
    if (!s.horses.length && stablesBuilt(w)) w.notify('info', '🏇 New horses are up at the auction (Racing panel).', {});
  }
  // the card for the next race is out right after the last one (or at the start of the season)
  const next = nextCard(w);
  if (next && next.day - day === RACING.RACES.EVERY_DAYS - 1 && s.horses.some((h) => !injured(w, h))) {
    w.notify('info', `🏇 Race card: the ${RACING.DISTANCES[next.distance].name.toLowerCase()} at ${RACING.COURSE}, ${WEEKDAY_NAMES[weekdayOf(next.day * DAY)]} ${RACING.RACES.HOUR > 12 ? RACING.RACES.HOUR - 12 + 'pm' : RACING.RACES.HOUR + 'am'}. The ground looks ${RACING.GROUND_NAME[next.ground].toLowerCase()}. Enter in the Racing panel.`, { toast: false });
  }
  s.lastDay = day;
}

// ───────────────────────── entering ─────────────────────────
export function cannotEnter(w: World, horseId: number): string | null {
  const s = st(w), h = s.horses.find((x) => x.id === horseId), card = nextCard(w);
  if (!h) return 'No such horse';
  if (!card) return 'No race coming up';
  if (h.injuredUntil !== undefined && h.injuredUntil > card.day) return 'Injured';
  if (w.funds < entryFee(w)) return 'Not enough funds';
  return null;
}
export function enter(w: World, horseId: number, tactic: TacticId): string | null {
  const why = cannotEnter(w, horseId);
  if (why) return why;
  st(w).entry = { race: nextCard(w)!.id, horse: horseId, tactic };
  w.stateVersion++;
  return null;
}
export function withdraw(w: World) { st(w).entry = undefined; w.stateVersion++; }
/** Your entry in the next race, if any. */
export function entryFor(w: World): Entry | undefined {
  const e = st(w).entry, card = nextCard(w);
  return e && card && e.race === card.id ? e : undefined;
}

// ───────────────────────── the race ─────────────────────────
interface Runner {
  stable: number; name: string; silks: [string, string]; tactic: TacticId; stats: Stats; dist: DistanceId; ground: GroundPref;
  fitness: number; tired: number; raceDay: number; horse?: number;
}

/** How a runner's distance and ground suit it. */
export function fit(r: { dist: DistanceId; ground: GroundPref }, distance: DistanceId, ground: GroundId): number {
  const steps = Math.abs(DISTANCE_IDS.indexOf(r.dist) - DISTANCE_IDS.indexOf(distance));
  let f = RACING.FIT.distance[steps];
  if (ground !== 'good' && r.ground !== 'any') f *= r.ground === ground ? RACING.FIT.groundLikes : RACING.FIT.groundDislikes;
  return f;
}

/** A runner's ability for this race before luck: stats weighted for the distance, × fit, fitness and tiredness. */
export function ability(r: Pick<Runner, 'stats' | 'dist' | 'ground' | 'fitness' | 'tired' | 'raceDay'>, distance: DistanceId, ground: GroundId): number {
  const wts = RACING.DISTANCES[distance].weights;
  const base = STATS.reduce((t, k) => t + wts[k] * r.stats[k], 0);
  return base * fit(r, distance, ground) * (1 - RACING.FITNESS_SPAN * (1 - r.fitness / 100)) * (1 - RACING.TIRED_SPAN * r.tired / 100) * (1 + r.raceDay);
}
/** Ability → running speed (metres a second). */
const speedOf = (a: number) => 15.2 + a * 0.026;

/** Run a race: each runner's time at the end of every stretch, its place and how far behind. */
export function simulate(rng: Rng, field: Runner[], distance: DistanceId, ground: GroundId): RunnerResult[] {
  const S = RACING.RACES.STRETCHES, len = RACING.DISTANCES[distance].metres / S;
  const fronts = field.filter((r) => r.tactic === 'front').length;
  const over = Math.max(-RACING.PACE.MAX, Math.min(RACING.PACE.MAX, fronts - RACING.PACE.EVEN));
  const out = field.map((r) => {
    const t = TACTIC(r.tactic);
    const form = 1 + rng.normal(0, RACING.DAY_FORM);
    const v = speedOf(ability(r, distance, ground)) * form;
    const slow = rng.chance((1 - r.stats.nerve / 100) * RACING.SLOW_START);
    const traffic = r.tactic === 'late' && rng.chance((1 - r.stats.nerve / 100) * RACING.TRAFFIC) ? Math.floor(S * 2 / 3) + rng.int(0, Math.ceil(S / 3) - 1) : -1;
    const times = [0];
    let time = 0;
    for (let k = 0; k < S; k++) {
      const third = k < S / 3 ? 0 : k >= (2 * S) / 3 ? 2 : 1;
      let m = third === 0 ? t.early : third === 2 ? t.late : 1;
      if (third === 2) m *= r.tactic === 'front' ? 1 - RACING.PACE.PER * over : r.tactic === 'late' ? 1 + RACING.PACE.PER * over : 1;
      if (k === 0 && slow) m *= 1 - RACING.SLOW_START_LOSS;
      if (k === traffic) m *= 1 - RACING.TRAFFIC_LOSS;
      m *= 1 + rng.normal(0, RACING.STRETCH_LUCK);
      time += len / (v * m);
      times.push(Math.round(time * 1000) / 1000);
    }
    return { r, times, slow, traffic, v };
  });
  const order = out.slice().sort((a, b) => a.times[S] - b.times[S]);
  const win = order[0];
  return order.map((o, i) => ({
    stable: o.r.stable, stableName: '', name: o.r.name, silks: o.r.silks, tactic: o.r.tactic, place: i + 1,
    behind: Math.round(((o.times[S] - win.times[S]) * o.v) / RACING.LENGTH_M * 4) / 4,
    times: o.times, slowStart: o.slow || undefined, traffic: o.traffic >= 0 ? o.traffic : undefined, horse: o.r.horse,
  }));
}

/** A rival's stats on a day: they improve through the season. */
function rivalStats(w: World, r: RivalHorse, day: number): Stats {
  const g = RACING.DIVISION.RIVAL_GAIN * Math.max(0, day - st(w).season * SEASON.DAYS);
  return { speed: clamp(r.stats.speed + g), stamina: clamp(r.stats.stamina + g), nerve: clamp(r.stats.nerve + g * 0.5) };
}

function fieldFor(w: World, card: RaceCard): Runner[] {
  const s = st(w), e = s.entry?.race === card.id ? s.entry : undefined;
  const yours = e ? s.horses.find((h) => h.id === e.horse && !(h.injuredUntil !== undefined && h.injuredUntil > card.day)) : undefined;
  const rivals = card.rivals.slice(0, yours ? RACING.RACES.RUNNERS - 1 : RACING.RACES.RUNNERS);
  const field: Runner[] = rivals.map((i) => {
    const r = rivalOf(w, i)!;
    return { stable: i, name: r.name, silks: RACING.RIVALS[i].silks as [string, string], tactic: r.tactic, stats: rivalStats(w, r, card.day), dist: r.dist, ground: r.ground, fitness: 80, tired: 20, raceDay: 0 };
  });
  if (yours && e) field.push({ stable: -1, name: yours.name, silks: silksOf(w), tactic: e.tactic, stats: { ...yours.stats }, dist: yours.dist, ground: yours.ground, fitness: yours.fitness, tired: yours.tired, raceDay: TRAINER(s.trainer).raceDay, horse: yours.id });
  return field;
}

/** Your trainer's read on your entry: where it stands in the field, before luck. */
export function read(w: World, horseId: number, tactic: TacticId): { rank: number; of: number; text: string } | null {
  const s = st(w), card = nextCard(w), h = s.horses.find((x) => x.id === horseId);
  if (!card || !h) return null;
  const prev = s.entry;
  s.entry = { race: card.id, horse: horseId, tactic };
  const field = fieldFor(w, card);
  s.entry = prev;
  const mine = field.find((r) => r.stable === -1);
  if (!mine) return null;
  const a = (r: Runner) => ability(r, card.distance, card.ground);
  const rank = field.filter((r) => r !== mine && a(r) > a(mine)).length + 1;
  const gap = field.filter((r) => r !== mine).reduce((m, r) => Math.max(m, a(r)), 0);
  const text = rank === 1 ? (a(mine) > gap * 1.04 ? 'the favourite, and fancied' : 'the favourite, just') : rank <= 3 ? 'a good chance' : rank <= 5 ? 'an outside chance' : 'a long shot';
  return { rank, of: field.length, text };
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export { ordinal };

/** Run a race now: points, prize money, your horse's tiredness and what it showed. `live`: the race view comes up. */
function runRace(w: World, card: RaceCard, live: boolean): RaceResult {
  const s = st(w);
  const field = fieldFor(w, card);
  const runners = simulate(rngFor(w, card.id * 101 + 7), field, card.distance, card.ground);
  for (const r of runners) r.stableName = stableName(w, r.stable);
  s.ran.push(card.id);
  const res: RaceResult = { id: card.id, n: card.n, day: card.day, distance: card.distance, ground: card.ground, weather: card.weather, runners };
  // the table
  for (const r of runners) {
    const row = s.table.find((t) => t.stable === r.stable);
    if (row) { row.points += RACING.POINTS[r.place - 1] ?? 0; row.runs++; if (r.place === 1) row.wins++; }
    const rv = r.stable >= 0 ? rivalOf(w, r.stable) : undefined;
    if (rv) rv.form = [...rv.form, r.place].slice(-5);
  }
  // you
  const mine = runners.find((r) => r.stable === -1);
  const h = mine ? s.horses.find((x) => x.id === mine.horse) : undefined;
  if (mine && h) {
    const fee = entryFee(w), prize = Math.round(purse(w, card) * (RACING.PRIZE_SHARE[mine.place - 1] ?? 0));
    if (mine.place === 1 && isCup(w, card)) { s.cups.push({ season: card.season, horse: h.name }); w.notify('good', `🏆 ${h.name} won the ${RACING.CUP.NAME}!`, { toast: live ? false : undefined }); }
    w.charge(fee, 'Racing');
    if (prize) { w.funds += prize; w.ledger.income['Racing'] = (w.ledger.income['Racing'] ?? 0) + prize; }
    h.runs++; if (mine.place === 1) h.wins++; h.earnings += prize; h.form = [...h.form, mine.place].slice(-5);
    h.tired = clamp(h.tired + 25); h.fitness = clamp(h.fitness + 2);
    h.distRuns[card.distance]++;
    if (card.ground !== 'good') h.groundKnown = true;
    // the scout's ranges narrow: you've seen more of what it can do
    const H = RACING.HORSE;
    for (const k of STATS) {
      const [lo, hi] = h.scout[k], c = h.cap[k];
      const f = Math.max(H.MIN_SPREAD, (hi - lo) / 2 - H.NARROW) / Math.max(1, (hi - lo) / 2);
      h.scout[k] = [Math.round(clamp(c - (c - lo) * f, h.stats[k])), Math.round(clamp(c + (hi - c) * f, h.stats[k]))];
    }
    res.you = { place: mine.place, prize, fee, horse: h.id };
    if (mine.place === 1) {
      const cup = isCup(w, card);
      s.lastWin = { day: card.day, big: cup };
      fame(w, cup ? RACING.REPUTATION.CUP : RACING.REPUTATION.WIN);
      const second = runners[1];
      const by = second.behind < 0.3 ? 'a short head' : second.behind < 0.75 ? 'half a length' : second.behind < 1.5 ? 'a length' : second.behind > 30 ? 'a distance' : `${Math.round(second.behind)} lengths`;
      if (cup) report(w, `${h.name} lifts the ${RACING.CUP.NAME}!`, `The big one: ${h.name} beat ${second.name} by ${by} to win the ${RACING.CUP.NAME} at ${RACING.COURSE}, worth $${prize.toLocaleString()} to ${youName(w)}. The cup goes in the lobby's cabinet.`);
      else report(w, `${h.name} too good at ${RACING.COURSE}`, `${h.name} (${TACTIC(mine.tactic).name.toLowerCase()}) won the ${RACING.DISTANCES[card.distance].name.toLowerCase()} on ${RACING.GROUND_NAME[card.ground].toLowerCase()} ground by ${by} from ${second.name}, for ${youName(w)} in Division ${s.division}.`);
    }
    const rng = rngFor(w, card.id * 101 + 8);
    if (rng.chance((RACING.INJURY.RACE_BASE + RACING.INJURY.RACE_TIRED * Math.pow(h.tired / 100, 2)) * TRAINER(s.trainer).injury * (1 - stableBonus(w, 'injury')))) { hurt(w, h, card.day, rng, 'in the race'); res.you.injured = true; }
    const winner = runners[0];
    const line = mine.place === 1
      ? `🏆 ${h.name} won the ${RACING.DISTANCES[card.distance].name.toLowerCase()} at ${RACING.COURSE}! +$${prize.toLocaleString()}.`
      : `🏇 ${h.name} finished ${ordinal(mine.place)} of ${runners.length} in the ${RACING.DISTANCES[card.distance].name.toLowerCase()} at ${RACING.COURSE} (${winner.name} won)${prize ? `. +$${prize.toLocaleString()}` : ''}.`;
    w.notify(mine.place === 1 ? 'good' : mine.place <= 3 ? 'good' : 'info', line, { toast: live ? false : undefined });
  } else if (live && s.horses.length) {
    w.notify('info', `🏇 ${runners[0].name} (${runners[0].stableName}) won the ${RACING.DISTANCES[card.distance].name.toLowerCase()} at ${RACING.COURSE}. You didn't have a runner.`, { toast: false });
  }
  if (s.entry?.race === card.id) s.entry = undefined;
  s.results = [...s.results, res].slice(-RACES_PER_SEASON);
  w.stateVersion++;
  if (live && res.you) w.emit('race', res);
  return res;
}

// ───────────────────────── the clock ─────────────────────────
/** Each game hour (first tower only): the stable's day at midnight, and the race at RACES.HOUR on race days. */
export function hourly(w: World) {
  if (w.host || !on(w)) return;
  const s = st(w);
  if (!s.started) start(w);
  const day = dayOf(w.t);
  for (let d = s.lastDay + 1; d <= day; d++) newDay(w, d);
  if (Math.floor(hourOf(w.t)) !== RACING.RACES.HOUR) return;
  const n = raceOnDay(day);
  if (n === null) return;
  const id = raceId(seasonOf(day), n);
  if (s.ran.includes(id) || s.season !== seasonOf(day)) return;
  runRace(w, cardFor(w, s.season, n), true);
}

/** While you were away: each day's training and bills, and the races (your entry runs in the first one). */
export function catchUp(w: World, t0: number, t1: number) {
  if (w.host || !on(w)) return;
  const s = st(w);
  if (!s.started) { start(w); return; }
  for (let day = dayOf(t0); day <= dayOf(t1); day++) {
    if (day > s.lastDay) newDay(w, day);
    const n = raceOnDay(day);
    if (n === null) continue;
    const tr = at(day, RACING.RACES.HOUR), id = raceId(seasonOf(day), n);
    if (tr > t0 && tr <= t1 && !s.ran.includes(id) && s.season === seasonOf(day)) runRace(w, cardFor(w, s.season, n), false);
  }
}

/** For the Stable Block's panel. */
export const stableBlurb = () => `Stalls for ${RACING.STALLS} racehorses. Buy, train and race them in the Racing panel.`;
export const roomName = () => ROOMS.stableBlock?.name ?? 'Stable Block';
