import * as progress from '../sim/progress';
import type { Unlock } from '../data/levels';
import type { World } from '../sim/world';
import { useState } from 'preact/hooks';
import { ROOMS, ROOM_ORDER, isFunctionRoom, type RoomCategory, type RoomKind } from '../data/rooms';
import { FUNCTION_TYPES } from '../data/functions';
import { TRANSPORT, TRANSPORT_ORDER } from '../data/transport';
import { BALANCE, LAND } from '../data/balance';
import { BUSINESS } from '../data/business';
import { TWIN } from '../data/twin';
import { money, useGame } from './hooks';
import * as lobby from '../sim/lobby';
import { LOBBY_FEATURES } from '../data/lobby';

/** Smallest and biggest event fee a function room takes (Standard price level). */
function eventRange(k: RoomKind): [number, number] {
  const fees = FUNCTION_TYPES.filter((t) => t.room === k).flatMap((t) => [t.guests[0] * t.fee, Math.min(ROOMS[k].capacity, t.guests[1]) * t.fee]);
  return [Math.min(...fees), Math.max(...fees)];
}

type Tab = 'transport' | RoomCategory | 'floor';
const TABS: { id: Tab; label: string }[] = [
  { id: 'core', label: 'Lobbies' },
  { id: 'transport', label: 'Transport' },
  { id: 'work', label: 'Work' },
  { id: 'living', label: 'Living' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'food', label: 'Food' },
  { id: 'retail', label: 'Retail' },
  { id: 'services', label: 'Services' },
  { id: 'utility', label: 'Utilities' },
  { id: 'leisure', label: 'Leisure' },
  { id: 'transit', label: 'Arrivals' },
];
/** Tab names, for the tutorial coach's tips. */
export const TAB_LABELS: Record<string, string> = Object.fromEntries(TABS.map((t) => [t.id, t.label]));

/** "Level 7", or "★2 · level 6" for what a promotion opens. */
function lockText(k: Unlock): string {
  const n = progress.unlockLevel(k);
  const L = progress.levelDef(n);
  return L?.starUp ? `★${L.star} · level ${n}` : `Level ${n}`;
}

/** What's open first, then what's locked in the order it opens (kept within each group of the list). */
function byOpen<K extends Unlock>(w: World, keys: K[], groupOf: (k: K) => string | undefined = () => undefined): K[] {
  const groups = [...new Set(keys.map(groupOf))];
  const rank = (k: K) => (progress.unlocked(w, k) ? 0 : progress.unlockLevel(k));
  return keys
    .map((k, i) => ({ k, i }))
    .sort((a, b) => groups.indexOf(groupOf(a.k)) - groups.indexOf(groupOf(b.k)) || rank(a.k) - rank(b.k) || a.i - b.i)
    .map((x) => x.k);
}

export function Thumb({ asset, color, label }: { asset: string; color: string; label: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div class="thumb" style={{ background: failed ? `linear-gradient(135deg, ${color}, #1b2230)` : undefined }}>
      {!failed && <img src={`${import.meta.env.BASE_URL}assets/thumbs/${asset}.png`} alt="" onError={() => setFailed(true)} loading="lazy" />}
      {failed && <span>{label.slice(0, 1)}</span>}
    </div>
  );
}

