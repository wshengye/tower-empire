import { BALANCE } from '../data/balance';
import { ROOMS, isFunctionRoom, isGreenSpace, isHall, isHome, isHotelRoom, isOffice, isOperated, isOutdoor, isPlant, isTenantRoom, isTowerLink, isVenue } from '../data/rooms';
import { OutdoorSection } from './SeasonView';
import { TowerLinkSection } from './SiteView';
import * as upg from '../sim/upgrades';
import * as seasons from '../sim/seasons';
import { GeneratorSection, PlantSection, WasteSection } from './UtilitiesView';
import { DEPTH, DOUBLE_DECK, TRANSPORT, canDoubleDeck, sharesDepth, transportUpkeep } from '../data/transport';
import * as progress from '../sim/progress';
import * as depth from '../sim/depth';
import { computeSat } from '../sim/economy';
import { durationText, hourOf, isWeekend, MIN } from '../sim/time';
import { isAsleepHour } from '../render/roomfx';
import type { Person, Room, Transport } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { Icon } from './Icons';
import { money, useGame, useSwipeDown } from './hooks';
import { Bar } from './Meter';
import { BusinessSection, RentSection, RunTabs, dollars } from './BusinessView';
import * as business from '../sim/business';
import * as cleaning from '../sim/cleaning';
import * as units from '../sim/units';
import { AmenitySection, UpgradeSection } from './UnitView';
import { ConditionSection, StructureSection } from './StructureView';
import { NeighbourSection } from './NeighbourView';
import { CleanSection, JanitorSection } from './CleaningView';
import { CLEANING } from '../data/cleaning';
import { CREWS } from '../data/emergencies';
import * as emergencies from '../sim/emergencies';
import * as liftService from '../sim/liftService';
import { maglevMaxCars } from '../sim/lifts';
import { LIFT_SERVICE, clockHour } from '../data/liftService';
import { CrewRoomSection, CrisisCallout } from './EventView';
import { tenantsFor } from '../data/tenants';
import { FrontDeskSection, HotelRoomSection, hotelPill } from './HotelView';
import { FunctionRoomSection, attendeeLabel, functionPill } from './FunctionsView';
import * as functions from '../sim/functions';
import { LobbySection } from './LobbyView';
import { PetFloorSection } from './PetsView';
import { isPetSpot } from '../data/rooms';
import { BrandSection, CarParkSection } from './VenueView';
import * as kids from '../sim/kids';

const fmtH = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
/** Why a venue is shut right now: the weekend, not open yet this morning, done for the day, or the night. */
function closedText(r: Room, h: number, t: number): string {
  const d = ROOMS[r.kind];
  if (d.weekdaysOnly && isWeekend(t)) return 'Closed at weekends';
  if (d.hours && h >= 5 && h < d.hours[0]) return `Opens at ${fmtH(d.hours[0])}`;
  if (d.hours && h >= d.hours[1] && d.hours[1] <= 19) return 'Closed for the day';
  return 'Closed for the night';
}


