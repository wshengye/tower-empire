import { LevelSection } from './LevelView';
import { STAR_CHANGES } from '../data/levels';
import { useState } from 'preact/hooks';
import { STAR_RANKS } from '../data/stars';
import { MAX_FLOORS_BY_STAR, BALANCE } from '../data/balance';
import { reqStatus, visitorsPerDay } from '../sim/economy';
import * as visitors from '../sim/visitors';
import * as loans from '../sim/loans';
import { LOANS } from '../data/loans';
import type { Overlay } from '../render/tower';
import { Stars } from './TopBar';
import { money, useGame } from './hooks';
import { UtilitySummary } from './UtilitiesView';
import { StructureSummary } from './StructureView';
import { PlanningSection } from './CityView';

// ───────────────────────── Finance ─────────────────────────
/** Daily net income as diverging bars around zero (profit blue, loss red). */
function NetChart({ days }: { days: { day: number; income: number; expenses: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 300, H = 120, PAD = 4;
  const nets = days.map((d) => d.income - d.expenses);
  const max = Math.max(1, ...nets.map(Math.abs));
  const zero = H / 2;
  const bw = (W - PAD * 2) / Math.max(days.length, 1);
  const h = hover !== null ? days[hover] : null;
  return (
    <div class="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Net income per day for the last days">
        <line x1={0} x2={W} y1={zero} y2={zero} class="axis" />
        {nets.map((n, i) => {
          const len = Math.max(1.5, (Math.abs(n) / max) * (H / 2 - 6));
          const x = PAD + i * bw + 1, wdt = Math.max(2, bw - 2);
          const y = n >= 0 ? zero - len : zero;
          const r = Math.min(4, wdt / 2, len);
          // rounded only at the end away from the baseline
          const d = n >= 0
            ? `M${x},${zero} V${y + r} Q${x},${y} ${x + r},${y} H${x + wdt - r} Q${x + wdt},${y} ${x + wdt},${y + r} V${zero} Z`
            : `M${x},${zero} V${zero + len - r} Q${x},${zero + len} ${x + r},${zero + len} H${x + wdt - r} Q${x + wdt},${zero + len} ${x + wdt},${zero + len - r} V${zero} Z`;
          return (
            <g onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <rect x={PAD + i * bw} y={0} width={bw} height={H} fill="transparent" />
              <path d={d} class={n >= 0 ? 'bar-pos' : 'bar-neg'} opacity={hover === null || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
      </svg>
      <div class="chart-tip" aria-live="polite">
        {h ? <>Day {h.day + 1}: income {money(h.income)} · costs {money(h.expenses)} · <b>net {money(h.income - h.expenses)}</b></>
          : <span class="muted">Hover a bar for details. Construction counts as a cost on the day you build.</span>}
      </div>
    </div>
  );
}

/** Visitors per day as bars, with the next star's target as a dashed line (it counts the 3-day average). */
function VisitorChart({ days, target }: { days: { day: number; visitors: number; visitorPeak?: number }[]; target?: number }) {
  const g = useGame([]);
  const [hover, setHover] = useState<number | null>(null);
  const W = 300, H = 110, TOP = 8;
  const max = Math.max(1, target ?? 0, ...days.map((d) => d.visitors)) * 1.05;
  const y = (v: number) => H - (v / max) * (H - TOP);
  const bw = W / Math.max(days.length, 7); // a week's width at least, so a new tower's first bars aren't slabs
  const h = hover !== null ? days[hover] : null;
  return (
    <div class="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Visitors per day for the last days">
        <line x1={0} x2={W} y1={H} y2={H} class="axis" />
        {days.map((d, i) => {
          const top = y(d.visitors), len = H - top;
          const x = i * bw + 1, wdt = Math.max(2, bw - 2), r = Math.min(4, wdt / 2, len);
          const path = len < 1 ? '' : `M${x},${H} V${top + r} Q${x},${top} ${x + r},${top} H${x + wdt - r} Q${x + wdt},${top} ${x + wdt},${top + r} V${H} Z`;
          return (
            <g onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
              {path && <path d={path} class="bar-vis" opacity={hover === null || hover === i ? 1 : 0.45} />}
            </g>
          );
        })}
        {target && <line x1={0} x2={W} y1={y(target)} y2={y(target)} class="target" />}
      </svg>
      <div class="chart-tip" aria-live="polite">
        {h ? <>Day {h.day + 1}{visitors.dayNote(g.world, h.day) ? ` (${visitors.dayNote(g.world, h.day)})` : ''}: <b>{h.visitors.toLocaleString()} visitors</b>{h.visitorPeak ? `, up to ${h.visitorPeak} in the tower at once` : ''}</>
          : <span class="muted">{target ? `Dashed line: the next star wants ${target.toLocaleString()} a day (3-day average). ` : ''}Hover a bar for details.</span>}
      </div>
    </div>
  );
}

/** Visitors: in the tower right now, today so far, why today is busy or quiet, and the last two weeks. */
function VisitorsSection() {
  const g = useGame(['tick']);
  const w = g.world;
  const days = w.stats.slice(-14);
  const now = visitors.inTowerNow(w);
  const peak = Math.max(w.ledger.visitorPeak ?? 0, now);
  const why = visitors.todayReasons(w);
  const target = STAR_RANKS[w.stars + 1]?.requirements.find((q) => q.visitorsPerDay)?.visitorsPerDay;
  const pct = (m: number) => `${m >= 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`;
  return (
    <>
      <h4>Visitors</h4>
      <div class="vis-now">
        <div><b>{now.toLocaleString()}</b><span>in the tower now</span></div>
        <div><b>{w.ledger.visitors.toLocaleString()}</b><span>so far today</span></div>
        <div><b>{peak.toLocaleString()}</b><span>busiest today</span></div>
        <div><b>{visitorsPerDay(w).toLocaleString()}</b><span>a day (3-day avg)</span></div>
      </div>
      <ul class="breakdown">
        {why.length ? why.map((r) => <li><span>{r.label}</span><b class={r.mul >= 1 ? 'pos' : 'neg'}>{pct(r.mul)}</b></li>)
          : <li><span>An ordinary day</span><b>—</b></li>}
      </ul>
      {days.length ? <VisitorChart days={days} target={target} /> : null}
      <p class="muted small">More open shops, restaurants and attractions draw more visitors; lunch and the evening are the busy times, and nights are empty.</p>
    </>
  );
}

/** Bank loan: pick an amount and confirm, or see what's still owed and pay it off early. */
function LoanSection() {
  const g = useGame(['tick']);
  const w = g.world;
  const [pick, setPick] = useState<number | null>(null);
  const l = w.loan;
  if (l) {
    return (
      <>
        <h4>Bank loan</h4>
        <ul class="breakdown">
          <li><span>Borrowed</span><b>{money(l.amount, false)}</b></li>
          <li><span>Still owed</span><b class="neg">{money(l.owed, false)}</b></li>
          <li><span>Repaying</span><b>{money(l.daily, false)} a day · {l.daysLeft} day{l.daysLeft === 1 ? '' : 's'} left</b></li>
        </ul>
        <div class="row">
          <button disabled={w.funds < l.owed} onClick={() => { loans.repayEarly(w); g.emit(); }}>Pay it all off now ({money(l.owed, false)})</button>
        </div>
      </>
    );
  }
  const opts = loans.choices(w);
  return (
    <>
      <h4>Bank loan</h4>
      <p class="muted small">
        Borrow up to {money(loans.limit(w), false)}, half of what your tower is worth (it grows as you build).
        You repay the same amount every midnight for {LOANS.TERM_DAYS} days, and can pay it off early with no fee.
      </p>
      <div class="choice loan-choice">
        {opts.map((a) => {
          const d = loans.dailyFor(a);
          return (
            <button class={pick === a ? 'on' : ''} aria-pressed={pick === a} onClick={() => setPick(pick === a ? null : a)}>
              <b>Borrow {money(a, false)}</b>
              <span>{money(d, false)} a day for {LOANS.TERM_DAYS} days · {money(d * LOANS.TERM_DAYS, false)} in all</span>
            </button>
          );
        })}
      </div>
      {pick !== null && (
        <div class="row">
          <button class="primary" onClick={() => { loans.borrow(w, pick); setPick(null); g.emit(); }}>Take the {money(pick, false)} loan</button>
          <button onClick={() => setPick(null)}>Cancel</button>
        </div>
      )}
    </>
  );
}

export function FinancePanel() {
  const g = useGame(['tick']);
  const w = g.world;
  const [table, setTable] = useState(false);
  const days = w.stats.slice(-14);
  const last = w.stats[w.stats.length - 1];
  const live = w.ledger;
  const rows = last ? Object.entries(last.breakdown).sort((a, b) => b[1] - a[1]) : [];
  return (
    <div class="panel-body">
      <div class="hero">
        <span class="label">Funds</span>
        <span class={`hero-num ${w.funds < 0 ? 'neg' : ''}`}>{money(w.funds, false)}</span>
      </div>
      <LoanSection />
      <h4>Net income per day {days.length ? `(last ${days.length})` : ''}</h4>
      {days.length ? <NetChart days={days} /> : <p class="muted">Your first day closes at midnight.</p>}
      {days.length > 0 && (
        <button class="link" onClick={() => setTable(!table)}>{table ? 'Hide table' : 'Show as table'}</button>
      )}
      {table && (
        <table class="data">
          <thead><tr><th>Day</th><th>Income</th><th>Costs</th><th>Net</th><th>Pop.</th><th>Visitors</th></tr></thead>
          <tbody>{days.slice().reverse().map((d) => (
            <tr><td>{d.day + 1}</td><td>{money(d.income)}</td><td>{money(d.expenses)}</td><td class={d.income - d.expenses < 0 ? 'neg' : ''}>{money(d.income - d.expenses)}</td><td>{d.population}</td><td>{d.visitors}</td></tr>
          ))}</tbody>
        </table>
      )}
      {last && (
        <>
          <h4>Yesterday</h4>
          <ul class="breakdown">
            {rows.map(([k, v]) => <li><span>{k}</span><b class={v < 0 ? 'neg' : 'pos'}>{v >= 0 ? '+' : ''}{money(v)}</b></li>)}
          </ul>
        </>
      )}
      <VisitorsSection />
      <h4>Today so far</h4>
      <ul class="breakdown">
        <li><span>Average lift wait</span><b>{live.waitN ? `${Math.round(live.waitSum / live.waitN)}s` : '—'}</b></li>
        {Object.entries(live.expenses).map(([k, v]) => <li><span>{k}</span><b class="neg">−{money(v)}</b></li>)}
      </ul>
      <p class="muted small">Rent and sales are paid at midnight. Parking and metro tickets add up during the day.</p>
    </div>
  );
}

// ───────────────────────── Ranks ─────────────────────────
export function RanksPanel() {
  const g = useGame(['tick']);
  const w = g.world;
  const cur = STAR_RANKS[w.stars];
  const next = STAR_RANKS[w.stars + 1];
  const changes = next ? [...(STAR_CHANGES[next.stars] ?? []), `Up to ${MAX_FLOORS_BY_STAR[next.stars]} floors.`] : [];
  return (
    <div class="panel-body">
      <LevelSection w={w} />
      <div class="rank-cur">
        <Stars n={w.stars} size={22} />
        <div class="rank-title">{cur.title}</div>
        <div class="muted small">Up to {MAX_FLOORS_BY_STAR[w.stars]} floors · basements to B{BALANCE.MAX_BASEMENT}</div>
      </div>
      <PlanningSection w={w} />
      {next ? (
        <>
          <h4>Next: ★{next.stars} {next.title}</h4>
          <ul class="reqs">
            {next.requirements.map((q) => {
              const s = reqStatus(w, q);
              return (
                <li class={s.met ? 'met' : q.future ? 'future' : ''}>
                  <div class="req-row"><span>{s.met ? '✓' : q.future ? '◷' : '○'} {q.label}</span><b>{s.text}</b></div>
                  {!q.future && <div class="req-bar"><span style={{ width: `${s.progress * 100}%` }} /></div>}
                </li>
              );
            })}
          </ul>
          <h4>What ★{next.stars} brings</h4>
          <ul class="star-changes">{changes.map((c) => <li>{c}</li>)}</ul>
        </>
      ) : <p>You've reached the top rank. Incredible.</p>}
    </div>
  );
}

// ───────────────────────── Overlays ─────────────────────────
const OVERLAYS: { id: Overlay; label: string; desc: string }[] = [
  { id: 'none', label: 'Normal', desc: 'The tower as it is.' },
  { id: 'satisfaction', label: 'Satisfaction', desc: 'Green = happy tenants, red = about to leave.' },
  { id: 'stress', label: 'Stress', desc: 'People coloured by stress from waiting.' },
  { id: 'traffic', label: 'Traffic', desc: 'Lift queues and how full venues are.' },
  { id: 'noise', label: 'Noise', desc: 'How much noise reaches offices and homes.' },
  { id: 'dirt', label: 'Cleanliness', desc: 'Green = clean, red = filthy. Homes are kept clean by their residents.' },
  { id: 'condition', label: 'Condition', desc: 'Green = like new, red = worn out (refurbish from the room\'s panel). Purple floors sway. Blue = structural steel.' },
  { id: 'utilities', label: 'Utilities', desc: 'Who supplies power, water and data to each floor: your plant rooms, the city, or nobody.' },
];

export function OverlayPanel({ onPicked }: { onPicked: () => void }) {
  const g = useGame(['ui']);
  return (
    <div class="panel-body">
      <div class="overlay-list">
        {OVERLAYS.map((o) => (
          <button class={`ov ${g.overlay === o.id ? 'on' : ''}`} onClick={() => { g.setOverlay(o.id); onPicked(); }}>
            <b>{o.label}</b><span>{o.desc}</span>
          </button>
        ))}
      </div>
      {g.overlay === 'utilities' && (
        <>
          <div class="legend" aria-label="Overlay colours">
            <span class="sw" style={{ background: '#4bcc40' }} /> Your plant rooms
            <span class="sw" style={{ background: '#e6c62e' }} /> City (dearer)
            <span class="sw" style={{ background: '#e6332e' }} /> Short
            <span class="sw" style={{ background: '#4a8cf0' }} /> Plant room
          </div>
          <UtilitySummary w={g.world} />
        </>
      )}
      {g.overlay === 'condition' && (
        <>
          <div class="legend" aria-label="Overlay colours">
            <span class="sw" style={{ background: '#4bcc40' }} /> Like new
            <span class="sw" style={{ background: '#e6c62e' }} /> Tired
            <span class="sw" style={{ background: '#e6332e' }} /> Worn out
            <span class="sw" style={{ background: '#a855f7' }} /> Sways
          </div>
          <StructureSummary w={g.world} />
        </>
      )}
      {g.overlay !== 'none' && g.overlay !== 'utilities' && g.overlay !== 'condition' && (
        <div class="legend" aria-label="Overlay colours">
          <span class="sw" style={{ background: '#e6332e' }} /> {g.overlay === 'traffic' ? 'Crowded' : 'Bad'}
          <span class="sw" style={{ background: '#e6c62e' }} /> OK
          <span class="sw" style={{ background: '#4bcc40' }} /> {g.overlay === 'traffic' ? 'Clear' : 'Good'}
        </div>
      )}
    </div>
  );
}
