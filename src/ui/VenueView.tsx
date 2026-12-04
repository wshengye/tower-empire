/**
 * Venues in the inspector: the car park's hourly fee, and (for shops and restaurants) the tenant's
 * brand, its level and food quality. Numbers are in data/parking.ts, data/brands.ts and data/guide.ts.
 */
import { useState } from 'preact/hooks';
import { BALANCE } from '../data/balance';
import { BRAND } from '../data/brands';
import { GUIDE } from '../data/guide';
import { PARKING } from '../data/parking';
import { ROOMS } from '../data/rooms';
import * as brands from '../sim/brands';
import * as business from '../sim/business';
import * as guide from '../sim/guide';
import * as parking from '../sim/parking';
import { DAY } from '../sim/time';
import type { Brand, Room } from '../sim/types';
import { levelName, type World } from '../sim/world';
import { game } from '../game';
import { money } from './hooks';
import { Bar } from './Meter';

const perHour = (v: number) => (v === 0 ? 'Free' : `$${v.toFixed(2)}/h`);

/** Tap a Car Park: the fee every car park in the tower charges, and how it went. */
export function CarParkSection({ w }: { w: World }) {
  const fee = w.parking.fee;
  const d = parking.demand(w);
  const y = w.parking.yesterday;
  const t = w.parking.today;
  const set = (v: number) => { parking.setFee(w, v); game.emit(); };
  const cap = parking.stayCost(w, PARKING.DAY_CAP_HOURS);
  return (
    <section>
      <h4>Parking fee</h4>
      <div class="stepper-row">
        <button onClick={() => set(fee - PARKING.STEP)} disabled={fee <= PARKING.MIN_RATE} aria-label="Lower the fee">−</button>
        <b class="fee">{perHour(fee)}</b>
        <button onClick={() => set(fee + PARKING.STEP)} disabled={fee >= PARKING.MAX_RATE} aria-label="Raise the fee">+</button>
        <button class={fee === 0 ? 'on' : ''} onClick={() => set(0)}>Free</button>
        <button class={fee === PARKING.FAIR_RATE ? 'on' : ''} onClick={() => set(PARKING.FAIR_RATE)}>Fair ({perHour(PARKING.FAIR_RATE)})</button>
      </div>
      <p class="small muted">One fee for every car park in the tower. Drivers pay on the way out: {fee ? `${perHour(fee)}, at most ${money(cap)} a stay (${PARKING.DAY_CAP_HOURS} hours)` : 'nothing, at the moment'}.</p>
      <ul class="breakdown">
        <li><span>Visitors who drive, compared with the fair fee</span><b class={d < 0.95 ? 'neg' : d > 1.05 ? 'pos' : ''}>{Math.round(d * 100)}%</b></li>
        <li><span>Today so far</span><b>{t.cars} cars · {money(t.income)}</b></li>
        {y && <li><span>Yesterday</span><b>{y.cars} cars · {money(y.income)}</b></li>}
        {y && (y.switched > 0 || y.lost > 0) && <li><span>Yesterday the fee put off</span><b class={y.lost ? 'neg' : ''}>{y.switched ? `${y.switched} took the metro or walked` : ''}{y.switched && y.lost ? ' · ' : ''}{y.lost ? `${y.lost} stayed away` : ''}</b></li>}
      </ul>
      <p class="small muted">
        {fee > PARKING.FAIR_RATE
          ? 'Above the fair fee, fewer visitors drive (some take the metro or walk, the rest stay away and spend nothing in your shops), and tenants who drive grumble.'
          : fee < PARKING.FAIR_RATE
            ? 'Cheap parking brings a few more visitors, and tenants who drive like it, but you take less per car.'
            : 'The fair fee: drivers don\'t mind paying it.'}
      </p>
    </section>
  );
}

// ───────────────────────── brands, levels and food quality ─────────────────────────
const pct = (v: number) => `${v >= 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`;

/** The sign, as a little badge in the inspector. */
export function BrandSign({ b }: { b: Brand }) {
  return <span class={`brand-sign ${b.style === 'serif' ? 'serif' : b.style === 'script' ? 'script' : ''}`} style={{ background: b.bg, color: b.fg }}>{b.style === 'bold' ? b.name.toUpperCase() : b.name}</span>;
}