/** Buy the plot next door on one side (asks to confirm first). */
function LandCard({ side }: { side: 'left' | 'right' }) {
  const g = useGame(['tick']);
  const w = g.world;
  const [ask, setAsk] = useState(false);
  const cost = w.plotCost(side);
  const bought = w.plotsBought(side);
  // another tower's land is in the way (the site plan)
  const blocked = cost === null ? null : w.plotBlocked(side);
  const wide = LAND.PLOT_TILES * BALANCE.TILE_M;
  const buy = () => {
    const c = w.buyPlot(side);
    setAsk(false);
    if (!c.ok) { g.showToast(c.reason ?? 'Can\'t buy that'); return; }
    const x = side === 'left' ? w.lot.x0 + LAND.PLOT_TILES / 2 : w.lot.x1 - LAND.PLOT_TILES / 2;
    g.focusOn(0, x);
    g.emit();
  };
  return (
    <div class={`card land-card ${cost === null || blocked ? 'locked' : ''}`}>
      <div class="thumb floor-thumb"><span>{side === 'left' ? '◧' : '◨'}</span></div>
      <div class="card-body">
        <div class="card-title">Land to the {side}</div>
        <div class="card-meta">{cost === null ? `All ${LAND.MAX_PLOTS} plots bought` : blocked ? blocked : `${money(cost)} · ${wide} m wider`}</div>
        <div class="card-blurb">
          {cost === null ? 'Your land reaches as far as the city allows on this side.'
            : blocked ? 'The next plot on this side would run into another tower\'s land on your site. Land on the other side, or a tower placed further away, can still grow.'
            : `Buy the plot next door (${bought} of ${LAND.MAX_PLOTS} bought on this side). Room for a street plaza, wider floors, or a twin tower later. Each plot costs more than the last.`}
        </div>
        {cost !== null && !blocked && (ask
          ? <div class="row"><button class="primary" disabled={cost > w.funds} onClick={buy}>Buy for {money(cost)}</button><button onClick={() => setAsk(false)}>Cancel</button></div>
          : <div class="row"><button disabled={cost > w.funds} onClick={() => setAsk(true)}>{cost > w.funds ? 'Not enough funds' : 'Buy this plot…'}</button></div>)}
      </div>
    </div>
  );
}

