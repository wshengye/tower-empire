/**
 * SEASONS: spring, summer, autumn and winter, the weather each one brings, seasonal goals and festivals.
 *
 * HOW IT WORKS
 *   • The year runs spring → summer → autumn → winter, `SEASON.DAYS` game days each (a year is 120
 *     days). A new tower starts on the first day of spring. The season and today's weather show next to
 *     the clock; tap them for the Season panel.
 *   • DEMAND (from day one): each season changes how many visitors come (`visitors`), which places they
 *     pick (`venues`), hotel bookings (`hotel`) and which events get booked in function rooms
 *     (`functions`).
 *   • WEATHER: every day gets weather, rolled at midnight from the season's odds (`weather`), with a
 *     3-day forecast. You see it from day one (rain, snow, autumn leaves). From ★2 it also brings
 *     trouble (`WEATHER`):
 *       – rain and snow keep some visitors away;
 *       – storms ground the air taxis;
 *       – heatwaves and snow push power use up, so bills grow (and from ★3, when your own plant rooms
 *         have to keep up, floors can run short and power cuts come more often);
 *       – snow makes commuters late;
 *       – some emergencies come more often in their season (`emergencies`), and weather event cards
 *         (events.ts, kind 'Weather') only turn up in the right weather.
 *   • GOALS (from `SEASON.GOALS_STAR`): three goals each season, picked to suit your tower (`GOALS`).
 *     Targets are set from how the tower is doing when the season starts, a bit higher (`stretch`).
 *     Every goal met pays cash and XP when the season ends.
 *   • OUTDOORS (rooms with `outdoor: true` in rooms.ts: the Pocket Park and Market Stalls on the plaza,
 *     terraces, the Rooftop Pool and the Open-Air Cinema): customers are × the season's `outdoor`
 *     number from day one, and from ★2 also × the weather's `outdoor` number. From ★2 they shut for
 *     the day in the weather listed in `OUTDOOR.shutIn` (some also in rain or snow), and some shut for
 *     a whole season (`OUTDOOR.rooms`). Tenants don't hold a shut day or a quiet season against you.
 *   • FESTIVALS (from `SEASON.FESTIVAL_STAR`): about a week into each season a card offers that season's
 *     festival (events.ts, kind 'Festival'). Host it and the tower fills with visitors for a few days,
 *     with decorations in the lobby and extra customers for the places in `festival.venues`.
 *
 * TO EDIT
 *   • Multipliers: 1 = no change, 1.2 = 20% more, 0.8 = 20% fewer. `hotel` is added to the booking
 *     chance (0.3 = +30%).
 *   • `venues` keys can be a room kind ('florist'), 'attraction' (Observation Deck, Sky Garden, Sky
 *     Pavilion) or a Build tab category ('retail', 'food', 'leisure' …). A room kind's own number wins
 *     over 'attraction', which wins over its category.
 *   • `functions` keys are event types from data/functions.ts ('wedding', 'conference' …).
 *   • `weather` odds are relative to each other within a season.
 */
import type { RoomCategory, RoomKind } from './rooms';
import type { CrisisKind } from './emergencies';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'heat' | 'snow';
export type VenueKey = RoomKind | RoomCategory | 'attraction';

export const SEASON = {
  /** Game days in a season. */
  DAYS: 30,
  ORDER: ['spring', 'summer', 'autumn', 'winter'] as SeasonId[],
  /** Days of weather forecast shown after today. */
  FORECAST: 3,
  /** Seasonal goals begin at this star. */
  GOALS_STAR: 2,
  /** Goals per season. */
  GOALS: 3,
  /** Promoted with fewer days than this left in a season? Goals wait for the next one. */
  GOALS_MIN_DAYS: 8,
  /** XP for each goal met, per star of the tower (★3 = 3 × this). */
  GOAL_XP_PER_STAR: 60,
  /** Festivals begin at this star. */
  FESTIVAL_STAR: 3,
  /** The festival card comes on this day of the season (1 = the first day). */
  FESTIVAL_DAY: 8,
  /** Snow settles on the ground this much on a snowy day (1 = fully white), and melts this much on other days. */
  SNOW_SETTLE: 0.5,
  SNOW_MELT: 0.3,
};

