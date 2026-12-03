/**
 * The hotel in the UI: a hotel room (its guests, nightly rate and what guests think of it), the
 * Front Desk (the line, and the whole hotel's numbers), and contract housekeepers for the
 * Cleaning panel. In-house housekeepers are hired from the Linen Room (see CleaningView).
 */
import * as progress from '../sim/progress';
import { HOTEL } from '../data/hotel';
import { ROOMS } from '../data/rooms';
import { CLEANING } from '../data/cleaning';
import * as hotel from '../sim/hotel';
import * as functions from '../sim/functions';
import * as cleaning from '../sim/cleaning';
import { dayOf } from '../sim/time';
import type { RentTier, Room, ShiftId } from '../sim/types';
import type { World } from '../sim/world';
import { game } from '../game';
import { money } from './hooks';
import { Bar } from './Meter';
import { cents } from './BusinessView';

const STATE: Record<hotel.RoomState, { t: string; c: string }> = {
  guests: { t: 'Guests staying', c: 'good' },
  arriving: { t: 'Guests on the way', c: 'good' },
  ready: { t: 'Ready for guests', c: 'mid' },
  makeUp: { t: 'Needs making up', c: 'bad' },
  closed: { t: 'Not taking bookings', c: 'mid' },
};

/** The status pill for a hotel room. */
export function hotelPill(r: Room): { t: string; c: string } {
  return STATE[hotel.stateOf(r)];
}

function nearWord(have: number): string {
  return have >= 1 ? 'Nearby' : have > 0.5 ? 'A short trip' : have > 0 ? 'A long trip' : 'None near';
}

/** A hotel room: who's staying, the nightly rate, and why guests do or don't book it. */
export function HotelRoomSection({ w, r }: { w: World; r: Room }) {
  const ap = hotel.appeal(w, r);
  const state = hotel.stateOf(r);
  const today = dayOf(w.t);
  const party = r.occupants.map((pid) => w.persons.get(pid)).filter((p) => !!p);
  const nights = party[0]?.until !== undefined ? party[0].until - today : 0;
  const desk = hotel.frontDesks(w).length > 0;
  const occ = hotel.occupancy(w, r, ap.total);
  const maker = state === 'makeUp' ? [...w.cleanerPids].map((pid) => w.persons.get(pid)).find((p) => p?.house && p.task === r.id) : undefined;
  const rate = HOTEL.RATES[r.tier];
  const events = functions.hotelBoost(w) > 0 ? functions.todays(w) : [];
  return (
    <>
      <section>
        {state === 'guests' || state === 'arriving' ? (
          <>
            <h4>{party.length} guest{party.length === 1 ? '' : 's'} · {nights <= 0 ? 'leaving this morning' : `${nights} more night${nights === 1 ? '' : 's'}`}</h4>
            <p class="small">{party.map((p) => (
              <button class="link" onClick={() => game.follow(p.id)}>{p.name}</button>
            )).reduce<preact.JSX.Element[]>((a, el, i) => (i ? [...a, <span>, </span>, el] : [el]), [])}</p>
            {state === 'arriving' && <p class="small muted">Booked for tonight. They check in at the Front Desk when they arrive (and pay for the stay then).</p>}
          </>
        ) : state === 'makeUp' ? (
          <>
            <h4>Needs making up</h4>
            <p class="small muted">{maker ? `${maker.contract ? 'A contract housekeeper' : maker.name} is ${maker.where === 'room' && maker.roomId === r.id ? 'making it up now' : 'on the way'}.`
              : hotel.hasHousekeeping(w) ? 'Waiting for a housekeeper. It can\'t be booked until it\'s made up.'
              : 'Nobody does housekeeping yet. Build a Linen Room and hire housekeepers, or book contract housekeepers in the Cleaning panel.'}</p>
          </>
        ) : !desk ? (
          <div class="callout warn">No Front Desk: guests can't check in. Build one on the ground floor or a sky lobby floor (Build → Hotel).</div>
        ) : (
          <>
            <h4>{state === 'closed' ? 'Not taking bookings' : 'Ready for guests'}</h4>
            <p class="small muted">{state === 'closed' ? 'Nobody will book it until you open it again.' : `Rooms are booked in the afternoon. Chance of guests tonight: about ${Math.round(occ * 100)}%.`}
              {state !== 'closed' && events.length > 0 && ` Guests at ${events.length === 1 ? `the ${events[0].name}` : `today's ${events.length} events`} are booking rooms too.`}</p>
          </>
        )}
        <div class="seg">
          <button class={!r.closed ? 'on' : ''} aria-pressed={!r.closed} onClick={() => { delete r.closed; w.stateVersion++; w.emit('changed'); }}>Taking bookings</button>
          <button class={r.closed ? 'on' : ''} aria-pressed={!!r.closed} onClick={() => { r.closed = true; w.stateVersion++; w.emit('changed'); }}>Closed</button>
        </div>
      </section>
      <section>
        <h4>Nightly rate · {money(hotel.nightlyRate(r))}</h4>
        <div class="seg tiers" role="group" aria-label="Nightly rate">
          {HOTEL.RATES.map((x, i) => (
            <button class={r.tier === i ? 'on' : ''} onClick={() => w.setTier(r.id, i as RentTier)} aria-pressed={r.tier === i}>
              <span>{x.name}</span><small>{money(Math.round(ROOMS[r.kind].rent * x.price))}</small>
            </button>
          ))}
        </div>
        <p class="small muted">
          {r.tier === 1 ? 'The going rate.' : `${rate.price > 1 ? '+' : '−'}${Math.round(Math.abs(rate.price - 1) * 100)}% a night: ${rate.demand > 1 ? 'more' : 'fewer'} bookings (×${rate.demand}), appeal ${rate.appeal > 0 ? '+' : ''}${rate.appeal}.`}
          {' '}A popular hotel that fills up anyway earns more at High or Premium. Guests pay for the whole stay at check-in.
        </p>
      </section>
      <section>
        <h4>Appeal to guests</h4>
        <Bar value={ap.total} label="appeal" />
        <ul class="breakdown">
          {ap.parts.map((p) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : p.value > 0 && p.label !== 'Base' ? 'pos' : ''}>{p.value > 0 && p.label !== 'Base' ? '+' : ''}{p.value}</b></li>)}
        </ul>
        <ul class="breakdown amen">
          {hotel.amenityLines(w, r).filter((l) => l.want >= 0.5).map((l) => (
            <li><span>{l.label}{l.want >= 0.8 ? ' ★' : ''}</span><b class={l.have >= 1 ? 'pos' : l.have <= 0 ? 'neg' : ''}>{nearWord(l.have)}</b></li>
          ))}
        </ul>
        <p class="small muted">Higher appeal means more bookings. Guests love height and a restaurant or bar a short trip away, and hate noise, lift waits and a queue at the Front Desk.</p>
      </section>
    </>
  );
}

