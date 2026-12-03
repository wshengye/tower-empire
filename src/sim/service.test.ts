import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY, at } from './time';
import * as cleaning from './cleaning';
import * as people from './people';
import { TRANSPORT } from '../data/transport';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Offices and homes on 1F–4F, a guest lift to 4F, and a Service Lift up to 5F where the Janitor's Room is. */
function tower(service = true): { w: World; std: number; svc: number } {
  const w = World.create('Service');
  w.funds = 2_000_000; w.rng.state = 7; w.stars = 2;
  ok(w.paintRooms('lobby', 0, 10, 40));
  for (let l = 1; l <= 4; l++) { ok(w.placeRoom('office', l, 10)); ok(w.placeRoom('office', l, 16)); ok(w.buildFloor(l, 22, 25)); ok(w.placeRoom('apartment', l, 26)); }
  ok(w.buildFloor(5, 10, 40));
  ok(w.placeRoom('janitor', 5, 10)); ok(w.placeRoom('office', 5, 16));
  ok(w.placeTransport('liftStd', 22, 0, 4, 2));
  if (service) ok(w.placeTransport('liftService', 36, 0, 5, 1));
  w.afterConstruction();
  const id = (k: string) => [...w.transports.values()].find((t) => t.kind === k)?.id ?? -1;
  return { w, std: id('liftStd'), svc: id('liftService') };
}

const liftsOn = (legs: { t: string; tr?: number }[]) => legs.filter((l) => l.t === 'lift').map((l) => l.tr);

describe('service lift', () => {
  it('is staff only: the public cannot reach a floor it alone serves, but staff rooms there are fine', () => {
    const { w } = tower();
    expect(TRANSPORT.liftService.staffOnly).toBe(true);
    expect(w.roomAt(5, 10)!.noAccess).toBe(false); // the Janitor's Room
    expect(w.roomAt(5, 16)!.noAccess).toBe(true);  // an office: tenants would have no way up
    expect(w.roomAt(3, 10)!.noAccess).toBe(false);
  });

  it('staff take the service lift; everyone else takes the guest lift', () => {
    const { w, std, svc } = tower();
    const src = people.streetSources(w);
    const pub = w.graph.search(w, src).pathTo(3, 12 * 2)!;
    const crew = w.staffGraph.search(w, src).pathTo(3, 12 * 2)!;
    expect(liftsOn(pub.legs)).toEqual([std]);
    expect(liftsOn(crew.legs)).toEqual([svc]);
    // with no Service Lift, staff use the guest lifts like anyone (no penalty)
    const plain = tower(false);
    const s2 = people.streetSources(plain.w);
    const a = plain.w.graph.search(plain.w, s2).costTo(3, 24).cost;
    const b = plain.w.staffGraph.search(plain.w, s2).costTo(3, 24).cost;
    expect(b).toBeCloseTo(a, 6);
  });

  it('only crews ever ride it, and a night cleaner based up on 5F gets to work through it', () => {
    const { w, svc } = tower();
    // let the offices get dirty, then hire a night cleaner at the Janitor's Room
    for (let t = 0; t < DAY * 2; t += 2) w.advance(2);
    const jan = w.roomAt(5, 10)!;
    const c = cleaning.hireCleaner(w, jan.id, 'night');
    expect(typeof c).not.toBe('string');
    const pid = (c as Exclude<typeof c, string>).personId!;
    const bank = w.banks.get(svc)!;
    let cleanerRode = false;
    const kinds = new Set<string>();
    const day = Math.floor(w.t / DAY);
    const end = at(day + 1, 7);
    let before = -1;
    while (w.t < end) {
      if (before < 0 && w.t >= at(day, 23)) before = cleaning.averageDirt(w);
      w.advance(2);
      for (const car of bank.cars) for (const r of car.riders) {
        const p = w.persons.get(r);
        if (p) kinds.add(p.kind);
        if (r === pid) cleanerRode = true;
      }
    }
    expect(cleanerRode).toBe(true);
    for (const k of kinds) expect(['staff', 'cleaner', 'responder']).toContain(k);
    expect(cleaning.averageDirt(w)).toBeLessThan(before); // they cleaned overnight
    expect(w.persons.get(pid)!.where).toBe('outside'); // shift over, gone home
  });

  it('saves and loads', () => {
    const { w, svc } = tower();
    const w2 = World.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(w2.transports.get(svc)?.kind).toBe('liftService');
    expect(w2.roomAt(5, 10)!.noAccess).toBe(false);
    expect(w2.roomAt(5, 16)!.noAccess).toBe(true);
  });
});
