/**
 * Sending help yourself: a lift's cars with a Service button each (your crew, or the lift engineer for
 * a fee), and "Send help" for an emergency you've been waiting out. Numbers in data/liftService.ts.
 */
import { useState } from 'preact/hooks';
import { LIFT_SERVICE } from '../data/liftService';
import type { LiftBank } from '../sim/lifts';
import type { Crisis, Transport } from '../sim/types';
import type { World } from '../sim/world';
import * as emergencies from '../sim/emergencies';
import * as liftService from '../sim/liftService';
import { audio } from '../audio';
import { game } from '../game';
import { money, useGame } from './hooks';

/** "Send help" for an emergency left to luck: brings its card back up with what you could send. */
export function SendHelp({ w, c, wide }: { w: World; c: Crisis; wide?: boolean }) {
  if (!emergencies.helpChoices(w, c).length) return null;
  const open = () => { if (!emergencies.reopen(w, c)) game.showToast('Finish the card that\'s open first'); };
  return <button class={wide ? 'wide' : 'help-btn'} onClick={open}>Send help</button>;
}

/** The lift's cars: how worn each is, what's happening to it, and a Service button. */
export function CarRows({ w, tr, bank }: { w: World; tr: Transport; bank: LiftBank }) {
  useGame(['tick']);
  const [open, setOpen] = useState<number | null>(null);
  const ask = (car: number, by: liftService.ServiceBy) => {
    const r = liftService.request(w, tr.id, car, by);
    game.showToast(r.ok ? r.text : r.reason);
    if (r.ok) { audio.play('click'); setOpen(null); }
  };
  const [d0, d1] = LIFT_SERVICE.ENGINEER_DRIVE_MIN;
  return (
    <ul class="car-rows">
      {bank.cars.map((c) => {
        const wear = liftService.wearOf(tr, c.idx), pct = `${Math.round(wear * 100)}% worn`;
        const crisis = c.broken ? w.incidents.crises.find((x) => x.kind === 'lift' && x.bank === tr.id && x.car === c.idx) : undefined;
        const job = liftService.statusOf(w, tr.id, c.idx);
        const status = c.broken ? `Stuck${crisis ? ` · ${emergencies.statusText(w, crisis)}` : ''}` : job ?? `${liftService.condition(wear)} · ${pct}`;
        const canService = !c.broken && !job && wear >= LIFT_SERVICE.MANUAL_FROM;
        const crewWhy = liftService.cannotRequest(w, tr.id, c.idx, 'maintenance');
        const engWhy = liftService.cannotRequest(w, tr.id, c.idx, 'liftEngineer');
        const isOpen = open === c.idx && canService;
        return (
          <li key={c.idx}>
            <div class="car-row">
              <span>Car {c.idx + 1}</span>
              <b class={c.broken || (!job && wear >= 0.75) ? 'neg' : ''}>{status}</b>
              {crisis && <SendHelp w={w} c={crisis} />}
              {canService && (
                <button class={`help-btn${isOpen ? ' on' : ''}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.idx)}>Service</button>
              )}
            </div>
            {isOpen && (
              <div class="car-pick">
                <button onClick={() => ask(c.idx, 'maintenance')} disabled={!!crewWhy} title={crewWhy ?? undefined}>
                  <span>Send your crew</span><small>{crewWhy ?? 'Free · they come now'}</small>
                </button>
                <button onClick={() => ask(c.idx, 'liftEngineer')} disabled={!!engWhy} title={engWhy ?? undefined}>
                  <span>Call a lift engineer</span><small>{engWhy ?? `${money(LIFT_SERVICE.ENGINEER_FEE)} · ${d0}–${d1} min away`}</small>
                </button>
                <p class="car-why">The car stops taking calls, drops off its riders, then it's out of use while they work on it.</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
