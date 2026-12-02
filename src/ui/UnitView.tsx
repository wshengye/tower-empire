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

function effects(u: ReturnType<typeof units.upgradesFor>[number]): string {
  const out: string[] = [];
  if (u.rent) out.push(`rent +${Math.round(u.rent * 100)}%`);
  if (u.sat) out.push(`happiness +${u.sat}`);
  if (u.noise !== undefined) out.push(`noise −${Math.round((1 - u.noise) * 100)}%`);
  if (u.speed) out.push(`serves +${Math.round(u.speed * 100)}%`);
  if (u.price) out.push(`prices +${Math.round(u.price * 100)}%`);
  if (u.footfall) out.push(`customers +${Math.round(u.footfall * 100)}%`);
  if (u.upkeep) out.push(`${dollars(u.upkeep)}/day upkeep`);
  return out.join(' · ');
}

/** Add-on upgrades for this unit. Small ones install any time; big ones need it empty or closed. */
export function UpgradeSection({ w, r }: { w: World; r: Room }) {
  const [open, setOpen] = useState(false);
  const all = units.upgradesFor(r);
  if (!all.length) return null;
  const have = units.installed(r);
  const buy = (id: string, name: string) => {
    const err = units.install(w, r, id);
    if (err) { game.showToast(err); return; }
    audio.play('moveIn');
    game.showToast(`${name} installed.`);
  };
  const bigHint = business.isRun(r) ? 'Big jobs need the business closed.' : 'Big jobs need the unit empty.';
  return (
    <section>
      <div class="role-head">
        <h4>Upgrades</h4>
        <button class="link small" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide' : `${have.length} of ${all.length} · Show`}</button>
      </div>
      {open && (
        <>
          {all.map((u) => {
            const done = r.upgrades?.includes(u.id);
            const why = done ? null : units.cannotInstall(w, r, u);
            return (
              <div class={`staff upg${done ? ' done' : ''}`}>
                <div class="staff-top">
                  <b>{done ? '✓ ' : ''}{u.name}</b>
                  <span class={`tag ${u.big ? 'big' : ''}`}>{u.big ? 'Big job' : 'Quick job'}</span>
                </div>
                <div class="small muted">{u.blurb}</div>
                <div class="small">{effects(u)}</div>
                {!done && (
                  <div class="staff-row">
                    <button class="primary" disabled={!!why} title={why ?? undefined} onClick={() => buy(u.id, u.name)}>Install ({money(u.cost)})</button>
                    {why && <span class="small muted">{why}</span>}
                  </div>
                )}
              </div>
            );
          })}
          <p class="small muted">Quick jobs install any time. {bigHint} Upgrades stay with the unit, and you get part of their cost back if you demolish it.</p>
        </>
      )}
    </section>
  );
}