function RoomView({ w, r }: { w: World; r: Room }) {
  const def = ROOMS[r.kind];
  const sat = computeSat(w, r);
  const venue = isVenue(r.kind);
  const tenant = isTenantRoom(r.kind);
  const tt = tenant ? units.tenantOf(r) : undefined;
  const h = hourOf(w.t);
  const run = business.isRun(r);
  const inHours = venue && business.withinHours(r, h, w.t);
  const problem = run ? business.staffingProblem(w, r) : null;
  const crisis = w.incidents.crises.find((c) => c.roomId === r.id);
  const hotelRoom = isHotelRoom(r.kind);
  const fnRoom = isFunctionRoom(r.kind);
  const event = fnRoom ? functions.current(w, r) : undefined;
  // plant rooms work whether or not anyone can walk to them
  const blocked = r.noAccess && !isHall(r.kind) && !isPlant(r.kind);
  const status = blocked ? { t: 'No access', c: 'bad' }
    : crisis ? { t: emergencies.defOf(crisis.kind).title.replace(/!$/, ''), c: 'bad' }
    : hotelRoom ? hotelPill(r)
    : fnRoom ? functionPill(w, r)
    : r.status === 'vacant' ? (r.closed ? { t: 'Not leasing', c: 'mid' } : { t: 'For lease', c: 'mid' })
    : run && r.closed ? { t: 'Closed by you', c: 'mid' }
    : run && problem ? { t: 'Short-staffed', c: 'bad' }
    : venue && (inHours || seasons.closedForSeason(w, r.kind)) && seasons.outdoorClosed(w, r.kind) ? { t: seasons.outdoorClosed(w, r.kind)!, c: 'mid' }
    : run && inHours && !business.isOpenNow(w, r, h) ? { t: 'Waiting for staff', c: 'mid' }
    : venue ? (inHours ? { t: 'Open', c: 'good' } : { t: closedText(r, h, w.t), c: 'mid' })
    : { t: isOperated(r.kind) ? 'Operating' : 'Occupied', c: 'good' };
  const train = r.kind === 'metro' ? w.trains.get(r.id) : undefined;
  const inside = r.inside ?? 0;
  const now = r.status === 'vacant' ? null
    : hotelRoom ? (!r.occupants.length ? null : inside === 0 ? (r.checkedIn ? 'Guests are out' : 'Not arrived yet') : isAsleepHour(h) ? 'Asleep' : 'In the room')
    : fnRoom ? (event ? `${inside} guest${inside === 1 ? '' : 's'} in` : inside ? `${inside} in` : null)
    : isHome(r.kind) ? (inside === 0 ? 'Everyone is out' : isAsleepHour(h) ? 'Asleep' : 'At home')
    : isOffice(r.kind) ? (inside === 0 ? 'Nobody in' : `${inside} at work`)
    : null;
  const moveBlock = w.moveBlocker(r);
  const refund = (def.cost + (r.upgradeCost ?? 0)) * BALANCE.DEMOLISH_REFUND;
  return (
    <>
      <div class="insp-head">
        <div>
          <div class="insp-title">{r.brand ? r.brand.name : def.name}</div>
          <div class="insp-sub">{r.brand ? `${def.name} · ` : ''}{levelName(r.level)} · {r.w * BALANCE.TILE_M} m wide</div>
        </div>
        <span class={`pill ${status.c}`}>{status.t}</span>
      </div>
      {blocked && <div class="callout bad">No route from the street. Connect this floor to the lobby with stairs or a lift.</div>}
      <CrisisCallout w={w} r={r} />
      <BrandSection w={w} r={r} />
      <BusinessSection w={w} r={r} />
      {run && <RunTabs w={w} r={r} />}
      {(tenant || (venue && !isOperated(r.kind))) && !run && (
        <section>
          <h4>{venue ? 'Business health' : 'Satisfaction'}</h4>
          <Bar value={r.status === 'vacant' ? sat.total : r.sat} label="satisfaction" />
          <ul class="breakdown">
            {sat.parts.map((p) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : p.value > 0 && p.label !== 'Base' ? 'pos' : ''}>{p.value > 0 && p.label !== 'Base' && !p.label.startsWith('Customers') ? '+' : ''}{p.value}</b></li>)}
          </ul>
          {r.lowDays > 0 && <div class="callout warn">Unhappy for {r.lowDays} day{r.lowDays > 1 ? 's' : ''}. Leaves after {BALANCE.MOVE_OUT_DAYS}.</div>}
        </section>
      )}
      {tenant && <AmenitySection w={w} r={r} />}
      <NeighbourSection w={w} r={r} />
      {hotelRoom && <HotelRoomSection w={w} r={r} />}
      {r.kind === 'frontDesk' && <FrontDeskSection w={w} r={r} />}
      {fnRoom && <FunctionRoomSection w={w} r={r} />}
      {isOutdoor(r.kind) && <OutdoorSection w={w} kind={r.kind} />}
      {isGreenSpace(r.kind) && (
        <section>
          <h4>Green space</h4>
          <p class="small muted">Free for everyone. Homes and offices that can reach it within a few minutes count it as green space (families, retirees and big companies care most), and visitors who come for it spend money in your shops and restaurants.</p>
        </section>
      )}
      {isHome(r.kind) && r.pet && <p class="small">{r.pet === 'dog' ? '🐕 They have a dog' : '🐈 They have a cat'}: it lives on a pet floor, and they pay pet rent.</p>}
      {isHome(r.kind) && r.level >= 1 && <PetFloorSection w={w} level={r.level} />}
      {isHome(r.kind) && kids.homeNote(w, r) && <p class="small">🎒 {kids.homeNote(w, r)}</p>}
      {(r.kind === 'school' || r.kind === 'kidsClub' || r.kind === 'playground') && <KidsPlaceSection w={w} r={r} />}
      {isPetSpot(r.kind) && (
        <section>
          <h4>For dogs</h4>
          <p class="small muted">Free for dog owners. Dog walkers come here morning and evening if it's within a short trip of their floor; without one in reach, dogs have accidents in the corridors. Counts toward a Pet-Friendly Certificate (Pets panel).</p>
        </section>
      )}
      {(r.kind === 'janitor' || r.kind === 'linenRoom') && <JanitorSection w={w} r={r} />}
      {(r.kind === 'maintenance' || r.kind === 'security' || r.kind === 'securityHq' || r.kind === 'medicalBay') && <CrewRoomSection w={w} r={r} />}
      {isPlant(r.kind) && <PlantSection w={w} r={r} />}
      {r.kind === 'binStore' && <WasteSection w={w} />}
      {r.kind === 'carPark' && <CarParkSection w={w} />}
      {r.kind === 'generator' && <GeneratorSection w={w} r={r} />}
      {isTowerLink(r.kind) && <TowerLinkSection w={w} r={r} />}
      {(r.kind === 'outrigger' || r.kind === 'windDamper') && <StructureSection w={w} r={r} />}
      <ConditionSection w={w} r={r} />
      {r.status !== 'vacant' && <CleanSection w={w} r={r} />}
      <section class="facts">
        {now && <div><span>Right now</span><b>{now}</b></div>}
        {tenant && r.status !== 'vacant' && tt && <div><span>Tenant</span><b>{tt.name}{tt.hours ? ` · ${fmtH(tt.hours[0])}–${fmtH(tt.hours[1])}` : ''}</b></div>}
        {tenant && r.status === 'vacant' && tt && <div><span>Likely tenant</span><b>{tenantsFor(r.kind).map((x) => x.t.name).join(', ')}</b></div>}
        {isOffice(r.kind) && <div><span>Workers</span><b>{r.occupants.length} · {r.inside ?? 0} in now</b></div>}
        {isHome(r.kind) && <div><span>Residents</span><b>{r.occupants.length} · {r.inside ?? 0} home</b></div>}
        {venue && <div><span>Customers</span><b>{r.customersToday} today · {r.customersYesterday} yesterday</b></div>}
        {venue && <div><span>{r.kind === 'daycare' ? 'Parents in now' : 'Customers in now'}</span><b>{r.inside ?? 0} / {upg.capacity(r)}</b></div>}
        {venue && def.hours && <div><span>Hours</span><b>{def.weekdaysOnly ? 'Mon–Fri ' : ''}{fmtH(def.hours[0])}–{def.hours[1] >= 24 ? 'midnight' : fmtH(def.hours[1])}</b></div>}
        {r.kind === 'carPark' && <div><span>Cars parked</span><b>{r.parked ?? 0} / {upg.capacity(r)}</b></div>}
        {r.kind === 'metro' && train && <div><span>Waiting to arrive</span><b>{train.queue.length} people</b></div>}
        {hotelRoom && <div><span>Sleeps</span><b>{upg.capacity(r)}</b></div>}
        {fnRoom && <div><span>Holds</span><b>{upg.capacity(r)} guests</b></div>}
        {def.rent > 0 && !run && !hotelRoom && <div><span>Rent income</span><b>{r.status === 'vacant' ? '—' : `${money(w.roomIncomePerDay(r))}/day`}</b></div>}
        {run && <div><span>Profit yesterday</span><b class={business.profitOf(r.bizY) < 0 ? 'neg' : ''}>{r.bizY ? money(business.profitOf(r.bizY)) : '—'}</b></div>}
        <div><span>Upkeep</span><b>{dollars(def.upkeep + units.bonus(r, 'upkeep'))}/day</b></div>
      </section>
      {w.canToggleOpen(r) && r.status === 'vacant' && !run && (
        <section>
          <h4>Market</h4>
          <div class="seg">
            <button class={!r.closed ? 'on' : ''} onClick={() => game.setRoomOpen(r.id, true)}>Open for rent</button>
            <button class={r.closed ? 'on' : ''} onClick={() => game.setRoomOpen(r.id, false)}>Not leasing</button>
          </div>
          <p class="small muted">{r.closed ? 'No tenant will move in until you open it.' : 'Tenants can move in whenever they like the place.'}</p>
        </section>
      )}
      {def.rent > 0 && !run && !hotelRoom && <RentSection w={w} r={r} />}
      <UpgradeSection w={w} r={r} />
      <div class="insp-actions">
        {!isHall(r.kind) && (
          <button onClick={() => game.startMove(r.id)} disabled={!!moveBlock} title={moveBlock ?? `Move for ${money(w.moveCost(r))} plus any new floor`}>
            <Icon.move /> Move ({money(w.moveCost(r))})
          </button>
        )}
        <button class="danger" onClick={() => { w.demolishRoom(r.id); audio.play('demolish'); game.select(null); game.showToast(`Demolished — refunded ${money(refund)}`); }}>
          <Icon.demolish /> Demolish (+{money(refund)})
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
  let hallRoom: Room | undefined;
  for (let x = s.x0; x < s.x1; x++) {
    const r = w.roomAt(level, x);
    if (r && isHall(r.kind)) { halls++; hallRoom ??= r; }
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
        {hallRoom && <div><span>Cleanliness</span><b class={cleaning.dirtOf(w, hallRoom) >= CLEANING.NOTICE_FROM ? 'neg' : ''}>{Math.round(100 - cleaning.dirtOf(w, hallRoom))} / 100</b></div>}
        <div><span>Empty tiles</span><b>{empty}</b></div>
        {halls > 0 && <div><span>Lobby tiles</span><b>{halls}</b></div>}
        <div><span>New floor</span><b>{money(tileCost)}/tile{level === 0 ? ` + ${money(ROOMS.lobby.cost)} lobby` : ''}</b></div>
      </section>
      {level === 0 && halls > 0 && <LobbySection w={w} />}
      {level > 0 && <PetFloorSection w={w} level={level} />}
      {level > 0 && halls > 0 && halls === tiles && (
        <p class="small muted">Sky lobbies share the ground-floor lobby's look and features. <button class="link" onClick={() => game.select({ kind: 'strip', level: 0 })}>Open the lobby</button></p>
      )}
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
  const maxCars = def.sharedShafts ? Math.min(def.maxCars, maglevMaxCars(tr.top - tr.bottom)) : def.maxCars;
  const setSpan = (b: number, t: number) => {
    const res = w.setSpan(tr.id, b, t);
    if (!res.ok) game.showToast(res.reason ?? 'Cannot change span');
    else if (res.floorCost) game.showToast(`Built the missing floor for the shaft (${money(res.floorCost)})`);
  };
  const decks = tr.decks ?? 1;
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
          {def.staffOnly && <p class="small muted">Staff only: cleaners, housekeepers, venue staff and emergency crews ride it, which keeps them out of your guest lifts. Staff rooms (Janitor's Room, Linen Room, Maintenance Room, Security Office) can be reached by a Service Lift alone.</p>}
          <section class="facts">
            <div><span>Average wait</span><b class={bank.waitEMA > 35 ? 'neg' : ''}>{durationText(bank.waitEMA)} ({Math.round(bank.waitEMA)}s)</b></div>
            <div><span>Waiting now</span><b>{bank.totalWaiting()} people</b></div>
            <div><span>Riders today</span><b>{bank.servedToday}</b></div>
            <div><span>Capacity</span><b>{def.capacity * decks} per {def.sharedShafts ? 'cabin' : 'car'}{decks === 2 ? ` (${def.capacity} a deck)` : ''}</b></div>
            <div><span>Upkeep</span><b>{money(transportUpkeep(tr))}/day</b></div>
          </section>
          {def.sharedShafts ? (
            <section>
              <h4>Cabins</h4>
              <p class="small muted">The cabins circulate: up the left shaft, across the top, down the right shaft. Each stops only where someone gets off or is waiting to go its way, and empty cabins space themselves out. Ropeless: there are no cables to wear out.</p>
              {bank.cars.some((c) => c.broken) && <div class="facts">{bank.cars.filter((c) => c.broken).map((c) => <div key={c.idx}><span>Cabin {c.idx + 1}</span><b class="neg">Stuck (the others pass it)</b></div>)}</div>}
            </section>
          ) : <section>
            <h4>Condition</h4>
            <div class="facts">
              {bank.cars.map((c) => {
                const wear = liftService.wearOf(tr, c.idx);
                return <div key={c.idx}><span>Car {c.idx + 1}</span><b class={!c.service && (c.broken || wear >= 0.75) ? 'neg' : ''}>{c.broken ? 'Stuck' : c.service ? 'Being serviced' : liftService.condition(wear)} · {Math.round(wear * 100)}% worn</b></div>;
              })}
            </div>
            <p class="small muted">{liftService.rooms(w).length
              ? `Cars wear as they work, and worn cars jam more. Your Maintenance Room's crew services cars over ${Math.round(LIFT_SERVICE.SERVICE_FROM * 100)}% worn from ${clockHour(LIFT_SERVICE.HOURS[0])} to ${clockHour(LIFT_SERVICE.HOURS[1])}.`
              : 'Cars wear as they work, and worn cars jam more. A Maintenance Room (Build → Services) has a crew who would service them at night.'}</p>
          </section>}
          <section>
            <h4>{def.sharedShafts ? 'Number of cabins' : 'Cars'}</h4>
            <div class="stepper">
              <button onClick={() => { const r = w.setCars(tr.id, tr.cars - 1); if (!r.ok) game.showToast(r.reason ?? ''); }} disabled={tr.cars <= 1}>−</button>
              <b>{tr.cars} / {maxCars}</b>
              <button onClick={() => { const r = w.setCars(tr.id, tr.cars + 1); if (!r.ok) game.showToast(r.reason ?? ''); }} disabled={tr.cars >= maxCars}>+</button>
              <span class="muted">{money(def.costPerCar + (decks === 2 ? DOUBLE_DECK.COST_PER_CAR : 0))} per {def.sharedShafts ? 'cabin' : 'car'}</span>
            </div>
          </section>
          {canDoubleDeck(tr.kind) && <DeckSection w={w} tr={tr} />}
          {sharesDepth(def) && <DepthSection w={w} tr={tr} />}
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
      {tr.kind === 'escalator' && <p class="small muted">It runs in the front atrium, in front of the shopfronts, so a shop, café or office can sit right behind it. Tap its moving stairs to select it; tap above or below them for the room behind.</p>}
      {!def.isLift && <section class="facts"><div><span>Time per floor</span><b>{tr.kind === 'escalator' ? `${durationText(BALANCE.ESCALATOR_S)}` : `${durationText(BALANCE.STAIRS_UP_S)} up`}</b></div><div><span>Upkeep</span><b>{money(def.upkeep)}/day</b></div></section>}
      <div class="insp-actions">
        <button class="danger" onClick={() => { w.demolishTransport(tr.id); audio.play('demolish'); game.select(null); }}>
          <Icon.demolish /> Demolish (+{money(tr.builtCost * BALANCE.DEMOLISH_REFUND)})
        </button>
      </div>
    </>
  );
}

/** What a kids' place does, and for the Tower School how many kids it has seats for. */
function KidsPlaceSection({ w, r }: { w: World; r: Room }) {
  const s = kids.seatCount(w);
  const text = r.kind === 'school'
    ? `On school days the kids from family homes within reach come here in the morning and stay until 15:30, instead of trekking to a school in town. ${s.kids ? `${s.kids} kid${s.kids === 1 ? ' lives' : 's live'} within reach, for ${s.seats} seat${s.seats === 1 ? '' : 's'}` : 'No kids live within reach yet'}${s.kids > s.seats ? ': the rest go to school in town (another Tower School adds seats).' : '.'} Shut for the summer holidays.`
    : r.kind === 'kidsClub'
      ? 'Kids whose grown-ups all work outside the tower come here after school (from the Tower School, or back from school in town) and stay until a parent is home. In the summer holidays it runs a day camp on weekdays.'
      : 'Free for the tower\'s kids: after school, at weekends and all through the summer holidays (the Arcade counts too). Families with somewhere to play nearby are happier; without one, kids get bored in the summer holidays.';
  return (
    <section>
      <h4>For kids</h4>
      <p class="small muted">{text}</p>
    </section>
  );
}

/** Lifts that share this one's shafts (one in front of the other), front first. */
function shaftMates(w: World, tr: Transport): Transport[] {
  return [...w.transports.values()]
    .filter((e) => e.id !== tr.id && TRANSPORT[e.kind].isLift && tr.x < e.x + e.w && e.x < tr.x + tr.w && tr.bottom <= e.top && e.bottom <= tr.top)
    .sort((a, b) => depth.firstRow(a) - depth.firstRow(b));
}

/** How deep a lift bank's cars stand (building depth: data/transport.ts DEPTH). */
/** Single or double-deck cars (data/transport.ts DOUBLE_DECK). */
function DeckSection({ w, tr }: { w: World; tr: Transport }) {
  const decks = tr.decks ?? 1;
  const open = progress.has(w, 'doubleDeck');
  const cost = DOUBLE_DECK.COST_PER_CAR * tr.cars;
  const choose = (n: 1 | 2) => { const r = w.setDecks(tr.id, n); if (!r.ok) game.showToast(r.reason ?? ''); };
  return (
    <section>
      <h4>Decks</h4>
      <div class="seg" role="group" aria-label="Single or double-deck cars">
        <button class={decks === 1 ? 'on' : ''} aria-pressed={decks === 1} onClick={() => choose(1)}>Single deck</button>
        <button class={decks === 2 ? 'on' : ''} aria-pressed={decks === 2} disabled={!open && decks === 1} onClick={() => choose(2)}>Double-deck</button>
      </div>
      <p class="small muted">
        {decks === 2
          ? `Each car has two decks: it stops for two floors at once (${levelName(tr.bottom)} and ${levelName(tr.bottom + 1)} together, and so on up), so it makes half the stops and carries twice the people. Back to single cars refunds ${money(cost * BALANCE.DEMOLISH_REFUND)}.`
          : open
            ? `Double-deck cars stop for two floors at once and carry twice the people, in the same shafts. ${money(DOUBLE_DECK.COST_PER_CAR)} a car (${money(cost)} for this bank), and ${money(DOUBLE_DECK.UPKEEP_PER_CAR)} more upkeep a car each day.`
            : `Double-deck cars open at ★${DOUBLE_DECK.STAR}: each stops for two floors at once and carries twice the people, in the same shafts.`}
      </p>
    </section>
  );
}

function DepthSection({ w, tr }: { w: World; tr: Transport }) {
  const def = TRANSPORT[tr.kind];
  const z0 = depth.firstRow(tr), max = depth.maxRows(tr), set = depth.depthSetting(tr), used = depth.rowsUsed(tr);
  const mates = shaftMates(w, tr);
  const m = (tiles: number) => `${tiles * BALANCE.TILE_M} m`;
  const choose = (n: number) => { const r = w.setRows(tr.id, n); if (!r.ok) game.showToast(r.reason ?? ''); };
  const freeBehind = z0 + used < DEPTH.ROWS && !mates.some((e) => depth.firstRow(e) > z0);
  return (
    <section>
      <h4>Depth</h4>
      <div class="seg" role="group" aria-label="How deep the cars stand">
        {Array.from({ length: DEPTH.ROWS }, (_, i) => i + 1).map((n) => (
          <button class={set === n ? 'on' : ''} aria-pressed={set === n} disabled={n > max} onClick={() => choose(n)}>{n} deep</button>
        ))}
      </div>
      <p class="small muted">
        {used > 1
          ? `Its ${tr.cars} cars stand ${used} deep, one behind another, so the bank is ${m(tr.w)} wide instead of ${m(def.tiles * tr.cars)}.`
          : set > 1
            ? `Add cars and they'll stand behind this one (up to ${set} deep) before the bank gets any wider.`
            : 'Its cars stand side by side. Choose 2 or 3 deep and they stand one behind another, so the bank takes less room.'}
        {z0 > 0 ? ` It stands in the ${depth.rowName(z0)} row, behind the lift in front.` : ''}
        {freeBehind ? ' Another lift can stand in the rows behind: build it on top of this one.' : ''}
        {tr.cars > used && used === DEPTH.ROWS ? ` A shaft fits ${DEPTH.ROWS} cars one behind another (the tower is 8 m deep), so cars beyond that start a new shaft beside it.${canDoubleDeck(tr.kind) && (tr.decks ?? 1) === 1 ? ' To carry more people without widening, switch to double-deck cars.' : ''}` : ''}
      </p>
      {mates.length > 0 && (
        <ul class="breakdown small">
          {mates.map((e) => (
            <li><span>{depth.firstRow(e) < z0 ? 'In front' : 'Behind'}: {TRANSPORT[e.kind].name} ({levelName(e.bottom)}–{levelName(e.top)})</span><button class="link" onClick={() => game.select({ kind: 'transport', id: e.id })}>Show</button></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function activity(w: World, p: Person): string {
  const a = p.ag;
  if (a) {
    const dest = a.dest.kind === 'room' ? w.rooms.get(a.dest.roomId) : undefined;
    const to = dest ? `${ROOMS[dest.kind].name} (${levelName(dest.level)})` : a.dest.kind === 'exit' ? (a.dest.via === 'car' ? 'their car' : a.dest.via === 'metro' ? 'the metro' : a.dest.via === 'drone' ? 'an air taxi' : 'the street') : '…';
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
      if (r.id === p.work) return p.kind === 'attendee' ? 'At the event' : 'At work';
      if (r.id === p.home) return p.kind === 'guest' ? 'In their room' : 'At home';
      if (r.kind === 'frontDesk' && p.kind === 'guest') return p.home !== undefined ? 'Checking in at the Front Desk' : 'Checking out';
      return `At ${ROOMS[r.kind].name} (${levelName(r.level)})`;
    }
  }
  if (p.pending?.startsWith('metro')) return 'On the metro, arriving soon';
  if (p.pending === 'droneVisit') return 'In an air taxi, landing soon';
  return 'Away from the tower';
}

/** "2 more nights" / "leaves tomorrow" for a hotel guest. */
function guestNights(w: World, p: Person): string {
  const n = (p.until ?? 0) - Math.floor(w.t / w.dayLength());
  return n <= 0 ? 'leaving today' : n === 1 ? 'leaves tomorrow' : `${n} more nights`;
}

function PersonView({ w, p }: { w: World; p: Person }) {
  const home = p.home !== undefined ? w.rooms.get(p.home) : undefined;
  const work = p.work !== undefined ? w.rooms.get(p.work) : undefined;
  const base = work ?? home;
  const job = p.kind === 'staff' && p.job !== undefined ? w.staff.get(p.job) : undefined;
  const kind = p.crew ? crewTitle(p) : p.critic ? `Mystery shopper${w.critic ? ` · ${w.critic.paper}` : ''}` : p.kind === 'staff' ? `${job && work ? (business.role(work, job.role)?.name ?? 'Staff') : 'Staff'} at ${work ? `${ROOMS[work.kind].name}, ${levelName(work.level)}` : '—'}`
    : p.kind === 'cleaner' ? (p.contract ? (p.house ? 'Contract housekeeper' : 'Contract cleaner') : `${p.house ? 'Housekeeper' : 'Cleaner'}, based at ${work ? levelName(work.level) : '—'}`)
    : p.kind === 'guest' ? (home ? `Hotel guest · ${ROOMS[home.kind].name}, ${levelName(home.level)} · ${guestNights(w, p)}` : 'Hotel guest · checking out')
    : p.kind === 'attendee' ? attendeeLabel(w, p.fn)
    : p.kind === 'worker' ? `Works at ${work ? `${ROOMS[work.kind].name}, ${levelName(work.level)}` : '—'}` : p.kind === 'resident' ? `Lives at ${home ? `${levelName(home.level)}` : '—'}${p.commuter ? ' · commutes out' : ''}` : 'Visitor';
  const waited = p.ag ? p.ag.waited + (p.ag.phase === 'wait' ? w.t - p.ag.waitSince : 0) : 0;
  return (
    <>
      <div class="insp-head">
        <div>
          <div class="insp-title">{p.name}</div>
          <div class="insp-sub">{kind}</div>
        </div>
        <span class="pill">{p.mode === 'car' ? '🚗 Drives' : p.mode === 'metro' ? '🚇 Metro' : p.mode === 'drone' ? '🚁 Air taxi' : '🚶 Walks'}</span>
      </div>
      <section class="facts">
        <div><span>Now</span><b>{personNow(w, p)}</b></div>
        {p.ag && <div><span>This trip</span><b>{durationText(w.t - p.ag.startT)} · waited {Math.round(waited)}s</b></div>}
      </section>
      {p.critic && w.critic && <CriticNotes w={w} />}
      <section>
        <h4>Calm</h4>
        <Bar value={100 - p.stress} label="calm" />
      </section>
      <div class="insp-actions">
        <button onClick={() => game.follow(game.following === p.id ? null : p.id)} class={game.following === p.id ? 'on' : ''}><Icon.follow /> {game.following === p.id ? 'Following' : 'Follow'}</button>
        {base && <button onClick={() => { game.focusOn(base.level, base.x + base.w / 2); game.select({ kind: 'room', id: base.id }); }}>{p.kind === 'worker' ? 'Show office' : work ? 'Show workplace' : p.kind === 'guest' ? 'Show room' : 'Show home'}</button>}
      </div>
    </>
  );
}

/** What the mystery shopper has noticed so far. */
function CriticNotes({ w }: { w: World }) {
  const notes = [...new Set((w.critic?.notes ?? []).filter((n) => n.bubble).map((n) => n.bubble))].slice(-6).reverse();
  return (
    <section>
      <h4>Notes so far</h4>
      {notes.length ? <ul class="critic-notes">{notes.map((b) => <li>{b}</li>)}</ul> : <p class="muted small">Nothing yet. They're just getting started.</p>}
      <p class="muted small">They'll write it all up when they leave.</p>
    </section>
  );
}

/** "Fire brigade", "Maintenance crew", "Police"… */
function crewTitle(p: Person): string {
  const n = CREWS[p.crew!].name.replace(/^(the|your) /, '');
  return n.charAt(0).toUpperCase() + n.slice(1);
}

function personNow(w: World, p: Person): string {
  if (p.kind === 'cleaner') { const a = cleaning.activity(w, p); if (a) return a; }
  if (p.kind === 'responder') { const a = emergencies.activity(w, p); if (a) return a; }
  return activity(w, p);
}

export function Inspector() {
  const g = useGame(['tick', 'select', 'world', 'placement']);
  const swipe = useSwipeDown(() => g.select(null));
  const sel = g.selection;
  const w = g.world;
  if (!sel) return null;
  // on phones the sheet would cover the floor and its ✓ bar while a resize waits for confirmation
  if (g.pendingConfirm && g.placement?.resize) return null;
  let body: preact.JSX.Element | null = null;
  if (sel.kind === 'room') { const r = w.rooms.get(sel.id); if (r) body = <RoomView key={r.id} w={w} r={r} />; }
  if (sel.kind === 'transport') { const t = w.transports.get(sel.id); if (t) body = <TransportView w={w} tr={t} />; }
  if (sel.kind === 'person') { const p = w.persons.get(sel.id); if (p) body = <PersonView w={w} p={p} />; }
  if (sel.kind === 'strip') body = <StripView w={w} level={sel.level} />;
  if (!body) return null;
  void MIN;
  return (
    <aside class={`inspector panel ${sel.kind === 'strip' ? 'compact' : ''}`} aria-label="Inspector">
      <div class="grab" aria-hidden="true" {...swipe} />
      <button class="x" onClick={() => g.select(null)} aria-label="Close"><Icon.close /></button>
      {body}
    </aside>
  );
}
