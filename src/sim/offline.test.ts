import { describe, expect, it } from 'vitest';
import { World } from './world';
import { BALANCE } from '../data/balance';
import { DAY } from './time';
import { catchUp } from './offline';
import * as people from './people';

function tower() {
  const w = World.create('Away');
  w.funds = 1e6;
  w.paintRooms('lobby', 0, 10, 40);
  for (let l = 1; l <= 3; l++) { w.buildFloor(l, 10, 40); w.placeRoom('officeSmall', l, 16); w.placeRoom('apartment', l, 24); }
  w.placeTransport('liftStd', 12, 0, 3, 1);
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (r.kind === 'lobby') continue;
    r.status = 'occupied';
    r.tenant = r.kind === 'apartment' ? 'family' : 'startup';
    people.createOccupants(w, r);
  }
  return w;
}
const HOURS = (h: number) => h * 3600;

describe('while the game is closed', () => {
  it('runs 1 game day per real hour, up to the player\'s limit', () => {
    for (const max of [1, 3, 7]) {
      const w = tower();
      const t0 = w.t;
      const rep = catchUp(w, HOURS(10), max)!;
      expect(rep.days).toBe(max);
      expect((w.t - t0) / DAY).toBeCloseTo(max, 5);
    }
    const w = tower();
    expect(catchUp(w, HOURS(2), 7)!.days).toBeCloseTo(2, 5);
  });

  it('"Pause" leaves the tower exactly where it was', () => {
    const w = tower();
    const t0 = w.t, funds = w.funds;
    expect(catchUp(w, HOURS(30), 0)).toBeNull();
    expect(w.t).toBe(t0);
    expect(w.funds).toBe(funds);
  });

  it('the default limit is still 3 days', () => {
    const w = tower();
    expect(catchUp(w, HOURS(48))!.days).toBe(BALANCE.OFFLINE_MAX_DAYS);
    expect(BALANCE.OFFLINE_DAY_CHOICES).toContain(BALANCE.OFFLINE_MAX_DAYS);
  });
});
