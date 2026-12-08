/**
 * The city in the UI (sim/city.ts): the Metro Ledger's business column in the Press panel, and
 * planning permission in the Rank panel.
 */
import { CITY } from '../data/city';
import { MAX_FLOORS_BY_STAR } from '../data/balance';
import * as city from '../sim/city';
import { dayOf } from '../sim/time';
import type { World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money, useGame } from './hooks';

const E = CITY.ECONOMY;

/** The business column: today's boom or slump, and the next one the paper can see coming. */
export function CityColumn({ w }: { w: World }) {
  useGame(['tick']);
  if (!city.economyOn(w)) return null;
  const o = city.outlook(w);
  const today = dayOf(w.t) + 1;
  return (
    <section class="city-column">
      <h4>City business · {E.PAPER}</h4>
      {o.now
        ? <p><b>“{o.now.headline}.”</b> The city is in a {o.now.phase} until day {o.now.end} (today is day {today}): {city.effectText(o.now.phase)}.</p>
        : <p class="small">Steady: no boom or slump right now.</p>}
      {o.next
        ? <p class="small"><b>“{o.next.warning}.”</b> A {o.next.phase} is expected in about {o.inDays} day{o.inDays === 1 ? '' : 's'}: {city.effectText(o.next.phase)}.</p>
        : <p class="small muted">The column warns you about {E.WARN_DAYS} days before a boom or slump starts.</p>}
    </section>
  );
}

/** How tall this tower may go, what the city wants for the next permit, and the Apply button. */
export function PlanningSection({ w }: { w: World }) {
  useGame(['tick', 'world']);
  if (!city.planningOn(w)) return null;
  const limit = city.permitFloors(w), star = MAX_FLOORS_BY_STAR[w.stars];
  const nx = city.nextPermit(w), bs = city.benefits(w), why = city.cannotApply(w);
  const want = nx ? (nx.need === 3 ? 'all three' : nx.need === 2 ? 'any two' : 'any one') : '';
  const apply = () => {
    const err = city.apply(w);
    if (err) { game.showToast(err); return; }
    audio.play('moveIn'); // the city's note says it's granted
  };
  return (
    <section>
      <h4>Planning permission</h4>
      <p class="small">
        This tower may rise to {city.floorsText(limit)}{w.permits ? ` (${w.permits} permit${w.permits === 1 ? '' : 's'})` : ''}.
        {' '}{limit < star ? `Your star rank would allow ${star}.` : `Your star rank allows ${star}.`}
      </p>
      {nx ? (
        <>
          <p class="small muted">Permit {nx.tier} raises it to {city.floorsText(nx.floors)}. The city wants {want} of these:</p>
          <ul class="reqs">
            {bs.map((b) => (
              <li class={b.met ? 'met' : ''}>
                <div class="req-row"><span>{b.met ? '✓' : '○'} {b.label}</span><b>{b.text}</b></div>
                <div class="req-bar"><span style={{ width: `${b.progress * 100}%` }} /></div>
              </li>
            ))}
          </ul>
          <button class="wide" onClick={apply} disabled={!!why} title={why ?? undefined}>Apply for permit {nx.tier} ({money(nx.fee)})</button>
          {why && why !== 'Not enough funds' && <p class="small muted">{why}.</p>}
        </>
      ) : <p class="small muted">You have every permit: only your star rank limits this tower now.</p>}
    </section>
  );
}
