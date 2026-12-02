/**
 * Inspector sections for money: a unit's fair rent and rent level, and businesses you run yourself
 * (overview with profit and loss, staff, and menu prices).
 */
import { useState } from 'preact/hooks';
import { RENT_TIERS } from '../data/balance';
import { PRICING, STAFF, type RoleDef } from '../data/business';
import { isVenue } from '../data/rooms';
import * as business from '../sim/business';
import { fairRent } from '../sim/economy';
import type { BizDay, RentTier, Room, Staff } from '../sim/types';
import type { World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money } from './hooks';
import { Bar } from './Meter';
import { computeSat } from '../sim/economy';

/** Dollars and cents, for prices and wages. */
export const cents = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(2)}`;
/** Whole dollars when it's a round amount, otherwise with cents. */
export const dollars = (n: number) => (Number.isInteger(Math.round(n * 100) / 100) ? money(n) : cents(n));
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`;

function Stars({ n }: { n: number }) {
  return <span class="skill" aria-label={`Skill ${n} of 5`} title={`Skill ${n} of 5`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>;
}

// ───────────────────────── rent ─────────────────────────
/** What a leased unit is worth (fair rent and why) and the four rent levels in dollars. */
export function RentSection({ w, r }: { w: World; r: Room }) {
  const fr = fairRent(w, r);
  const venue = isVenue(r.kind);
  const t = RENT_TIERS[r.tier];
  const satFx = venue ? Math.round(t.sat * 0.5) : t.sat;
  return (
    <section>
      <h4>Rent</h4>
      <ul class="breakdown">
        {fr.parts.map((p, i) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : ''}>{i ? signed(p.value) : money(p.value)}</b></li>)}
        <li class="total"><span>Fair rent</span><b>{money(fr.total)}/day</b></li>
      </ul>
      <div class="seg tiers" role="group" aria-label="Rent level">
        {RENT_TIERS.map((x, i) => (
          <button class={r.tier === i ? 'on' : ''} onClick={() => w.setTier(r.id, i as RentTier)} aria-pressed={r.tier === i}>
            <span>{x.name}</span><small>{money(fr.total * x.income)}</small>
          </button>
        ))}
      </div>
      <p class="small muted">
        {r.tier === 1 ? 'The going rate for this unit.' : `${Math.round((t.income - 1) * 100) > 0 ? '+' : ''}${Math.round((t.income - 1) * 100)}% rent: ${venue ? 'business health' : 'satisfaction'} ${satFx > 0 ? '+' : ''}${satFx}, and an empty unit finds a tenant ${t.lease > 1 ? 'faster' : 'more slowly'}.`}
        {venue && ' Shops pay more rent when they get more customers.'}
      </p>
    </section>
  );
}

