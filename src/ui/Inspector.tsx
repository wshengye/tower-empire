import { BALANCE, RENT_TIERS } from '../data/balance';
import { ROOMS, isHall, isVenue } from '../data/rooms';
import { TRANSPORT } from '../data/transport';
import { computeSat } from '../sim/economy';
import { durationText, hourOf, MIN } from '../sim/time';
import { isAsleepHour } from '../render/roomfx';
import type { Person, RentTier, Room, Transport } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { Icon } from './Icons';
import { money, useGame } from './hooks';

function Bar({ value, label }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const hue = v < 35 ? 'bad' : v < 60 ? 'mid' : 'good';
  return (
    <div class="meter" role="meter" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div class={`fill ${hue}`} style={{ width: `${v}%` }} />
      <span>{Math.round(v)}</span>
    </div>
  );
}

function RoomView({ w, r }: { w: World; r: Room }) {
  const def = ROOMS[r.kind];
  const sat = computeSat(w, r);
  const venue = isVenue(r.kind);
  const tenant = r.kind === 'office' || r.kind === 'apartment';
  const h = hourOf(w.t);
  const trading = venue && !!def.hours && h >= def.hours[0] && h < def.hours[1];
  const status = r.noAccess && !isHall(r.kind) ? { t: 'No access', c: 'bad' }
    : r.status === 'vacant' ? (r.closed ? { t: 'Not leasing', c: 'mid' } : { t: 'For lease', c: 'mid' })
    : venue ? (trading ? { t: 'Open', c: 'good' } : { t: 'Closed for the night', c: 'mid' })
    : { t: r.kind === 'carPark' || r.kind === 'metro' || isHall(r.kind) ? 'Operating' : 'Occupied', c: 'good' };
  const train = r.kind === 'metro' ? w.trains.get(r.id) : undefined;
  const inside = r.inside ?? 0;
  const now = r.status === 'vacant' ? null
    : r.kind === 'apartment' ? (inside === 0 ? 'Everyone is out' : isAsleepHour(h) ? 'Asleep' : 'At home')
    : r.kind === 'office' ? (inside === 0 ? 'Nobody in' : `${inside} at work`)
    : null;
  const moveBlock = w.moveBlocker(r);
  return (
    <>
      <div class="insp-head">
        <div>
          <div class="insp-title">{def.name}</div>
          <div class="insp-sub">{levelName(r.level)} · {r.w * BALANCE.TILE_M} m wide</div>
        </div>
        <span class={`pill ${status.c}`}>{status.t}</span>
      </div>
      {r.noAccess && !isHall(r.kind) && <div class="callout bad">No route from the street. Connect this floor to the lobby with stairs or a lift.</div>}
      {(tenant || venue) && (
        <section>
          <h4>{venue ? 'Business health' : 'Satisfaction'}</h4>
          <Bar value={r.status === 'vacant' ? sat.total : r.sat} label="satisfaction" />
          <ul class="breakdown">
            {sat.parts.map((p) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : p.value > 0 && p.label !== 'Base' ? 'pos' : ''}>{p.value > 0 && p.label !== 'Base' && !p.label.startsWith('Customers') ? '+' : ''}{p.value}</b></li>)}
          </ul>
          {r.lowDays > 0 && <div class="callout warn">Unhappy for {r.lowDays} day{r.lowDays > 1 ? 's' : ''}. Leaves after {BALANCE.MOVE_OUT_DAYS}.</div>}
        </section>
      )}
      <section class="facts">
        {now && <div><span>Right now</span><b>{now}</b></div>}
        {r.kind === 'office' && <div><span>Workers</span><b>{r.occupants.length} · {r.inside ?? 0} in now</b></div>}
        {r.kind === 'apartment' && <div><span>Residents</span><b>{r.occupants.length} · {r.inside ?? 0} home</b></div>}
        {venue && <div><span>Customers</span><b>{r.customersToday} today · {r.customersYesterday} yesterday</b></div>}
        {venue && <div><span>Seats in use</span><b>{r.inside ?? 0} / {def.capacity}</b></div>}
        {venue && def.hours && <div><span>Hours</span><b>{String(def.hours[0]).padStart(2, '0')}:00–{def.hours[1]}:00</b></div>}
        {r.kind === 'carPark' && <div><span>Cars parked</span><b>{r.parked ?? 0} / {def.capacity}</b></div>}
        {r.kind === 'metro' && train && <div><span>Waiting to arrive</span><b>{train.queue.length} people</b></div>}
        {def.rent > 0 && <div><span>Income</span><b>{r.status === 'vacant' ? '—' : `${money(w.roomIncomePerDay(r))}/day`}</b></div>}
        <div><span>Upkeep</span><b>{money(def.upkeep)}/day</b></div>
      </section>
      {w.canToggleOpen(r) && r.status === 'vacant' && (
        <section>
          <h4>Market</h4>
          <div class="seg">
            <button class={!r.closed ? 'on' : ''} onClick={() => game.setRoomOpen(r.id, true)}>Open for rent</button>
            <button class={r.closed ? 'on' : ''} onClick={() => game.setRoomOpen(r.id, false)}>Not leasing</button>
          </div>
          <p class="small muted">{r.closed ? 'No tenant will move in until you open it.' : 'Tenants can move in whenever they like the place.'}</p>
        </section>
      )}
      {def.rent > 0 && (
        <section>
          <h4>Rent</h4>
          <div class="seg">
            {RENT_TIERS.map((t, i) => (
              <button class={r.tier === i ? 'on' : ''} onClick={() => w.setTier(r.id, i as RentTier)} title={`Income ×${t.income}, satisfaction ${t.sat >= 0 ? '+' : ''}${t.sat}`}>{t.name}</button>
            ))}
          </div>
        </section>
      )}
      <div class="insp-actions">
        {!isHall(r.kind) && (
          <button onClick={() => game.startMove(r.id)} disabled={!!moveBlock} title={moveBlock ?? `Move for ${money(w.moveCost(r))} plus any new floor`}>
            <Icon.move /> Move ({money(w.moveCost(r))})
          </button>
        )}
        <button class="danger" onClick={() => { w.demolishRoom(r.id); audio.play('demolish'); game.select(null); game.showToast(`Demolished — refunded ${money(def.cost * BALANCE.DEMOLISH_REFUND)}`); }}>
          <Icon.demolish /> Demolish (+{money(def.cost * BALANCE.DEMOLISH_REFUND)})
        </button>
      </div>
    </>
  );
}

