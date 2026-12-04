import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, HOUR, hourOf } from './time';
import { PETS, PET_TIERS } from '../data/pets';
import { CLEANING } from '../data/cleaning';
import type { Room } from './types';
import * as economy from './economy';
import * as pets from './pets';
import * as people from './people';
import * as units from './units';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/**
 * Homes on 1F–3F (three apartments a floor, families unless told otherwise), stairs, and on 4F a
 * Pet Relief Room and a Pet Shop (leased) unless `bare`. Contract cleaners on every shift.
 */
function tower(opt: { bare?: boolean; tenant?: (level: number, i: number) => string } = {}) {
  const w = World.create('Pets');
  w.funds = 1e7; w.stars = 3; w.rng.state = 11;
  ok(w.paintRooms('lobby', 0, 10, 50));
  for (let l = 1; l <= 4; l++) ok(w.buildFloor(l, 10, 49));
  for (let l = 1; l <= 3; l++) for (const x of [16, 24, 32]) ok(w.placeRoom('apartment', l, x));
  if (!opt.bare) { ok(w.placeRoom('petRelief', 4, 16)); ok(w.placeRoom('petShop', 4, 20)); }
  ok(w.placeTransport('liftStd', 12, 0, 4, 1));
  w.afterConstruction();
  const homes = [...w.rooms.values()].filter((r) => r.kind === 'apartment');
  for (const r of homes) {
    r.status = 'occupied';
    r.tenant = opt.tenant?.(r.level, (r.x - 16) / 8) ?? 'family';
    people.createOccupants(w, r);
  }
  for (const r of w.rooms.values()) if (r.kind === 'petShop') r.status = 'occupied';
  w.contract.count = 2;
  w.sandbox = false;
  return { w, homes, on: (level: number) => homes.filter((r) => r.level === level) };
}

/** Jump the clock and run the pets' hourly tick, `hours` times. */
function hours(w: World, n: number) { for (let i = 0; i < n; i++) { w.t += HOUR; pets.hourly(w); } }

/** Apply for the next tier and let the inspector come. */
function certify(w: World) {
  expect(pets.apply(w)).toBe(true);
  hours(w, Math.ceil((PETS.INSPECT_DAYS * DAY) / HOUR) + 1);
}

describe('pet certificate', () => {
  it('apply, pay the fee, and the inspector awards Bronze two days later', () => {
    const { w } = tower();
    const funds = w.funds;
    expect(pets.apply(w)).toBe(true);
    expect(w.funds).toBe(funds - PET_TIERS[0].fee);
    expect(pets.applyProblem(w)).toMatch(/already booked/);
    hours(w, 24);
    expect(w.pets.tier).toBe(0); // not yet
    hours(w, 25);
    expect(w.pets.tier).toBe(1);
    expect(w.pets.report?.passed).toBe(true);
    expect(w.pets.nextCheck).toBeGreaterThan(w.t);
  });

  it('fails without somewhere for dogs to go, and says what is missing', () => {
    const { w } = tower({ bare: true });
    certify(w);
    expect(w.pets.tier).toBe(0);
    const failed = w.pets.report!.checks.filter((c) => !c.ok).map((c) => c.label);
    expect(failed.join(' | ')).toMatch(/Somewhere for dogs to go/);
    expect(failed.join(' | ')).toMatch(/Pet Shop or a Vet Clinic/);
  });

  it('Silver needs a vet and happy pet floors; Gold needs a ★3 tower', () => {
    const { w } = tower();
    certify(w);
    const silver = pets.evaluate(w, PET_TIERS[1]);
    expect(silver.find((c) => /Vet Clinic/.test(c.label))!.ok).toBe(false);
    expect(silver.find((c) => /Happy pet floors/.test(c.label))!.detail).toMatch(/No one lives/);
    w.stars = 2;
    w.pets.tier = 2;
    expect(pets.applyProblem(w)).toMatch(/★3/);
  });

  it('is saved, and older saves start with none', () => {
    const { w } = tower();
    certify(w);
    pets.markFloor(w, 2);
    const d = JSON.parse(JSON.stringify(w.toSave()));
    const back = World.fromSave(d);
    expect(back.pets.tier).toBe(1);
    expect(back.pets.floors).toEqual([2]);
    delete d.pets;
    expect(World.fromSave(d).pets).toEqual(pets.fresh());
    expect(World.create('New').toSave().pets).toBeUndefined();
  });
});

