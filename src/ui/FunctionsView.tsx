/**
 * The Conference Room and Ballroom in the UI: today's event, the bookings calendar, the price
 * level, what organisers think of the room, and how past events went.
 */
import { FUNCTIONS, type FunctionType } from '../data/functions';
import * as functions from '../sim/functions';
import * as hotel from '../sim/hotel';
import { dayOf, hourOf } from '../sim/time';
import type { RentTier, Room } from '../sim/types';
import type { World } from '../sim/world';
import { money } from './hooks';
import { Bar } from './Meter';

/** The status pill for a function room. */
export function functionPill(w: World, r: Room): { t: string; c: string } {
  if (functions.current(w, r)) return { t: 'Event on now', c: 'good' };
  const today = functions.onDay(w, r.id, dayOf(w.t));
  if (today && today.status === 'booked') return { t: 'Event later today', c: 'good' };
  if (r.closed) return { t: 'Not taking bookings', c: 'mid' };
  const n = functions.upcoming(w, r.id).length;
  return n ? { t: `${n} booked`, c: 'good' } : { t: 'No bookings yet', c: 'mid' };
}

const T = functions.timeText;
const emojiOf = (id: string) => functions.typeOf(id)?.emoji ?? '📅';

/** A typical event for the price examples: training days and weddings. */
function example(r: Room): { t: FunctionType; guests: number } {
  const t = functions.typeOf({ ballroom: 'wedding', expoHall: 'tradeFair', skyArena: 'concert' }[r.kind as string] ?? 'training')!;
  return { t, guests: Math.round((t.guests[0] + t.guests[1]) / 2) };
}