// ───────────────────────── lease or run ─────────────────────────
/** Shops, cafés and restaurants: lease to a tenant or run it yourself. */
export function BusinessSection({ w, r }: { w: World; r: Room }) {
  const [confirm, setConfirm] = useState(false);
  if (!business.canRun(r)) return null;
  const run = business.isRun(r);
  const cost = business.buyoutCost(w, r);
  const take = () => {
    const err = business.takeOver(w, r);
    setConfirm(false);
    if (err) { game.showToast(err); return; }
    audio.play('open');
    game.showToast(cost ? `Lease ended for ${money(cost)}. Hire staff to open.` : 'It\'s yours to run. Hire staff to open.');
  };
  const stop = () => {
    const sev = business.staffOf(w, r.id).reduce((t, s) => t + s.wage * STAFF.SEVERANCE_HOURS, 0);
    business.stopRunning(w, r);
    audio.play('close');
    game.showToast(sev ? `Back on the lease market. Severance paid: ${money(sev)}.` : 'Back on the lease market.');
  };
  return (
    <section>
      <h4>Business</h4>
      <div class="seg" role="group" aria-label="Who runs it">
        <button class={!run ? 'on' : ''} aria-pressed={!run} onClick={() => run && stop()}>Lease to a tenant</button>
        <button class={run ? 'on' : ''} aria-pressed={run} onClick={() => !run && (cost ? setConfirm(true) : take())}>Run it yourself</button>
      </div>
      {confirm && !run && (
        <div class="callout warn">
          The tenant is leasing it. Pay them {money(cost)} ({PRICING.LEASE_BUYOUT_DAYS} days' rent) to leave?
          <div class="row"><button class="primary" onClick={take} disabled={cost > w.funds}>Pay {money(cost)} and take over</button><button onClick={() => setConfirm(false)}>Cancel</button></div>
        </div>
      )}
      {!confirm && <p class="small muted">{run ? 'You keep sales minus stock, wages and utilities. Leasing it out instead lets your staff go, with severance.' : 'Hire staff, set the menu and keep the profit (or the losses). A tenant pays steady rent instead.'}</p>}
    </section>
  );
}

// ───────────────────────── run: overview ─────────────────────────
function PnL({ today, y }: { today?: BizDay; y?: BizDay }) {
  const rows: [string, (d: BizDay) => number][] = [
    ['Sales', (d) => d.revenue], ['Stock', (d) => -d.stock], ['Wages', (d) => -d.wages], ['Utilities & supplies', (d) => -d.utilities],
  ];
  const cell = (d: BizDay | undefined, f: (d: BizDay) => number) => (d ? <b class={f(d) < 0 ? 'neg' : ''}>{money(f(d))}</b> : <b class="muted">—</b>);
  return (
    <table class="pnl">
      <thead><tr><th /><th>Today</th><th>Yesterday</th></tr></thead>
      <tbody>
        {rows.map(([label, f]) => <tr><td>{label}</td><td>{cell(today, f)}</td><td>{cell(y, f)}</td></tr>)}
        <tr class="total"><td>Profit</td><td>{cell(today, business.profitOf)}</td><td>{cell(y, business.profitOf)}</td></tr>
        <tr class="sub"><td>Served · turned away</td><td>{today ? `${today.served} · ${today.lost}` : '—'}</td><td>{y ? `${y.served} · ${y.lost}` : '—'}</td></tr>
      </tbody>
    </table>
  );
}

function Overview({ w, r, goStaff }: { w: World; r: Room; goStaff: () => void }) {
  const problem = business.staffingProblem(w, r);
  const cap = business.capacityPerHour(w, r);
  const team = business.staffOf(w, r.id);
  const wageHour = team.reduce((t, s) => t + s.wage, 0);
  const happy = computeSat(w, r);
  return (
    <>
      {problem && !r.closed && (
        <div class="callout bad">Can't open: {problem.toLowerCase()}. <button class="link" onClick={goStaff}>Hire on the Staff tab</button></div>
      )}
      <section>
        <h4>Customer happiness</h4>
        <Bar value={happy.total} label="customer happiness" />
        <ul class="breakdown">
          {happy.parts.map((p) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : p.value > 0 && p.label !== 'Base' ? 'pos' : ''}>{p.value > 0 && p.label !== 'Base' ? '+' : ''}{p.value}</b></li>)}
        </ul>
        <p class="small muted">Happier customers pick this place more often.</p>
      </section>
      <section>
        <h4>Trading</h4>
        <div class="seg" role="group" aria-label="Open or closed">
          <button class={!r.closed ? 'on' : ''} aria-pressed={!r.closed} onClick={() => game.setRoomOpen(r.id, true)}>Open</button>
          <button class={r.closed ? 'on' : ''} aria-pressed={!!r.closed} onClick={() => game.setRoomOpen(r.id, false)}>Closed</button>
        </div>
        <p class="small muted">{r.closed ? 'Shut until you reopen it. Staff stay on the books but aren\'t paid while it\'s closed.' : `Staff are paid for every opening hour: ${cents(wageHour)}/h for this team.`}</p>
      </section>
      <section>
        <h4>Profit and loss</h4>
        <PnL today={r.biz} y={r.bizY} />
        <p class="small muted">{cap === Infinity ? 'Self-service: it opens without staff.' : cap > 0 ? `This team can serve about ${Math.round(cap)} customers an hour. Customers who arrive when everyone is busy walk away.` : 'Nobody can serve customers yet.'}</p>
      </section>
    </>
  );
}

