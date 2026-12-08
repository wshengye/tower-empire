/**
 * A venue's neighbours in the inspector (sim/neighbours.ts): whether it's part of a food hall, which
 * anchor lifts it, or (for an anchor) what it does for the places around it.
 */
import { NEIGHBOURS } from '../data/neighbours';
import { ROOMS, isOperated, isVenue } from '../data/rooms';
import * as neighbours from '../sim/neighbours';
import type { Room } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { useGame } from './hooks';

const FH = NEIGHBOURS.FOOD_HALL, AN = NEIGHBOURS.ANCHORS;
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function NeighbourSection({ w, r }: { w: World; r: Room }) {
  useGame(['tick', 'world']);
  if (!isVenue(r.kind) || isOperated(r.kind)) return null;
  const n = neighbours.info(w, r);
  const food = ROOMS[r.kind].category === 'food';
  const anchor = AN.KINDS.includes(r.kind);
  const lines: { label: string; value: string; good?: boolean }[] = [];
  if (food && n.cluster) {
    const others = n.cluster.ids.length - 1;
    if (n.hall) lines.push({ label: `Food hall (${n.cluster.trading} places trading)`, value: `+${pct(Math.min(FH.PULL_MAX, FH.PULL_PER * (n.cluster.trading - 1)))} custom · draws visitors`, good: true });
    else lines.push({ label: others ? `Food places next door: ${n.cluster.trading} trading` : 'No food places next door', value: `${FH.MIN} make a food hall` });
  }
  if (n.anchor) lines.push({ label: `Near the ${ROOMS[n.anchor.anchor.kind].name} (${n.anchor.near ? levelName(n.anchor.anchor.level) : 'this floor'})`, value: `+${pct(n.anchor.share)} custom`, good: true });
  if (r.status === 'vacant' && n.potential > 0) lines.push({ label: 'Shopkeepers like the spot', value: `leases ${pct(NEIGHBOURS.LEASE_SHARE * n.potential)} sooner`, good: true });
  if (!lines.length && !anchor) return null;
  return (
    <section>
      <h4>Neighbours</h4>
      {lines.length > 0 && (
        <ul class="breakdown">
          {lines.map((l) => <li><span>{l.label}</span><b class={l.good ? 'pos' : ''}>{l.value}</b></li>)}
        </ul>
      )}
      <p class="small muted">
        {anchor
          ? `An anchor: shops, services and leisure places on this floor get +${pct(AN.PULL)} custom, and up to ${AN.REACH} floors away +${pct(AN.PULL * AN.NEAR_SHARE)}.`
          : food
            ? `${FH.MIN} or more food places side by side on a floor (gaps of up to ${FH.GAP} tiles) make a food hall: each gets more custom and the hall draws visitors.`
            : `Shops, services and leisure places do better near a Supermarket, Department Store, Cinema or Food Court.`}
      </p>
    </section>
  );
}