export function BuildMenu({ onPicked }: { onPicked: () => void }) {
  const g = useGame(['tool', 'tick']);
  const [tab, setTab] = useState<Tab>('core');
  const w = g.world;
  const t = g.tool;

  const cards: preact.JSX.Element[] = [];
  if (tab === 'transport') {
    for (const k of byOpen(w, TRANSPORT_ORDER)) {
      const d = TRANSPORT[k];
      const locked = !progress.unlocked(w, k);
      const active = t.kind === 'transport' && t.transport === k;
      cards.push(
        <button class={`card ${active ? 'active' : ''} ${locked ? 'locked' : ''}`} disabled={locked} data-coach={`card:${k}`}
          onClick={() => { g.setTool({ kind: 'transport', transport: k }); onPicked(); }}>
          <Thumb asset={d.asset} color={d.color} label={d.name} />
          <div class="card-body">
            <div class="card-title">{d.name}</div>
            <div class="card-meta">{locked ? `🔒 ${lockText(k)}` : d.isLift ? `${money(d.cost)} + ${money(d.costPerFloor)}/floor` : money(d.cost)}</div>
            <div class="card-blurb">{d.blurb}</div>
          </div>
        </button>,
      );
    }
  } else {
    let group: string | undefined;
    for (const k of byOpen(w, ROOM_ORDER.filter((x) => ROOMS[x].category === tab), (x) => ROOMS[x].group)) {
      const d = ROOMS[k];
      if (d.group && d.group !== group) cards.push(<div class="card-group">{d.group}</div>);
      group = d.group;
      const locked = !progress.unlocked(w, k);
      const active = t.kind === 'room' && t.room === k;
      cards.push(
        <button class={`card ${active ? 'active' : ''} ${locked ? 'locked' : ''}`} disabled={locked} data-coach={`card:${k}`}
          onClick={() => { g.setTool({ kind: 'room', room: k }); onPicked(); }}>
          <Thumb asset={d.asset} color={d.color} label={d.name} />
          <div class="card-body">
            <div class="card-title">{d.name}</div>
            <div class="card-meta">
              {locked ? `🔒 ${lockText(k)}` : `${money(d.cost)}${d.paint ? '/tile' : ''} · ${d.tiles * BALANCE.TILE_M} m`}
              {!locked && d.rent > 0 && (d.category === 'hotel' ? <> · {money(d.rent)}/night</> : <> · rent {money(d.rent)}{d.rentPerCustomer ? '+' : ''}/d</>)}
              {!locked && isFunctionRoom(k) && <> · events {money(eventRange(k)[0])}–{money(eventRange(k)[1])}</>}
            </div>
            <div class="card-blurb">{d.blurb}{BUSINESS[k] ? ' Lease it out or run it yourself.' : ''}</div>
          </div>
        </button>,
      );
    }
    if (tab === 'core') {
      cards.push(
        <button class={`card ${t.kind === 'floor' ? 'active' : ''}`} onClick={() => { g.setTool({ kind: 'floor' }); onPicked(); }}>
          <div class="thumb floor-thumb"><span>▭</span></div>
          <div class="card-body">
            <div class="card-title">Empty Floor</div>
            <div class="card-meta">{money(BALANCE.SLAB_COST)}/tile · basement {money(BALANCE.DIG_COST)}</div>
            <div class="card-blurb">Bare floor space for lifts and stairs, or to dig basements. Drag to build.{g.world.twinOpen() ? ` On floor 1 or higher, floor laid at least ${TWIN.GAP_MIN} tiles from your tower starts a twin tower.` : ''}</div>
          </div>
        </button>,
      );
      cards.push(<div class="card-group">Land · yours is {(w.lot.x1 - w.lot.x0) * BALANCE.TILE_M} m wide</div>, <LandCard side="left" />, <LandCard side="right" />);
      const ls = lobby.style(w);
      cards.push(
        <div class="card-group">Lobby look &amp; features</div>,
        <button class="card" disabled={!lobby.tiles(w)} onClick={() => { const s0 = w.strips.get(0); g.select({ kind: 'strip', level: 0 }); if (s0) g.focusOn(0, (s0.x0 + s0.x1) / 2); onPicked(); }}>
          <Thumb asset={ls.id === 'standard' ? 'lobby_segment' : `lobby_segment_${ls.id}`} color="#c9b79c" label="Lobby" />
          <div class="card-body">
            <div class="card-title">Upgrade the lobby</div>
            <div class="card-meta">Now: {ls.name} · {w.lobby.features.length} of {LOBBY_FEATURES.length} features</div>
            <div class="card-blurb">Restyle the whole lobby (Modern, Luxe, Future) for happier tenants, more visitors and higher rents, and add a concierge, robot cleaners, a media wall, destination dispatch or moving walkways.</div>
          </div>
        </button>,
      );
    }
  }
  return (
    <div class="build-menu">
      <div class="tabs" role="tablist">
        {TABS.map((x) => <button role="tab" aria-selected={tab === x.id} class={tab === x.id ? 'on' : ''} data-coach={tab === x.id ? undefined : `tab:${x.id}`} onClick={() => setTab(x.id)}>{x.label}</button>)}
      </div>
      {/* the switch and the how-to sit at the end of the list and scroll with it, so the cards get the room */}
      <div class="cards">
        {cards}
        <div class="cards-foot">
          <label class="switch-row">
            <input type="checkbox" role="switch" checked={g.openOnBuild} onChange={(e) => g.setOpenOnBuild((e.currentTarget as HTMLInputElement).checked)} />
            <span class="switch" aria-hidden="true" />
            <span>New rooms open for rent straight away</span>
          </label>
          <div class="hint">
            {tab === 'transport' ? 'Lifts: drag up or down to set the floors served. Stairs link a floor to the one above.' :
              tab === 'core' ? 'Drag along the ground floor to paint a lobby. Tap a floor or lobby later to stretch it from its ends.' :
                'Click to place. Any missing floor is built for you (shown in blue). Rooms need a route from the lobby.'}
          </div>
        </div>
      </div>
    </div>
  );
}