describe('pet floors', () => {
  it('need a certificate, homes, and stay within the tier\'s limit', () => {
    const { w } = tower();
    expect(pets.floorProblem(w, 1)).toMatch(/certificate/i);
    certify(w);
    expect(pets.floorProblem(w, 4)).toMatch(/homes/); // only the pet rooms up there
    expect(pets.markFloor(w, 1)).toBe(true);
    expect(pets.markFloor(w, 2)).toBe(true);
    expect(pets.floorProblem(w, 3)).toMatch(/Bronze allows 2/);
  });

  it('pet owners pay pet rent and are happier', () => {
    const { w, on } = tower();
    certify(w);
    pets.markFloor(w, 1);
    const r = on(1)[0];
    r.pet = 'dog';
    const rent = economy.fairRent(w, r);
    const part = rent.parts.find((p) => p.label.startsWith('Pet rent'))!;
    expect(part.value).toBeCloseTo(rent.parts[0].value * PETS.PET_RENT, 5);
    const sat = economy.computeSat(w, r).parts;
    expect(sat.find((p) => p.label.startsWith('Pets welcome'))?.value).toBe(PETS.OWNER_SAT);
    // a dog owner wants somewhere to walk the dog, and it's right upstairs
    expect(units.amenityLines(w, r).some((l) => l.amenity === 'dogWalk' && l.have > 0)).toBe(true);
  });

  it('tenants who dislike pets lose happiness on a pet floor, less next door', () => {
    const { w, on } = tower({ tenant: (l, i) => (i === 0 ? 'retirees' : 'family') });
    certify(w);
    pets.markFloor(w, 2);
    const line = (r: Room) => economy.computeSat(w, r).parts.find((p) => p.label.startsWith('Dislikes pets'));
    const onFloor = on(2).find((r) => r.tenant === 'retirees')!;
    const nextDoor = on(1).find((r) => r.tenant === 'retirees')!;
    if (!onFloor.pet) expect(line(onFloor)?.value).toBe(-Math.round(PETS.DISLIKE_ON * 0.8));
    expect(line(nextDoor)?.value).toBe(-Math.round(PETS.DISLIKE_NEAR * 0.8));
    // families don't mind
    expect(line(on(2).find((r) => r.tenant === 'family')!)).toBeUndefined();
  });

  it('households get pets when a floor becomes a pet floor, and lose them when it stops', () => {
    const { w, on } = tower();
    certify(w);
    for (let i = 0; i < 20 && !on(1).some((r) => r.pet); i++) { pets.unmarkFloor(w, 1, true); pets.markFloor(w, 1); }
    const owner = on(1).find((r) => r.pet)!;
    expect(owner).toBeDefined();
    expect(pets.unmarkFloor(w, 1)).toBeGreaterThan(0);
    expect(owner.pet).toBeUndefined();
    expect(economy.computeSat(w, owner).parts.find((p) => p.label === 'Had to rehome their pet')?.value).toBe(-PETS.REHOMED_SAT);
  });

  it('on a pet floor, tenants who dislike pets are less likely to move in, and homes lease faster', () => {
    const { w, on } = tower();
    certify(w);
    pets.markFloor(w, 1);
    const r = on(1)[0];
    expect(pets.pickFactor(w, r, 'retirees')).toBeCloseTo(1 - PETS.PICK_DISLIKE * 0.8, 5);
    expect(pets.pickFactor(w, on(3)[0], 'retirees')).toBe(1);
    expect(pets.leaseMul(w, r)).toBe(PETS.LEASE_MUL);
  });
});