export interface FestivalDef {
  name: string;
  /** Customers for these places while the festival runs (keys as in `venues`). */
  venues: Partial<Record<VenueKey, number>>;
  /** Colours of the decorations strung across the lobby. */
  colors: string[];
}

export interface SeasonDef {
  name: string;
  emoji: string;
  /** What's different this season, one line each (the Season panel and the new-season card). */
  notes: string[];
  /** × every visitor who comes. */
  visitors: number;
  /** × how often visitors and residents pick these places. */
  venues: Partial<Record<VenueKey, number>>;
  /** × customers (and visitors drawn) for every outdoor place: terraces, the plaza, rooftop rooms. */
  outdoor: number;
  /** Added to hotel bookings (0.3 = +30%). */
  hotel: number;
  /** × how often each kind of event gets booked in function rooms. */
  functions: Partial<Record<string, number>>;
  /** From ★2: × power use (air conditioning in summer, heating in winter). */
  power: number;
  /** Relative odds of each kind of weather on a day. */
  weather: Partial<Record<Weather, number>>;
  /** From ★2: × how often each emergency is picked. */
  emergencies: Partial<Record<CrisisKind, number>>;
  /** Look: leaf colours of the trees by the street (light and dark leaves), or null for bare branches. */
  leaves: [string, string] | null;
  festival: FestivalDef;
}