function Rename({ w, r }: { w: World; r: Room }) {
  const [name, setName] = useState(r.brand?.name ?? '');
  const [open, setOpen] = useState(false);
  if (!open) return <button class="link" onClick={() => { setName(r.brand?.name ?? ''); setOpen(true); }}>Rename</button>;
  const save = () => { const err = brands.rename(w, r, name); if (err) { game.showToast(err); return; } setOpen(false); game.emit(); };
  return (
    <div class="rename-row">
      <input value={name} maxLength={BRAND.NAME_MAX} onInput={(e) => setName((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && save()} aria-label="Business name" />
      <button class="primary" onClick={save}>Save</button>
      <button onClick={() => setOpen(false)}>Cancel</button>
    </div>
  );
}

/** A shop's or restaurant's brand, vendor level, food quality and Brass Spoons. */
export function BrandSection({ w, r }: { w: World; r: Room }) {
  if (!brands.isBrandable(r.kind)) return null;
  const run = business.isRun(r);
  if (r.status === 'vacant' && !run) return <WhoMovesIn w={w} r={r} />;
  const b = r.brand;
  if (!b) return null;
  const lv = brands.levelDef(r);
  const food = brands.isFood(r.kind);
  const n = guide.spoonsOf(r);
  const q = food ? guide.qualityParts(w, r) : null;
  return (
    <section>
      <div class="brand-card">
        <BrandSign b={b} />
        <div class="brand-meta">
          {lv && <span class={`brand-level l${lv.level}`}>{brands.levelName(r)}</span>}
          {run && <span class="brand-level">Your house brand</span>}
          {n > 0 && <span class="spoons" title={guide.spoonWord(n)}>{guide.spoonText(n)}</span>}
          {run && <Rename w={w} r={r} />}
        </div>
        {b.chef && <span class="small">{food ? 'Chef' : 'Founder'}: {b.chef}</span>}
      </div>
      {lv && (
        <ul class="breakdown small">
          {lv.rent !== 1 && <li><span>Rent it pays</span><b class={lv.rent > 1 ? 'pos' : 'neg'}>{pct(lv.rent)}</b></li>}
          {lv.draw !== 1 && <li><span>Visitors it pulls in</span><b class={lv.draw > 1 ? 'pos' : 'neg'}>{pct(lv.draw)}</b></li>}
          {brands.expectMul(r) !== 1 && <li><span>Customers it expects</span><b>{pct(brands.expectMul(r))}</b></li>}
          {lv.fussy !== 1 && <li><span>How much dirt and slow trips bother it</span><b>{lv.fussy > 1 ? `${lv.fussy}×` : 'less'}</b></li>}
          {lv.wantStar > 1 && <li><span>Expects a tower of</span><b class={w.stars < lv.wantStar ? 'neg' : ''}>★{lv.wantStar}{w.stars < lv.wantStar ? ` (you're ★${w.stars})` : ''}</b></li>}
          {lv.patience < BALANCE.MOVE_OUT_DAYS && <li><span>Leaves after unhappy days</span><b>{lv.patience}</b></li>}
        </ul>
      )}
      {q && (
        <>
          <h4>Food quality <span class="muted">{Math.round(q.total)} / 100</span></h4>
          <Bar value={q.total} label="food quality" />
          <ul class="breakdown">
            {q.parts.map((p) => <li><span>{p.label}</span><b class={p.value < 0 ? 'neg' : ''}>{p.value > 0 && p.label !== 'Base' && !p.label.endsWith('kitchen') ? '+' : ''}{p.value}</b></li>)}
          </ul>
          <p class="small muted">{guideLine(w, r)}</p>
        </>
      )}
    </section>
  );
}

function guideLine(w: World, r: Room): string {
  const n = guide.spoonsOf(r);
  const [one, two, three] = GUIDE.THRESHOLDS;
  if (!guide.isOpen(w)) return `${GUIDE.NAME} starts sending inspectors at ★${GUIDE.OPEN_STAR}. Better food brings more customers either way.`;
  const last = r.brand?.inspectedT !== undefined ? ` Last inspected on day ${Math.floor(r.brand.inspectedT / DAY) + 1}.` : ' No inspector has been yet.';
  const next = n >= 3 ? 'It holds the most spoons there are.' : `${n ? 'Another spoon' : 'A first spoon'} needs about ${GUIDE.THRESHOLDS[n]} on the day.`;
  return `${GUIDE.NAME}: ${one} for one spoon, ${two} for two, ${three} for three. ${next}${last}`;
}

/** An empty shop or restaurant unit: who's likely to move in. */
function WhoMovesIn({ w, r }: { w: World; r: Room }) {
  const odds = brands.levelOdds(w, r);
  return (
    <section>
      <h4>Who might move in</h4>
      <ul class="breakdown small">
        {odds.map((p, i) => p > 0.005 && <li><span>{brands.levelNameFor(r.kind, i + 1)}</span><b>{Math.round(p * 100)}%</b></li>)}
      </ul>
      <p class="small muted">The tenant brings its own name and sign. Posher tenants pay more rent and pull more visitors, but expect more. A higher star rank and reputation, or a High or Premium rent level, bring posher tenants; Low rent brings bargain ones.</p>
    </section>
  );
}

/** Press panel: the food guide, its spooned places and recent verdicts. */
export function GuideSection({ w }: { w: World }) {
  const list = guide.spooned(w);
  const hist = w.guide.history.slice(-6).reverse();
  return (
    <section>
      <h4>{GUIDE.ICON} {GUIDE.NAME}</h4>
      {!guide.isOpen(w)
        ? <p class="small muted">The city's restaurant guide starts sending anonymous inspectors once the tower reaches ★{GUIDE.OPEN_STAR}.</p>
        : <p class="small muted">An anonymous inspector eats at one of your cafés, restaurants or bars every week or so. Up to three spoons, by food quality on the day. Spoons bring visitors from across the city, more customers and higher rent.{w.guide.nextT > w.t ? ` Next visit: in about ${Math.max(1, Math.round((w.guide.nextT - w.t) / DAY))} days.` : ''}</p>}
      {list.length > 0 && (
        <ul class="guide-list">
          {list.map((r) => <li><button class="link" onClick={() => { game.select({ kind: 'room', id: r.id }); game.focusOn(r.level, r.x + r.w / 2); }}>{brands.title(r)} <span class="muted small">{ROOMS[r.kind].name}, {levelName(r.level)}</span></button><span class="spoons">{guide.spoonText(guide.spoonsOf(r))}</span></li>)}
        </ul>
      )}
      {hist.length > 0 && (
        <ul class="small pet-complaints">
          {hist.map((v) => <li><span class="muted">Day {Math.floor(v.t / DAY) + 1}</span> {v.name}: scored {v.score}, {v.after > v.before ? `won a spoon (${v.after})` : v.after < v.before ? `lost a spoon (${v.after})` : v.after ? `kept ${guide.spoonWord(v.after)}` : 'no spoon'}</li>)}
        </ul>
      )}
    </section>
  );
}
