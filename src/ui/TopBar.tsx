import { clockText, dateText, hourOf } from '../sim/time';
import { STAR_RANKS } from '../data/stars';
import { reqStatus } from '../sim/economy';
import * as visitors from '../sim/visitors';
import { cloud } from '../save/cloud';
import { Icon } from './Icons';
import { money, useGame } from './hooks';
import { LevelChip } from './LevelView';
import { SeasonChip } from './SeasonView';
import { useEffect, useRef } from 'preact/hooks';

export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span class="stars" style={{ fontSize: `${size}px` }} aria-label={`${n} stars`}>
      {[1, 2, 3, 4, 5].map((i) => <span class={i <= n ? 'on' : ''}>★</span>)}
    </span>
  );
}

export function TopBar({ onRanks, onSeason }: { onRanks: () => void; onSeason: () => void }) {
  const g = useGame(['tick', 'ui', 'world']);
  // pop-ups sit just under the bar, which is taller on phones (and wraps on narrow ones): share where it ends
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const put = () => document.documentElement.style.setProperty('--tb-bottom', `${Math.round(el.getBoundingClientRect().bottom)}px`);
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    window.addEventListener('resize', put);
    return () => { ro.disconnect(); window.removeEventListener('resize', put); };
  }, []);
  const w = g.world;
  const next = STAR_RANKS[w.stars + 1];
  let progress = 1;
  if (next) {
    const reqs = next.requirements.map((q) => reqStatus(w, q));
    progress = reqs.reduce((s, r) => s + r.progress, 0) / Math.max(1, reqs.length);
  }
  const last = w.stats[w.stats.length - 1];
  const net = last ? last.income - last.expenses : 0;
  const h = hourOf(w.t);
  const isNight = h < 6.3 || h > 19.5;
  return (
    <header class="topbar" ref={bar}>
      <div class="tb-name">
        <div class="tower-name">{w.name}</div>
        <div class="tb-rank" data-coach="rank">
          <button class="tb-stars" onClick={onRanks} title={next ? `Star rank: ${Math.round(progress * 100)}% of the way to ★${next.stars}` : 'Star rank'}>
            <Stars n={w.stars} />
          </button>
          <LevelChip onClick={onRanks} />
        </div>
      </div>
      <div class="tb-stat" title="Funds (yesterday's net in brackets)">
        <span class="label">Funds</span>
        <span class={`value ${w.funds < 0 ? 'neg' : ''}`}>{money(w.funds)}</span>
        {last && <span class={`delta ${net < 0 ? 'neg' : 'pos'}`}>{net >= 0 ? '+' : ''}{money(net)}/d</span>}
      </div>
      <div class="tb-stat">
        <span class="label">Population</span>
        <span class="value">{w.population.toLocaleString()}</span>
      </div>
      <div class="tb-stat tb-vis" title={`Visitors in the tower right now (${w.ledger.visitors.toLocaleString()} so far today). Finance has the detail.`}>
        <span class="label">Visitors</span>
        <span class="value">{visitors.inTowerNow(w).toLocaleString()}</span>
        <span class="delta">{w.ledger.visitors.toLocaleString()} today</span>
      </div>
      <div class="tb-stat tb-rep hide-sm">
        <span class="label">Reputation</span>
        <span class="value">{Math.round(w.reputation)}</span>
      </div>
      <div class="tb-clock">
        <span class="time">{isNight ? '☾' : '☀'} {clockText(w.t)}</span>
        <span class="date"><SeasonChip onClick={onSeason} /> {dateText(w.t)}</span>
      </div>
      <div class="speed" role="group" aria-label="Game speed" data-coach="speed">
        <button class={g.speed === 0 ? 'on' : ''} onClick={() => g.togglePause()} title="Pause (Space)">
          {g.speed === 0 ? <Icon.play /> : <Icon.pause />}
        </button>
        {[1, 2, 4].map((s) => (
          <button class={g.speed === s ? 'on' : ''} onClick={() => g.setSpeed(s)} title={`${s}× speed`}>{s}×</button>
        ))}
      </div>
      <div class={`tb-save ${g.saveState}`} title={cloud.user ? (cloud.isGuest ? 'Cloud: guest account' : `Cloud: ${cloud.email}`) : 'Saved in this browser'}>
        <Icon.cloud />
        <span class="hide-sm">{g.saveState === 'saving' ? 'Saving…' : g.saveState === 'error' ? 'Save failed' : cloud.user ? 'Synced' : 'Saved'}</span>
      </div>
    </header>
  );
}
