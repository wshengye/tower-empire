/**
 * Homes, offices and businesses in the UI: what the tenant thinks of the amenities nearby, and
 * add-on upgrades (renovations) for the unit.
 */
import { useState } from 'preact/hooks';
import type { Room } from '../sim/types';
import type { World } from '../sim/world';
import * as units from '../sim/units';
import * as business from '../sim/business';
import { audio } from '../audio';
import { game } from '../game';
import { money } from './hooks';
import { dollars } from './BusinessView';
import { ROOMS, isFunctionRoom, isHotelRoom, isOperated, isTowerLink, isVenue } from '../data/rooms';
import type { UpgradeDef } from '../data/upgrades';

function nearWord(have: number, seconds: number): string {
  if (seconds === Infinity) return 'None in the tower';
  if (have >= 1) return 'Nearby';
  if (have > 0.5) return 'A short trip';
  if (have > 0) return 'A long trip';
  return 'Too far';
}

/** The amenities this unit's tenant cares about, and how close the nearest one is. */
export function AmenitySection({ w, r }: { w: World; r: Room }) {
  const t = units.tenantOf(r);
  const lines = units.amenityLines(w, r);
  if (!t || !lines.length) return null;
  const score = Math.round(units.amenityScore(w, r) * 100);
  return (
    <section>
      <div class="role-head"><h4>Amenities</h4><span class="small muted">{score}% of what they want</span></div>
      <p class="small muted">{r.status === 'vacant' ? `A ${t.name.toLowerCase()} would most likely move in. They look for:` : `What this ${t.name.toLowerCase()} looks for:`}</p>
      <ul class="breakdown amen">
        {lines.map((l) => (
          <li>
            <span>{l.label}{l.want >= 0.8 ? ' ★' : ''}</span>
            <b class={l.have >= 1 ? 'pos' : l.have <= 0 ? 'neg' : ''}>{nearWord(l.have, l.seconds)}</b>
          </li>
        ))}
      </ul>
      <p class="small muted">★ matters most. Amenities count when they're a short trip away: build them on this floor or near a lift or escalator.</p>
    </section>
  );
}

const pct = (v: number) => `+${Math.round(v * 100)}%`;

/** What an upgrade does, in this room's words (a hotel room's price is its nightly rate, a Janitor's Room's speed is its cleaners' …). */
function effects(r: Room, u: UpgradeDef): string {
  const k = r.kind;
  const run = business.isRun(r);
  const leased = isVenue(k) && !isOperated(k) && !run;
  const out: string[] = [];
  if (u.rent) out.push(`rent ${pct(u.rent)}`);
  if (u.price) {
    if (isHotelRoom(k)) out.push(`nightly rate ${pct(u.price)}`);
    else if (isFunctionRoom(k)) out.push(`event fees ${pct(u.price)}`);
    else if (k === 'metro') out.push(`ticket income ${pct(u.price)}`);
    else if (k === 'dronePort') out.push(`fares ${pct(u.price)}`);
    else if (leased) { if (!u.rent) out.push(`rent ${pct(u.price)}`); out.push(`prices ${pct(u.price)} when you run it`); }
    else out.push(`prices ${pct(u.price)}`);
  }
  if (u.sat) out.push(`${isHotelRoom(k) ? 'guests\' happiness' : isFunctionRoom(k) ? 'organisers\' happiness' : run ? 'customers\' happiness' : leased ? 'tenant\'s happiness' : 'happiness'} +${u.sat}`);
  if (u.noise !== undefined) out.push(`noise −${Math.round((1 - u.noise) * 100)}%`);
  if (u.speed) {
    if (k === 'janitor' || k === 'linenRoom') out.push(`cleaners based here ${pct(u.speed)} faster`);
    else if (k === 'frontDesk') out.push(`check-in ${pct(u.speed)} faster`);
    else if (k === 'maintenance' || k === 'security' || k === 'securityHq' || k === 'medicalBay') out.push(`crew ${pct(u.speed)} faster at jobs`);
    else out.push(`serves ${pct(u.speed)}${leased ? ' when you run it' : ''}`);
  }
  if (u.footfall) out.push(`customers ${pct(u.footfall)}`);
  if (u.quality) out.push(`food quality +${u.quality}`);
  if (u.draw) out.push(`visitors drawn ${pct(u.draw)}`);
  if (u.cap) out.push(`${k === 'carPark' ? 'bays' : k === 'dronePort' ? 'seats a flight' : isHotelRoom(k) ? 'guests' : 'holds'} ${pct(u.cap)}`);
  if (u.output) out.push(`${k === 'generator' ? 'lift cars kept going' : k === 'binStore' ? 'bags held' : k === 'cargoHub' ? 'stock savings' : 'supply'} ${pct(u.output)}`);
  if (u.reach) out.push(isTowerLink(k) ? `crossing ${Math.round((1 - 1 / (1 + u.reach)) * 100)}% quicker` : `counts as ${Math.round((1 - 1 / (1 + u.reach)) * 100)}% nearer`);
  if (u.weather) out.push(`wins back ${Math.round(u.weather * 100)}% of a poor day's loss`);
  if (u.safety) out.push(`trouble and thefts −${Math.round(u.safety * 100)}%`);
  if (u.tiring) out.push(`hard work tires horses ${Math.round(u.tiring * 100)}% less`);
  if (u.injury) out.push(`injuries −${Math.round(u.injury * 100)}%`);
  if (u.heal) out.push(`injured horses heal ${Math.round(u.heal * 100)}% sooner`);
  if (u.allWeather) out.push('hard work goes ahead in storms and snow');
  if (u.upkeep) out.push(u.upkeep < 0 ? `saves ${dollars(-u.upkeep)}/day` : `${dollars(u.upkeep)}/day upkeep`);
  return out.join(' · ');
}

