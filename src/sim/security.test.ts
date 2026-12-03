import { describe, expect, it } from 'vitest';
import { World } from './world';
import { HOUR, MIN, hourOf } from './time';
import { SECURITY } from '../data/security';
import { EMERGENCY_DEFS } from '../data/emergencies';
import { STAR_RANKS } from '../data/stars';
import { isOperated } from '../data/rooms';
import * as security from './security';
import * as emergencies from './emergencies';
import * as incidents from './incidents';
import * as economy from './economy';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Lobby; café, bar and a boutique on 1F; homes and offices on 2F–4F; a lift and stairs. Optionally a Security HQ (2F) or a Security Office (3F). */
function tower(opt: { hq?: boolean; office?: boolean } = {}, seed = 4) {
  const w = World.create('Security');
  w.funds = 1e6; w.stars = 3; w.rng.state = seed;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49)); ok(w.placeRoom('cafe', 1, 16)); ok(w.placeRoom('bar', 1, 24)); ok(w.placeRoom('shop', 1, 32));
  for (let l = 2; l <= 4; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('apartment', l, 16)); ok(w.placeRoom('officeSmall', l, 26)); }
  ok(w.placeTransport('liftStd', 12, 0, 4, 2));
  ok(w.placeTransport('stairs', 40, 0, 1, 1));
  if (opt.hq) ok(w.placeRoom('securityHq', 2, 34));
  if (opt.office) ok(w.placeRoom('security', 3, 34));
  w.afterConstruction();
  for (const r of w.rooms.values()) {
    if (isOperated(r.kind)) continue;
    r.status = 'occupied';
    if (r.kind === 'apartment') r.tenant = 'family';
    if (r.kind === 'officeSmall') r.tenant = 'startup';
    people.createOccupants(w, r);
  }
  return w;
}
const until = (w: World, h: number) => { while (Math.abs(hourOf(w.t) - h) > 0.05) w.advance(2); };

describe('Security HQ', () => {
  it('sends two guards on patrol round the lobbies, shops and venues', () => {
    const w = tower({ hq: true });
    const visited = new Set<number>();
    for (let t = 0; t < 4 * HOUR; t += 1) {
      w.advance(1);
      for (const pid of w.patrolPids) {
        const p = w.persons.get(pid)!;
        expect(p.patrol).toBe(true);
        if (p.where === 'room' && p.roomId !== undefined) visited.add(p.roomId);
      }
    }
    expect(w.patrolPids.size).toBe(SECURITY.PATROLLERS);
    const levels = new Set([...visited].map((id) => w.rooms.get(id)!.level));
    expect(levels.has(0)).toBe(true); // the lobby
    expect(levels.has(1)).toBe(true); // the shops and venues
    // they never stop in homes or offices
    for (const id of visited) expect(['apartment', 'officeSmall']).not.toContain(w.rooms.get(id)!.kind);
    const hq = [...w.rooms.values()].find((r) => r.kind === 'securityHq')!;
    expect(security.patrolSpots(w, hq).length).toBe(SECURITY.PATROLLERS);
  });

  it('patrols aren\'t saved, and set out again after loading; demolishing the HQ sends them home', () => {
    const w = tower({ hq: true });
    for (let t = 0; t < 10 * MIN; t += 1) w.advance(1);
    const save = JSON.parse(JSON.stringify(w.toSave()));
    expect(save.persons.some((p: { kind: string }) => p.kind === 'responder')).toBe(false);
    const again = World.fromSave(save);
    for (let t = 0; t < 4; t += 1) again.advance(1);
    expect(again.patrolPids.size).toBe(SECURITY.PATROLLERS);
    const hq = [...again.rooms.values()].find((r) => r.kind === 'securityHq')!;
    again.demolishRoom(hq.id);
    again.afterConstruction();
    for (let t = 0; t < 4; t += 1) again.advance(1);
    expect(again.patrolPids.size).toBe(0);
    expect([...again.persons.values()].some((p) => p.patrol)).toBe(false);
  });

  it('makes bar trouble and thefts rarer', () => {
    const trouble = EMERGENCY_DEFS.find((d) => d.id === 'trouble')!;
    const plain = tower(), guarded = tower({ hq: true });
    expect(emergencies.crisisWeight(plain, trouble)).toBe(trouble.weight);
    expect(emergencies.crisisWeight(guarded, trouble)).toBeCloseTo(trouble.weight * SECURITY.CRIME_MUL, 6);
    expect(security.crimeMul(plain)).toBe(1);
    expect(security.crimeMul(guarded)).toBe(SECURITY.CRIME_MUL);
  });

  it('theft cards offer a free camera check only when you have an HQ', () => {
    const plain = tower();
    expect(incidents.start(plain, 'shoplifter')).toBe(true);
    expect(plain.incidents.pending!.choices.some((c) => /cameras/.test(c.label))).toBe(false);
    const w = tower({ hq: true });
    expect(incidents.start(w, 'shoplifter')).toBe(true);
    const p = w.incidents.pending!;
    const i = p.choices.findIndex((c) => /cameras/.test(c.label));
    expect(i).toBe(0);
    expect(p.choices[i].cost).toBe(0);
    incidents.choose(w, i);
    expect(p.result!.text).toMatch(/guards/);
    // the next option still maps to its own outcome
    incidents.dismiss(w);
    const w2 = tower({ hq: false });
    expect(incidents.start(w2, 'laptops')).toBe(true);
    const p2 = w2.incidents.pending!;
    const j = p2.choices.findIndex((c) => /insurance/.test(c.label));
    incidents.choose(w2, j);
    expect(p2.result!.text).toMatch(/insurance/);
  });

  it('its team answers in force and sooner than a Security Office\'s', () => {
    const send = (w: World) => {
      until(w, 20);
      expect(emergencies.start(w, 'trouble')).toBe(true);
      const p = w.incidents.pending!;
      const i = p.choices.findIndex((c) => /your security team/.test(c.label));
      expect(i).toBeGreaterThanOrEqual(0);
      incidents.choose(w, i);
      incidents.dismiss(w);
      return w.incidents.crises[0];
    };
    const office = send(tower({ office: true }));
    const hq = send(tower({ hq: true }));
    expect(office.pids.length).toBe(2);
    expect(hq.pids.length).toBe(SECURITY.HQ_CREW);
    expect(hq.dueT! - hq.spawnT!).toBeCloseTo(SECURITY.HQ_DUE_MIN * MIN, 6);
    expect(hq.workM!).toBeLessThanOrEqual(Math.round(10 * SECURITY.HQ_WORK_MUL));
  });

  it('counts for 4★', () => {
    const req = STAR_RANKS[4].requirements.find((q) => q.hasRoom === 'securityHq')!;
    expect(req.future).toBeFalsy();
    expect(economy.reqStatus(tower(), req).met).toBe(false);
    expect(economy.reqStatus(tower({ hq: true }), req).met).toBe(true);
  });
});
