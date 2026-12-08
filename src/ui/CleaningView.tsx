/**
 * Cleaning in the UI: a room's cleanliness, the Janitor's Room (hire in-house cleaners and pick
 * their shifts), and the Cleaning panel (how clean the tower is, contract cleaners by the hour).
 */
import { CLEANING, getsDirty, shiftDef } from '../data/cleaning';
import { HOTEL } from '../data/hotel';
import { HousekeepingSection } from './HotelView';
import { isHall } from '../data/rooms';
import * as cleaning from '../sim/cleaning';
import type { Room, ShiftId } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money, useGame } from './hooks';
import { Bar } from './Meter';
import { cents } from './BusinessView';

function cleanWord(d: number): string {
  return d < 10 ? 'Spotless' : d < CLEANING.NOTICE_FROM ? 'Clean' : d < 50 ? 'Needs a clean' : d < 75 ? 'Dirty' : 'Filthy';
}

/** Cleanliness of one room (or the lobby on this floor). */
export function CleanSection({ w, r }: { w: World; r: Room }) {
  useGame(['tick']);
  if (!getsDirty(r.kind)) return null;
  const d = cleaning.dirtOf(w, r);
  const who = cleaning.cleanerOn(w, r);
  const whoName = who ? (who.callout !== undefined ? 'A cleaner from a cleaning firm' : who.contract ? 'A contract cleaner' : who.name) : '';
  const comingIn = who && who.where === 'outside';
  // "Clean now" if someone's on shift, else "Call a cleaner"
  const nowWhy = cleaning.cannotCleanNow(w, r), callWhy = cleaning.cannotCallOut(w, r);
  const offer = !who && d >= CLEANING.NOW_FROM;
  const send = (call: boolean) => {
    const res = call ? cleaning.callOut(w, r) : cleaning.cleanNow(w, r);
    game.showToast(res.ok ? res.text : res.reason);
    if (res.ok) audio.play('click');
  };
  return (
    <section>
      <h4>Cleanliness · {cleanWord(d)}</h4>
      <Bar value={100 - d} label="cleanliness" />
      <p class="small muted">
        {who ? `${whoName} is ${who.where === 'room' && who.roomId !== undefined && w.rooms.get(who.roomId)?.level === r.level ? 'cleaning it now' : comingIn ? 'on the way in' : 'on the way'}.`
          : d >= CLEANING.NOTICE_FROM ? 'People are starting to notice. Hire cleaners from a Janitor\'s Room, or book contract cleaners in the Cleaning panel.'
          : isHall(r.kind) ? 'Lobbies get dirty with foot traffic.' : 'Gets dirty with use. Cleaners come by when it needs it.'}
      </p>
      {offer && (nowWhy === 'Nobody is on shift'
        ? <button class="wide" onClick={() => send(true)} disabled={!!callWhy} title={callWhy ?? undefined}>Call a cleaner ({money(CLEANING.CALL_OUT_FEE)})</button>
        : <button class="wide" onClick={() => send(false)} disabled={!!nowWhy} title={nowWhy ?? undefined}>Clean now</button>)}
      {offer && nowWhy === 'Nobody is on shift' && <p class="small muted">Nobody's on shift, so a cleaning firm sends someone for this one job.</p>}
    </section>
  );
}

const ShiftPick = ({ value, onPick, label }: { value: ShiftId; onPick: (s: ShiftId) => void; label: string }) => (
  <div class="seg shifts" role="group" aria-label={label}>
    {CLEANING.SHIFTS.map((s) => <button class={value === s.id ? 'on' : ''} aria-pressed={value === s.id} onClick={() => onPick(s.id)}>{s.name}</button>)}
  </div>
);

/** A Janitor's Room (in-house cleaners) or a Linen Room (in-house housekeepers). */
export function JanitorSection({ w, r }: { w: World; r: Room }) {
  const team = cleaning.cleanersOf(w, r.id);
  const house = r.kind === 'linenRoom';
  const max = house ? HOTEL.PER_ROOM : CLEANING.PER_ROOM;
  const job = house ? 'housekeeper' : 'cleaner';
  const hire = (shift: ShiftId) => {
    const c = cleaning.hireCleaner(w, r.id, shift);
    if (typeof c === 'string') { game.showToast(c); return; }
    audio.play('moveIn');
    game.showToast(`${c.name} joined as a ${job} (${shiftDef(shift).name}).`);
  };
  return (
    <section>
      <div class="role-head"><h4>{house ? 'Housekeepers' : 'Cleaners'}</h4><span class="small muted">{team.length} / {max}</span></div>
      <p class="small muted">{house
        ? `In-house housekeepers cost ${cents(HOTEL.WAGE)}/h on shift, against ${cents(HOTEL.CONTRACT_RATE)}/h for contract ones. They make up hotel rooms after guests check out; the early shift catches the morning check-outs.`
        : `In-house cleaners cost ${cents(CLEANING.WAGE)}/h on shift, against ${cents(CLEANING.CONTRACT_RATE)}/h for contract cleaners. Night shifts clean while offices and shops are empty.`}</p>
      {team.map((c) => {
        const p = c.personId !== undefined ? w.persons.get(c.personId) : undefined;
        const doing = p ? cleaning.activity(w, p) ?? (p.where === 'outside' ? 'Off shift' : p.where === 'room' && p.roomId === r.id ? 'Waiting for work' : 'On the way') : 'Off shift';
        return (
          <div class="staff">
            <div class="staff-top"><b>{c.name}</b><span class="small muted" style={{ marginLeft: 'auto' }}>{doing}</span></div>
            <ShiftPick value={c.shift} label={`${c.name}'s shift`} onPick={(s) => cleaning.setShift(w, c.id, s)} />
            <div class="staff-row">
              <span class="small muted">{cents(c.wage)}/h · {money(c.wage * 8)} a shift</span>
              <button class="danger" style={{ marginLeft: 'auto' }} onClick={() => { cleaning.fireCleaner(w, c.id); game.showToast(`${c.name} was let go (${money(c.wage * CLEANING.SEVERANCE_HOURS)} severance).`); }}>
                Let go ({money(c.wage * CLEANING.SEVERANCE_HOURS)})
              </button>
            </div>
          </div>
        );
      })}
      {team.length < max && (
        <div class="row">
          <span class="small muted">Hire for:</span>
          {CLEANING.SHIFTS.map((s) => <button onClick={() => hire(s.id)}>+ {s.name.split(' ')[0]}</button>)}
        </div>
      )}
    </section>
  );
}

/** The Cleaning panel: how clean the tower is, who cleans it, and contract cleaners. */
export function CleaningPanel() {
  const g = useGame(['tick']);
  const w = g.world;
  const avg = cleaning.averageDirt(w);
  const places = cleaning.dirtyPlaces(w).slice(0, 6);
  const inHouse = [...w.cleaners.values()].filter((x) => w.rooms.get(x.roomId)?.kind === 'janitor');
  const rooms = [...w.rooms.values()].filter((r) => r.kind === 'janitor');
  const byShift = CLEANING.SHIFTS.map((s) => ({ s, n: inHouse.filter((c) => c.shift === s.id).length }));
  const c = w.contract;
  const housekeepers = [...w.cleaners.values()].filter((x) => w.rooms.get(x.roomId)?.kind === 'linenRoom');
  const housekeeping = housekeepers.reduce((t, x) => t + x.wage * 8, 0) + w.hkContract.count * HOTEL.CONTRACT_RATE * 8;
  const perDay = inHouse.reduce((t, x) => t + x.wage * 8, 0) + c.count * CLEANING.CONTRACT_RATE * 8;
  return (
    <div class="panel-body">
      <section>
        <h4>Tower cleanliness · {cleanWord(avg)}</h4>
        <Bar value={100 - avg} label="tower cleanliness" />
        {places.length > 0 ? (
          <ul class="breakdown">
            {places.map((p) => (
              <li><button class="link" onClick={() => game.focusOn(p.level, p.x)}>{p.label}, {levelName(p.level)}</button><b class={p.dirt >= CLEANING.NOTICE_FROM ? 'neg' : ''}>{cleanWord(p.dirt)}</b></li>
            ))}
          </ul>
        ) : <p class="small muted">Nothing needs cleaning yet.</p>}
      </section>
      <section>
        <h4>In-house cleaners</h4>
        {rooms.length ? (
          <p class="small">{inHouse.length} cleaner{inHouse.length === 1 ? '' : 's'} in {rooms.length} Janitor's Room{rooms.length === 1 ? '' : 's'}{inHouse.length ? `: ${byShift.filter((x) => x.n).map((x) => `${x.n} ${x.s.name.split(' ')[0].toLowerCase()}`).join(', ')}` : ''}. Hire more by selecting a Janitor's Room.</p>
        ) : <p class="small muted">Build a Janitor's Room (Build → Services) to hire your own cleaners at {cents(CLEANING.WAGE)}/h.</p>}
      </section>
      <section>
        <h4>Contract cleaners</h4>
        <p class="small muted">Booked from an agency at {cents(CLEANING.CONTRACT_RATE)}/h each for every hour of their shift.</p>
        <div class="stepper">
          <button onClick={() => cleaning.setContract(w, c.count - 1)} disabled={c.count <= 0} aria-label="Fewer contract cleaners">−</button>
          <b>{c.count}</b>
          <button onClick={() => cleaning.setContract(w, c.count + 1)} disabled={c.count >= CLEANING.CONTRACT_MAX} aria-label="More contract cleaners">+</button>
          <span class="muted">{c.count ? `${money(c.count * CLEANING.CONTRACT_RATE * 8)} a day` : 'none booked'}</span>
        </div>
        <ShiftPick value={c.shift} label="Contract shift" onPick={(s) => cleaning.setContract(w, c.count, s)} />
      </section>
      <HousekeepingSection w={w} />
      <p class="small muted">Cleaning costs about {money(perDay)} a day{housekeeping ? `, housekeeping ${money(housekeeping)}` : ''}. Dirty offices and shops lose tenants and customers; a grubby lobby puts everyone off.</p>
    </div>
  );
}
