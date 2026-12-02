/**
 * BUSINESS: what each shop, café and restaurant sells, who works there, and what it costs to run.
 *
 * This is used when you RUN a business yourself. A business you LEASE out just pays rent
 * (see `rent` and `rentPerCustomer` in rooms.ts).
 *
 * All money is in dollars. Wages are dollars per game hour for a skill-3 employee (out of 5).
 * Tweak anything here; the inspector shows the effect on yesterday's profit and loss.
 */
import type { RoomKind } from './rooms';

export interface MenuItem {
  id: string;
  name: string;
  /** What one costs you to make or buy in (ingredients, stock). */
  cost: number;
  /** The fair price for this item in a basic tower: what customers expect to pay. */
  price: number;
  /** Chance a customer orders it when priced fairly (0..1). Several items can be ordered. */
  pop: number;
}

export interface RoleDef {
  id: string;
  name: string;
  /** Hourly wage expected at skill 3. Better staff ask for more (see STAFF.WAGE_PER_SKILL). */
  wage: number;
  /** Customers per hour one skill-3 employee in this role can serve. 0 = a support role. */
  rate: number;
  /** The business can't open without at least this many in the role. */
  min: number;
  /** Most you can employ in the role. */
  max: number;
  /** Support roles: raise the fair price (good hosting) or serving speed (faster checkout), as a share. */
  priceBonus?: number;
  speedBonus?: number;
}

export interface BusinessDef {
  menu: MenuItem[];
  roles: RoleDef[];
  /** Electricity, water, cleaning supplies … per trading day. */
  utilities: number;
  /** Packaging, card fees and other costs, as a share of sales. */
  supplies: number;
}

export const BUSINESS: Partial<Record<RoomKind, BusinessDef>> = {
  cafe: {
    menu: [
      { id: 'espresso', name: 'Espresso', cost: 0.6, price: 3.2, pop: 0.45 },
      { id: 'latte', name: 'Latte', cost: 1.1, price: 4.8, pop: 0.5 },
      { id: 'croissant', name: 'Croissant', cost: 0.9, price: 3.5, pop: 0.35 },
      { id: 'sandwich', name: 'Sandwich', cost: 2.8, price: 8.9, pop: 0.25 },
    ],
    roles: [
      { id: 'barista', name: 'Barista', wage: 17, rate: 14, min: 1, max: 3 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.05 },
    ],
    utilities: 15, supplies: 0.05,
  },
  restaurant: {
    menu: [
      { id: 'pasta', name: 'Pasta', cost: 6, price: 18, pop: 0.4 },
      { id: 'steak', name: 'Steak', cost: 14, price: 34, pop: 0.25 },
      { id: 'salad', name: 'Salad', cost: 4.5, price: 14, pop: 0.3 },
      { id: 'wine', name: 'Glass of wine', cost: 3.5, price: 11, pop: 0.45 },
      { id: 'dessert', name: 'Dessert', cost: 3, price: 9, pop: 0.3 },
    ],
    roles: [
      { id: 'chef', name: 'Chef', wage: 28, rate: 6, min: 1, max: 4 },
      { id: 'waiter', name: 'Waiter', wage: 17, rate: 6, min: 1, max: 5 },
      { id: 'host', name: 'Host', wage: 16, rate: 0, min: 0, max: 1, priceBonus: 0.06 },
    ],
    utilities: 180, supplies: 0.04,
  },
  shop: {
    menu: [
      { id: 'tshirt', name: 'T-shirt', cost: 17, price: 35, pop: 0.12 },
      { id: 'jeans', name: 'Jeans', cost: 45, price: 90, pop: 0.06 },
      { id: 'jacket', name: 'Jacket', cost: 90, price: 180, pop: 0.025 },
      { id: 'accessory', name: 'Accessory', cost: 10, price: 25, pop: 0.14 },
    ],
    roles: [
      { id: 'assistant', name: 'Sales assistant', wage: 16, rate: 10, min: 1, max: 4 },
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 0, min: 0, max: 2, speedBonus: 0.25 },
    ],
    utilities: 30, supplies: 0.03,
  },
  foodCourt: {
    menu: [
      { id: 'burger', name: 'Burger', cost: 3.4, price: 11, pop: 0.3 },
      { id: 'noodles', name: 'Noodles', cost: 3, price: 10, pop: 0.3 },
      { id: 'ricebowl', name: 'Rice bowl', cost: 3.6, price: 12, pop: 0.3 },
      { id: 'drink', name: 'Drink', cost: 0.5, price: 3, pop: 0.5 },
    ],
    roles: [
      { id: 'cook', name: 'Cook', wage: 17, rate: 18, min: 2, max: 6 },
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 0, min: 0, max: 3, speedBonus: 0.2 },
    ],
    utilities: 200, supplies: 0.05,
  },
};

export const STAFF = {
  /** Serving speed by skill (index 1..5): a skill-5 employee serves 25% more than skill 3. */
  SPEED: [0, 0.8, 0.9, 1, 1.12, 1.25],
  /** Each skill level above (or below) 3 changes the fair price customers accept by this share. */
  PRICE_PER_SKILL: 0.04,
  /** Each skill level above (or below) 3 changes the wage an employee expects by this share. */
  WAGE_PER_SKILL: 0.12,
  /** Daily chance an underpaid employee quits, per 100% they're underpaid (10% short → 15% a day). */
  QUIT_PER_UNDERPAY: 1.5,
  /** Course fee to go from skill n to n+1 (index = current skill). The employee is away for TRAIN_DAYS. */
  TRAIN_COST: [0, 300, 500, 800, 1200],
  TRAIN_DAYS: 1,
  /** Letting someone go costs this many hours of their wage. */
  SEVERANCE_HOURS: 8,
  /** Job candidates offered per role (a fresh list every day). */
  CANDIDATES: 3,
  /** Chance a candidate has skill 1..5 (index 1..5). */
  CANDIDATE_SKILL: [0, 0.3, 0.35, 0.25, 0.08, 0.02],
};

export const PRICING = {
  /** How fast demand falls when you charge more than the fair price: 10% over → 15% fewer orders. */
  ELASTICITY: 1.5,
  /** Demand can rise to at most this multiple when you undercut the fair price. */
  MAX_BOOST: 1.35,
  /** Each star rank above ★1 lets you charge this much more (a classier address). */
  PRESTIGE_PER_STAR: 0.03,
  /** Customers stay away from overpriced places: footfall × (fair / price) ^ this. */
  FOOTFALL_EXPONENT: 1.5,
  /** Leased businesses: rent rises with footfall and the tower's prestige. */
  RENT_PRESTIGE_PER_STAR: 0.03,
  /** Taking over a unit that has a tenant: you pay them this many days of their rent to leave. */
  LEASE_BUYOUT_DAYS: 3,
};