describe('mess and complaints', () => {
  it('dogs make more mess with nowhere to go, cleaners clean it, and a mess brings complaints', () => {
    const run = (bare: boolean, cleaners: number) => {
      const { w, on } = tower({ bare });
      w.pets.tier = 1; w.pets.nextCheck = w.t + 30 * DAY;
      pets.markFloor(w, 1);
      for (const r of on(1)) r.pet = 'dog';
      economy.refreshAmenities(w);
      w.contract.count = cleaners;
      w.contract.shift = 'night';
      w.t = Math.floor(w.t / DAY) * DAY + 8 * HOUR; // 08:00, off the night shift
      hours(w, 10);
      return w;
    };
    const near = run(false, 0), far = run(true, 0);
    expect(near.pets.mess[1]).toBeCloseTo(10 * 3 * PETS.MESS_DOG_HOUR, 5);
    expect(far.pets.mess[1]).toBeCloseTo(Math.min(100, 10 * 3 * PETS.MESS_DOG_HOUR * PETS.NO_SPOT_MUL), 5);
    expect(far.pets.complaints.some((c) => c.kind === 'mess' && c.level === 1)).toBe(true);
    expect(near.pets.complaints.length).toBe(0);
    // the night shift comes on and clears it
    const w = run(true, 2);
    const before = w.pets.mess[1];
    while (hourOf(w.t) < 23) hours(w, 1);
    hours(w, 4);
    expect(w.pets.mess[1]).toBeLessThan(before);
    void CLEANING;
  });

  it('unhappy tenants who dislike pets complain about the barking; old complaints are forgotten', () => {
    const { w, on } = tower({ tenant: (l) => (l === 2 ? 'retirees' : 'family') });
    w.pets.tier = 1; w.pets.nextCheck = w.t + 30 * DAY;
    pets.markFloor(w, 1);
    for (const r of on(1)) r.pet = 'dog';
    for (const r of on(2)) r.sat = 40;
    for (let i = 0; i < 6; i++) { w.t += DAY; pets.nightly(w); }
    expect(w.pets.complaints.some((c) => c.kind === 'bark' && c.level === 2)).toBe(true);
    // families don't mind, and once the retirees are happy again the complaints stop and fade
    for (const r of on(2)) r.sat = 80;
    for (let i = 0; i < PETS.COMPLAINT_DAYS + 1; i++) { w.t += DAY; pets.nightly(w); }
    expect(pets.recentComplaints(w)).toHaveLength(0);
  });

  it('a downgrade at re-inspection takes floors away over the new limit', () => {
    const { w, on } = tower();
    w.pets.tier = 2; w.pets.nextCheck = w.t + 3 * DAY;
    for (const l of [1, 2, 3]) pets.markFloor(w, l);
    for (const r of on(3)) r.pet = 'cat';
    // Silver fails (no vet), so the tower drops to Bronze: two floors, and 3F (the newest) loses its status
    hours(w, 4 * 24);
    expect(w.pets.tier).toBe(1);
    expect(w.pets.floors).toEqual([1, 2]);
    expect(on(3).every((r) => !r.pet && r.rehomedT! > w.t)).toBe(true);
  });
});

describe('dog walks', () => {
  it('dog owners walk their dogs to the relief room; with none, there are accidents', () => {
    const walk = (bare: boolean) => {
      const { w, on } = tower({ bare });
      w.pets.tier = 1; w.pets.nextCheck = w.t + 30 * DAY;
      pets.markFloor(w, 2);
      for (const r of on(2)) r.pet = 'dog';
      w.afterConstruction();
      people.planDay(w, Math.floor(w.t / DAY), w.t);
      const relief = [...w.rooms.values()].find((r) => r.kind === 'petRelief');
      let walked = 0, mess = 0;
      for (let t = 0; t < DAY; t += 1) {
        w.advance(1);
        for (const id of w.active) if (w.persons.get(id)?.walking) walked = Math.max(walked, 1);
        mess = Math.max(mess, w.pets.mess[2] ?? 0);
      }
      return { walked, relief, mess, w };
    };
    const yes = walk(false);
    expect(yes.walked).toBe(1);
    expect(yes.relief!.customersToday + yes.relief!.customersYesterday).toBeGreaterThan(0);
    const no = walk(true);
    expect(no.walked).toBe(0);
    expect(no.mess).toBeGreaterThanOrEqual(PETS.ACCIDENT);
  });

  it('only pet owners go to the pet shop', () => {
    const { w, on } = tower();
    w.pets.tier = 1; w.pets.nextCheck = w.t + 30 * DAY;
    const shop = [...w.rooms.values()].find((r) => r.kind === 'petShop')!;
    /** Residents seen in the pet shop over four days (visitors keep a small shop busy, so give it time). */
    const run = () => {
      const seen = new Set<number>();
      for (let t = 0; t < 4 * DAY; t += 2) {
        w.advance(2);
        for (const p of w.persons.values()) if (p.kind === 'resident' && p.roomId === shop.id) seen.add(p.id);
      }
      return seen.size;
    };
    expect(run()).toBe(0);
    pets.markFloor(w, 1); pets.markFloor(w, 2);
    for (const r of [...on(1), ...on(2)]) r.pet = 'cat';
    expect(run()).toBeGreaterThan(0);
  });
});
