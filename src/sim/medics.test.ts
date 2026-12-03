import { describe, expect, it } from 'vitest';
import { World } from './world';
import { HOUR, MIN, hourOf } from './time';
import { CREWS } from '../data/emergencies';
import { ROOMS, isBackOfHouse, isOperated } from '../data/rooms';
import * as emergencies from './emergencies';
import * as incidents from './incidents';
import * as people from './people';

function ok(c: { ok: boolean; reason?: string }) { expect(c.ok, c.reason).toBe(true); }

/** Lobby; café and bar on 1F; homes and offices on 2F–4F; a lift and stairs; optionally a Medical Bay on 3F. */
function tower(bay: boolean, seed = 4) {
  const w = World.create('Medics');
  w.funds = 1e6; w.stars = 3; w.rng.state = seed;
  ok(w.paintRooms('lobby', 0, 10, 50));
  ok(w.buildFloor(1, 10, 49)); ok(w.placeRoom('cafe', 1, 16)); ok(w.placeRoom('bar', 1, 24));
  for (let l = 2; l <= 4; l++) { ok(w.buildFloor(l, 10, 49)); ok(w.placeRoom('apartment', l, 16)); ok(w.placeRoom('officeSmall', l, 26)); }
  ok(w.placeTransport('liftStd', 12, 0, 4, 2));
  ok(w.placeTransport('stairs', 40, 0, 1, 1));
  if (bay) ok(w.placeRoom('medicalBay', 3, 34));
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
function playOut(w: World, maxHours = 12) {
  for (let t = 0; t < maxHours * HOUR && w.incidents.crises.length; t += 2) w.advance(2);
}
const pick = (w: World, label: RegExp) => {
  const p = w.incidents.pending!;
  const i = p.choices.findIndex((c) => label.test(c.label));
  expect(i, `no option ${label} in ${p.choices.map((c) => c.label).join(' / ')}`).toBeGreaterThanOrEqual(0);
  incidents.choose(w, i);
  incidents.dismiss(w);
};

describe('someone collapsed', () => {
  it('happens where people are, and your medics come from the Medical Bay', () => {
    const w = tower(true);
    until(w, 13);
    expect(emergencies.start(w, 'collapse')).toBe(true);
    const p = w.incidents.pending!;
    expect(p.text).toMatch(/collapsed (in the lobby|in the |by the lift)/);
    expect(p.text).not.toContain('{at}');
    pick(w, /your medics/);
    const c = w.incidents.crises[0];
    expect(c.crew).toBe('medics');
    expect(c.pids.length).toBe(CREWS.medics.size);
    const bay = [...w.rooms.values()].find((r) => r.kind === 'medicalBay')!;
    expect(c.base).toBe(bay.id);
    playOut(w);
    expect(w.incidents.crises.length).toBe(0);
  });

  it('without a Medical Bay you call an ambulance (or ask for a doctor), and the card suggests one', () => {
    const w = tower(false);
    until(w, 13);
    expect(emergencies.start(w, 'collapse')).toBe(true);
    const p = w.incidents.pending!;
    expect(p.choices.some((c) => /medics/.test(c.label))).toBe(false);
    expect(p.text + (p.tip ?? '')).toMatch(/Medical Bay/);
    const t0 = w.t;
    pick(w, /ambulance/);
    const c = w.incidents.crises[0];
    expect(c.crew).toBe('ambulance');
    expect(c.spawnT!).toBeGreaterThanOrEqual(t0 + CREWS.ambulance.driveMin![0] * MIN - 1e-6);
    playOut(w);
    expect(w.incidents.crises.length).toBe(0);
    // asking the crowd also comes to an end, one way or another
    const w2 = tower(false, 9);
    until(w2, 15);
    expect(emergencies.start(w2, 'collapse')).toBe(true);
    pick(w2, /doctor/);
    playOut(w2);
    expect(w2.incidents.crises.length).toBe(0);
  });

  it('a Medical Bay is a back-of-house room the tower runs itself', () => {
    expect(isBackOfHouse('medicalBay')).toBe(true);
    expect(isOperated('medicalBay')).toBe(true);
    const w = tower(true);
    const bay = [...w.rooms.values()].find((r) => r.kind === 'medicalBay')!;
    expect(ROOMS.medicalBay.rent).toBe(0); // never leased: the tower runs it
    expect(emergencies.crewOut(w, bay.id)).toBe(0);
  });
});