export function FunctionRoomSection({ w, r }: { w: World; r: Room }) {
  const now = functions.current(w, r);
  const today = functions.onDay(w, r.id, dayOf(w.t));
  const later = functions.upcoming(w, r.id).filter((b) => b !== today);
  const ap = functions.appeal(w, r);
  const week = functions.perWeek(w, r);
  const past = functions.history(w, r.id).slice(0, 5);
  const ex = example(r);
  const h = hourOf(w.t);
  const rating = w.functions.rating;
  return (
    <>
      <section>
        {now ? (
          <>
            <h4>{emojiOf(now.type)} {now.name}</h4>
            <p class="small">{functions.typeOf(now.type)?.name} · {T(now.start)}–{T(now.end)} · {h < now.start
              ? `guests arriving (${now.here ?? 0} of ${now.guests} here)`
              : `${r.inside ?? 0} of ${now.guests} guests here`}</p>
            <p class="small muted">Paid {money(now.fee)}. Guests who wait a long time for the lifts, or never make it, mark the event down.</p>
          </>
        ) : today && today.status === 'booked' ? (
          <>
            <h4>Later today: {emojiOf(today.type)} {today.name}</h4>
            <p class="small">{T(today.start)}–{T(today.end)} · {today.guests} guests · {money(today.fee)}</p>
          </>
        ) : (
          <h4>Nothing on today</h4>
        )}
      </section>
      <section>
        <h4>Coming up</h4>
        {later.length ? (
          <ul class="breakdown">
            {later.map((b) => (
              <li><span>{functions.dayLabel(w, b.day)} {T(b.start)} · {emojiOf(b.type)} {b.name}{b.deal ? ' (deal)' : ''}</span><b>{b.guests} · {money(b.fee)}</b></li>
            ))}
          </ul>
        ) : (
          <p class="small muted">{r.closed ? 'Not taking bookings.' : `No bookings yet. Organisers book up to a week ahead, each morning. At this appeal, expect about ${week < 0.5 ? 'less than one event' : `${Math.round(week)} event${Math.round(week) === 1 ? '' : 's'}`} a week.`}</p>
        )}
        <div class="seg">
          <button class={!r.closed ? 'on' : ''} aria-pressed={!r.closed} onClick={() => { delete r.closed; w.stateVersion++; w.emit('changed'); }}>Taking bookings</button>
          <button class={r.closed ? 'on' : ''} aria-pressed={!!r.closed} onClick={() => { r.closed = true; w.stateVersion++; w.emit('changed'); }}>Closed</button>
        </div>
        {r.closed && later.length > 0 && <p class="small muted">Events already booked still go ahead.</p>}
      </section>
      <section>
        <h4>Price level</h4>
        <div class="seg tiers" role="group" aria-label="Price level">
          {FUNCTIONS.RATES.map((x, i) => (
            <button class={r.tier === i ? 'on' : ''} onClick={() => w.setTier(r.id, i as RentTier)} aria-pressed={r.tier === i}>
              <span>{x.name}</span><small>{money(Math.round((ex.guests * ex.t.fee * x.price) / 10) * 10)}</small>
            </button>
          ))}
        </div>
        <p class="small muted">Prices for a {ex.t.name.toLowerCase()} of {ex.guests}. Higher prices mean fewer bookings and pickier organisers; bookings already made keep their price. Catering costs {Math.round(FUNCTIONS.CATERING_SHARE * 100)}% of each fee.</p>
      </section>
      <section>
        <h4>Appeal to organisers</h4>
        <Bar value={ap.total} label="appeal" />
        <ul class="breakdown">
          {ap.parts.map((p) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : p.value > 0 && p.label !== 'Base' ? 'pos' : ''}>{p.value > 0 && p.label !== 'Base' ? '+' : ''}{p.value}</b></li>)}
        </ul>
        <ul class="breakdown amen">
          {functions.amenityLines(w, r).filter((l) => l.want >= 0.5).map((l) => (
            <li><span>{l.label}{l.want >= 0.8 ? ' ★' : ''}</span><b class={l.have >= 1 ? 'pos' : l.have <= 0 ? 'neg' : ''}>{l.have >= 1 ? 'Nearby' : l.have > 0.5 ? 'A short trip' : l.have > 0 ? 'A long trip' : 'None near'}</b></li>
          ))}
        </ul>
        <p class="small muted">{r.kind === 'expoHall' ? 'Visitors drift in and out all day, so the lifts stay busy rather than swamped.' : r.kind === 'skyArena' ? 'Hundreds of fans arrive in the hour before the show and leave together at the end: you\'ll need express lifts or several banks.' : 'Guests arrive all at once, about an hour before the start: make sure your lifts (or stairs and escalators) can cope.'} {r.kind === 'ballroom' ? 'Weddings and galas fill weekends; conferences fill weekdays.' : r.kind === 'skyArena' ? 'Shows fill Friday and Saturday nights. Promoters sometimes offer a date.' : r.kind === 'expoHall' ? 'Trade fairs fill weekdays, fan expos and art fairs weekends.' : 'Most bookings are on weekdays.'} {hotel.hotelRooms(w).length ? 'Some guests stay over in your hotel.' : 'With a hotel, some guests would stay over.'}</p>
      </section>
      <section>
        <h4>Past events</h4>
        {past.length ? (
          <ul class="breakdown">
            {past.map((b) => <li><span>{functions.dayLabel(w, b.day)} · {emojiOf(b.type)} {b.name}</span><b class={(b.score ?? 0) >= 65 ? 'pos' : (b.score ?? 0) < 45 ? 'neg' : ''}>{functions.scoreWord(b.score ?? 0)}</b></li>)}
          </ul>
        ) : <p class="small muted">None yet.</p>}
        <p class="small muted">Organisers' rating: {hotel.ratingStars(rating).toFixed(1)}★{w.functions.held ? ` from ${w.functions.held} event${w.functions.held === 1 ? '' : 's'}` : ' (no events yet)'}. Good events bring more bookings.</p>
      </section>
    </>
  );
}

/** For the Inspector: "Guest at the Okafor–Tanaka wedding". */
export function attendeeLabel(w: World, fn: number | undefined): string {
  const b = functions.bookingById(w, fn);
  return b ? `Event guest · ${b.name}` : 'Event guest';
}

