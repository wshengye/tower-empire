/**
 * Levels in the UI: the level badge and XP bar in the top bar, the card that pops up on a level-up,
 * the level section of the Rank panel, and what a new star brings (data/levels.ts).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { LEVELS, STAR_CHANGES, XP, type Unlock } from '../data/levels';
import { MAX_FLOORS_BY_STAR } from '../data/balance';
import { ROOMS } from '../data/rooms';
import { TRANSPORT, type TransportKind } from '../data/transport';
import * as progress from '../sim/progress';
import type { World } from '../sim/world';
import { game } from '../game';
import { Thumb } from './BuildMenu';
import { Icon } from './Icons';
import { useGame } from './hooks';

const isRoom = (k: Unlock): k is keyof typeof ROOMS => k in ROOMS;
const asset = (k: Unlock) => (isRoom(k) ? ROOMS[k] : TRANSPORT[k as TransportKind]);
/** Pick the build tool for something just opened. */
export function buildIt(k: Unlock) {
  if (isRoom(k)) game.setTool({ kind: 'room', room: k });
  else game.setTool({ kind: 'transport', transport: k as TransportKind });
}

/** Top bar: "Lv 3" with its XP bar, and a "+20 XP" that floats up when XP comes in. */
export function LevelChip({ onClick }: { onClick: () => void }) {
  const g = useGame(['tick', 'world']);
  const w = g.world;
  const b = progress.bar(w);
  // show each new gain for a few seconds of real time; a gain already there when a tower opens isn't replayed
  const seen = useRef<{ w: World; x: object | null }>({ w, x: w.lastXp });
  const [pop, setPop] = useState<{ amount: number; why: string; key: number } | null>(null);
  useEffect(() => {
    if (seen.current.w !== w) { seen.current = { w, x: w.lastXp }; setPop(null); return; }
    const x = w.lastXp;
    if (!x || x === seen.current.x) return;
    seen.current.x = x;
    setPop({ amount: x.amount, why: x.why, key: Date.now() });
  });
  useEffect(() => {
    if (!pop) return;
    const id = setTimeout(() => setPop(null), 2600);
    return () => clearTimeout(id);
  }, [pop?.key]);
  const title = b.waitingForStar ? `Level ${b.level}: the next level comes with ★${b.waitingForStar}` : b.next ? `Level ${b.level}: ${b.xpIn} / ${b.xpNeed} XP to level ${b.next.level}` : `Level ${b.level}: top level for now`;
  return (
    <button class={`lv-chip ${b.waitingForStar ? 'waiting' : ''}`} onClick={onClick} title={title} aria-label={title}>
      <span class="lv-num">Lv {b.level}</span>
      <span class="lv-bar"><span style={{ width: `${b.progress * 100}%` }} /></span>
      {pop && <span class="lv-pop" key={pop.key}>+{pop.amount} XP · {pop.why}</span>}
    </button>
  );
}

/**
 * The card after a level-up (at the head of the pop-ups): what opened, tap one to build it. It waits while a
 * screen such as the star-up or welcome-back report is open (or `held`: a phone's sheet is up, which it would cover),
 * and gathers every level reached since it last showed.
 */
export function LevelUpCard({ held = false }: { held?: boolean }) {
  const g = useGame(['ui', 'tool', 'world']);
  const r = g.levelUp;
  const blocked = held || !!(g.starUp || g.awayReport || g.whatsNew || g.gameOver || g.article || g.world.incidents.pending);
  const showing = r !== null && !blocked;
  useEffect(() => {
    if (!showing) return;
    const id = setTimeout(() => { if (g.levelUp === r) { g.levelUp = null; g.emit(); } }, 12000);
    return () => clearTimeout(id);
  }, [r, showing]);
  if (!r || !showing) return null;
  // a star's first level is on the star-up screen
  const items = LEVELS.filter((L) => L.level >= r.from && L.level <= r.to && !L.starUp).flatMap((L) => L.unlocks);
  const close = () => { g.levelUp = null; g.emit(); };
  return (
    <section class="levelup panel" role="status">
      <button class="x" onClick={close} aria-label="Close"><Icon.close /></button>
      <div class="levelup-head"><span class="lv-big">{r.from < r.to ? `Levels ${r.from}–${r.to}` : `Level ${r.to}`}</span><span class="muted small">New to build</span></div>
      <div class="levelup-items">
        {items.map((k) => {
          const d = asset(k);
          return (
            <button class="levelup-item" onClick={() => { buildIt(k); close(); }} title={`Build a ${progress.unlockName(k)}`}>
              <Thumb asset={d.asset} color={d.color} label={d.name} />
              <span>{d.name}</span>
            </button>
          );
        })}
      </div>
      <p class="muted small">Tap one to build it.</p>
    </section>
  );
}

/** The star-up screen: what the new star switches on, and what it opens. */
export function StarChanges({ star }: { star: number }) {
  const L = LEVELS.find((x) => x.star === star && x.starUp);
  const changes = [...(STAR_CHANGES[star] ?? []), `You can build up to ${MAX_FLOORS_BY_STAR[star]} floors.`];
  return (
    <>
      <h4 class="star-changes-h">What changes</h4>
      <ul class="star-changes">{changes.map((c) => <li>{c}</li>)}</ul>
      {L && L.unlocks.length > 0 && (
        <>
          <h4 class="star-changes-h">New to build · level {L.level}</h4>
          <div class="chips">{L.unlocks.map((k) => <span class="chip">{progress.unlockName(k)}</span>)}</div>
        </>
      )}
    </>
  );
}

/** Rank panel: the level, its bar, how to earn XP, and the levels coming up. */
export function LevelSection({ w }: { w: World }) {
  const b = progress.bar(w);
  const tier = progress.levelDef(w.level)!.star;
  // this tier and the next
  const shown = LEVELS.filter((L) => L.star === tier || L.star === tier + 1);
  return (
    <section class="lv-section">
      <div class="lv-row">
        <span class="lv-big">Level {w.level}</span>
        <span class="muted small">{b.waitingForStar ? `Next level comes with ★${b.waitingForStar}` : b.next ? `${b.xpIn.toLocaleString()} / ${b.xpNeed.toLocaleString()} XP` : 'Top level for now'}</span>
      </div>
      <div class="req-bar lv-wide"><span style={{ width: `${b.progress * 100}%` }} /></div>
      <details class="lv-earn">
        <summary>Ways to earn XP</summary>
        <ul>
          <li>A tenant moves in: {XP.TENANT} XP</li>
          <li>The first of each kind of room you build: {XP.FIRST_BUILD} XP</li>
          <li>Each day: 1 XP per ${XP.PROFIT_PER} profit (up to {XP.PROFIT_MAX}), and 1 per {XP.VISITORS_PER} visitors</li>
          <li>A review: {XP.REVIEW_PER_STAR} XP per star it gives</li>
          <li>An emergency dealt with: {XP.EMERGENCY} XP · a decision made: {XP.EVENT} XP</li>
          <li>A getting-started step: {XP.GOAL} XP</li>
        </ul>
      </details>
      <ol class="lv-ladder">
        {shown.map((L) => {
          const done = w.level >= L.level;
          return (
            <li class={`${done ? 'done' : ''} ${L.level === w.level + 1 ? 'next' : ''}`}>
              <span class="lv-n">{L.starUp ? `★${L.star}` : L.level}</span>
              <span class="lv-what">{L.unlocks.map(progress.unlockName).join(', ')}</span>
              <span class="lv-tick">{done ? '✓' : L.starUp ? 'Promotion' : `${L.xp.toLocaleString()} XP`}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
