/**
 * Power, water, data and rubbish in the UI: what a plant room supplies and how much of it is in use,
 * how full the bins are, and a tower-wide summary for the Utilities view.
 */
import { NETWORKS, NETWORK_ORDER, UTILITIES } from '../data/utilities';
import { WASTE } from '../data/waste';
import * as utilities from '../sim/utilities';
import * as waste from '../sim/waste';
import type { Room } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { money, useGame } from './hooks';

const n0 = (v: number) => Math.round(v).toLocaleString();
const perBag = `$${WASTE.PER_BAG.toFixed(2)}`;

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

/** A Backup Generator's panel: the floors it reaches and the lifts it keeps going in a power cut. */
export function GeneratorSection({ w, r }: { w: World; r: Room }) {
  useGame(['tick', 'world']);
  const g = utilities.generatorInfo(w, r);
  const lo = Math.max(g.lo, lowest(w));
  return (
    <section>
      <h4>Backup power</h4>
      <ul class="breakdown">
        <li><span>Keeps going in a power cut</span><b>{g.lifts} lift{g.lifts === 1 ? '' : 's'} ({g.cars} of {utilities.generatorCars(r)} cars)</b></li>
        <li><span>Reaches</span><b>{levelName(lo)} – {levelName(g.hi)}</b></li>
        <li><span>Power-cut risk</span><b>{utilities.cutRisk(w).why}</b></li>
      </ul>
      <p class="small muted">
        When the power fails it starts by itself, so these lifts keep full speed instead of crawling on batteries. It doesn't supply power day to day.
        {g.outOfReach ? ` ${g.outOfReach} lift${g.outOfReach === 1 ? ' isn\'t' : 's aren\'t'} backed up: out of reach, or this generator's cars are all taken.` : ''}
      </p>
    </section>
  );
}

/** A Bin Store's panel: how full the tower's bins are, what the tower makes, and when the truck comes. */
export function WasteSection({ w }: { w: World }) {
  useGame(['tick']);
  const cap = waste.capacity(w), stores = waste.binStores(w).length;
  const pile = w.waste.pile, need = waste.expected(w);
  const pct = Math.round((Math.min(pile, cap) / cap) * 100);
  const tight = need > cap + 0.5;
  return (
    <section>
      <h4>Rubbish</h4>
      <div class="loadbar" role="img" aria-label={`Bins ${pct}% full`}><i style={{ width: `${pct}%`, background: pile > cap ? '#e6332e' : '#5f9e63' }} /></div>
      <ul class="breakdown">
        <li><span>Waiting for the truck</span><b>{n0(pile)} of {n0(cap)} bags</b></li>
        <li><span>Room for</span><b>{stores} Bin Store{stores === 1 ? '' : 's'} × {WASTE.BIN_STORE_BAGS} + kerbside {WASTE.KERB_BAGS}</b></li>
        <li><span>The tower makes</span><b>about {n0(w.waste.rate)} bags a day</b></li>
        <li><span>Collection</span><b>{WASTE.TRUCK_HOUR}:00 daily · {perBag} a bag</b></li>
      </ul>
      <p class="small muted">
        {tight
          ? `Not enough room for a day's rubbish (about ${n0(need)} bags): it piles up on the pavement before the truck comes, and people grumble. Build another Bin Store.`
          : 'Enough room for a day\'s rubbish.'}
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
        <li>
          <span>Power cuts</span>
          <b class={utilities.cutRisk(w).mul > 1 ? 'neg' : ''}>{utilities.cutRisk(w).why}</b>
        </li>
        <li>
          <span><i class="sw" style={{ background: '#5f9e63' }} /> Rubbish</span>
          <b class={waste.expected(w) > waste.capacity(w) + 0.5 ? 'neg' : ''}>
            {w.waste.rate < 0.5 ? 'Hardly any yet' : `${n0(w.waste.rate)} bags a day · bins hold ${n0(waste.capacity(w))}`}
          </b>
        </li>
      </ul>
      <p class="small muted">
        City utility bill: {money(bill)}/day. The city only reaches {levelName(UTILITIES.CITY_REACH)}; above that, floors need your own plant rooms (Build → Utilities).
        {' '}Rubbish waits in Bin Stores for the {WASTE.TRUCK_HOUR}:00 truck ({perBag} a bag).
        {utilities.inGrace(w) ? ' Shortages won\'t affect tenants for the first few days after this update.' : ''}
      </p>
    </div>
  );
}
