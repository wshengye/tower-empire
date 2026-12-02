/**
 * The event card: what happened, your options (with hints and costs), then how it turned out.
 */
import { EVENT_DEFS } from '../data/events';
import type { PendingEvent } from '../sim/types';
import * as incidents from '../sim/incidents';
import { money, useGame } from './hooks';

export function EventCard({ p }: { p: PendingEvent }) {
  const g = useGame(['ui', 'tick']);
  const def = EVENT_DEFS.find((e) => e.id === p.id);
  if (!def) return null;
  return (
    <div class="event-card">
      <div class="event-head">
        <span class="event-emoji" aria-hidden="true">{def.emoji}</span>
        <div>
          <div class="event-tag">{def.kind}</div>
          <h2>{def.title}</h2>
        </div>
      </div>
      <p class="event-text">{p.text}</p>
      {!p.result ? (
        <>
          <div class="event-choices">
            {p.choices.map((c, i) => {
              const ok = incidents.canChoose(g.world, i);
              return (
                <button class="event-choice" disabled={!ok} onClick={() => g.chooseEvent(i)}>
                  <span class="ec-top"><b>{c.label}</b>{c.cost > 0 && <span class="ec-cost">{money(c.cost, false)}</span>}</span>
                  <span class="ec-hint">{ok ? c.hint : 'You can\'t afford this right now.'}</span>
                </button>
              );
            })}
          </div>
          <div class="event-foot">
            <span class="muted small">The game is paused until you decide.</span>
            {p.focus && <button class="link" onClick={() => g.peek(true)}>Show me where</button>}
          </div>
        </>
      ) : (
        <div class="event-result">
          <p><b>{p.result.text}</b></p>
          {p.result.lines.length > 0 && <ul class="event-lines">{p.result.lines.map((l) => <li>{l}</li>)}</ul>}
          <div class="row"><button class="primary" onClick={() => g.dismissEvent()}>{p.result.later ? 'OK, carry on' : 'Back to the tower'}</button></div>
        </div>
      )}
    </div>
  );
}
