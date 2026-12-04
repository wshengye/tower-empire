import { describe, expect, it } from 'vitest';
import { World } from './world';
import { DAY } from './time';
import { LOBBY_FX, LOBBY_STYLES } from '../data/lobby';
import * as cleaning from './cleaning';
import * as economy from './economy';
import * as lobby from './lobby';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** A lobby 10..50 with offices on 1F–3F and stairs. */
function tower(stars = 4) {
  const w = World.create('Lobby');
  w.funds = 1e7; w.stars = stars; w.rng.state = 5;
  ok(w.paintRooms('lobby', 0, 10, 50));
  for (let l = 1; l <= 3; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('office', l, 20)); }
  ok(w.placeTransport('stairs', 12, 0, 3));
  w.afterConstruction();
  for (const r of w.rooms.values()) if (r.kind === 'office') { r.status = 'occupied'; r.tenant = 'startup'; people.createOccupants(w, r); }
  w.sandbox = false; // from here on, star ranks count
  return w;
}
const office = (w: World) => [...w.rooms.values()].find((r) => r.kind === 'office')!;

describe('lobby look', () => {
  it('goes up one step at a time, opens with stars, and costs more for a wider lobby', () => {
    const w = tower(2);
    const [, modern, luxe] = LOBBY_STYLES;
    expect(lobby.styleProblem(w, luxe)).toMatch(/Modern first/);
    const funds = w.funds;
    expect(lobby.restyle(w, 'modern')).toBe(true);
    expect(w.funds).toBeCloseTo(funds - modern.cost - modern.perTile * lobby.tiles(w), 3);
    expect(lobby.tiles(w)).toBe(41); // 10 to 50, both ends
    expect(lobby.styleProblem(w, luxe)).toMatch(/★3/);
    w.stars = 3;
    expect(lobby.restyle(w, 'luxe')).toBe(true);
    expect(lobby.styleProblem(w, modern)).toBe('Already done');
  });

  it('makes tenants happier, raises rents and costs upkeep', () => {
    const w = tower();
    const r = office(w);
    const sat0 = economy.computeSat(w, r).total, rent0 = economy.fairRent(w, r).total;
    lobby.restyle(w, 'modern'); lobby.restyle(w, 'luxe');
    const luxe = LOBBY_STYLES[2];
    const sat = economy.computeSat(w, r);
    expect(sat.parts.find((p) => p.label.startsWith('Grand entrance'))?.value).toBe(luxe.sat);
    expect(sat.total).toBeGreaterThan(sat0);
    expect(economy.fairRent(w, r).total).toBeGreaterThan(rent0);
    while (w.stats.length < 1) w.advance(2);
    expect(w.stats[0].breakdown['Lobby upkeep']).toBeLessThan(0);
  });

  it('is saved, and older saves get the standard lobby', () => {
    const w = tower();
    lobby.restyle(w, 'modern'); lobby.buy(w, 'robots');
    const d = JSON.parse(JSON.stringify(w.toSave()));
    const back = World.fromSave(d);
    expect(back.lobby).toEqual({ style: 'modern', features: ['robots'] });
    delete d.lobby;
    expect(World.fromSave(d).lobby).toEqual({ style: 'standard', features: [] });
  });
});

describe('lobby features', () => {
  it('robot cleaners: the lobby gets dirty more slowly', () => {
    const w = tower();
    w.hallDirt.set(0, 0);
    for (let i = 0; i < 100; i++) cleaning.lobbyTraffic(w);
    const plain = w.hallDirt.get(0)!;
    lobby.buy(w, 'robots');
    w.hallDirt.set(0, 0);
    for (let i = 0; i < 100; i++) cleaning.lobbyTraffic(w);
    expect(w.hallDirt.get(0)!).toBeCloseTo(plain * LOBBY_FX.ROBOT_DIRT, 5);
  });

  it('moving walkways: faster on lobby floors only', () => {
    const w = tower();
    expect(lobby.walkFactor(w, 0, 30 * 2)).toBe(1);
    lobby.buy(w, 'walkways');
    expect(lobby.walkFactor(w, 0, 30 * 2 + 0.5)).toBe(LOBBY_FX.WALKWAY_SPEED);
    expect(lobby.walkFactor(w, 1, 30 * 2)).toBe(1); // an office floor
  });

  it('media wall and concierge: more visitors, ad money, visitors look further', () => {
    const w = tower();
    const v0 = lobby.visitorMul(w);
    lobby.buy(w, 'media'); lobby.buy(w, 'concierge');
    expect(lobby.visitorMul(w)).toBeCloseTo(v0 + LOBBY_FX.MEDIA_VISITORS, 5);
    expect(lobby.visitorReach(w)).toBe(LOBBY_FX.CONCIERGE_REACH);
    expect(lobby.visitorTripBonus(w)).toBe(LOBBY_FX.CONCIERGE_TRIP);
  });

  it('destination dispatch works at lobby stops and cuts waits in a busy rush hour', () => {
    const run = (dispatch: boolean) => {
      const w = World.create('Rush');
      w.funds = 1e8; w.stars = 4; w.rng.state = 2;
      ok(w.paintRooms('lobby', 0, 10, 50));
      for (let l = 1; l <= 16; l++) { ok(w.buildFloor(l, 10, 49)); for (const x of [22, 28, 34]) ok(w.placeRoom('office', l, x)); }
      ok(w.placeTransport('liftStd', 12, 0, 16, 3));
      w.afterConstruction();
      for (const r of w.rooms.values()) if (r.kind === 'office') { r.status = 'occupied'; r.tenant = 'startup'; people.createOccupants(w, r); }
      if (dispatch) w.lobby.features.push('dispatch');
      expect(lobby.dispatchAt(w, 0)).toBe(dispatch);
      expect(lobby.dispatchAt(w, 5)).toBe(false);
      while (w.stats.length < 2) w.advance(0.5);
      return w.stats[1].avgWait;
    };
    expect(run(true)).toBeLessThan(run(false) * 0.9);
  });

  it('features open with stars and are bought once', () => {
    const w = tower(2);
    expect(lobby.featureProblem(w, 'media')).toMatch(/★3/);
    expect(lobby.buy(w, 'concierge')).toBe(true);
    expect(lobby.featureProblem(w, 'concierge')).toBe('Already installed');
    expect(lobby.upkeep(w)).toBeGreaterThan(0);
    void DAY;
  });
});