// ───────────────────────── run: staff ─────────────────────────
function roleBlurb(rd: RoleDef): string {
  if (rd.rate > 0) return `Serves about ${rd.rate} customers an hour (skill 3).`;
  if (rd.priceBonus) return `While one is on duty, customers accept ${Math.round(rd.priceBonus * 100)}% higher prices.`;
  if (rd.speedBonus) return `While one is on duty, everyone serves ${Math.round(rd.speedBonus * 100)}% faster.`;
  return '';
}

function StaffRow({ w, r, s, rd }: { w: World; r: Room; s: Staff; rd: RoleDef }) {
  const fair = business.wantedWage(r, s);
  const away = !business.onDuty(w, s);
  const cost = business.trainCost(s);
  const under = s.wage < fair - 0.01;
  return (
    <div class="staff">
      <div class="staff-top">
        <b>{s.name}</b><Stars n={s.skill} />
        {away && <span class="pill mid">On a course</span>}
      </div>
      <div class="staff-row">
        <div class="stepper mini">
          <button onClick={() => business.setWage(w, s.id, s.wage - 0.5)} aria-label={`Lower ${s.name}'s wage`}>−</button>
          <span class={under ? 'neg' : ''} title={under ? 'Underpaid: they may quit' : ''}>{cents(s.wage)}/h</span>
          <button onClick={() => business.setWage(w, s.id, s.wage + 0.5)} aria-label={`Raise ${s.name}'s wage`}>+</button>
        </div>
        <span class="small muted">wants {cents(fair)}</span>
      </div>
      <div class="staff-row">
        <button disabled={s.skill >= 5 || away || cost > w.funds} title={s.skill >= 5 ? 'Already at the top skill' : `${STAFF.TRAIN_DAYS} day away on a course, then skill ${s.skill + 1} (they'll want ${cents(business.fairWage(rd, s.skill + 1))}/h)`}
          onClick={() => { const e = business.train(w, s.id); game.showToast(e ?? `${s.name} is off on a course until tomorrow.`); }}>
          {s.skill >= 5 ? 'Top skill' : `Train (${money(cost)})`}
        </button>
        <button class="danger" title={`Severance: ${STAFF.SEVERANCE_HOURS} hours' pay`}
          onClick={() => { business.fire(w, s.id); game.showToast(`${s.name} was let go (${money(s.wage * STAFF.SEVERANCE_HOURS)} severance).`); }}>
          Let go ({money(s.wage * STAFF.SEVERANCE_HOURS)})
        </button>
      </div>
    </div>
  );
}

