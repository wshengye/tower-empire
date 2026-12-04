/**
 * LOBBY — your ground-floor lobby's look, and the features you can add to it.
 *
 * LOOK: one style for the whole lobby (sky lobbies follow it). Each step up costs more and gives a
 * bigger "grand entrance" bonus. You can only move up one step at a time, and never back down.
 *   • sat       happiness added to every home and office ("Grand entrance" line)
 *   • visitors  extra visitors (0.04 = +4%)
 *   • vibe      how much better a critic's first impression is (added to a 70-point "atmosphere" note)
 *   • rent      extra rent from every home and office (0.02 = +2%)
 * Price = cost + perTile × the width of your ground-floor lobby in tiles. Upkeep is per game day.
 *
 * FEATURES: bought once each; each does a job (numbers in LOBBY_FX).
 */
export type LobbyStyleId = 'standard' | 'modern' | 'luxe' | 'future';
export type LobbyFeatureId = 'concierge' | 'robots' | 'media' | 'dispatch' | 'walkways';

export interface LobbyStyle {
  id: LobbyStyleId;
  name: string;
  blurb: string;
  unlockStar: number;
  cost: number;
  perTile: number;
  upkeep: number;
  sat: number;
  visitors: number;
  vibe: number;
  rent: number;
  /** How a critic describes it ("{tower}" is filled in). */
  critic: string;
}

export const LOBBY_STYLES: LobbyStyle[] = [
  {
    id: 'standard', name: 'Standard', blurb: 'Stone floor, oak slats and a revolving door. It does the job.',
    unlockStar: 1, cost: 0, perTile: 0, upkeep: 0, sat: 0, visitors: 0, vibe: 0, rent: 0, critic: '',
  },
  {
    id: 'modern', name: 'Modern', blurb: 'Pale terrazzo, crisp white walls, long light lines and a wide glass entrance.',
    unlockStar: 2, cost: 15_000, perTile: 150, upkeep: 60, sat: 2, visitors: 0.04, vibe: 8, rent: 0.02,
    critic: 'The lobby is bright and modern: terrazzo underfoot and clean lines of light.',
  },
  {
    id: 'luxe', name: 'Luxe', blurb: 'Marble floors, walnut and brass, warm lamps and a living green wall.',
    unlockStar: 3, cost: 45_000, perTile: 400, upkeep: 180, sat: 4, visitors: 0.08, vibe: 16, rent: 0.05,
    critic: 'The lobby is pure luxury: marble, brass and walnut, with a living green wall.',
  },
  {
    id: 'future', name: 'Future', blurb: 'Glowing floor guides, curved glass, light-ribbon ceilings and holographic signs.',
    unlockStar: 4, cost: 120_000, perTile: 1_000, upkeep: 450, sat: 6, visitors: 0.12, vibe: 24, rent: 0.08,
    critic: 'Walking into the lobby feels like stepping into the future: glowing floors, curved glass and floating signs.',
  },
];

export interface LobbyFeature {
  id: LobbyFeatureId;
  name: string;
  icon: string;
  /** What it does, in a sentence. */
  blurb: string;
  unlockStar: number;
  cost: number;
  upkeep: number;
}

export const LOBBY_FEATURES: LobbyFeature[] = [
  {
    id: 'concierge', name: 'Concierge desk', icon: '🛎️', unlockStar: 2, cost: 12_000, upkeep: 150,
    blurb: 'Points visitors to your shops: they look 30% further for somewhere to go, and enjoy their trips more.',
  },
  {
    id: 'robots', name: 'Robot cleaners', icon: '🤖', unlockStar: 2, cost: 15_000, upkeep: 40,
    blurb: 'Little robots sweep the lobby floors all day: lobbies get dirty 60% slower.',
  },
  {
    id: 'media', name: 'Media wall', icon: '📺', unlockStar: 3, cost: 20_000, upkeep: 60,
    blurb: 'A giant screen people come to see: 6% more visitors, and advertisers pay a little for every one.',
  },
  {
    id: 'dispatch', name: 'Destination dispatch', icon: '🔢', unlockStar: 3, cost: 25_000, upkeep: 60,
    blurb: 'People pick their floor at a kiosk before the lift comes: boarding in lobbies is twice as fast, and each car takes people going to nearby floors, so it stops less.',
  },
  {
    id: 'walkways', name: 'Moving walkways', icon: '🛤️', unlockStar: 3, cost: 30_000, upkeep: 80,
    blurb: 'Walkways along the lobby floors: people cross lobbies 60% faster.',
  },
];

export const LOBBY_FX = {
  /** Concierge: visitors will travel this much further to a venue, and their trips score this many points more. */
  CONCIERGE_REACH: 1.3,
  CONCIERGE_TRIP: 5,
  /** Robot cleaners: lobby floors pick up this share of the usual dirt. */
  ROBOT_DIRT: 0.4,
  /** Media wall: extra visitors, and ad money for each visitor. */
  MEDIA_VISITORS: 0.06,
  MEDIA_AD_PER_VISITOR: 0.3,
  /** Destination dispatch: boarding and door times at lobby stops, and how many 5-floor zones one car serves before the next car takes the rest. */
  DISPATCH_BOARD: 0.5,
  DISPATCH_ZONES: 2,
  /** Moving walkways: walking speed on lobby floors. */
  WALKWAY_SPEED: 1.6,
};