/** A floor or the lobby: resized by dragging its end handles (or the step buttons here). */
function StripView({ w, level }: { w: World; level: number }) {
  const s = w.strips.get(level);
  if (!s) return null;
  const tiles = s.x1 - s.x0;
  let empty = 0, halls = 0;
  for (let x = s.x0; x < s.x1; x++) {
    const r = w.roomAt(level, x);
    if (r && isHall(r.kind)) halls++;
    else if (!r && !w.transportAt(level, x)) empty++;
  }
  const title = level === 0 ? 'Lobby' : halls && halls === tiles ? 'Sky Lobby' : level < 0 ? 'Basement floor' : 'Floor';
  const step = (side: 'left' | 'right', d: number) => {
    const edge = side === 'left' ? s.x0 - d : s.x1 + d;
    const res = w.resizeStrip(level, side, edge);
    if (!res.ok) game.showToast(res.reason ?? 'Cannot resize');
  };
  const tileCost = level < 0 ? BALANCE.DIG_COST : BALANCE.SLAB_COST;
  return (
    <>
      <div class="insp-head">
        <div>
          <div class="insp-title">{title}</div>
          <div class="insp-sub">{levelName(level)} · {tiles * BALANCE.TILE_M} m wide ({tiles} tiles)</div>
        </div>
      </div>
      <p class="small muted">Drag the ◀ ▶ handles at either end to stretch it. Pull them in to trim empty tiles for a {Math.round(BALANCE.DEMOLISH_REFUND * 100)}% refund.</p>
      <section class="facts">
        <div><span>Empty tiles</span><b>{empty}</b></div>
        {halls > 0 && <div><span>Lobby tiles</span><b>{halls}</b></div>}
        <div><span>New floor</span><b>{money(tileCost)}/tile{level === 0 ? ` + ${money(ROOMS.lobby.cost)} lobby` : ''}</b></div>
      </section>
      <section>
        <h4>Resize one tile at a time</h4>
        <div class="row">
          <button onClick={() => step('left', 1)} aria-label="Extend left by one tile">◀ +1</button>
          <button onClick={() => step('left', -1)} aria-label="Trim one tile from the left">−1 ▶</button>
          <button onClick={() => step('right', -1)} aria-label="Trim one tile from the right">◀ −1</button>
          <button onClick={() => step('right', 1)} aria-label="Extend right by one tile">+1 ▶</button>
        </div>
      </section>
    </>
  );
}

