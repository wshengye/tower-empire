import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY } from './time';
import { LOANS } from '../data/loans';
import * as loans from './loans';
import { catchUp } from './offline';

function tower() {
  const w = World.create('Bank');
  w.paintRooms('lobby', 0, 10, 40);
  for (let l = 1; l <= 3; l++) w.placeRoom('office', l, 12);
  w.placeTransport('liftStd', 30, 0, 3, 1);
  w.afterConstruction();
  return w;
}

describe('bank loans', () => {
  it('the limit is half the tower\'s value (at least the minimum), and grows as you build', () => {
    const w = tower();
    const l0 = loans.limit(w);
    expect(l0).toBe(Math.max(LOANS.MIN_LIMIT, Math.floor(loans.towerValue(w) * LOANS.LIMIT_SHARE / LOANS.ROUND_TO) * LOANS.ROUND_TO));
    w.funds = 1e7; w.stars = 3;
    for (let l = 4; l <= 20; l++) expect(w.placeRoom('officeHq', l, 10).ok).toBe(true);
    expect(loans.limit(w)).toBeGreaterThan(l0);
  });

  it('borrowing adds the money; midnight repayments clear it in 30 days with about 9.5% interest', () => {
    const w = tower();
    const amount = loans.choices(w)[0];
    const f0 = w.funds;
    expect(loans.borrow(w, amount)).toBe(true);
    expect(w.funds).toBe(f0 + amount);
    expect(loans.limit(w)).toBe(0); // one at a time
    expect(loans.borrow(w, amount)).toBe(false);
    let paid = 0;
    for (let d = 0; d < LOANS.TERM_DAYS && w.loan; d++) paid += loans.endOfDay(w);
    expect(w.loan).toBeNull();
    expect(paid / amount).toBeGreaterThan(1.08);
    expect(paid / amount).toBeLessThan(1.11);
  });

  it('repayments show up in the day\'s costs', () => {
    const w = tower();
    loans.borrow(w, loans.choices(w)[0]);
    const daily = w.loan!.daily;
    const end = w.t + DAY;
    while (w.t < end) w.advance(2);
    expect(w.stats[w.stats.length - 1].breakdown['Loan repayment']).toBe(-daily);
    expect(w.loan!.daysLeft).toBe(LOANS.TERM_DAYS - 1);
  });

  it('can be paid off early, survives a save, and keeps being repaid while you\'re away', () => {
    const w = tower();
    loans.borrow(w, loans.choices(w)[0]);
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(w2.loan).toEqual(w.loan);
    const before = w2.loan!.daysLeft;
    catchUp(w2, 3 * 3600, 3);
    expect(w2.loan!.daysLeft).toBe(before - 3);
    const owed = w2.loan!.owed;
    const f = w2.funds;
    expect(loans.repayEarly(w2)).toBe(true);
    expect(w2.loan).toBeNull();
    expect(f - w2.funds).toBe(Math.ceil(owed));
    // old saves have no loan
    const d = JSON.parse(JSON.stringify(w.toSave()));
    delete d.loan;
    expect(World.fromSave(d).loan).toBeNull();
  });
});
