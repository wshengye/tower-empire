/**
 * CARGO HUB — pneumatic cargo tubes from the basement to every floor (Milestone 5).
 *
 * HOW IT WORKS
 *   • One Cargo Hub serves the whole tower (more don't add anything).
 *   • Rubbish goes down the tubes and is compacted, so every Bin Store holds `BIN_MUL` × as many bags.
 *   • Deliveries for the businesses you run come up by tube instead of by van and trolley, so their
 *     stock costs `STOCK_DISCOUNT` less (businesses you lease out aren't affected).
 *
 * TO EDIT: change the numbers below.
 */
export const CARGO = {
  /** With a Cargo Hub, each Bin Store holds this many times as many bags. */
  BIN_MUL: 2,
  /** With a Cargo Hub, stock for the businesses you run costs this share less (0.15 = 15% off). */
  STOCK_DISCOUNT: 0.15,
};
