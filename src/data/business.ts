/**
 * BUSINESS: what each shop, café, restaurant, gym or cinema sells, who works there, and what it costs to run.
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
  // ── more food ──
  bakery: {
    menu: [
      { id: 'pastry', name: 'Pastry', cost: 0.9, price: 4.5, pop: 0.55 },
      { id: 'coffee', name: 'Coffee', cost: 0.6, price: 4, pop: 0.5 },
      { id: 'loaf', name: 'Sourdough loaf', cost: 1.4, price: 7, pop: 0.3 },
      { id: 'sandwich', name: 'Sandwich', cost: 2.6, price: 9, pop: 0.25 },
    ],
    roles: [
      { id: 'baker', name: 'Baker', wage: 17, rate: 16, min: 1, max: 3 },
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 0, min: 0, max: 1, speedBonus: 0.2 },
    ],
    utilities: 30, supplies: 0.05,
  },
  bubbleTea: {
    menu: [
      { id: 'milkTea', name: 'Milk tea', cost: 0.9, price: 6.5, pop: 0.6 },
      { id: 'fruitTea', name: 'Fruit tea', cost: 1, price: 7, pop: 0.35 },
      { id: 'pearls', name: 'Extra pearls', cost: 0.15, price: 0.8, pop: 0.4 },
    ],
    roles: [
      { id: 'teaMaker', name: 'Tea maker', wage: 14, rate: 22, min: 1, max: 2 },
    ],
    utilities: 10, supplies: 0.06,
  },
  noodleBar: {
    menu: [
      { id: 'ramen', name: 'Ramen', cost: 3.2, price: 14, pop: 0.6 },
      { id: 'dumplings', name: 'Dumplings', cost: 1.8, price: 8, pop: 0.4 },
      { id: 'edamame', name: 'Edamame', cost: 0.8, price: 5, pop: 0.25 },
      { id: 'beer', name: 'Beer', cost: 1.5, price: 7, pop: 0.3 },
    ],
    roles: [
      { id: 'chef', name: 'Noodle chef', wage: 21, rate: 12, min: 1, max: 3 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.05 },
    ],
    utilities: 60, supplies: 0.04,
  },
  fastFood: {
    menu: [
      { id: 'burger', name: 'Burger', cost: 2.2, price: 7, pop: 0.6 },
      { id: 'fries', name: 'Fries', cost: 0.4, price: 3.5, pop: 0.5 },
      { id: 'soda', name: 'Soft drink', cost: 0.3, price: 2.5, pop: 0.55 },
      { id: 'shake', name: 'Milkshake', cost: 0.9, price: 4.5, pop: 0.2 },
    ],
    roles: [
      { id: 'crew', name: 'Crew', wage: 14, rate: 20, min: 2, max: 6 },
      { id: 'manager', name: 'Shift manager', wage: 19, rate: 0, min: 0, max: 1, speedBonus: 0.15 },
    ],
    utilities: 90, supplies: 0.06,
  },
  fineDining: {
    menu: [
      { id: 'tasting', name: 'Tasting menu', cost: 32, price: 95, pop: 0.45 },
      { id: 'main', name: 'À la carte main', cost: 16, price: 48, pop: 0.45 },
      { id: 'wine', name: 'Wine pairing', cost: 9, price: 38, pop: 0.4 },
      { id: 'dessert', name: 'Dessert', cost: 4, price: 16, pop: 0.35 },
    ],
    roles: [
      { id: 'chef', name: 'Chef', wage: 38, rate: 4, min: 1, max: 4 },
      { id: 'waiter', name: 'Waiter', wage: 20, rate: 5, min: 1, max: 4 },
      { id: 'sommelier', name: 'Sommelier', wage: 30, rate: 0, min: 0, max: 1, priceBonus: 0.08 },
      { id: 'host', name: 'Host', wage: 18, rate: 0, min: 0, max: 1, priceBonus: 0.05 },
    ],
    utilities: 280, supplies: 0.03,
  },
  // ── more restaurants ──
  curryHouse: {
    menu: [
      { id: 'curry', name: 'Curry', cost: 3.4, price: 15, pop: 0.55 },
      { id: 'biryani', name: 'Biryani', cost: 3.6, price: 16, pop: 0.3 },
      { id: 'naan', name: 'Garlic naan', cost: 0.5, price: 4, pop: 0.55 },
      { id: 'lassi', name: 'Mango lassi', cost: 0.9, price: 5, pop: 0.3 },
    ],
    roles: [
      { id: 'chef', name: 'Tandoor chef', wage: 20, rate: 10, min: 1, max: 3 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 3, priceBonus: 0.05 },
    ],
    utilities: 70, supplies: 0.04,
  },
  trattoria: {
    menu: [
      { id: 'pizza', name: 'Wood-fired pizza', cost: 3, price: 15, pop: 0.5 },
      { id: 'pasta', name: 'Fresh pasta', cost: 3.4, price: 17, pop: 0.45 },
      { id: 'wine', name: 'House wine', cost: 2.2, price: 9, pop: 0.4 },
      { id: 'tiramisu', name: 'Tiramisu', cost: 1.6, price: 8, pop: 0.25 },
    ],
    roles: [
      { id: 'chef', name: 'Pizza chef', wage: 21, rate: 9, min: 1, max: 3 },
      { id: 'waiter', name: 'Waiter', wage: 16, rate: 0, min: 0, max: 3, priceBonus: 0.06 },
    ],
    utilities: 80, supplies: 0.04,
  },
  sushiBar: {
    menu: [
      { id: 'set', name: 'Sushi set', cost: 7, price: 24, pop: 0.5 },
      { id: 'plates', name: 'Conveyor plates', cost: 1.2, price: 4.5, pop: 0.6 },
      { id: 'miso', name: 'Miso soup', cost: 0.5, price: 4, pop: 0.35 },
      { id: 'sake', name: 'Sake', cost: 2.4, price: 10, pop: 0.25 },
    ],
    roles: [
      { id: 'chef', name: 'Sushi chef', wage: 26, rate: 8, min: 1, max: 3 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 2, speedBonus: 0.15 },
    ],
    utilities: 70, supplies: 0.04,
  },
  steakhouse: {
    menu: [
      { id: 'ribeye', name: 'Ribeye', cost: 15, price: 44, pop: 0.45 },
      { id: 'fillet', name: 'Fillet', cost: 18, price: 52, pop: 0.3 },
      { id: 'sides', name: 'Sides', cost: 1.8, price: 9, pop: 0.55 },
      { id: 'redWine', name: 'Red wine', cost: 4, price: 15, pop: 0.45 },
    ],
    roles: [
      { id: 'chef', name: 'Grill chef', wage: 30, rate: 6, min: 1, max: 3 },
      { id: 'waiter', name: 'Waiter', wage: 18, rate: 7, min: 1, max: 4 },
      { id: 'host', name: 'Host', wage: 17, rate: 0, min: 0, max: 1, priceBonus: 0.05 },
    ],
    utilities: 160, supplies: 0.03,
  },
  koreanBbq: {
    menu: [
      { id: 'bbqSet', name: 'BBQ set for two', cost: 12, price: 38, pop: 0.5 },
      { id: 'bibimbap', name: 'Bibimbap', cost: 3.2, price: 15, pop: 0.3 },
      { id: 'soju', name: 'Soju', cost: 2.5, price: 12, pop: 0.45 },
      { id: 'pancake', name: 'Seafood pancake', cost: 2.6, price: 14, pop: 0.25 },
    ],
    roles: [
      { id: 'kitchen', name: 'Kitchen', wage: 19, rate: 10, min: 1, max: 3 },
      { id: 'grill', name: 'Grill server', wage: 16, rate: 8, min: 1, max: 4 },
    ],
    utilities: 150, supplies: 0.05,
  },
  bar: {
    menu: [
      { id: 'beer', name: 'Beer', cost: 1.6, price: 7.5, pop: 0.6 },
      { id: 'cocktail', name: 'Cocktail', cost: 2.8, price: 14, pop: 0.4 },
      { id: 'wine', name: 'Glass of wine', cost: 3, price: 10, pop: 0.3 },
      { id: 'snacks', name: 'Bar snacks', cost: 1.2, price: 6, pop: 0.25 },
    ],
    roles: [
      { id: 'bartender', name: 'Bartender', wage: 18, rate: 12, min: 1, max: 4 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.05 },
    ],
    utilities: 60, supplies: 0.04,
  },
  // ── more retail ──
  convenience: {
    menu: [
      { id: 'snacks', name: 'Snacks', cost: 1, price: 3, pop: 0.55 },
      { id: 'drinks', name: 'Cold drinks', cost: 0.6, price: 2.5, pop: 0.55 },
      { id: 'basics', name: 'Milk, bread and eggs', cost: 5.5, price: 10, pop: 0.3 },
      { id: 'readyMeal', name: 'Ready meal', cost: 2.5, price: 6.5, pop: 0.25 },
    ],
    roles: [
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 30, min: 1, max: 3 },
    ],
    utilities: 20, supplies: 0.03,
  },
  pharmacy: {
    menu: [
      { id: 'prescription', name: 'Prescription', cost: 12, price: 28, pop: 0.5 },
      { id: 'coldFlu', name: 'Cold & flu', cost: 3, price: 9, pop: 0.35 },
      { id: 'toiletries', name: 'Toiletries', cost: 2.5, price: 7, pop: 0.4 },
      { id: 'vitamins', name: 'Vitamins', cost: 6, price: 16, pop: 0.15 },
    ],
    roles: [
      { id: 'pharmacist', name: 'Pharmacist', wage: 32, rate: 12, min: 1, max: 2 },
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 0, min: 0, max: 2, speedBonus: 0.25 },
    ],
    utilities: 20, supplies: 0.03,
  },
  bookshop: {
    menu: [
      { id: 'paperback', name: 'Paperback', cost: 6, price: 12, pop: 0.4 },
      { id: 'hardback', name: 'Hardback', cost: 14, price: 26, pop: 0.12 },
      { id: 'magazine', name: 'Magazine', cost: 2.5, price: 6, pop: 0.25 },
      { id: 'stationery', name: 'Stationery', cost: 2, price: 5, pop: 0.2 },
      { id: 'coffee', name: 'Coffee', cost: 0.6, price: 3.5, pop: 0.2 },
    ],
    roles: [
      { id: 'bookseller', name: 'Bookseller', wage: 16, rate: 10, min: 1, max: 2 },
    ],
    utilities: 12, supplies: 0.03,
  },
  florist: {
    menu: [
      { id: 'bouquet', name: 'Bouquet', cost: 14, price: 38, pop: 0.35 },
      { id: 'stem', name: 'Single stem', cost: 1.2, price: 4, pop: 0.4 },
      { id: 'plant', name: 'Pot plant', cost: 8, price: 22, pop: 0.15 },
    ],
    roles: [
      { id: 'florist', name: 'Florist', wage: 17, rate: 8, min: 1, max: 2 },
    ],
    utilities: 8, supplies: 0.04,
  },
  electronics: {
    menu: [
      { id: 'phone', name: 'Smartphone', cost: 480, price: 650, pop: 0.02 },
      { id: 'headphones', name: 'Headphones', cost: 60, price: 120, pop: 0.06 },
      { id: 'accessories', name: 'Cables and cases', cost: 6, price: 20, pop: 0.2 },
      { id: 'repair', name: 'Screen repair', cost: 15, price: 60, pop: 0.05 },
    ],
    roles: [
      { id: 'sales', name: 'Sales assistant', wage: 17, rate: 8, min: 1, max: 4 },
      { id: 'technician', name: 'Technician', wage: 24, rate: 0, min: 0, max: 1, priceBonus: 0.05 },
    ],
    utilities: 40, supplies: 0.02,
  },
  supermarket: {
    menu: [
      { id: 'basket', name: 'Basket', cost: 14, price: 19, pop: 0.55 },
      { id: 'weekly', name: 'Weekly shop', cost: 55, price: 72, pop: 0.18 },
      { id: 'deli', name: 'Deli lunch', cost: 2.8, price: 7, pop: 0.2 },
      { id: 'bakery', name: 'Fresh bakery', cost: 1, price: 3.5, pop: 0.25 },
    ],
    roles: [
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 26, min: 2, max: 6 },
      { id: 'stocker', name: 'Shelf stacker', wage: 14, rate: 0, min: 0, max: 3, speedBonus: 0.1 },
    ],
    utilities: 260, supplies: 0.02,
  },
  // ── services ──
  gym: {
    menu: [
      { id: 'member', name: 'Member visit', cost: 0.3, price: 6, pop: 0.65 },
      { id: 'dayPass', name: 'Day pass', cost: 0.5, price: 15, pop: 0.2 },
      { id: 'trainer', name: 'Personal training', cost: 0, price: 45, pop: 0.06 },
      { id: 'shake', name: 'Protein shake', cost: 1.2, price: 5, pop: 0.25 },
    ],
    roles: [
      { id: 'desk', name: 'Front desk', wage: 15, rate: 30, min: 1, max: 2 },
      { id: 'trainer', name: 'Trainer', wage: 22, rate: 0, min: 0, max: 2, priceBonus: 0.1 },
    ],
    utilities: 70, supplies: 0.02,
  },
  salon: {
    menu: [
      { id: 'cut', name: 'Haircut', cost: 2, price: 35, pop: 0.6 },
      { id: 'colour', name: 'Colour', cost: 12, price: 85, pop: 0.15 },
      { id: 'blowdry', name: 'Blow-dry', cost: 1, price: 25, pop: 0.25 },
    ],
    roles: [
      { id: 'stylist', name: 'Stylist', wage: 20, rate: 1.6, min: 1, max: 3 },
      { id: 'reception', name: 'Receptionist', wage: 15, rate: 0, min: 0, max: 1, speedBonus: 0.15 },
    ],
    utilities: 25, supplies: 0.03,
  },
  clinic: {
    menu: [
      { id: 'consult', name: 'Consultation', cost: 6, price: 65, pop: 0.9 },
      { id: 'vaccine', name: 'Vaccination', cost: 12, price: 40, pop: 0.15 },
      { id: 'checkup', name: 'Health check', cost: 10, price: 90, pop: 0.1 },
    ],
    roles: [
      { id: 'doctor', name: 'Doctor', wage: 70, rate: 2.5, min: 1, max: 2 },
      { id: 'nurse', name: 'Nurse', wage: 30, rate: 0, min: 0, max: 2, speedBonus: 0.3 },
    ],
    utilities: 50, supplies: 0.02,
  },
  // the venue round: more food and shops
  dimSum: {
    menu: [
      { id: 'basket', name: 'Steamer basket', cost: 1.6, price: 6.5, pop: 0.8 },
      { id: 'buns', name: 'Char siu buns', cost: 1.2, price: 5.5, pop: 0.45 },
      { id: 'congee', name: 'Congee', cost: 1.5, price: 8, pop: 0.2 },
      { id: 'tea', name: 'Pot of tea', cost: 0.5, price: 4, pop: 0.6 },
    ],
    roles: [
      { id: 'chef', name: 'Dim sum chef', wage: 22, rate: 8, min: 1, max: 3 },
      { id: 'server', name: 'Trolley server', wage: 15, rate: 0, min: 0, max: 3, speedBonus: 0.15 },
    ],
    utilities: 70, supplies: 0.04,
  },
  thaiKitchen: {
    menu: [
      { id: 'curry', name: 'Green curry', cost: 4, price: 15, pop: 0.45 },
      { id: 'padthai', name: 'Pad thai', cost: 3.2, price: 13, pop: 0.45 },
      { id: 'soup', name: 'Tom yum soup', cost: 2.5, price: 9, pop: 0.25 },
      { id: 'icedtea', name: 'Thai iced tea', cost: 0.8, price: 4.5, pop: 0.4 },
    ],
    roles: [
      { id: 'chef', name: 'Wok chef', wage: 20, rate: 9, min: 1, max: 3 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.05 },
    ],
    utilities: 60, supplies: 0.04,
  },
  taqueria: {
    menu: [
      { id: 'tacos', name: 'Three tacos', cost: 2.6, price: 10, pop: 0.6 },
      { id: 'burrito', name: 'Burrito', cost: 3, price: 11, pop: 0.35 },
      { id: 'nachos', name: 'Nachos', cost: 1.8, price: 7, pop: 0.25 },
      { id: 'agua', name: 'Agua fresca', cost: 0.6, price: 3.5, pop: 0.4 },
    ],
    roles: [
      { id: 'cook', name: 'Taquero', wage: 16, rate: 14, min: 1, max: 3 },
    ],
    utilities: 30, supplies: 0.05,
  },
  dessertParlour: {
    menu: [
      { id: 'gelato', name: 'Two scoops', cost: 0.9, price: 5.5, pop: 0.6 },
      { id: 'cake', name: 'Slice of cake', cost: 1.5, price: 7, pop: 0.35 },
      { id: 'sundae', name: 'Sundae', cost: 2.2, price: 9.5, pop: 0.2 },
      { id: 'coffee', name: 'Coffee', cost: 0.6, price: 3.5, pop: 0.25 },
    ],
    roles: [
      { id: 'server', name: 'Server', wage: 15, rate: 14, min: 1, max: 2 },
    ],
    utilities: 20, supplies: 0.05,
  },
  sportsStore: {
    menu: [
      { id: 'trainers', name: 'Trainers', cost: 55, price: 110, pop: 0.12 },
      { id: 'jersey', name: 'Team jersey', cost: 28, price: 70, pop: 0.1 },
      { id: 'kit', name: 'Gym kit', cost: 12, price: 35, pop: 0.2 },
      { id: 'balls', name: 'Balls and bottles', cost: 4, price: 15, pop: 0.25 },
    ],
    roles: [
      { id: 'sales', name: 'Sales assistant', wage: 15, rate: 9, min: 1, max: 3 },
    ],
    utilities: 25, supplies: 0.03,
  },
  toyStore: {
    menu: [
      { id: 'small', name: 'Pocket-money toy', cost: 3, price: 9, pop: 0.4 },
      { id: 'boxed', name: 'Boxed set', cost: 16, price: 40, pop: 0.18 },
      { id: 'plush', name: 'Teddy bear', cost: 7, price: 22, pop: 0.15 },
      { id: 'big', name: 'Big birthday present', cost: 45, price: 110, pop: 0.04 },
    ],
    roles: [
      { id: 'sales', name: 'Shop assistant', wage: 15, rate: 10, min: 1, max: 3 },
    ],
    utilities: 18, supplies: 0.04,
  },
  jewellery: {
    menu: [
      { id: 'earrings', name: 'Earrings', cost: 60, price: 180, pop: 0.18 },
      { id: 'necklace', name: 'Necklace', cost: 160, price: 420, pop: 0.08 },
      { id: 'ring', name: 'Ring', cost: 400, price: 1_100, pop: 0.04 },
      { id: 'repair', name: 'Repair or resize', cost: 8, price: 45, pop: 0.12 },
    ],
    roles: [
      { id: 'jeweller', name: 'Jeweller', wage: 26, rate: 4, min: 1, max: 2 },
      { id: 'security', name: 'Door guard', wage: 18, rate: 0, min: 0, max: 1, priceBonus: 0.06 },
    ],
    utilities: 25, supplies: 0.02,
  },
  beautyStore: {
    menu: [
      { id: 'lipstick', name: 'Lipstick', cost: 6, price: 22, pop: 0.3 },
      { id: 'skincare', name: 'Skincare set', cost: 18, price: 55, pop: 0.18 },
      { id: 'perfume', name: 'Perfume', cost: 30, price: 85, pop: 0.08 },
      { id: 'makeover', name: 'Makeover', cost: 4, price: 40, pop: 0.06 },
    ],
    roles: [
      { id: 'advisor', name: 'Beauty advisor', wage: 17, rate: 8, min: 1, max: 3 },
    ],
    utilities: 20, supplies: 0.03,
  },
  departmentStore: {
    menu: [
      { id: 'fashion', name: 'Fashion', cost: 30, price: 75, pop: 0.25 },
      { id: 'beauty', name: 'Perfume and beauty', cost: 20, price: 55, pop: 0.18 },
      { id: 'home', name: 'Homewares', cost: 18, price: 45, pop: 0.15 },
      { id: 'gift', name: 'Gifts and stationery', cost: 5, price: 15, pop: 0.3 },
    ],
    roles: [
      { id: 'sales', name: 'Sales assistant', wage: 16, rate: 10, min: 3, max: 10 },
      { id: 'cashier', name: 'Cashier', wage: 15, rate: 0, min: 0, max: 3, speedBonus: 0.2 },
    ],
    utilities: 160, supplies: 0.03,
  },
  // Milestone 9: pets
  petShop: {
    menu: [
      { id: 'food', name: 'Bag of pet food', cost: 14, price: 32, pop: 0.55 },
      { id: 'treats', name: 'Treats', cost: 1.5, price: 6, pop: 0.45 },
      { id: 'toy', name: 'Squeaky toy', cost: 3, price: 12, pop: 0.25 },
      { id: 'bed', name: 'Pet bed', cost: 22, price: 55, pop: 0.06 },
    ],
    roles: [
      { id: 'assistant', name: 'Shop assistant', wage: 15, rate: 10, min: 1, max: 2 },
    ],
    utilities: 10, supplies: 0.04,
  },
  vet: {
    menu: [
      { id: 'checkup', name: 'Check-up', cost: 5, price: 55, pop: 0.8 },
      { id: 'jabs', name: 'Vaccinations', cost: 14, price: 45, pop: 0.25 },
      { id: 'nails', name: 'Nail clip', cost: 0.5, price: 15, pop: 0.2 },
    ],
    roles: [
      { id: 'vet', name: 'Vet', wage: 55, rate: 2.2, min: 1, max: 2 },
      { id: 'nurse', name: 'Vet nurse', wage: 22, rate: 0, min: 0, max: 1, speedBonus: 0.3 },
    ],
    utilities: 35, supplies: 0.03,
  },
  groomer: {
    menu: [
      { id: 'wash', name: 'Bath & dry', cost: 2, price: 35, pop: 0.6 },
      { id: 'trim', name: 'Full groom', cost: 3, price: 60, pop: 0.35 },
      { id: 'bow', name: 'Bow & bandana', cost: 0.6, price: 5, pop: 0.3 },
    ],
    roles: [
      { id: 'groomer', name: 'Groomer', wage: 18, rate: 1.5, min: 1, max: 2 },
    ],
    utilities: 20, supplies: 0.03,
  },
  laundromat: {
    menu: [
      { id: 'wash', name: 'Wash', cost: 0.8, price: 5, pop: 0.85 },
      { id: 'dry', name: 'Dry', cost: 0.6, price: 4, pop: 0.7 },
      { id: 'soap', name: 'Detergent', cost: 0.4, price: 2, pop: 0.3 },
      { id: 'service', name: 'Service wash', cost: 3, price: 14, pop: 0.1 },
    ],
    roles: [
      // self-service: an attendant is optional, and makes customers happier to pay a bit more
      { id: 'attendant', name: 'Attendant', wage: 15, rate: 0, min: 0, max: 1, priceBonus: 0.1 },
    ],
    utilities: 45, supplies: 0.02,
  },
  daycare: {
    menu: [
      { id: 'fullDay', name: 'Full day', cost: 8, price: 75, pop: 0.7 },
      { id: 'halfDay', name: 'Half day', cost: 4, price: 45, pop: 0.3 },
      { id: 'lunch', name: 'Hot lunch', cost: 2.5, price: 6, pop: 0.6 },
    ],
    roles: [
      { id: 'carer', name: 'Carer', wage: 19, rate: 8, min: 1, max: 3 },
    ],
    utilities: 40, supplies: 0.02,
  },
  // Milestone 10: kids (data/kids.ts). Pupils arrive in one morning rush: a full team registers them all.
  school: {
    menu: [
      { id: 'fees', name: 'School day', cost: 4, price: 38, pop: 1 },
      { id: 'lunch', name: 'School lunch', cost: 2.2, price: 5, pop: 0.7 },
      { id: 'clubs', name: 'Trips & clubs', cost: 3, price: 9, pop: 0.15 },
    ],
    roles: [
      { id: 'teacher', name: 'Teacher', wage: 26, rate: 30, min: 2, max: 4 },
      { id: 'assistant', name: 'Teaching assistant', wage: 16, rate: 0, min: 0, max: 2, priceBonus: 0.06 },
    ],
    utilities: 90, supplies: 0.02,
  },
  kidsClub: {
    menu: [
      { id: 'session', name: 'Club session', cost: 2, price: 18, pop: 0.9 },
      { id: 'snack', name: 'Snack', cost: 0.6, price: 2.5, pop: 0.7 },
      { id: 'crafts', name: 'Craft kit', cost: 2.5, price: 6, pop: 0.15 },
    ],
    roles: [
      { id: 'leader', name: 'Club leader', wage: 17, rate: 12, min: 1, max: 3 },
    ],
    utilities: 30, supplies: 0.02,
  },
  spa: {
    menu: [
      { id: 'massage', name: 'Massage', cost: 4, price: 90, pop: 0.55 },
      { id: 'facial', name: 'Facial', cost: 6, price: 75, pop: 0.3 },
      { id: 'sauna', name: 'Sauna & pool', cost: 1, price: 30, pop: 0.3 },
    ],
    roles: [
      { id: 'therapist', name: 'Therapist', wage: 26, rate: 1, min: 1, max: 2 },
      { id: 'reception', name: 'Receptionist', wage: 15, rate: 0, min: 0, max: 1, priceBonus: 0.05 },
    ],
    utilities: 90, supplies: 0.03,
  },
  // ── leisure ──
  cinema: {
    menu: [
      { id: 'ticket', name: 'Ticket', cost: 7.5, price: 14, pop: 0.92 },
      { id: 'popcorn', name: 'Popcorn', cost: 0.8, price: 7, pop: 0.45 },
      { id: 'drink', name: 'Drink', cost: 0.4, price: 4.5, pop: 0.45 },
    ],
    roles: [
      { id: 'boxOffice', name: 'Box office', wage: 15, rate: 40, min: 1, max: 2 },
      { id: 'concessions', name: 'Concessions', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.04 },
      { id: 'projectionist', name: 'Projectionist', wage: 20, rate: 0, min: 1, max: 1 },
    ],
    utilities: 220, supplies: 0.03,
  },
  arcade: {
    menu: [
      { id: 'credits', name: 'Game credits', cost: 1, price: 10, pop: 0.8 },
      { id: 'prize', name: 'Prize swap', cost: 3, price: 8, pop: 0.2 },
      { id: 'snack', name: 'Snack', cost: 0.8, price: 3.5, pop: 0.3 },
    ],
    roles: [
      { id: 'attendant', name: 'Attendant', wage: 15, rate: 35, min: 1, max: 2 },
    ],
    utilities: 120, supplies: 0.02,
  },
  karaoke: {
    menu: [
      { id: 'room', name: 'Room (per person)', cost: 1, price: 12, pop: 0.9 },
      { id: 'drinks', name: 'Drinks', cost: 1.5, price: 8, pop: 0.6 },
      { id: 'platter', name: 'Snack platter', cost: 3, price: 12, pop: 0.25 },
    ],
    roles: [
      { id: 'host', name: 'Host', wage: 16, rate: 15, min: 1, max: 2 },
      { id: 'bar', name: 'Bar staff', wage: 16, rate: 0, min: 0, max: 2, priceBonus: 0.05 },
    ],
    utilities: 80, supplies: 0.03,
  },
  rooftopBar: {
    menu: [
      { id: 'cocktail', name: 'Signature cocktail', cost: 3, price: 16, pop: 0.6 },
      { id: 'beer', name: 'Craft beer', cost: 1.8, price: 9, pop: 0.4 },
      { id: 'plate', name: 'Sharing plate', cost: 5, price: 18, pop: 0.3 },
      { id: 'champagne', name: 'Champagne', cost: 12, price: 24, pop: 0.1 },
    ],
    roles: [
      { id: 'bartender', name: 'Bartender', wage: 19, rate: 12, min: 1, max: 4 },
      { id: 'host', name: 'Host', wage: 17, rate: 0, min: 0, max: 1, priceBonus: 0.08 },
    ],
    utilities: 150, supplies: 0.03,
  },
  observationDeck: {
    menu: [
      { id: 'ticket', name: 'Deck ticket', cost: 1, price: 18, pop: 0.95 },
      { id: 'souvenir', name: 'Souvenir', cost: 4, price: 12, pop: 0.25 },
      { id: 'coffee', name: 'Coffee', cost: 0.6, price: 4.5, pop: 0.3 },
      { id: 'photo', name: 'Skyline photo', cost: 1.5, price: 15, pop: 0.15 },
    ],
    roles: [
      { id: 'tickets', name: 'Ticket desk', wage: 15, rate: 60, min: 1, max: 2 },
      { id: 'guide', name: 'Guide', wage: 17, rate: 0, min: 0, max: 2, priceBonus: 0.05 },
    ],
    utilities: 260, supplies: 0.02,
  },
  // Milestone 6: the landmark crown
  skyPavilion: {
    menu: [
      { id: 'entry', name: 'Pavilion entry', cost: 1.5, price: 28, pop: 0.9 },
      { id: 'cocktail', name: 'Sunset cocktail', cost: 3.5, price: 19, pop: 0.45 },
      { id: 'tasting', name: 'Tasting plate', cost: 6, price: 26, pop: 0.2 },
      { id: 'portrait', name: 'Skyline portrait', cost: 2, price: 22, pop: 0.12 },
    ],
    roles: [
      { id: 'host', name: 'Host', wage: 18, rate: 50, min: 1, max: 3 },
      { id: 'bartender', name: 'Bartender', wage: 20, rate: 14, min: 1, max: 4 },
      { id: 'guide', name: 'Guide', wage: 18, rate: 0, min: 0, max: 2, priceBonus: 0.06 },
    ],
    utilities: 420, supplies: 0.025,
  },
  // Milestone 8: outdoors (shut days cost no wages: staff stay home)
  marketStalls: {
    menu: [
      { id: 'produce', name: 'Bag of fruit & veg', cost: 3, price: 7, pop: 0.5 },
      { id: 'streetFood', name: 'Street food', cost: 2.2, price: 7.5, pop: 0.45 },
      { id: 'flowers', name: 'Bunch of flowers', cost: 3, price: 9, pop: 0.2 },
      { id: 'craft', name: 'Handmade craft', cost: 5, price: 16, pop: 0.12 },
    ],
    roles: [
      { id: 'stallholder', name: 'Stallholder', wage: 15, rate: 16, min: 1, max: 3 },
    ],
    utilities: 8, supplies: 0.04,
  },
  terraceCafe: {
    menu: [
      { id: 'espresso', name: 'Espresso', cost: 0.6, price: 3.4, pop: 0.4 },
      { id: 'iced', name: 'Iced coffee', cost: 1, price: 5.2, pop: 0.45 },
      { id: 'spritz', name: 'Spritz', cost: 2, price: 9.5, pop: 0.25 },
      { id: 'brunch', name: 'Brunch plate', cost: 4, price: 14, pop: 0.3 },
    ],
    roles: [
      { id: 'barista', name: 'Barista', wage: 17, rate: 12, min: 1, max: 3 },
      { id: 'server', name: 'Server', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.06 },
    ],
    utilities: 20, supplies: 0.05,
  },
  rooftopPool: {
    menu: [
      { id: 'pass', name: 'Day pass', cost: 2, price: 22, pop: 0.92 },
      { id: 'lounger', name: 'Lounger & towel', cost: 1.5, price: 10, pop: 0.35 },
      { id: 'lolly', name: 'Ice lolly', cost: 0.5, price: 4, pop: 0.4 },
      { id: 'cocktail', name: 'Poolside cocktail', cost: 3, price: 14, pop: 0.25 },
    ],
    roles: [
      { id: 'attendant', name: 'Attendant', wage: 15, rate: 40, min: 1, max: 2 },
      { id: 'lifeguard', name: 'Lifeguard', wage: 19, rate: 0, min: 1, max: 2 },
      { id: 'bar', name: 'Cabana bar', wage: 17, rate: 0, min: 0, max: 1, priceBonus: 0.05 },
    ],
    utilities: 220, supplies: 0.02,
  },
  openAirCinema: {
    menu: [
      { id: 'ticket', name: 'Ticket', cost: 6, price: 13, pop: 0.92 },
      { id: 'blanket', name: 'Blanket hire', cost: 0.8, price: 5, pop: 0.3 },
      { id: 'popcorn', name: 'Popcorn', cost: 0.8, price: 6.5, pop: 0.45 },
      { id: 'drink', name: 'Drink', cost: 0.4, price: 4.5, pop: 0.45 },
    ],
    roles: [
      { id: 'boxOffice', name: 'Box office', wage: 15, rate: 40, min: 1, max: 2 },
      { id: 'projectionist', name: 'Projectionist', wage: 20, rate: 0, min: 1, max: 1 },
      { id: 'concessions', name: 'Concessions', wage: 15, rate: 0, min: 0, max: 2, priceBonus: 0.04 },
    ],
    utilities: 120, supplies: 0.03,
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