function UpgradeRow({ w, r, u, buy }: { w: World; r: Room; u: UpgradeDef; buy: (u: UpgradeDef) => void }) {
  const done = r.upgrades?.includes(u.id);
  const why = done ? null : units.cannotInstall(w, r, u);
  return (
    <div class={`staff upg${done ? ' done' : ''}`}>
      <div class="staff-top">
        <b>{done ? '✓ ' : ''}{u.name}</b>
        <span class={`tag ${u.big ? 'big' : ''}`}>{u.big ? 'Big job' : 'Quick job'}</span>
      </div>
      <div class="small muted">{u.blurb}</div>
      <div class="small">{effects(r, u)}</div>
      {!done && (
        <div class="staff-row">
          <button class="primary" disabled={!!why} title={why ?? undefined} onClick={() => buy(u)}>Install ({money(u.cost)})</button>
          {why && <span class="small muted">{why}</span>}
        </div>
      )}
    </div>
  );
}

/** Add-on upgrades for this room: its own kind's first, then the general ones. Quick jobs install any time; big ones need it empty or closed (units.bigJobHint). */
export function UpgradeSection({ w, r }: { w: World; r: Room }) {
  const [open, setOpen] = useState(false);
  const all = units.upgradesFor(r);
  if (!all.length) return null;
  const have = units.installed(r);
  const own = all.filter((u) => u.kind === r.kind);
  const general = all.filter((u) => u.kind !== r.kind);
  const buy = (u: UpgradeDef) => {
    const err = units.install(w, r, u.id);
    if (err) { game.showToast(err); return; }
    audio.play('moveIn');
    game.showToast(`${u.name} installed.`);
  };
  const name = ROOMS[r.kind].name;
  return (
    <section>
      <div class="role-head">
        <h4>Upgrades</h4>
        <button class="link small" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide' : `${have.length} of ${all.length} · Show`}</button>
      </div>
      {open && (
        <>
          {own.length > 0 && <p class="small upg-group">Only for {/^[AEIOU]/.test(name) ? 'an' : 'a'} {name}</p>}
          {own.map((u) => <UpgradeRow w={w} r={r} u={u} buy={buy} />)}
          {general.length > 0 && own.length > 0 && <p class="small upg-group">General</p>}
          {general.map((u) => <UpgradeRow w={w} r={r} u={u} buy={buy} />)}
          <p class="small muted">Quick jobs install any time. {units.bigJobHint(r)} Upgrades stay with the room, and you get part of their cost back if you demolish it.</p>
        </>
      )}
    </section>
  );
}
