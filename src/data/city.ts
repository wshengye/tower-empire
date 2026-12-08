/**
 * THE CITY — its business cycle, and the planning permission it asks for before a tower goes very tall.
 *
 * BOOMS AND SLUMPS (from ★3)
 *   The city's economy runs in chapters of CHAPTER_DAYS. Each chapter may hold a boom (BOOM_CHANCE) or
 *   a slump (SLUMP_CHANCE); otherwise it's steady. A boom or slump starts somewhere in START days into
 *   its chapter and lasts LENGTH days. The Metro Ledger's business column sees it coming WARN_DAYS
 *   ahead (the Press panel, and a note when the forecast first appears), so you can get ready: fill
 *   empty units before a slump, or hold rents and build for the boom.
 *   While it lasts:
 *     rent      × the fair rent of homes and offices (offices swing more than homes)
 *     lease     × the chance an empty home, office or shop finds a tenant each hour
 *     visitors  × visitors coming to the tower
 *   Nothing happens in a tower's first FIRST_DAY days.
 *
 * PLANNING PERMISSION (from ★3)
 *   You can build up to FREE_FLOORS floors as you like. Above that the city wants something back
 *   for the skyline: each permit raises the limit (TIERS) and costs FEES to apply for. The first
 *   needs any one public benefit, the second any two, the third all three:
 *     a public plaza:     PLAZA_TILES tiles of park, playground or dog run on the street beside the tower
 *     affordable homes:   at least AFFORDABLE_MIN homes, and AFFORDABLE_SHARE of all homes, let at Low rent
 *     a transit upgrade:  a Metro Station with at least one upgrade installed, or a Drone Port
 *   A permit, once granted, stays. Your star rank's floor limit still applies on top.
 *   Towers saved before this update keep every floor they have: they get the permits their height needs.
 */
import type { RoomKind } from './rooms';

export type Phase = 'steady' | 'boom' | 'slump';

export interface PhaseEffects { rentOffice: number; rentHome: number; lease: number; visitors: number }

export const CITY = {
  ECONOMY: {
    CHAPTER_DAYS: 30,
    BOOM_CHANCE: 0.3,
    SLUMP_CHANCE: 0.3,
    /** Days into its chapter a boom or slump can start (from, to). */
    START: [8, 16] as [number, number],
    /** How long it lasts (from, to). */
    LENGTH: [8, 12] as [number, number],
    WARN_DAYS: 5,
    FIRST_DAY: 20,
    EFFECTS: {
      steady: { rentOffice: 1, rentHome: 1, lease: 1, visitors: 1 },
      boom: { rentOffice: 1.15, rentHome: 1.07, lease: 1.6, visitors: 1.12 },
      slump: { rentOffice: 0.85, rentHome: 0.94, lease: 0.5, visitors: 0.88 },
    } as Record<Phase, PhaseEffects>,
    /** The paper that writes the business column (one of the made-up papers in data/reviews.ts). */
    PAPER: 'Metro Ledger',
    HEADLINES: {
      boom: ['Business is booming', 'Offices in demand as the city grows', 'Shoppers out in force', 'Hiring spree across the city'],
      slump: ['A downturn bites', 'Firms tighten their belts', 'Quiet streets as spending falls', 'Empty desks across the city'],
    } as Record<'boom' | 'slump', string[]>,
    WARNINGS: {
      boom: ['Economists expect a boom', 'Good times ahead, say forecasters', 'Big orders signal a busy spell'],
      slump: ['Economists warn of a slowdown', 'Storm clouds over the city economy', 'Forecasters expect a lean spell'],
    } as Record<'boom' | 'slump', string[]>,
  },
  PLANNING: {
    FREE_FLOORS: 40,
    /** Floors allowed with 1, 2 and 3 permits (Infinity: only your star rank limits you). */
    TIERS: [70, 110, Infinity],
    FEES: [25_000, 75_000, 200_000],
    PLAZA_TILES: 12,
    PLAZA_KINDS: ['pocketPark', 'playground', 'dogRun'] as RoomKind[],
    AFFORDABLE_MIN: 4,
    AFFORDABLE_SHARE: 0.15,
  },
};