export const SEASONS: Record<SeasonId, SeasonDef> = {
  spring: {
    name: 'Spring', emoji: '🌸',
    notes: [
      'Wedding season: Ballrooms get far more weddings.',
      'Florists and gardens are busier.',
      'Spring showers: rain can get into basements, and burst pipes come more often.',
      'Terraces and the plaza wake up: outdoor places are a little busier.',
    ],
    visitors: 1,
    venues: { florist: 1.8, skyGarden: 1.4 },
    outdoor: 1.1,
    hotel: 0.05,
    functions: { wedding: 1.7, gala: 1.2 },
    power: 1,
    weather: { clear: 4, cloudy: 3, rain: 3 },
    emergencies: { pipe: 1.6 },
    leaves: ['#86b86a', '#f2b8cb'], // fresh green, and blossom
    festival: { name: 'Blossom Festival', venues: { florist: 2, skyGarden: 1.6, pocketPark: 1.6, terraceGarden: 1.6, cafe: 1.3, bakery: 1.3 }, colors: ['#ffb7c5', '#ffffff', '#f4a6c8'] },
  },
  summer: {
    name: 'Summer', emoji: '☀️',
    notes: [
      'Tourist season: more visitors, hotels book up, and the Observation Deck and Sky Garden are packed.',
      'Air conditioning: the tower uses more power.',
      'Heatwaves push power use higher still, so power cuts come more often.',
      'Summer storms ground the air taxis for the day.',
      'Outdoor season: terraces, the plaza, the Rooftop Pool and the Open-Air Cinema are packed.',
    ],
    visitors: 1.15,
    venues: { attraction: 1.4, rooftopBar: 1.3, bubbleTea: 1.5 },
    outdoor: 1.5,
    hotel: 0.3,
    functions: { concert: 1.3, fanExpo: 1.2, conference: 0.8, training: 0.8 },
    power: 1.15,
    weather: { clear: 6, cloudy: 1, heat: 2.5, storm: 1 },
    emergencies: { power: 1.8, fire: 1.3 },
    leaves: ['#4f8f3a', '#3c7330'],
    festival: { name: 'Summer Nights', venues: { rooftopBar: 1.6, bar: 1.4, attraction: 1.5, fastFood: 1.3, openAirCinema: 1.6, rooftopPool: 1.3 }, colors: ['#ffd166', '#06d6a0', '#ef476f'] },
  },
  autumn: {
    name: 'Autumn', emoji: '🍂',
    notes: [
      'Back to work: conferences, training days and careers fairs get booked more.',
      'Cafés and bookshops are busier; hotels are quieter.',
      'Autumn storms ground the air taxis and can knock the power out.',
      'Outdoor places get quieter as the evenings draw in.',
    ],
    visitors: 0.95,
    venues: { cafe: 1.15, bookshop: 1.4 },
    outdoor: 0.85,
    hotel: -0.05,
    functions: { conference: 1.4, training: 1.3, careersFair: 1.6, tradeFair: 1.3, wedding: 0.8 },
    power: 1,
    weather: { clear: 3.5, cloudy: 3, rain: 2, storm: 1.5 },
    emergencies: { power: 1.3, pipe: 1.2 },
    leaves: ['#e0892e', '#b8442a'],
    festival: { name: 'Harvest Market', venues: { food: 1.35, bakery: 1.6, convenience: 1.3, marketStalls: 2 }, colors: ['#e07a2f', '#c9a227', '#8c3b1f'] },
  },
  winter: {
    name: 'Winter', emoji: '❄️',
    notes: [
      'Holiday shopping: shops are much busier, and parties and galas fill the Ballroom.',
      'Heating: the tower uses more power. Fewer people visit the Observation Deck and Sky Garden.',
      'Snow keeps visitors away, makes commuters late, freezes pipes and sends people slipping.',
      'Outdoor places are half as busy, and the Rooftop Pool closes until spring.',
    ],
    visitors: 1.05,
    venues: { retail: 1.5, food: 1.1, attraction: 0.7 },
    outdoor: 0.5,
    hotel: -0.1,
    functions: { party: 1.5, gala: 1.4, awards: 1.4, wedding: 0.5 },
    power: 1.1,
    weather: { clear: 3, cloudy: 3, snow: 3.5, storm: 0.5 },
    emergencies: { pipe: 1.8, collapse: 1.4, power: 1.2 },
    leaves: null, // bare branches
    festival: { name: 'Winter Lights', venues: { retail: 1.4, cafe: 1.3, restaurant: 1.2, marketStalls: 1.6 }, colors: ['#ffe8a3', '#ff4d4d', '#4dd2ff'] },
  },
};

export interface WeatherDef {
  name: string;
  emoji: string;
  /** What it does (shown in the Season panel from ★2). */
  note: string;
  /** From ★2: × every visitor who comes. */
  visitors: number;
  /** From ★2: air taxis stay grounded all day. */
  grounded?: boolean;
  /** From ★2: × power use, on top of the season's. */
  power?: number;
  /** From ★2: commuters arrive up to this many hours late. */
  late?: number;
  /** From ★2: × customers for outdoor places (on top of the season's `outdoor`). */
  outdoor: number;
}

export const WEATHER: Record<Weather, WeatherDef> = {
  clear: { name: 'Sunny', emoji: '☀️', note: 'Nothing to worry about, and terraces are busy.', visitors: 1, outdoor: 1.15 },
  cloudy: { name: 'Cloudy', emoji: '☁️', note: 'Grey, but harmless.', visitors: 1, outdoor: 0.9 },
  rain: { name: 'Rain', emoji: '🌧️', note: '15% fewer visitors, outdoor places nearly empty (the Open-Air Cinema is rained off). Water can get into basements.', visitors: 0.85, outdoor: 0.35 },
  storm: { name: 'Storm', emoji: '⛈️', note: '30% fewer visitors, outdoor places shut for the day, and the air taxis are grounded.', visitors: 0.7, grounded: true, outdoor: 0 },
  heat: { name: 'Heatwave', emoji: '🥵', note: 'Air conditioning flat out: 15% more power use, and power cuts come more often. Terraces wilt, but the Rooftop Pool is packed.', visitors: 0.95, power: 1.15, outdoor: 0.75 },
  snow: { name: 'Snow', emoji: '🌨️', note: '25% fewer visitors, commuters up to half an hour late, heating uses 5% more power, and outdoor places are nearly empty.', visitors: 0.75, power: 1.05, late: 0.5, outdoor: 0.4 },
};

