/**
 * The event card: what happened, your options (with hints and costs), then how it turned out.
 * Emergencies use the same card, plus a status chip while they play out and lines in the inspector.
 */
import { CREWS } from '../data/emergencies';
import { ROOMS } from '../data/rooms';
import type { PendingEvent, Room } from '../sim/types';
import type { World } from '../sim/world';
import * as emergencies from '../sim/emergencies';
import * as incidents from '../sim/incidents';
import { game } from '../game';
import { money, useGame } from './hooks';
import * as security from '../sim/security';
import { SECURITY } from '../data/security';
import * as liftService from '../sim/liftService';
import { LIFT_SERVICE, clockHour } from '../data/liftService';
import { SendHelp } from './ServiceView';

export function EventCard({ p, w }: { p: PendingEvent; w: World }) {
  const g = useGame(['ui', 'tick']);
  const head = incidents.cardHead(p);
  if (!head) return null;
  const other = w !== g.site; // another tower on the site: say which
  return (
    <div class={`event-card${p.crisis !== undefined ? ' crisis' : ''}`}>
      <div class="event-head">
        <span class="event-emoji" aria-hidden="true">{head.emoji}</span>
        <div>
          <div class="event-tag">{head.tag}{other ? ` · ${w.name}` : ''}</div>
          <h2>{head.title}</h2>
        </div>
      </div>
      <p class="event-text">{p.text}</p>
      {!p.result ? (
        <>
          <div class="event-choices">
            {p.choices.map((c, i) => {
              const ok = incidents.canChoose(w, i);
              return (
                <button class="event-choice" disabled={!ok} onClick={() => g.chooseEvent(i)}>
                  <span class="ec-top"><b>{c.label}</b>{c.cost > 0 ? <span class="ec-cost">{money(c.cost, false)}</span> : p.crisis !== undefined && <span class="ec-free">Free</span>}</span>
                  <span class="ec-hint">{ok ? c.hint : 'You can\'t afford this right now.'}</span>
                </button>
              );
            })}
          </div>
          {p.tip && <p class="event-tip small">{p.tip}</p>}
          <div class="event-foot">
            <span class="muted small">The game is paused until you decide.</span>
            {p.focus && <button class="link" onClick={() => g.peek(true)}>Show me where</button>}
          </div>
        </>
      ) : (
        <div class="event-result">
          <p><b>{p.result.text}</b></p>
          {p.result.lines.length > 0 && <ul class="event-lines">{p.result.lines.map((l) => <li>{l}</li>)}</ul>}
          <div class="row"><button class="primary" onClick={() => g.dismissEvent()}>{p.result.later ? (p.crisis !== undefined ? 'Watch it play out' : 'OK, carry on') : 'Back to the tower'}</button></div>
        </div>
      )}
    </div>
  );
}

/** Emergencies under way (once you've decided): what and where, who's on it, tap to look. */
export function CrisisChips() {
  const g = useGame(['tick', 'ui']);
  const w = g.world;
  const live = w.incidents.crises.filter((c) => c.choice !== undefined);
  if (!live.length || (g.site.cardTower && g.peekEvent)) return null;
  return (
    <div class={`crisis-chips${g.selection ? ' behind-sheet' : ''}`}>
      {live.map((c) => {
        const def = emergencies.defOf(c.kind);
        const f = emergencies.focusOf(c, w);
        // waiting it out with help you could still send: tapping brings the card back up
        const help = emergencies.helpChoices(w, c).length > 0;
        const tap = () => { game.focusOn(f.focus.level, f.focus.x, f.roomId); if (help) emergencies.reopen(w, c); };
        return (
          <button class="crisis-chip" data-coach="crisis" onClick={tap}>
            <span class="cc-emoji" aria-hidden="true">{def.emoji}</span>
            <span class="cc-text"><b>{def.title.replace(/!$/, '')} · {emergencies.whereText(w, c)}</b><small>{emergencies.statusText(w, c)}{help ? ' · tap to send help' : ''}</small></span>
          </button>
        );
      })}
    </div>
  );
}

/** Inspector: an emergency in this room right now. */
export function CrisisCallout({ w, r }: { w: World; r: Room }) {
  const c = w.incidents.crises.find((x) => x.roomId === r.id);
  if (!c) return null;
  const def = emergencies.defOf(c.kind);
  return <div class="callout bad"><span>{def.emoji} <b>{def.title.replace(/!$/, '')}.</b> {emergencies.statusText(w, c)}.</span><SendHelp w={w} c={c} /></div>;
}

/** Inspector: a Maintenance Room or Security Office and its on-call crew. */
export function CrewRoomSection({ w, r }: { w: World; r: Room }) {
  const hq = r.kind === 'securityHq';
  const crew = r.kind === 'maintenance' ? CREWS.maintenance : r.kind === 'medicalBay' ? CREWS.medics : CREWS.security;
  const jobs = r.kind === 'maintenance' ? 'burst pipes, stuck lifts and power cuts' : r.kind === 'medicalBay' ? 'someone collapsing in a venue, the lobby or by a lift' : 'kitchen fires and trouble at your venues';
  const out = emergencies.crewOut(w, r.id);
  const job = w.incidents.crises.find((c) => c.base === r.id);
  const service = r.kind === 'maintenance' ? liftService.jobText(w, r) : undefined;
  const spots = hq ? security.patrolSpots(w, r) : [];
  return (
    <section>
      <h4>{hq ? 'Security team' : 'On-call crew'}</h4>
      {hq
        ? <p class="small">A team of {ROOMS[r.kind].capacity}, day and night: {SECURITY.PATROLLERS} patrol your lobbies, shops and venues while the rest watch the cameras. Trouble at the bar and thefts happen about a third as often, and theft cards get a free "check the cameras" option. In an emergency ({jobs}) all {SECURITY.HQ_CREW} go, sooner and quicker than a Security Office's team. Their pay is in this room's upkeep.</p>
        : <p class="small">{crew.size} on call, day and night. When there's an emergency ({jobs}), an option to send them shows on the card. They're free and get there sooner than call-out services. Their pay is in this room's upkeep.</p>}
      {r.kind === 'maintenance' && <p class="small">From {clockHour(LIFT_SERVICE.HOURS[0])} to {clockHour(LIFT_SERVICE.HOURS[1])} they also service worn lift cars, one at a time, so they jam less. A car is out of use while they work on it.</p>}
      <div class="facts">
        <div><span>Right now</span><b>{job ? `Out at: ${emergencies.defOf(job.kind).title.replace(/!$/, '')}, ${emergencies.whereText(w, job)}` : service ?? (out ? 'Heading back' : hq ? 'On the cameras' : `All ${ROOMS[r.kind].capacity} here`)}</b></div>
        {hq && <div><span>On patrol</span><b>{spots.length ? spots.join(' · ') : 'Setting off'}</b></div>}
      </div>
    </section>
  );
}
