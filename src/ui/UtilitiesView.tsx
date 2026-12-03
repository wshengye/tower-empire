/**
 * Power, water and data in the UI: what a plant room supplies and how much of it is in use, and a
 * tower-wide summary for the Utilities view.
 */
import { NETWORKS, NETWORK_ORDER, UTILITIES } from '../data/utilities';
import * as utilities from '../sim/utilities';
import type { Room } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { money, useGame } from './hooks';

const n0 = (v: number) => Math.round(v).toLocaleString();

/** The lowest floor the tower has (for showing a plant room's reach without "B25"). */
const lowest = (w: World) => Math.min(0, ...w.strips.keys());

export function PlantSection({ w, r }: { w: World; r: Room }) {
  const p = utilities.plantInfo(w, r);
  if (!p) return null;
  const net = NETWORKS[p.network];
  const pct = Math.round((p.used / p.supply) * 100);
  const lo = Math.max(p.lo, lowest(w));
  const full = p.used >= p.supply - 0.5;
  const short = utilities.shortFloors(w, p.network);
  return (
    <section>
      <h4>Supplies {net.name.toLowerCase()}</h4>
      <div class="loadbar" role="img" aria-label={`${pct}% in use`}><i style={{ width: `${Math.min(100, pct)}%`, background: net.color }} /></div>
      <ul class="breakdown">
        <li><span>In use</span><b>{n0(p.used)} of {n0(p.supply)} {net.unit} a day ({pct}%)</b></li>
        <li><span>Reaches</span><b>{levelName(lo)} – {levelName(p.hi)}</b></li>
      </ul>
      <p class="small muted">
        {full
          ? `Fully used. Floors in reach that need more get it from the city (up to ${levelName(UTILITIES.CITY_REACH)}) or run short. Another ${net.name === 'Data' ? 'Comms Room' : net.name === 'Power' ? 'Substation' : 'set of pumps'} nearby would help.`
          : 'Spare capacity: anything built within reach will draw on it before buying from the city.'}
        {short ? ` Short right now: ${short}.` : ''}
      </p>
    </section>
  );
}

/** Tower-wide: what each network needs, who supplies it, and the city's bill. Shown in the Views panel. */
export function UtilitySummary({ w }: { w: World }) {
  useGame(['tick', 'world']); // refresh as you build
  const bill = utilities.cityBill(w);
  return (
    <div class="util-summary">
      <ul class="breakdown">
        {NETWORK_ORDER.map((n) => {
          const t = w.util.nets[n].totals;
          const short = utilities.shortFloors(w, n);
          return (
            <li>
              <span><i class="sw" style={{ background: NETWORKS[n].color }} /> {NETWORKS[n].name}</span>
              <b class={t.short > 0.01 ? 'neg' : ''}>
                {t.demand < 0.01 ? 'Not needed yet' : `${n0(t.own)} yours · ${n0(t.city)} city${t.short > 0.01 ? ` · ${n0(t.short)} short (${short})` : ''}`}
              </b>
            </li>
          );
        })}
      </ul>
      <p class="small muted">
        City utility bill: {money(bill)}/day. The city only reaches {levelName(UTILITIES.CITY_REACH)}; above that, floors need your own plant rooms (Build → Utilities).
        {utilities.inGrace(w) ? ' Shortages won\'t affect tenants for the first few days after this update.' : ''}
      </p>
    </div>
  );
}
