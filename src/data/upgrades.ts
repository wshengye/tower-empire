/**
 * UPGRADES — add-on renovations you can buy for a unit.
 *
 * Small upgrades install any time. Big ones need the unit empty (homes and offices without a
 * tenant, leased shops without one) or, for a business you run, closed.
 * Effects: `rent` and `price` are shares (0.05 = +5%), `sat` is satisfaction points, `noise`
 * multiplies the noise that reaches the unit, `speed` multiplies how fast staff serve,
 * `footfall` how many customers choose the place.
 */
import { ROOMS, type RoomKind } from './rooms';

export type UpgradeFor = 'home' | 'office' | 'food' | 'shop' | 'venue';

export interface UpgradeDef {
  id: string;
  name: string;
  blurb: string;
  for: UpgradeFor[];
  cost: number;
  /** Extra running cost per day. */
  upkeep: number;
  big: boolean;
  rent?: number;
  sat?: number;
  noise?: number;
  speed?: number;
  price?: number;
  footfall?: number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'smartHome', name: 'Smart home', blurb: 'App-controlled lights, heating and locks.', for: ['home'], cost: 600, upkeep: 0.5, big: false, sat: 3, rent: 0.03 },
  { id: 'soundproofing', name: 'Soundproofing', blurb: 'Halves the noise from neighbours.', for: ['home', 'office'], cost: 900, upkeep: 0, big: false, noise: 0.5 },
  { id: 'kitchen', name: 'Designer kitchen', blurb: 'Stone worktops and new appliances.', for: ['home'], cost: 1_800, upkeep: 0.5, big: true, sat: 4, rent: 0.06 },
  { id: 'bathroom', name: 'Spa bathroom', blurb: 'Rain shower and heated floors.', for: ['home'], cost: 1_500, upkeep: 0.5, big: true, sat: 3, rent: 0.05 },
  { id: 'fibre', name: 'Fibre internet', blurb: 'Gigabit connection and fast Wi-Fi.', for: ['office'], cost: 800, upkeep: 1, big: false, sat: 5, rent: 0.04 },
  { id: 'ergonomic', name: 'Ergonomic fit-out', blurb: 'Standing desks and proper chairs.', for: ['office'], cost: 1_600, upkeep: 0.5, big: true, sat: 5, rent: 0.03 },
  { id: 'meetingSuite', name: 'Meeting suite', blurb: 'Video-call rooms and a pantry.', for: ['office'], cost: 2_200, upkeep: 1, big: true, sat: 3, rent: 0.07 },
  { id: 'fastPay', name: 'Contactless tills', blurb: 'Faster checkout: staff serve 8% more customers.', for: ['food', 'shop', 'venue'], cost: 400, upkeep: 0.5, big: false, speed: 0.08 },
  { id: 'decor', name: 'Interior redesign', blurb: 'Lighting and décor: customers accept 5% higher prices, tenants pay 5% more rent.', for: ['food', 'shop', 'venue'], cost: 1_500, upkeep: 0.5, big: true, price: 0.05, rent: 0.05, sat: 3 },
  { id: 'kitchenPro', name: 'Pro kitchen', blurb: 'Better equipment: staff serve 20% more customers.', for: ['food'], cost: 2_000, upkeep: 1.5, big: true, speed: 0.2 },
  { id: 'windows', name: 'Display windows', blurb: 'Eye-catching displays draw 10% more shoppers.', for: ['shop'], cost: 700, upkeep: 0.5, big: false, footfall: 0.1 },
];

export const upgradeById = (id: string) => UPGRADES.find((u) => u.id === id);

/** What kind of upgrades a room can take. */
export function upgradeGroup(kind: RoomKind, category: string): UpgradeFor | null {
  if (category === 'living') return 'home';
  if (category === 'work') return 'office';
  if (category === 'food') return 'food';
  if (category === 'retail') return 'shop';
  if (ROOMS[kind].hours) return 'venue'; // gyms, salons, cinemas …
  return null;
}
