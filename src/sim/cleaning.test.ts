import { describe, expect, it } from 'vitest';
import { World } from './world';
import { CLEANING } from '../data/cleaning';
import { DAY, HOUR, at } from './time';
import * as cleaning from './cleaning';
import * as economy from './economy';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }
function run(w: World, seconds: number) { for (let t = 0; t < seconds; t += 2) w.advance(2); }

function tower(): World {
  const w = World.create('Clean');
  w.funds = 1_000_000; w.rng.state = 99;
  ok(w.paintRooms('lobby', 0, 10, 40));
  for (let l = 1; l <= 3; l++) { ok(w.placeRoom('office', l, 10)); ok(w.placeRoom('office', l, 16)); ok(w.buildFloor(l, 22, 25)); ok(w.placeRoom('apartment', l, 26)); }
  ok(w.buildFloor(4, 10, 25)); ok(w.placeRoom('cafe', 4, 26)); ok(w.placeRoom('janitor', 4, 10));
  ok(w.placeTransport('liftStd', 22, 0, 4, 2));
  w.afterConstruction();
  return w;
}

describe('dirt and cleaning', () => {
  it('offices, shops and the lobby get dirty with use; homes do not', () => {
    const w = tower();
    run(w, DAY * 2);
    const office = w.roomAt(1, 10)!, apt = w.roomAt(1, 26)!, cafe = w.roomAt(4, 26)!;
    expect(office.dirt ?? 0).toBeGreaterThan(20);
    expect(cafe.dirt ?? 0).toBeGreaterThan(5);
    expect(w.hallDirt.get(0) ?? 0).toBeGreaterThan(10);
    expect(apt.dirt ?? 0).toBe(0);
    // filth drags satisfaction down
    office.dirt = 90;
    const sat = economy.computeSat(w, office);
    expect(sat.parts.find((p) => p.label === 'Dirty office')!.value).toBe(-Math.round((90 - CLEANING.NOTICE_FROM) * CLEANING.ROOM_PENALTY));
    expect(cleaning.footfallFactor({ ...cafe, dirt: 100 })).toBeCloseTo(1 - CLEANING.FOOTFALL_LOSS, 6);
  });

  it('in-house cleaners commute in for their shift and clean the dirtiest places', () => {
    const w = tower();
    run(w, DAY * 2); // let it get dirty
    const before = cleaning.averageDirt(w);
    expect(before).toBeGreaterThan(10);
    const jan = w.roomAt(4, 10)!;
    const c = cleaning.hireCleaner(w, jan.id, 'night');
    expect(typeof c).not.toBe('string');
    const cl = c as Exclude<typeof c, string>;
    expect(w.persons.get(cl.personId!)?.kind).toBe('cleaner');
    // advance to the night shift and through it
    const day = Math.floor(w.t / DAY);
    run(w, at(day, 23) - w.t);
    const p = w.persons.get(cl.personId!)!;
    expect(p.where).not.toBe('outside');
    run(w, HOUR * 6);
    expect(cleaning.averageDirt(w)).toBeLessThan(before);
    // paid by the hour: the hours 23:00–05:00 land in the new day's books
    expect(w.ledger.expenses['Cleaning wages']).toBeCloseTo(CLEANING.WAGE * 6, 6);
    // shift over at 06:00: they head home
    run(w, at(day + 1, 7) - w.t);
    expect(w.persons.get(cl.personId!)!.where).toBe('outside');
    // max per room
    for (let i = 0; i < 3; i++) cleaning.hireCleaner(w, jan.id, 'early');
    expect(typeof cleaning.hireCleaner(w, jan.id, 'early')).toBe('string');
    cleaning.fireCleaner(w, cl.id);
    expect(w.persons.has(cl.personId!)).toBe(false);
  });

  it('contract cleaners are billed by the hour and leave after their shift', () => {
    const w = tower();
    run(w, DAY);
    const day = Math.floor(w.t / DAY) + 1;
    run(w, at(day, 5.5) - w.t);
    cleaning.setContract(w, 2, 'early');
    const ledger0 = w.ledger.expenses['Cleaning contract'] ?? 0;
    run(w, at(day, 9.05) - w.t);
    const contract = [...w.persons.values()].filter((p) => p.contract);
    expect(contract.length).toBe(2);
    expect(contract.some((p) => p.where !== 'outside')).toBe(true);
    expect((w.ledger.expenses['Cleaning contract'] ?? 0) - ledger0).toBeCloseTo(2 * CLEANING.CONTRACT_RATE * 3, 6); // 06–09
    run(w, at(day, 15) - w.t);
    expect([...w.persons.values()].filter((p) => p.contract && p.where !== 'outside').length).toBe(0);
    // contract cleaners are not saved
    expect(w.toSave().persons.some((p) => p.contract)).toBe(false);
  });

  it('keeps dirt, cleaners and the contract through a save', () => {
    const w = tower();
    const jan = w.roomAt(4, 10)!;
    cleaning.hireCleaner(w, jan.id, 'late');
    cleaning.setContract(w, 3, 'night');
    w.hallDirt.set(0, 42);
    w.roomAt(1, 10)!.dirt = 33;
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(w2.hallDirt.get(0)).toBe(42);
    expect(w2.roomAt(1, 10)!.dirt).toBe(33);
    expect(w2.contract).toEqual({ count: 3, shift: 'night' });
    const c = [...w2.cleaners.values()][0];
    expect(c.shift).toBe('late');
    expect(w2.persons.get(c.personId!)?.kind).toBe('cleaner');
  });
});

