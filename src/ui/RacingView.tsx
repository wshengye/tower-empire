/**
 * Racing in the UI (sim/racing.ts, numbers in data/racing.ts): the Racing panel (your stable, the next
 * race and the table, the auction), the Stable Block's panel section, and the race you watch, a
 * TV-style broadcast of the result.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  RACING, RACES_PER_SEASON, SESSION, STATS, STAT_NAME, TACTIC, TRAINER, DISTANCE_IDS,
  type SessionId, type TacticId,
} from '../data/racing';
import { WEATHER } from '../data/seasons';
import * as racing from '../sim/racing';
import type { Horse, RaceResult, RunnerResult } from '../sim/racing';
import { dayOf, weekdayOf, DAY, WEEKDAY_NAMES } from '../sim/time';
import * as seasons from '../sim/seasons';
import type { World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money, useGame } from './hooks';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SESSION_CYCLE: SessionId[] = ['rest', 'canter', 'gallops', 'long', 'school'];
const hourText = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
const daysText = (n: number) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

/** A jockey's silks as a small badge: the body colour with the sleeves and cap colour. */
export function Silks({ c, size = 16 }: { c: [string, string]; size?: number }) {
  return (
    <svg class="silks" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 6.5 L5.5 4 H10.5 L13 6.5 L12 9 L11 8.4 V14 H5 V8.4 L4 9 Z" fill={c[0]} stroke="rgba(0,0,0,.35)" stroke-width="0.6" />
      <path d="M3 6.5 L5.5 4 L6 6 L4 9 Z M13 6.5 L10.5 4 L10 6 L12 9 Z" fill={c[1]} />
      <circle cx="8" cy="2.6" r="1.9" fill={c[1]} stroke="rgba(0,0,0,.35)" stroke-width="0.6" />
    </svg>
  );
}