function TransportView({ w, tr }: { w: World; tr: Transport }) {
  const def = TRANSPORT[tr.kind];
  const bank = w.banks.get(tr.id);
  const span = tr.top - tr.bottom + 1;
  const setSpan = (b: number, t: number) => {
    const res = w.setSpan(tr.id, b, t);
    if (!res.ok) game.showToast(res.reason ?? 'Cannot change span');
  };
  return (
    <>
      <div class="insp-head">
        <div>
          <div class="insp-title">{def.name}</div>
          <div class="insp-sub">{levelName(tr.bottom)} – {levelName(tr.top)}{def.isLift ? ` · ${span} floors` : ''}</div>
        </div>
      </div>
      {def.isLift && bank && (
        <>
          <section class="facts">
            <div><span>Average wait</span><b class={bank.waitEMA > 35 ? 'neg' : ''}>{durationText(bank.waitEMA)} ({Math.round(bank.waitEMA)}s)</b></div>
            <div><span>Waiting now</span><b>{bank.totalWaiting()} people</b></div>
            <div><span>Riders today</span><b>{bank.servedToday}</b></div>
            <div><span>Capacity</span><b>{def.capacity} per car</b></div>
            <div><span>Upkeep</span><b>{money(def.upkeep * tr.cars)}/day</b></div>
          </section>
          <section>
            <h4>Cars</h4>
            <div class="stepper">
              <button onClick={() => { const r = w.setCars(tr.id, tr.cars - 1); if (!r.ok) game.showToast(r.reason ?? ''); }} disabled={tr.cars <= 1}>−</button>
              <b>{tr.cars} / {def.maxCars}</b>
              <button onClick={() => { const r = w.setCars(tr.id, tr.cars + 1); if (!r.ok) game.showToast(r.reason ?? ''); }} disabled={tr.cars >= def.maxCars}>+</button>
              <span class="muted">{money(def.costPerCar)} per car</span>
            </div>
          </section>
          <section>
            <h4>Span</h4>
            <div class="span-grid">
              <button onClick={() => setSpan(tr.bottom, tr.top + 1)}>Extend up</button>
              <button onClick={() => setSpan(tr.bottom, tr.top - 1)} disabled={span <= 2}>Shrink top</button>
              <button onClick={() => setSpan(tr.bottom - 1, tr.top)}>Extend down</button>
              <button onClick={() => setSpan(tr.bottom + 1, tr.top)} disabled={span <= 2}>Shrink bottom</button>
            </div>
          </section>
          <section>
            <h4>Stops {def.expressOnly && <span class="muted">(express: hub floors only)</span>}</h4>
            <div class="stops">
              {Array.from({ length: span }, (_, i) => tr.top - i).map((l) => {
                const hub = !def.expressOnly || w.isHubLevel(l);
                const on = hub && !tr.disabledStops.includes(l);
                return (
                  <button class={`stop ${on ? 'on' : ''} ${tr.homeLevel === l ? 'home' : ''}`} disabled={!hub}
                    onClick={() => w.toggleStop(tr.id, l)} onDblClick={() => w.setHomeLevel(tr.id, l)}
                    title={hub ? 'Click: toggle stop · Double-click: idle cars wait here' : 'Express lifts only stop at lobby, sky-lobby and transit floors'}>
                    {levelName(l)}{bank.queueLen(l) ? <i>{bank.queueLen(l)}</i> : null}
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
      {!def.isLift && <section class="facts"><div><span>Time per floor</span><b>{tr.kind === 'escalator' ? `${durationText(BALANCE.ESCALATOR_S)}` : `${durationText(BALANCE.STAIRS_UP_S)} up`}</b></div><div><span>Upkeep</span><b>{money(def.upkeep)}/day</b></div></section>}
      <div class="insp-actions">
        <button class="danger" onClick={() => { w.demolishTransport(tr.id); audio.play('demolish'); game.select(null); }}>
          <Icon.demolish /> Demolish (+{money(tr.builtCost * BALANCE.DEMOLISH_REFUND)})
        </button>
      </div>
    </>
  );
}

function activity(w: World, p: Person): string {
  const a = p.ag;
  if (a) {
    const dest = a.dest.kind === 'room' ? w.rooms.get(a.dest.roomId) : undefined;
    const to = dest ? `${ROOMS[dest.kind].name} (${levelName(dest.level)})` : a.dest.kind === 'exit' ? (a.dest.via === 'car' ? 'their car' : a.dest.via === 'metro' ? 'the metro' : 'the street') : '…';
    switch (a.phase) {
      case 'walk': return `Walking to ${to}`;
      case 'wait': return `Waiting for a lift · ${Math.round(w.t - a.waitSince)}s`;
      case 'ride': return `Riding a lift to ${to}`;
      case 'stairs': return `Taking the ${w.transports.get((a.legs[a.li] as { tr: number }).tr)?.kind === 'escalator' ? 'escalator' : 'stairs'}`;
      case 'platform': return 'Waiting for the train';
    }
  }
  if (p.where === 'room' && p.roomId !== undefined) {
    const r = w.rooms.get(p.roomId);
    if (r) {
      if (r.id === p.work) return 'At work';
      if (r.id === p.home) return 'At home';
      return `At ${ROOMS[r.kind].name} (${levelName(r.level)})`;
    }
  }
  if (p.pending?.startsWith('metro')) return 'On the metro, arriving soon';
  return 'Away from the tower';
}

function PersonView({ w, p }: { w: World; p: Person }) {
  const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
  const work = p.work !== undefined ? w.rooms.get(p.work) : undefined;
  const base = work ?? home;
  const kind = p.kind === 'worker' ? `Works at ${work ? `${ROOMS[work.kind].name}, ${levelName(work.level)}` : '—'}` : p.kind === 'resident' ? `Lives at ${home ? `${levelName(home.level)}` : '—'}${p.commuter ? ' · commutes out' : ''}` : 'Visitor';
  const waited = p.ag ? p.ag.waited + (p.ag.phase === 'wait' ? w.t - p.ag.waitSince : 0) : 0;
  return (
    <>
      <div class="insp-head">
        <div>
          <div class="insp-title">{p.name}</div>
          <div class="insp-sub">{kind}</div>
        </div>
        <span class="pill">{p.mode === 'car' ? '🚗 Drives' : p.mode === 'metro' ? '🚇 Metro' : '🚶 Walks'}</span>
      </div>
      <section class="facts">
        <div><span>Now</span><b>{activity(w, p)}</b></div>
        {p.ag && <div><span>This trip</span><b>{durationText(w.t - p.ag.startT)} · waited {Math.round(waited)}s</b></div>}
      </section>
      <section>
        <h4>Calm</h4>
        <Bar value={100 - p.stress} label="calm" />
      </section>
      <div class="insp-actions">
        <button onClick={() => game.follow(game.following === p.id ? null : p.id)} class={game.following === p.id ? 'on' : ''}><Icon.follow /> {game.following === p.id ? 'Following' : 'Follow'}</button>
        {base && <button onClick={() => { game.focusOn(base.level, base.x + base.w / 2); game.select({ kind: 'room', id: base.id }); }}>{work ? 'Show office' : 'Show home'}</button>}
      </div>
    </>
  );
}

export function Inspector() {
  const g = useGame(['tick', 'select', 'world', 'placement']);
  const sel = g.selection;
  const w = g.world;
  if (!sel) return null;
  // on phones the sheet would cover the floor and its ✓ bar while a resize waits for confirmation
  if (g.pendingConfirm && g.placement?.resize) return null;
  let body: preact.JSX.Element | null = null;
  if (sel.kind === 'room') { const r = w.rooms.get(sel.id); if (r) body = <RoomView w={w} r={r} />; }
  if (sel.kind === 'transport') { const t = w.transports.get(sel.id); if (t) body = <TransportView w={w} tr={t} />; }
  if (sel.kind === 'person') { const p = w.persons.get(sel.id); if (p) body = <PersonView w={w} p={p} />; }
  if (sel.kind === 'strip') body = <StripView w={w} level={sel.level} />;
  if (!body) return null;
  void MIN;
  return (
    <aside class="inspector panel" aria-label="Inspector">
      <button class="x" onClick={() => g.select(null)} aria-label="Close"><Icon.close /></button>
      {body}
    </aside>
  );
}