function StaffTab({ w, r }: { w: World; r: Room }) {
  const [hiring, setHiring] = useState<string | null>(null);
  const def = business.bizDef(r)!;
  const team = business.staffOf(w, r.id);
  return (
    <>
      <p class="small muted">Better staff serve faster and let you charge more, but expect higher pay. Pay someone less than they want and they may quit.</p>
      {def.roles.map((rd) => {
        const mine = team.filter((s) => s.role === rd.id);
        const open = hiring === rd.id;
        return (
          <section class="role">
            <div class="role-head">
              <h4>{rd.name}s</h4>
              <span class={`small ${mine.length < rd.min ? 'neg' : 'muted'}`}>{mine.length} / {rd.max}{rd.min ? ` · needs ${rd.min}` : ' · optional'}</span>
            </div>
            <p class="small muted">{roleBlurb(rd)}</p>
            {mine.map((s) => <StaffRow w={w} r={r} s={s} rd={rd} />)}
            {mine.length < rd.max && (
              <button class={open ? 'on' : ''} onClick={() => setHiring(open ? null : rd.id)}>{open ? 'Close' : `+ Hire a ${rd.name.toLowerCase()}`}</button>
            )}
            {open && mine.length < rd.max && (
              <div class="candidates">
                {business.candidates(w, r, rd.id).map((c) => {
                  const taken = team.some((s) => s.name === c.name);
                  return (
                    <div class="cand">
                      <div><b>{c.name}</b> <Stars n={c.skill} /><div class="small muted">asks {cents(c.wage)}/h</div></div>
                      <button class="primary" disabled={taken} onClick={() => {
                        const res = business.hire(w, r, rd.id, c);
                        if (typeof res === 'string') game.showToast(res);
                        else { audio.play('moveIn'); setHiring(null); game.showToast(`${c.name} joined as a ${rd.name.toLowerCase()}.`); }
                      }}>{taken ? 'Hired' : 'Hire'}</button>
                    </div>
                  );
                })}
                <p class="small muted">New people apply every day.</p>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

// ───────────────────────── run: menu ─────────────────────────
function MenuTab({ w, r }: { w: World; r: Room }) {
  const def = business.bizDef(r)!;
  const parts = business.priceFactorParts(w, r);
  const vr = business.valueRatio(w, r);
  const ff = business.footfallFactor(w, r);
  return (
    <>
      <p class="small muted">Charge more than the fair price and fewer people order, and fewer come in. Charge less and you sell more, at a thinner margin.</p>
      {parts.length > 0 && (
        <p class="small muted">Fair prices here: {parts.map((p) => `${p.label} ${p.value >= 0 ? '+' : '−'}${Math.round(Math.abs(p.value) * 100)}%`).join(' · ')}</p>
      )}
      <div class={`callout ${vr > 1.05 ? 'warn' : ''}`}>
        {Math.abs(vr - 1) < 0.01 ? 'Priced fairly.' : `Prices ${Math.round(Math.abs(vr - 1) * 100)}% ${vr > 1 ? 'over' : 'under'} fair: ${Math.round(Math.abs(ff - 1) * 100)}% ${ff >= 1 ? 'more' : 'fewer'} customers choose this place.`}
      </div>
      <div class="menu-list">
        {def.menu.map((it) => {
          const fair = business.fairPrice(w, r, it);
          const price = business.priceOf(w, r, it);
          const ratio = price / fair;
          const step = Math.max(0.1, Math.round(fair * 0.05 * 10) / 10);
          const soldY = r.bizY?.sold[it.id] ?? 0;
          const soldT = r.biz?.sold[it.id] ?? 0;
          return (
            <div class="menu-item">
              <div class="mi-top"><b>{it.name}</b><span class="small muted">costs {cents(it.cost)} · fair {cents(fair)}</span></div>
              <div class="mi-row">
                <div class="stepper mini">
                  <button onClick={() => business.setPrice(w, r, it.id, price - step)} aria-label={`Lower ${it.name} price`}>−</button>
                  <span class={ratio > 1.05 ? 'neg' : ratio < 0.95 ? 'pos' : ''}>{cents(price)}</span>
                  <button onClick={() => business.setPrice(w, r, it.id, price + step)} aria-label={`Raise ${it.name} price`}>+</button>
                </div>
                <span class="small muted">sold {soldT} today · {soldY} yesterday</span>
              </div>
            </div>
          );
        })}
      </div>
      <button onClick={() => { for (const it of def.menu) business.setPrice(w, r, it.id, null); }} disabled={!r.prices || !Object.keys(r.prices).length}>Reset to fair prices</button>
    </>
  );
}

/** Tabs for a business you run. */
export function RunTabs({ w, r }: { w: World; r: Room }) {
  const [tab, setTab] = useState<'overview' | 'staff' | 'menu'>('overview');
  const n = business.staffOf(w, r.id).length;
  return (
    <>
      <div class="insp-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'overview'} class={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}>Overview</button>
        <button role="tab" aria-selected={tab === 'staff'} class={tab === 'staff' ? 'on' : ''} onClick={() => setTab('staff')}>Staff ({n})</button>
        <button role="tab" aria-selected={tab === 'menu'} class={tab === 'menu' ? 'on' : ''} onClick={() => setTab('menu')}>Menu</button>
      </div>
      {tab === 'overview' && <Overview w={w} r={r} goStaff={() => setTab('staff')} />}
      {tab === 'staff' && <StaffTab w={w} r={r} />}
      {tab === 'menu' && <MenuTab w={w} r={r} />}
    </>
  );
}
