/**
 * Structure & ageing in the UI (sim/structure.ts): a room's condition and the Refurbish button, what
 * an Outrigger Truss or Wind Damper is doing, and a tower-wide summary under the Condition view.
 */
import { AGEING, STRUCTURE } from '../data/structure';
import { ROOMS } from '../data/rooms';
import * as structure from '../sim/structure';
import type { Room } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money, useGame } from './hooks';

const D = STRUCTURE.DAMPER;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const COLOR: Record<structure.Condition, string> = { new: '#4bcc40', good: '#8fc24a', tired: '#e6c62e', worn: '#e6332e' };

/** How worn a room is, what that costs it, and the Refurbish button. */
export function ConditionSection({ w, r }: { w: World; r: Room }) {
  useGame(['tick']);
  const g = structure.wearGroup(r.kind);
  if (!g) return null;
  const wear = r.wear ?? 0, c = structure.condition(r);
  const why = structure.cannotRefurbish(w, r), cost = structure.refurbCost(r);
  const plant = g === 'plant';
  const effect = wear < AGEING.TIRED_FROM
    ? (plant ? 'Running at full output.' : 'Nobody minds yet.')
    : plant ? `Supplying ${pct(AGEING.PLANT_LOSS * structure.wearShare(r))} less than it should.`
    : `Its ${r.kind === 'hotelStandard' || r.kind === 'hotelTwin' || r.kind === 'hotelSuite' ? 'guests' : 'people'} are ${Math.round(AGEING.WEAR_SAT * structure.wearShare(r))} less happy for it.`;
  const fresh = r.refurbT !== undefined && r.refurbT > w.t;
  const refurb = () => {
    const err = structure.refurbish(w, r);
    if (err) { game.showToast(err); return; }
    audio.play('moveIn');
    game.showToast(`${ROOMS[r.kind].name} refurbished: like new.`);
  };
  return (
    <section>
      <div class="role-head">
        <h4>Condition</h4>
        <span class="small" style={{ color: COLOR[c] }}>{structure.CONDITION_NAME[c]}</span>
      </div>
      <div class="loadbar" role="img" aria-label={`Wear ${Math.round(wear)} of 100`}><i style={{ width: `${Math.max(2, wear)}%`, background: COLOR[c] }} /></div>
      <p class="small muted">
        {Math.round(wear)} of 100 worn. {effect}{fresh ? ' Just refurbished: its people are pleased.' : ''}
        {' '}{plant ? 'Plant rooms wear steadily.' : 'Busy places wear faster; empty ones slower.'}
      </p>
      {wear >= AGEING.REFURB_FROM && (
        <button class="wide" onClick={refurb} disabled={!!why} title={why ?? undefined}>
          Refurbish ({money(cost)})
        </button>
      )}
    </section>
  );
}