describe('sending a cleaner yourself', () => {
  it('"Clean now": the nearest cleaner on shift drops what they\'re doing and cleans it', () => {
    const w = tower();
    const jan = w.roomAt(4, 10)!;
    expect(typeof cleaning.hireCleaner(w, jan.id, 'early')).not.toBe('string');
    const day = Math.floor(w.t / DAY) + 1;
    run(w, at(day, 9) - w.t); // mid-shift
    const office = w.roomAt(2, 16)!;
    office.dirt = 20;
    for (const r of w.rooms.values()) if (r !== office && r.dirt) r.dirt = Math.max(r.dirt, 60); // dirtier jobs elsewhere
    const res = cleaning.cleanNow(w, office);
    expect(res.ok, res.ok ? '' : res.reason).toBe(true);
    expect(cleaning.cleanerOn(w, office)).toBeDefined();
    expect(cleaning.cannotCleanNow(w, office)).toMatch(/already/);
    // it's cleaned first, before the dirtier places (its workers soon make it a little dirty again)
    let low = 100, others = 0;
    for (let t = 0; t < HOUR && low >= 1; t += 2) {
      w.advance(2);
      low = Math.min(low, office.dirt ?? 0);
      others = Math.max(...[...w.rooms.values()].filter((r) => r !== office && r.kind === 'office').map((r) => r.dirt ?? 0));
    }
    expect(low).toBeLessThan(1);
    expect(others).toBeGreaterThan(50);
  });

  it('"Call a cleaner" when nobody\'s on shift: a fee, one job, then they leave', () => {
    const w = tower();
    const cafe = w.roomAt(4, 26)!;
    cafe.dirt = 50;
    expect(cleaning.cannotCleanNow(w, cafe)).toMatch(/Nobody is on shift/);
    const funds = w.funds;
    const res = cleaning.callOut(w, cafe);
    expect(res.ok).toBe(true);
    expect(w.funds).toBe(funds - CLEANING.CALL_OUT_FEE);
    expect(cleaning.cannotCallOut(w, cafe)).toMatch(/already/);
    const p = cleaning.cleanerOn(w, cafe)!;
    expect(p.callout).toBe(cafe.id);
    // they're not saved (they come for one job)
    expect(w.toSave().persons.some((x) => x.id === p.id)).toBe(false);
    run(w, 2 * HOUR);
    expect(cafe.dirt ?? 0).toBeLessThan(5);
    expect(w.persons.has(p.id)).toBe(false);
    expect(w.cleanerPids.has(p.id)).toBe(false);
  });

  it('works for a lobby too, and not for a clean room', () => {
    const w = tower();
    const lob = w.roomAt(0, 30)!;
    w.hallDirt.set(0, 40);
    expect(cleaning.jobKey(lob)).toBe(cleaning.lobbyKey(0));
    expect(cleaning.callOut(w, lob).ok).toBe(true);
    run(w, 2 * HOUR);
    expect(w.hallDirt.get(0) ?? 0).toBeLessThan(10);
    const office = w.roomAt(1, 10)!;
    office.dirt = 0;
    expect(cleaning.cannotCallOut(w, office)).toMatch(/clean/);
  });
});