/** The Front Desk: who's in line, and how the whole hotel is doing. */
export function FrontDeskSection({ w, r }: { w: World; r: Room }) {
  const s = hotel.summary(w);
  const line = hotel.lineLength(w, r.id);
  return (
    <section>
      <h4>Your hotel</h4>
      <section class="facts">
        <div><span>In line now</span><b>{line} guest{line === 1 ? '' : 's'}</b></div>
        <div><span>Check-in wait lately</span><b class={hotel.deskPenalty(w) > 0 ? 'neg' : ''}>{Math.round(w.hotel.deskWait)} min</b></div>
        <div><span>Hotel rooms</span><b>{s.rooms}</b></div>
        <div><span>Taken tonight</span><b>{s.taken} / {s.rooms}</b></div>
        <div><span>Guests staying</span><b>{s.guests}</b></div>
        <div><span>Waiting to be made up</span><b class={s.unmade && !hotel.hasHousekeeping(w) ? 'neg' : ''}>{s.unmade}</b></div>
        <div><span>Guest rating</span><b>{hotel.ratingStars(s.rating).toFixed(1)}★{s.stays ? ` from ${s.stays} stay${s.stays === 1 ? '' : 's'}` : ' (no stays yet)'}</b></div>
        <div><span>Room takings yesterday</span><b>{money(s.revenueYesterday)}</b></div>
      </section>
      <p class="small muted">Two clerks check guests in, about {HOTEL.CHECK_IN_MIN} minutes each. If the line gets long, guests like the hotel less: add another Front Desk, or one on a sky lobby floor nearer the rooms.</p>
    </section>
  );
}

const ShiftPick = ({ value, onPick, label }: { value: ShiftId; onPick: (s: ShiftId) => void; label: string }) => (
  <div class="seg shifts" role="group" aria-label={label}>
    {CLEANING.SHIFTS.map((s) => <button class={value === s.id ? 'on' : ''} aria-pressed={value === s.id} onClick={() => onPick(s.id)}>{s.name}</button>)}
  </div>
);

/** For the Cleaning panel: hotel rooms waiting to be made up, and contract housekeepers. */
export function HousekeepingSection({ w }: { w: World }) {
  const rooms = hotel.hotelRooms(w);
  if (!rooms.length && !progress.unlocked(w, 'frontDesk')) return null;
  const unmade = rooms.filter(hotel.needsMakeUp).length;
  const inHouse = [...w.cleaners.values()].filter((c) => w.rooms.get(c.roomId)?.kind === 'linenRoom');
  const c = w.hkContract;
  return (
    <section>
      <h4>Housekeeping</h4>
      <p class="small">{rooms.length ? `${unmade} of ${rooms.length} hotel room${rooms.length === 1 ? '' : 's'} waiting to be made up.` : 'No hotel rooms yet.'} {inHouse.length ? `${inHouse.length} in-house housekeeper${inHouse.length === 1 ? '' : 's'}.` : `Build a Linen Room (Build → Hotel) to hire your own at ${cents(HOTEL.WAGE)}/h.`}</p>
      <p class="small muted">Contract housekeepers cost {cents(HOTEL.CONTRACT_RATE)}/h each. Guests check out in the morning and new ones book in the afternoon, so the early shift suits most hotels.</p>
      <div class="stepper">
        <button onClick={() => cleaning.setContract(w, c.count - 1, undefined, true)} disabled={c.count <= 0} aria-label="Fewer contract housekeepers">−</button>
        <b>{c.count}</b>
        <button onClick={() => cleaning.setContract(w, c.count + 1, undefined, true)} disabled={c.count >= HOTEL.CONTRACT_MAX} aria-label="More contract housekeepers">+</button>
        <span class="muted">{c.count ? `${money(c.count * HOTEL.CONTRACT_RATE * 8)} a day` : 'none booked'}</span>
      </div>
      <ShiftPick value={c.shift} label="Contract housekeepers' shift" onPick={(s) => cleaning.setContract(w, c.count, s, true)} />
    </section>
  );
}