/** A stat: what it is now (the bar) and the scout's guess at its ceiling (the shaded band). */
function StatBar({ label, now, range }: { label: string; now: number; range?: [number, number] }) {
  return (
    <div class="stat-row">
      <span>{label}</span>
      <div class="stat-bar" role="meter" aria-valuenow={Math.round(now)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        {range && <div class="stat-range" style={{ left: `${range[0]}%`, width: `${Math.max(1, range[1] - range[0])}%` }} />}
        <div class="stat-now" style={{ width: `${now}%` }} />
      </div>
      <b>{Math.round(now)}{range ? <small> · could reach {range[0]}–{range[1]}</small> : null}</b>
    </div>
  );
}

const formText = (f: number[]) => (f.length ? f.join('-') : 'no runs yet');
const seasonName = (i: number) => { const n = seasons.seasonOfIndex(i); return `${n[0].toUpperCase()}${n.slice(1)}, year ${Math.floor(i / 4) + 1}`; };

// ───────────────────────── the panel ─────────────────────────
export function RacingPanel() {
  const g = useGame(['tick', 'world']);
  const w = g.site;
  const s = w.racing;
  const [tab, setTab] = useState<'stable' | 'races' | 'auction'>(s.horses.length ? 'races' : 'auction');
  if (!racing.on(w)) {
    return (
      <div class="panel-body">
        <p>🏇 <b>Racing</b> opens at ★{RACING.STAR}.</p>
        <p class="small muted">Build a Stable Block, buy a racehorse at the auction, train it and race it up the leagues. Nothing's certain: a horse can surprise you, or let you down.</p>
      </div>
    );
  }
  return (
    <div class="panel-body racing">
      <div class="insp-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'stable'} class={tab === 'stable' ? 'on' : ''} onClick={() => setTab('stable')}>Stable ({s.horses.length})</button>
        <button role="tab" aria-selected={tab === 'races'} class={tab === 'races' ? 'on' : ''} onClick={() => setTab('races')}>Races</button>
        <button role="tab" aria-selected={tab === 'auction'} class={tab === 'auction' ? 'on' : ''} onClick={() => setTab('auction')}>Auction</button>
      </div>
      {!s.started && <p class="small muted">The stable opens with the next game hour.</p>}
      {tab === 'stable' && <StableTab w={w} goAuction={() => setTab('auction')} />}
      {tab === 'races' && <RacesTab w={w} />}
      {tab === 'auction' && <AuctionTab w={w} />}
    </div>
  );
}

function NoStable() {
  return (
    <div class="callout">
      <span>Build a <b>Stable Block</b> on the street beside your tower first (Build → Leisure → Racing).</span>
      <button class="help-btn" onClick={() => game.openPanel('build')}>Build</button>
    </div>
  );
}

// ───────────────────────── Stable ─────────────────────────
function StableTab({ w, goAuction }: { w: World; goAuction: () => void }) {
  const s = w.racing;
  const built = racing.stablesBuilt(w) > 0;
  const tr = TRAINER(s.trainer);
  return (
    <>
      {!built && <NoStable />}
      {s.horses.map((h) => <HorseCard key={h.id} w={w} h={h} />)}
      {s.horses.length > 0 && <p class="small muted">Horses: {s.horses.length} of {racing.maxHorses(w)} in Division {s.division}{s.division > 1 ? ` (${RACING.MAX_HORSES[s.division - 2]} in Division ${s.division - 1})` : ''}.{racing.stallsFree(w) > 0 && s.horses.length ? ' A stall is free: see the auction.' : ''}</p>}
      {!s.horses.length && (
        <section>
          <p class="small muted">No horses yet. Find one at the auction: what it can do now is on show, but how good it could become is the scout's guess.</p>
          <button class="wide" onClick={goAuction}>Go to the auction</button>
        </section>
      )}
      <section>
        <h4>Trainer</h4>
        <p class="small"><b>{tr.name}</b>{tr.wage ? ` · ${money(tr.wage)}/day` : ' · free'}. {tr.good} {tr.bad}</p>
        <ul class="trainers">
          {RACING.TRAINERS.filter((t) => t.id !== s.trainer).map((t) => (
            <li key={t.id}>
              <div><b>{t.name}</b><span class="small muted"> · {t.wage ? `${money(t.wage)}/day` : 'free'}</span><div class="small">{t.good}</div><div class="small muted">{t.bad}</div></div>
              <button class="help-btn" onClick={() => { racing.setTrainer(w, t.id); audio.play('click'); game.showToast(`${t.name} now runs your horses' training.`); }}>{t.id === 'groom' ? 'Use' : 'Hire'}</button>
            </li>
          ))}
        </ul>
        <p class="small muted">Wages are paid each day you own a horse.</p>
      </section>
      {(s.cups.length > 0 || s.titles.length > 0 || s.retired.length > 0) && (
        <section>
          <h4>Your stable's record</h4>
          <ul class="breakdown">
            {s.cups.map((c) => <li key={`c${c.season}`}><span>🏆 {RACING.CUP.NAME}, year {Math.floor(c.season / 4) + 1}</span><b>{c.horse}</b></li>)}
            {s.titles.map((t) => <li key={`t${t.season}`}><span>🏆 Division {t.division} champions</span><b>{seasonName(t.season)}</b></li>)}
            {s.retired.map((r) => <li key={`r${r.name}`}><span>{r.name} (retired at {r.age})</span><b>{r.wins} win{r.wins === 1 ? '' : 's'} · {money(r.earnings)}</b></li>)}
          </ul>
          {racing.trophies(w) > 0 && <p class="small muted">Your trophies are on show in the cabinet in your lobby.</p>}
        </section>
      )}
      <section>
        <h4>Your colours</h4>
        <div class="silks-pick" role="radiogroup" aria-label="Racing colours">
          {RACING.SILKS.map((c, i) => (
            <button key={i} role="radio" aria-checked={s.silks === i} class={s.silks === i ? 'on' : ''} onClick={() => racing.setSilks(w, i)} aria-label={`Colours ${i + 1}`}><Silks c={c} size={22} /></button>
          ))}
        </div>
      </section>
    </>
  );
}

function HorseCard({ w, h }: { w: World; h: Horse }) {
  const [sure, setSure] = useState(false);
  const hurt = racing.injured(w, h);
  const age = racing.ageOf(w, h);
  const known = DISTANCE_IDS.some((d) => h.distRuns[d] >= RACING.HORSE.LEARN_DISTANCE && d === h.dist) || DISTANCE_IDS.reduce((t, d) => t + h.distRuns[d], 0) >= RACING.HORSE.LEARN_DISTANCE * 2;
  const today = weekdayOf(w.t);
  const cycle = (i: number) => racing.setSession(w, h.id, i, SESSION_CYCLE[(SESSION_CYCLE.indexOf(h.plan[i]) + 1) % SESSION_CYCLE.length]);
  const sell = () => {
    if (!sure) { setSure(true); return; }
    racing.sell(w, h.id);
    audio.play('click');
  };
  const last = h.lastSession === 'injured' ? 'healing' : h.lastSession === 'race' ? 'an easy morning before the race' : h.lastSession === 'weather' ? 'a canter (too stormy for hard work: all-weather gallops would fix that)' : h.lastSession ? SESSION(h.lastSession).name.toLowerCase() : '';
  return (
    <section class="horse-card">
      <div class="horse-head">
        <Silks c={racing.silksOf(w)} size={26} />
        <div>
          <div class="horse-name">{h.name}</div>
          <div class="small muted">{age}-year-old{age >= RACING.AGEING.RETIRE_AT - 2 ? ` (${age >= RACING.AGEING.RETIRE_AT - 1 ? 'past its best' : 'at its peak'}, retires at ${RACING.AGEING.RETIRE_AT})` : ''} · {h.runs ? `${h.runs} run${h.runs === 1 ? '' : 's'}, ${h.wins} win${h.wins === 1 ? '' : 's'}, ${money(h.earnings)} won` : 'not raced yet'} · form {formText(h.form)}</div>
        </div>
      </div>
      {hurt
        ? <div class="callout bad"><span>Injured: back in training {daysText((h.injuredUntil ?? 0) - dayOf(w.t))}.</span></div>
        : last && <p class="small muted">Today: {last}.</p>}
      {STATS.map((k) => <StatBar key={k} label={STAT_NAME[k]} now={h.stats[k]} range={h.scout[k]} />)}
      <div class="cond-row">
        <div><span class="small muted">Fitness</span><div class="mini-meter"><div class="good" style={{ width: `${h.fitness}%` }} /></div></div>
        <div><span class="small muted">Tiredness</span><div class="mini-meter"><div class={h.tired > 60 ? 'bad' : h.tired > 35 ? 'mid' : 'good'} style={{ width: `${h.tired}%` }} /></div></div>
      </div>
      <p class="small">
        Best distance: <b>{known ? RACING.DISTANCES[h.dist].name : 'not known yet'}</b> · Ground: <b>{h.groundKnown ? (h.ground === 'any' ? "doesn't mind" : `likes ${h.ground}`) : 'not known yet'}</b>
      </p>
      <h4>Weekly plan</h4>
      <div class="plan" role="group" aria-label={`${h.name}'s weekly training plan`}>
        {h.plan.map((p, i) => (
          <button key={i} class={`plan-day s-${p}${i === today ? ' today' : ''}`} onClick={() => cycle(i)} title={`${DAYS[i]}: ${SESSION(p).name}. Tap to change.`} aria-label={`${WEEKDAY_NAMES[i]}: ${SESSION(p).name}`}>
            <small>{DAYS[i]}</small><span>{SESSION(p).short}</span>
          </button>
        ))}
      </div>
      <div class="plan-presets">
        {RACING.PLANS.map((p) => <button key={p.name} class="link" onClick={() => racing.setPlan(w, h.id, p.plan)}>{p.name}</button>)}
      </div>
      <p class="small muted">Tap a day to change it. Gallops build Speed and Long work Stamina, but both tire the horse, and a tired horse on hard work can get hurt. Schooling builds Nerve. Rest recovers.</p>
      <button class={`wide${sure ? ' danger' : ''}`} onClick={sell} onBlur={() => setSure(false)}>{sure ? `Tap again to sell for ${money(racing.sellPrice(w, h))}` : `Sell (${money(racing.sellPrice(w, h))})`}</button>
    </section>
  );
}

// ───────────────────────── Races ─────────────────────────
function RacesTab({ w }: { w: World }) {
  const s = w.racing;
  const card = racing.nextCard(w);
  const entry = racing.entryFor(w);
  const fit = s.horses.filter((h) => !(h.injuredUntil !== undefined && card && h.injuredUntil > card.day));
  const [pick, setPick] = useState<number | null>(null);
  const [tactic, setTactic] = useState<TacticId>('stalk');
  const horse = s.horses.find((h) => h.id === (pick ?? entry?.horse ?? fit[0]?.id));
  const rd = horse && card ? racing.read(w, horse.id, entry?.tactic ?? tactic) : null;
  const why = horse ? racing.cannotEnter(w, horse.id) : 'No horse';
  const table = racing.standings(w);
  const season = seasons.seasonOfIndex(s.season);
  const enter = () => {
    if (!horse) return;
    const err = racing.enter(w, horse.id, tactic);
    if (err) { game.showToast(err); return; }
    audio.play('click');
    game.showToast(`${horse.name} is entered. You pay the ${money(racing.entryFee(w))} entry fee when it runs.`);
  };
  return (
    <>
      {card ? (
        <section class="race-card">
          <h4>Next race · {card.n} of {RACES_PER_SEASON}</h4>
          <div class="rc-title">
            <b>{racing.isCup(w, card) ? `🏆 The ${RACING.CUP.NAME}` : `The ${RACING.DISTANCES[card.distance].name.toLowerCase()} at ${RACING.COURSE}`}</b>
            <span class="small muted">{WEEKDAY_NAMES[weekdayOf(card.day * DAY)]} {hourText(RACING.RACES.HOUR)} ({daysText(card.day - dayOf(w.t))}) · {RACING.DISTANCES[card.distance].metres.toLocaleString()} m · {WEATHER[card.weather].emoji} {RACING.GROUND_NAME[card.ground]} ground · purse {money(racing.purse(w, card))}</span>
          </div>
          <ul class="field">
            {card.rivals.slice(0, entry ? RACING.RACES.RUNNERS - 1 : RACING.RACES.RUNNERS).map((i) => {
              const r = racing.rivalOf(w, i);
              if (!r) return null;
              return (
                <li key={i}>
                  <Silks c={RACING.RIVALS[i].silks as [string, string]} />
                  <span class="f-name">{r.name}<small class="muted"> · {racing.stableName(w, i)}</small></span>
                  <span class="f-form" title="Recent places, latest last">{formText(r.form)}</span>
                  <span class="f-style">{TACTIC(r.tactic).short}</span>
                </li>
              );
            })}
            {entry && horse && (
              <li class="you"><Silks c={racing.silksOf(w)} /><span class="f-name">{horse.name}<small class="muted"> · you</small></span><span class="f-form">{formText(horse.form)}</span><span class="f-style">{TACTIC(entry.tactic).short}</span></li>
            )}
          </ul>
          {!s.horses.length ? <p class="small muted">Buy a horse at the auction to race.</p> : entry ? (
            <>
              <p class="small">Entered: <b>{horse?.name}</b>, {TACTIC(entry.tactic).name.toLowerCase()}.{rd ? ` Your trainer reckons it's ${rd.text}.` : ''}</p>
              <button class="wide" onClick={() => racing.withdraw(w)}>Withdraw</button>
            </>
          ) : (
            <>
              {s.horses.length > 1 && (
                <div class="seg" role="group" aria-label="Horse">
                  {s.horses.map((h) => <button key={h.id} class={horse?.id === h.id ? 'on' : ''} onClick={() => setPick(h.id)}>{h.name}</button>)}
                </div>
              )}
              <div class="seg tactics" role="radiogroup" aria-label="Tactic">
                {RACING.TACTICS.map((t) => <button key={t.id} role="radio" aria-checked={tactic === t.id} class={tactic === t.id ? 'on' : ''} onClick={() => setTactic(t.id)}>{t.short}</button>)}
              </div>
              <p class="small muted">{TACTIC(tactic).name}: {TACTIC(tactic).blurb} {card.rivals.slice(0, 7).filter((i) => racing.rivalOf(w, i)?.tactic === 'front').length >= 3 ? 'Lots of front-runners here: expect a fast pace.' : ''}</p>
              {rd && horse && <p class="small">Your trainer reckons {horse.name} is <b>{rd.text}</b> here.</p>}
              <button class="wide primary" onClick={enter} disabled={!!why} title={why ?? undefined}>{horse ? `Enter ${horse.name} (${money(racing.entryFee(w))})` : 'Enter'}</button>
              {why && why !== 'Not enough funds' && horse && <p class="small muted">{why}.</p>}
            </>
          )}
        </section>
      ) : <p class="small muted">The next race card comes out at the start of the new season.</p>}
      <section>
        <h4>Division {s.division} · {season[0].toUpperCase() + season.slice(1)}</h4>
        <table class="pnl league">
          <thead><tr><th>#</th><th style={{ textAlign: 'left' }}>Stable</th><th>Runs</th><th>Wins</th><th>Pts</th></tr></thead>
          <tbody>
            {table.map((r, i) => (
              <tr key={r.stable} class={`${r.stable === -1 ? 'you' : ''}${i < RACING.LEAGUE.UP && s.division > 1 ? ' up' : ''}${i >= table.length - RACING.LEAGUE.DOWN && s.division < 5 ? ' down' : ''}`}>
                <td>{i + 1}{i < RACING.LEAGUE.UP && s.division > 1 ? ' ▲' : i >= table.length - RACING.LEAGUE.DOWN && s.division < 5 ? ' ▼' : ''}</td>
                <td style={{ textAlign: 'left' }}><Silks c={r.stable === -1 ? racing.silksOf(w) : RACING.RIVALS[r.stable].silks as [string, string]} size={13} /> {racing.stableName(w, r.stable)}</td>
                <td>{r.runs}</td><td>{r.wins}</td><td><b>{r.points}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="small muted">Points for 1st to 8th: {RACING.POINTS.join(', ')}. The first four win prize money. When the season ends, {s.division === 5 ? `the top ${RACING.LEAGUE.UP} go up to Division 4` : s.division === 1 ? `the bottom ${RACING.LEAGUE.DOWN} go down to Division 2` : `the top ${RACING.LEAGUE.UP} go up and the bottom ${RACING.LEAGUE.DOWN} go down`}.{s.division === 1 ? ` Winter ends with the ${RACING.CUP.NAME}, for ${RACING.CUP.PURSE_MUL}× the purse.` : ''}</p>
        {s.sponsor && s.sponsor.season === s.season && <p class="small">Sponsor: <b>{s.sponsor.name}</b>, {money(s.sponsor.perDay)} a day, and {money(s.sponsor.bonus)} more for a top-half finish.</p>}
        {!s.sponsor && s.division > RACING.SPONSORS.FROM_DIVISION && <p class="small muted">Sponsors come on board from Division {RACING.SPONSORS.FROM_DIVISION}.</p>}
        <p class="small muted">Race days with a runner bring fans to your towers (+{Math.round(RACING.FANS.RACE_DAY[s.division - 1] * 100)}% visitors in Division {s.division}), and a win brings a party the next day.</p>
        {s.lastSeason && <p class="small">Last season: {racing.ordinal(s.lastSeason.place)} in Division {s.lastSeason.division}, {s.lastSeason.points} points{s.lastSeason.moved === 'up' ? ', promoted' : s.lastSeason.moved === 'down' ? ', relegated' : ''}.</p>}
      </section>
      {s.results.length > 0 && (
        <section>
          <h4>Results</h4>
          <ul class="results">
            {s.results.slice().reverse().slice(0, 6).map((r) => (
              <li key={r.id}>
                <span>Race {r.n} · {RACING.DISTANCES[r.distance].name} · {RACING.GROUND_NAME[r.ground]}</span>
                <span class="small muted">Won by {r.runners[0].name}{r.you ? ` · you: ${racing.ordinal(r.you.place)}${r.you.prize ? ` (+${money(r.you.prize)})` : ''}` : ''}</span>
                {r.you && <button class="link" onClick={() => { game.race = r; game.emit('ui'); }}>Watch again</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// ───────────────────────── Auction ─────────────────────────
function AuctionTab({ w }: { w: World }) {
  const s = w.racing;
  const left = Math.max(0, s.auctionDay - dayOf(w.t));
  return (
    <>
      {racing.stablesBuilt(w) === 0 && <NoStable />}
      <p class="small muted">New horses come up every {RACING.AUCTION.EVERY_DAYS} days (next {daysText(left)}). You see what each can do now. How good it could become is the scout's guess (the shaded band), which narrows as it races.</p>
      {s.lots.map((lot, i) => {
        const why = racing.cannotBuy(w, i);
        return (
          <section key={lot.horse.id} class="horse-card lot">
            <div class="horse-head">
              <div>
                <div class="horse-name">{lot.horse.name}</div>
                <div class="small muted">{lot.horse.age}-year-old · best distance and ground not known yet</div>
              </div>
              <b class="lot-price">{money(lot.price)}</b>
            </div>
            {STATS.map((k) => <StatBar key={k} label={STAT_NAME[k]} now={lot.horse.stats[k]} range={lot.horse.scout[k]} />)}
            <button class="wide primary" disabled={!!why} title={why ?? undefined} onClick={() => { const e = racing.buy(w, i); if (e) game.showToast(e); else audio.play('moveIn'); }}>Buy {lot.horse.name}</button>
            {why && why !== 'Not enough funds' && <p class="small muted">{why}.</p>}
          </section>
        );
      })}
      {!s.lots.length && <p class="small muted">Nothing left at this auction. More horses {daysText(left)}.</p>}
    </>
  );
}

// ───────────────────────── the racing column (Press panel) ─────────────────────────
export function RacingColumn({ w }: { w: World }) {
  useGame(['tick']);
  const s = w.site.racing;
  if (!racing.on(w.site) || !s.reports.length) return null;
  return (
    <section class="city-column racing-column">
      <h4>Racing · {RACING.PAPER}</h4>
      {s.reports.slice(-3).reverse().map((r, i) => (
        <p key={`${r.day}${i}`} class={i ? 'small' : ''}><b>“{r.headline}.”</b> {r.text} <span class="muted small">Day {r.day + 1}.</span></p>
      ))}
    </section>
  );
}

// ───────────────────────── the Stable Block's panel ─────────────────────────
export function StableSection({ w }: { w: World }) {
  useGame(['tick']);
  const s = w.racing;
  return (
    <section>
      <h4>Racehorses</h4>
      {s.horses.length
        ? <ul class="breakdown">{s.horses.map((h) => <li key={h.id}><span>{h.name}</span><b>{racing.injured(w, h) ? 'Injured' : `Fitness ${Math.round(h.fitness)} · tired ${Math.round(h.tired)}`}</b></li>)}</ul>
        : <p class="small muted">No horses yet. Buy one at the auction.</p>}
      <p class="small muted">Stalls for {RACING.STALLS} horses. In Division {s.division} you may own {racing.maxHorses(w)}. Care costs {money(RACING.CARE_PER_DAY)} a day per horse. Its upgrades help training.</p>
      <button class="wide" onClick={() => game.openPanel('racing')}>Open the Racing panel</button>
    </section>
  );
}

// ───────────────────────── the race you watch ─────────────────────────
const COATS = ['#6b4226', '#8a4b2a', '#3b2a20', '#a0522d', '#9a8f86', '#c8b9a6', '#4a3426', '#7a5a3a'];
const coatOf = (name: string) => COATS[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % COATS.length];

/** Distance (m) a runner has covered at race time t. */
function distAt(r: RunnerResult, t: number, metres: number): number {
  const S = r.times.length - 1, len = metres / S;
  if (t <= 0) return 0;
  if (t >= r.times[S]) return metres + (t - r.times[S]) * 9;
  let k = 0;
  while (k < S && r.times[k + 1] <= t) k++;
  return (k + (t - r.times[k]) / Math.max(1e-6, r.times[k + 1] - r.times[k])) * len;
}

/** A horse and jockey, side-on, galloping to the right. `phase` turns the legs. */
function HorseSprite({ x, y, coat, silks, phase, you, s = 1 }: { x: number; y: number; coat: string; silks: [string, string]; phase: number; you: boolean; s?: number }) {
  const sw = Math.sin(phase), sw2 = Math.sin(phase + Math.PI);
  const leg = (bx: number, a: number) => `M${bx},0 l${a * 5},9 l${a * 2},8`;
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <ellipse cx="0" cy="17" rx="22" ry="3" fill="rgba(0,0,0,.22)" />
      <g transform="translate(-16,-4)" stroke={coat} stroke-width="3.2" stroke-linecap="round" fill="none">
        <path d={leg(4, sw)} /><path d={leg(8, sw2)} /><path d={leg(24, sw2)} /><path d={leg(28, sw)} />
      </g>
      <path d="M-22,-10 q-8,3 -9,12" stroke={coat} stroke-width="3" fill="none" stroke-linecap="round" />
      <ellipse cx="-2" cy="-6" rx="20" ry="8.5" fill={coat} />
      <path d="M13,-10 L22,-24 L30,-20 L33,-14 L26,-13 L20,-4 Z" fill={coat} />
      <path d="M21,-23 l2,-5 l2,4 Z" fill={coat} />
      <path d="M14,-12 L21,-24" stroke="rgba(0,0,0,.35)" stroke-width="2" />
      {/* jockey */}
      <path d="M-4,-14 L4,-26 L10,-24 L4,-12 Z" fill={silks[0]} />
      <path d="M4,-25 L12,-20" stroke={silks[1]} stroke-width="3" stroke-linecap="round" />
      <circle cx="7" cy="-30" r="4.2" fill={silks[1]} />
      <path d="M-2,-13 L4,-6" stroke="#f3f0ea" stroke-width="3" stroke-linecap="round" />
      {you && <path d="M7,-44 l-5,-7 h10 Z" fill="#ffd34d" stroke="#14161a" stroke-width="1" />}
    </g>
  );
}

const PLAY_SECONDS = 24;

/** How far behind the winner, as racing says it. */
function behindText(r: RunnerResult): string {
  if (r.place === 1) return '—';
  if (r.behind < 0.3) return 'head';
  if (r.behind > 30) return 'a distance';
  const whole = Math.floor(r.behind), part = r.behind - whole;
  const frac = part >= 0.625 ? '¾' : part >= 0.375 ? '½' : part >= 0.125 ? '¼' : '';
  return `${r.behind >= 3 ? Math.round(r.behind) : `${whole || ''}${frac}`} L`;
}

export function RaceView({ res }: { res: RaceResult }) {
  const g = useGame(['ui']);
  const w = g.site;
  const metres = RACING.DISTANCES[res.distance].metres;
  const end = Math.max(...res.runners.map((r) => r.times[r.times.length - 1]));
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [t, setT] = useState(reduce ? end + 3 : 0);
  const [lines, setLines] = useState<string[]>([]);
  const said = useRef({ leader: '', marks: new Set<string>(), lastT: -99 });
  const zoom = useRef(6);
  const lanes = useMemo(() => res.runners.slice().sort((a, b) => (a.stable === -1 ? 1 : b.stable === -1 ? -1 : a.name.localeCompare(b.name))), [res]);
  const done = t >= end + 1.5;

  // play it back at about PLAY_SECONDS whatever the distance
  useEffect(() => {
    if (done) return;
    let raf = 0, last = performance.now();
    const rate = end / PLAY_SECONDS;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setT((v) => Math.min(end + 2, v + dt * rate));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [done, end]);

  const pos = res.runners.map((r) => ({ r, d: distAt(r, t, metres) }));
  const order = pos.slice().sort((a, b) => b.d - a.d);
  const lead = order[0], tail = order[order.length - 1];

  // the commentary
  useEffect(() => {
    const c = said.current, add = (s: string) => setLines((l) => [...l.slice(-2), s]);
    const name = (r: RunnerResult) => (r.stable === -1 ? `${r.name} (yours)` : r.name);
    if (t > 0.3 && !c.marks.has('off')) {
      c.marks.add('off');
      const slow = res.runners.filter((r) => r.slowStart).map(name);
      add(`They're off!${slow.length ? ` ${slow.join(' and ')} ${slow.length === 1 ? 'is' : 'are'} slow away.` : ''}`);
    }
    if (t - c.lastT > 2 && lead && lead.r.name !== c.leader && lead.d > metres * 0.08 && lead.d < metres) {
      if (c.leader) add(`${name(lead.r)} takes the lead.`);
      else add(`${name(lead.r)} goes to the front.`);
      c.leader = lead.r.name; c.lastT = t;
    }
    if (lead && lead.d > metres * 0.5 && !c.marks.has('half')) { c.marks.add('half'); add(`Halfway: ${name(lead.r)} leads from ${name(order[1].r)}.`); }
    const S = RACING.RACES.STRETCHES;
    for (const r of res.runners) {
      if (r.traffic === undefined || c.marks.has(`traffic${r.name}`)) continue;
      if (t >= r.times[r.traffic]) { c.marks.add(`traffic${r.name}`); add(`${name(r)} is stuck behind a wall of horses!`); }
    }
    if (lead && lead.d > metres * (2 / 3) && !c.marks.has('straight')) {
      c.marks.add('straight');
      if (lead.d < metres - 50) add(`Into the home straight: ${Math.round((metres - lead.d) / 50) * 50} m to go, and ${name(lead.r)} leads!`);
    }
    const win = res.runners[0];
    if (t >= win.times[S] && !c.marks.has('win')) {
      c.marks.add('win');
      const second = res.runners[1];
      const by = second.behind < 0.3 ? 'a short head' : second.behind < 0.75 ? 'half a length' : second.behind < 1.5 ? 'a length' : second.behind > 30 ? 'a distance' : `${Math.round(second.behind)} lengths`;
      add(`${name(win)} wins by ${by} from ${name(second)}!`);
    }
  }, [t]);

  // the camera follows the leader, pulling back to keep the field in shot
  const spread = Math.max(15, (lead?.d ?? 0) - (tail?.d ?? 0));
  const want = Math.max(2.4, Math.min(7, 560 / (spread + 30)));
  zoom.current += (want - zoom.current) * 0.08;
  const px = zoom.current, camX = 620;
  const toX = (d: number) => camX - ((lead?.d ?? 0) - d) * px;
  const scroll = ((lead?.d ?? 0) * px) % 60;
  const finishX = toX(metres);
  const you = res.you;
  const skip = () => setT(end + 2);
  const close = () => g.closeRace();
  const toGo = Math.max(0, metres - (lead?.d ?? 0));

  return (
    <div class="race-view">
      <div class="rv-head">
        <div>
          <div class="event-tag">Race {res.n} · {RACING.COURSE}</div>
          <h2>{res.n === RACES_PER_SEASON && w.racing.division === 1 && seasons.seasonOfIndex(Math.floor(res.id / 100)) === RACING.CUP.SEASON ? `🏆 The ${RACING.CUP.NAME}` : `The ${RACING.DISTANCES[res.distance].name.toLowerCase()}`}</h2>
          <div class="small muted">{metres.toLocaleString()} m · {WEATHER[res.weather].emoji} {RACING.GROUND_NAME[res.ground]} ground · Division {w.racing.division}</div>
        </div>
        {!done && <button onClick={skip}>Skip</button>}
      </div>
      <div class="rv-order" aria-hidden="true">
        {order.map((o, i) => <span key={o.r.name} class={o.r.stable === -1 ? 'you' : ''} style={{ background: o.r.silks[0], color: o.r.silks[1] }}>{i + 1}</span>)}
      </div>
      <svg class="rv-track" viewBox="0 0 720 270" role="img" aria-label="The race">
        <defs>
          <linearGradient id="rvSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fc6f2" /><stop offset="1" stop-color="#d7ecfb" /></linearGradient>
          <linearGradient id="rvTurf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f9a46" /><stop offset="1" stop-color="#3c7f37" /></linearGradient>
        </defs>
        <rect width="720" height="92" fill="url(#rvSky)" />
        {/* the city behind the grandstand, scrolling slowly */}
        <g transform={`translate(${-((lead?.d ?? 0) * px * 0.15) % 240},0)`} fill="#9fb6cc">
          {Array.from({ length: 6 }, (_, i) => <g key={i} transform={`translate(${i * 240},0)`}><rect x="10" y="30" width="26" height="62" /><rect x="44" y="12" width="18" height="80" /><rect x="70" y="44" width="34" height="48" /><rect x="118" y="22" width="22" height="70" /><rect x="150" y="50" width="40" height="42" /><rect x="198" y="36" width="20" height="56" /></g>)}
        </g>
        {/* grandstand */}
        <g transform={`translate(${-((lead?.d ?? 0) * px * 0.5) % 480},0)`}>
          {Array.from({ length: 3 }, (_, i) => <g key={i} transform={`translate(${i * 480},0)`}><path d="M20,92 L40,58 H300 L320,92 Z" fill="#e9e4da" /><path d="M30,58 H310 L300,50 H40 Z" fill="#b23a3a" /><rect x="60" y="66" width="220" height="20" fill="#6d7a88" opacity="0.5" /></g>)}
        </g>
        <rect y="92" width="720" height="178" fill="url(#rvTurf)" />
        {/* mowing stripes and the rails */}
        {Array.from({ length: 14 }, (_, i) => <rect key={i} x={i * 60 - scroll} y="92" width="30" height="178" fill="rgba(255,255,255,0.04)" />)}
        <rect y="100" width="720" height="3" fill="#f5f5f2" />
        {Array.from({ length: 14 }, (_, i) => <rect key={i} x={i * 60 - scroll} y="100" width="3" height="10" fill="#f5f5f2" />)}
        <rect y="262" width="720" height="3" fill="#f5f5f2" />
        {/* the finish post */}
        {finishX > -20 && finishX < 760 && (
          <g transform={`translate(${finishX},0)`}><rect x="-1.5" y="96" width="3" height="170" fill="#fff" /><circle cx="0" cy="96" r="9" fill="#d63c3c" stroke="#fff" stroke-width="2" /></g>
        )}
        {/* the runners, back lanes first */}
        {lanes.map((r, i) => {
          const d = distAt(r, t, metres);
          const y = 126 + i * 17;
          const phase = d * 0.55 + i;
          return <HorseSprite key={r.name} x={toX(d)} y={y} coat={coatOf(r.name)} silks={r.silks} phase={phase} you={r.stable === -1} s={0.78 + i * 0.025} />;
        })}
        <text x="16" y="254" fill="rgba(255,255,255,0.85)" font-size="13" font-weight="600">{toGo > 0 ? `${Math.round(toGo / 10) * 10} m to go` : 'Finished'}</text>
      </svg>
      <div class="rv-commentary" aria-live="polite">{lines.map((l, i) => <p key={i} class={i === lines.length - 1 ? 'now' : ''}>{l}</p>)}</div>
      {done && (
        <div class="rv-result">
          <table class="pnl">
            <thead><tr><th style={{ textAlign: 'left' }}>#</th><th style={{ textAlign: 'left' }}>Horse</th><th>Behind</th><th>Pts</th></tr></thead>
            <tbody>
              {res.runners.map((r) => (
                <tr key={r.name} class={r.stable === -1 ? 'you' : ''}>
                  <td style={{ textAlign: 'left' }}>{r.place}</td>
                  <td style={{ textAlign: 'left' }}><Silks c={r.silks} size={13} /> {r.name} <small class="muted">{r.stable === -1 ? 'you' : r.stableName}</small></td>
                  <td class="nowrap">{behindText(r)}</td>
                  <td>{RACING.POINTS[r.place - 1] ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {you && (
            <p class="small">
              {you.place === 1 ? '🏆 You won! ' : `You finished ${racing.ordinal(you.place)}. `}
              {you.prize ? `Prize money ${money(you.prize)}, entry fee ${money(you.fee)}.` : `Entry fee ${money(you.fee)}.`}
              {you.injured ? ' Your horse was hurt in the race: see the Racing panel.' : ''}
            </p>
          )}
          <div class="row"><button class="primary" onClick={close}>Back to the tower</button></div>
        </div>
      )}
    </div>
  );
}