/** An Outrigger Truss's or Wind Damper's job. */
export function StructureSection({ w, r }: { w: World; r: Room }) {
  useGame(['tick', 'world']);
  const f = structure.frame(w);
  if (r.kind === 'outrigger') {
    const next = f.outriggers.find((l) => l > r.level);
    const holds = Math.min(r.level + STRUCTURE.SPAN, next ?? Infinity);
    const bonus = structure.plantFloorBonus(w, r.level);
    const plants = [...w.rooms.values()].filter((x) => x.level === r.level && structure.wearGroup(x.kind) === 'plant' && x.kind !== 'generator');
    return (
      <section>
        <h4>Holds the frame up</h4>
        <ul class="breakdown">
          <li><span>Steady floors above it</span><b>{levelName(r.level + 1)} – {levelName(holds)}</b></li>
          <li><span>Plant floor</span><b>+{pct(bonus)} supply · +{STRUCTURE.PLANT_FLOOR_REACH} floors reach</b></li>
          <li><span>Plant rooms on it</span><b>{plants.length ? plants.map((x) => ROOMS[x.kind].name).join(', ') : 'None yet'}</b></li>
        </ul>
        <p class="small muted">
          {next !== undefined && next - r.level <= STRUCTURE.SPAN
            ? `The next truss up, on ${levelName(next)}, takes over from there.`
            : `Floors above ${levelName(r.level + STRUCTURE.SPAN)} need another truss, on or below that floor.`}
          {' '}Put Substations, Water Tanks & Pumps and Comms Rooms on this floor to get more from them.
        </p>
      </section>
    );
  }
  if (r.kind === 'windDamper') {
    const band = structure.damperBand(r), counts = f.damper?.id === r.id;
    return (
      <section>
        <h4>Steadies the top</h4>
        <ul class="breakdown">
          <li><span>Reaches</span><b>{band} floors up ({levelName(r.level)} – {levelName(r.level + band)})</b></li>
          <li><span>Top of the tower</span><b>{levelName(f.top)}</b></li>
          <li><span>Status</span><b class={!counts && f.needsDamper && !f.damper ? 'neg' : ''}>{!f.needsDamper ? `Not needed yet (under ${D.FROM + 1} floors)` : counts ? 'Holding the top steady' : f.damper ? 'A higher damper does the job' : 'Too far below the top'}</b></li>
        </ul>
        <p class="small muted">
          {f.needsDamper && !f.damper
            ? `The tower has grown past it: build a Wind Damper on ${levelName(Math.max(1, f.top - D.TOP_BAND))} or higher, or give this one active damping.`
            : `Towers over ${D.FROM} floors need one within ${D.TOP_BAND} floors of the top, or the floors above ${levelName(D.FROM)} sway in the wind.`}
        </p>
      </section>
    );
  }
  return null;
}

/** Tower-wide: the frame, the wind and the wear. Shown under the Condition view. */
export function StructureSummary({ w }: { w: World }) {
  useGame(['tick', 'world']);
  const f = structure.frame(w);
  const runs = structure.swayingFloors(w);
  let tired = 0, worn = 0, bill = 0;
  for (const r of w.rooms.values()) {
    if (!structure.wearGroup(r.kind)) continue;
    const c = structure.condition(r);
    if (c === 'tired') tired++;
    if (c === 'worn') worn++;
    if (c === 'tired' || c === 'worn') bill += structure.refurbCost(r);
  }
  const grace = structure.inGrace(w);
  return (
    <div class="util-summary">
      <ul class="breakdown">
        <li>
          <span>Outrigger Trusses</span>
          <b>{f.outriggers.length ? f.outriggers.map((l) => levelName(l)).join(', ') : 'None'}</b>
        </li>
        <li>
          <span>Swaying floors</span>
          <b class={runs.length ? 'neg' : ''}>{runs.length ? runs.map((x) => (x.lo === x.hi ? levelName(x.lo) : `${levelName(x.lo)}–${levelName(x.hi)}`)).join(', ') : 'None'}</b>
        </li>
        <li>
          <span>Wind Damper</span>
          <b class={f.needsDamper && !f.damper ? 'neg' : ''}>{!f.needsDamper ? `Not needed (${D.FROM} floors or fewer)` : f.damper ? `On ${levelName(f.damper.level)}: steady` : `Needed on ${levelName(Math.max(1, f.top - D.TOP_BAND))} or higher`}</b>
        </li>
        <li>
          <span>Wear</span>
          <b class={worn ? 'neg' : ''}>{worn || tired ? `${worn} worn out · ${tired} a bit tired · ${money(bill)} to refurbish` : 'All in good shape'}</b>
        </li>
      </ul>
      <p class="small muted">
        The frame rises {STRUCTURE.SPAN} floors above the street or an Outrigger Truss before floors sway; a truss's floor is a plant floor. Rooms wear with age and use: refurbish them from their panels.
        {grace ? ' Swaying won\'t bother anyone for the first few days after this update.' : ''}
      </p>
    </div>
  );
}