/**
 * OUTDOORS: when open-air places shut, and the exceptions to the weather's `outdoor` numbers.
 *   • `shutIn`: every outdoor place shuts for the day in this weather (from ★2).
 *   • `rooms`: per room kind, seasons it's shut all season (`closedIn`, from day one), more weather that
 *     shuts it (`shutIn`, from ★2), and its own number for some weather instead of the one above (`weather`).
 */
export interface OutdoorRule {
  closedIn?: SeasonId[];
  shutIn?: Weather[];
  weather?: Partial<Record<Weather, number>>;
}
export const OUTDOOR: { shutIn: Weather[]; rooms: Partial<Record<RoomKind, OutdoorRule>> } = {
  shutIn: ['storm'],
  rooms: {
    // too cold to swim in winter; a heatwave sends everyone up to the pool
    rooftopPool: { closedIn: ['winter'], weather: { heat: 1.8, cloudy: 0.7 } },
    // a film can't be shown in the rain or snow
    openAirCinema: { shutIn: ['rain', 'snow'] },
    // the stalls pack up in snow too
    marketStalls: { shutIn: ['snow'] },
  },
};

/** What a seasonal goal counts. */
export type GoalMeasure = 'visitors' | 'profit' | 'leases' | 'happy' | 'noMoveOut' | 'noPowerCut' | 'guestNights' | 'weddings' | 'events' | 'shoppers' | 'sightseers';

export interface GoalDef {
  id: GoalMeasure;
  /** {n} = the target. */
  text: string;
  /** Seasons this goal suits: in them it's picked first. Without seasons it can come up in any. */
  seasons?: SeasonId[];
  /** Only for towers that have this. */
  needs?: 'hotel' | 'ballroom' | 'functionRoom' | 'retail' | 'attraction' | 'powerCuts';
  /** Target = the tower's recent daily rate × days in the season × this. */
  stretch: number;
  /** Cash for meeting it, written for a tower earning $3,000 a day and scaled to yours (like event money). */
  reward: number;
}

export const GOALS: GoalDef[] = [
  { id: 'visitors', text: 'Welcome {n} visitors', stretch: 1.15, reward: 1200 },
  { id: 'profit', text: 'Make {n} profit', stretch: 1.15, reward: 1500 },
  { id: 'leases', text: 'Sign {n} new leases', seasons: ['autumn'], stretch: 1, reward: 1000 },
  { id: 'happy', text: 'End the season with tenants {n}% happy on average', stretch: 1, reward: 1200 },
  { id: 'noMoveOut', text: 'Nobody moves out unhappy', stretch: 1, reward: 1000 },
  { id: 'noPowerCut', text: 'Get through the summer without a power cut', seasons: ['summer'], needs: 'powerCuts', stretch: 1, reward: 1500 },
  { id: 'guestNights', text: 'Fill {n} hotel room-nights', seasons: ['summer'], needs: 'hotel', stretch: 1.15, reward: 1500 },
  { id: 'weddings', text: 'Host {n} weddings', seasons: ['spring'], needs: 'ballroom', stretch: 1.1, reward: 1500 },
  { id: 'events', text: 'Host {n} booked events', seasons: ['autumn'], needs: 'functionRoom', stretch: 1.1, reward: 1200 },
  { id: 'shoppers', text: 'Serve {n} shoppers', seasons: ['winter'], needs: 'retail', stretch: 1.25, reward: 1200 },
  { id: 'sightseers', text: 'Welcome {n} sightseers to your attractions', seasons: ['summer'], needs: 'attraction', stretch: 1.15, reward: 1500 },
];
