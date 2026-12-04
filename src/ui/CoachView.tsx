/**
 * The tutorial coach on screen: a glowing ring on what to press next (a button, a tab, a card, the
 * ✓, or the outline on the tower) and a one-line tip beside it. The steps come first; once they're
 * done (or skipped), `CoachTip` shows one short tip the first time each new system turns up.
 * Texts are in data/tutorial.ts; which step is next and where to build are in sim/tutorial.ts.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import { BALANCE } from '../data/balance';
import { ROOMS } from '../data/rooms';
import { TRANSPORT } from '../data/transport';
import { TIPS, TIP_RULES, TUTORIAL, type Goal, type Tip, type TipPoint } from '../data/tutorial';
import * as tutorial from '../sim/tutorial';
import * as emergencies from '../sim/emergencies';
import { game, isTouchDevice, type Game } from '../game';
import { TAB_LABELS } from './BuildMenu';
import { isMobile, useGame } from './hooks';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, ROOM_H = F - BALANCE.SLAB_M;

/**
 * What the ring points at: the first of `keys` found on screen (elements marked `data-coach`),
 * with the tip text for each; or a place on the tower; or nothing (the tip sits in its corner).
 */
type Aim =
  | { keys: string[]; texts: Record<string, string> }
  | { place: 'outline'; text: string }
  | { place: 'lift'; trId: number; level: number; text: string }
  | { none: true; text: string };

/** A big pop-up is up (or the game is waiting on a decision): the coach steps aside. */
function blocked(g: Game): boolean {
  const w = g.world;
  return g.welcoming() || !!g.awayReport || !!g.whatsNew || !!g.article || g.starUp !== null || g.seasonCard !== null
    || !!g.gameOver || !!g.conflict || !!w.incidents.pending || tutorial.openingDue(w);
}

/** Is this element on screen (not inside a closed panel)? */
function shown(el: Element | null): el is HTMLElement {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function find(key: string): HTMLElement | null {
  for (const el of document.querySelectorAll(`[data-coach="${key}"]`)) if (shown(el)) return el as HTMLElement;
  return null;
}

/** A box on the tower (metres) → its rectangle on screen. */
function screenBox(g: Game, b: { x: number; y: number; w: number; h: number }) {
  const z = BALANCE.WALKWAY_M;
  const a = g.renderer.worldToScreen(new THREE.Vector3(b.x, b.y, z));
  const c = g.renderer.worldToScreen(new THREE.Vector3(b.x + b.w, b.y + b.h, z));
  return { left: Math.min(a.x, c.x), right: Math.max(a.x, c.x), top: Math.min(a.y, c.y), bottom: Math.max(a.y, c.y) };
}

/** Where the tip goes beside a target: to the right, below, above or to the left, whichever fits first. */
function placeTip(tip: HTMLElement, r: { left: number; right: number; top: number; bottom: number } | null, order: ('right' | 'below' | 'above' | 'left')[]) {
  const vw = window.innerWidth, vh = window.innerHeight, m = 8, gap = 14;
  const bw = tip.offsetWidth, bh = tip.offsetHeight;
  const top0 = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tb-bottom')) || 70) + 6;
  let x: number, y: number;
  if (!r) {
    // its corner: bottom right on a computer, above the tab bar on a phone
    x = vw - bw - 18;
    y = vh - bh - (isMobile() ? 92 : 18);
  } else {
    const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    const spots = {
      right: [r.right + gap, cy - bh / 2], below: [cx - bw / 2, r.bottom + gap],
      above: [cx - bw / 2, r.top - gap - bh], left: [r.left - gap - bw, cy - bh / 2],
    } as const;
    const fitsAt = ([sx, sy]: readonly [number, number]) => sx >= m && sy >= top0 && sx + bw <= vw - m && sy + bh <= vh - m;
    const pick = order.find((o) => fitsAt(spots[o])) ?? order[0];
    [x, y] = spots[pick];
  }
  x = Math.max(m, Math.min(vw - bw - m, x));
  y = Math.max(top0, Math.min(vh - bh - m, y));
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

/**
 * The ring and the tip, kept beside whatever they point at (every frame, so they follow the camera
 * and panels opening). `onKey` hears which of the keys was found, so the text can follow it.
 */
function Pointer({ aim, children, onKey }: { aim: Aim; children: preact.ComponentChildren; onKey: (k: string | null) => void }) {
  const ring = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const aimRef = useRef(aim);
  aimRef.current = aim;
  const keyRef = useRef<string | null>(null);
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const a = aimRef.current, rg = ring.current, tp = tip.current;
      if (!rg || !tp) return;
      let r: { left: number; right: number; top: number; bottom: number } | null = null;
      let order: ('right' | 'below' | 'above' | 'left')[] = ['right', 'below', 'above', 'left'];
      let anchor: { left: number; right: number; top: number; bottom: number } | null = null;
      let key: string | null = null;
      if ('keys' in a) {
        for (const k of a.keys) {
          const el = find(k);
          if (!el) continue;
          key = k;
          if (k !== keyRef.current && (k.startsWith('card:') || k.startsWith('tab:'))) el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          const b = el.getBoundingClientRect();
          r = { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
          // inside a side panel or a phone's sheet: the tip goes beside the panel, not over its cards
          const panel = el.closest('.side.panel');
          if (panel) {
            const p = panel.getBoundingClientRect();
            anchor = isMobile() ? { left: r.left, right: r.right, top: p.top, bottom: p.top } : { left: p.left, right: p.right, top: r.top, bottom: r.bottom };
          } else if (!isMobile() && el.closest('.toolbar')) {
            // a toolbar button with a panel open beside it: the tip goes past the panel
            const side = document.querySelector('.side.panel');
            if (side) anchor = { left: r.left, right: side.getBoundingClientRect().right, top: r.top, bottom: r.bottom };
          }
          if (isMobile()) order = ['above', 'below', 'right', 'left'];
          break;
        }
      } else if ('place' in a) {
        let box: { x: number; y: number; w: number; h: number } | null = null;
        if (a.place === 'outline') box = game.coachOutline();
        else {
          const tr = game.world.transports.get(a.trId);
          if (tr) box = { x: tr.x * T, y: a.level * F, w: tr.w * T, h: ROOM_H };
        }
        if (box) {
          const s = screenBox(game, box);
          if (s.right > 0 && s.left < window.innerWidth && s.bottom > 0 && s.top < window.innerHeight) r = s;
          order = ['above', 'below', 'right', 'left'];
        }
      }
      if (key !== keyRef.current) { keyRef.current = key; onKeyRef.current(key); }
      // the ring is drawn on buttons; on the tower the gold outline does that job
      const onButton = r && 'keys' in a;
      rg.style.display = onButton ? '' : 'none';
      if (onButton && r) {
        const pad = 4;
        rg.style.transform = `translate(${Math.round(r.left - pad)}px, ${Math.round(r.top - pad)}px)`;
        rg.style.width = `${Math.round(r.right - r.left + pad * 2)}px`;
        rg.style.height = `${Math.round(r.bottom - r.top + pad * 2)}px`;
      }
      placeTip(tp, anchor ?? r, order);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <>
      <div class="coach-ring" ref={ring} aria-hidden="true" style={{ display: 'none' }} />
      <div class="coach-tip panel" ref={tip} role="status">{children}</div>
    </>
  );
}

/** What the current step points at, and what its tip says. */
function stepAim(g: Game, goal: Goal, panel: string | null, sawPanel: boolean): Aim {
  const s = goal.show;
  const touch = isTouchDevice();
  if ('room' in s || 'transport' in s) {
    const picked = 'room' in s ? g.tool.kind === 'room' && g.tool.room === s.room : g.tool.kind === 'transport' && g.tool.transport === s.transport;
    if (picked) {
      if (g.pendingConfirm && g.placement) {
        return g.placement.check.ok
          ? { keys: ['confirm'], texts: { confirm: 'Looks good: tap ✓ to build it.' } }
          : { place: 'outline', text: `${g.describePlacement()}. Drag it onto the outline.` };
      }
      return { place: 'outline', text: (touch ? goal.placeTouch : goal.place) ?? goal.hint };
    }
    const kind = 'room' in s ? s.room : s.transport;
    const name = 'room' in s ? ROOMS[s.room].name : TRANSPORT[s.transport].name;
    const tab = 'room' in s ? ROOMS[s.room].category : 'transport';
    return {
      keys: [`card:${kind}`, `tab:${tab}`, 'build'],
      texts: { [`card:${kind}`]: `Pick the ${name}.`, [`tab:${tab}`]: `Open the ${TAB_LABELS[tab] ?? ''} tab to find the ${name}.`, build: goal.hint },
    };
  }
  if ('play' in s) return { keys: ['speed'], texts: { speed: goal.hint } };
  if (s.panel === 'finance') {
    if (panel === 'finance' || sawPanel) return { none: true, text: 'Rent and sales are added up at midnight. Keep the clock running: a day with more coming in than going out ticks this off.' };
    return { keys: ['finance', 'mini:finance', 'menu'], texts: { finance: goal.hint, 'mini:finance': goal.hint, menu: 'Tap More, then Finances. Rent and sales are added up at midnight.' } };
  }
  return { keys: ['rank'], texts: { rank: goal.hint } };
}

const textOf = (aim: Aim, key: string | null) => ('keys' in aim ? (key ? aim.texts[key] : undefined) ?? aim.texts[aim.keys[aim.keys.length - 1]] ?? '' : aim.text);

/**
 * Bring a new outline into view: if it's off screen, or under a panel or the pop-ups at the top,
 * slide the camera so it sits in the clear part of the screen.
 */
function frameOutline(g: Game) {
  const b = g.coachOutline();
  if (!b) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  const top = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tb-bottom')) || 70);
  // below the pop-ups under the top bar (notices, the level-up card) while they're up
  const toasts = document.querySelector('.toasts');
  const tb = toasts && toasts.children.length ? toasts.getBoundingClientRect().bottom : top;
  let left = 0, right = vw, y0 = Math.max(top + 60, tb + 16), y1 = vh - 110;
  const side = document.querySelector('.side.panel');
  if (side) {
    const r = side.getBoundingClientRect();
    if (isMobile()) y1 = Math.min(y1, r.top - 20); else left = r.right + 10;
  }
  if (isMobile()) { y0 = Math.max(y0, top + 120); y1 = Math.min(y1, vh - 170); }
  const s = screenBox(g, b);
  const inside = s.left >= left && s.right <= right && s.top >= y0 && s.bottom <= y1;
  if (inside) return;
  const cx = (left + right) / 2, cy = y0 + (y1 - y0) * 0.55;
  g.renderer.panPixels(cx - (s.left + s.right) / 2, cy - (s.top + s.bottom) / 2, g.world);
}

/** The coach's steps (shown while the tower's coach is on). */
export function Coach({ panel }: { panel: string | null }) {
  const g = useGame(['tick', 'ui', 'select', 'world', 'notice', 'tool', 'placement']);
  const w = g.world;
  const [key, setKey] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [saw, setSaw] = useState<string | null>(null);
  useEffect(() => { if (panel === 'finance') setSaw('finance'); }, [panel]);
  // each new outline is brought into view once (after the panel has had a moment to open or close)
  const framed = useRef('');
  const frameNow = useRef('');
  const pending = useRef('');
  useEffect(() => {
    const k = frameNow.current;
    if (!k || k === framed.current || k === pending.current) return;
    pending.current = k;
    setTimeout(() => { pending.current = ''; if (frameNow.current === k) { framed.current = k; frameOutline(game); } }, 150);
  });
  if (!tutorial.active(w) || blocked(g)) return null;
  // on a phone the inspector's sheet covers the bottom of the screen: step aside while it's open
  if (isMobile() && (g.selection || g.following !== null)) return null;
  const cur = tutorial.current(w);
  const n = tutorial.doneCount(w), total = TUTORIAL.GOALS.length;
  if (!cur) {
    // all done: the grand opening is coming
    return (
      <Pointer aim={{ none: true, text: '' }} onKey={setKey}>
        <div class="ct-head"><span class="ct-step">{total} of {total}</span><b>All steps done!</b></div>
        <p>Your grand opening is {tutorial.openingWhen(w)}. The ribbon is up in the lobby.</p>
      </Pointer>
    );
  }
  const aim = stepAim(g, cur, panel, saw === 'finance' && cur.id === 'profit');
  const placing = 'place' in aim && aim.place === 'outline';
  const ob = placing ? g.coachOutline() : null;
  const frameKey = ob ? `${cur.id}|${ob.x}|${ob.y}` : '';
  frameNow.current = frameKey;
  const hold = tutorial.holdsClock(w);
  const skip = tutorial.canSkip(w, g.firstTower());
  return (
    <Pointer aim={aim} onKey={setKey}>
      <div class="ct-head">
        <span class="ct-step">{n + 1} of {total}</span>
        <b>{cur.title}</b>
      </div>
      <div class="ct-dots" aria-hidden="true">{TUTORIAL.GOALS.map((x) => <i class={w.tutorial!.done.includes(x.id) ? 'done' : x === cur ? 'cur' : ''} />)}</div>
      <p>{textOf(aim, key)}</p>
      {hold && <p class="ct-hold">⏸ The clock starts once your floors are connected.</p>}
      {skip && !asking && <button class="link ct-skip" onClick={() => setAsking(true)}>Skip tutorial</button>}
      {asking && (
        <div class="ct-ask">
          <span class="small">Skip the rest? You'll miss the grand opening and the city's gift.</span>
          <div class="row">
            <button class="small" onClick={() => { setAsking(false); g.skipCoach(); }}>Skip</button>
            <button class="ghost small" onClick={() => setAsking(false)}>Keep going</button>
          </div>
        </div>
      )}
    </Pointer>
  );
}

// ───────────────────────── tips for later ─────────────────────────

const POINT_KEYS: Record<Exclude<TipPoint, 'lift'>, string[]> = {
  build: ['build'], overlays: ['overlays'], season: ['season'], crisis: ['crisis'], critic: ['critic'],
  finance: ['finance', 'mini:finance', 'menu'], cleaning: ['cleaning', 'mini:cleaning', 'menu'], pets: ['pets', 'mini:pets', 'menu'],
};

function tipAim(g: Game, tip: Tip): Aim {
  if (tip.point === 'lift') {
    const q = tutorial.liftQueue(g.world);
    return q ? { place: 'lift', trId: q.trId, level: q.level, text: tip.text } : { none: true, text: tip.text };
  }
  const keys = POINT_KEYS[tip.point];
  const texts: Record<string, string> = {};
  for (const k of keys) texts[k] = tip.text;
  if (keys.includes('menu')) texts.menu = `${tip.text} (Tap More to find it.)`;
  return { keys, texts };
}

/** What a tip's "Show me" does. */
function showTip(g: Game, tip: Tip) {
  const s = tip.show, w = g.world;
  if ('panel' in s) g.openPanel(s.panel);
  else if ('overlay' in s) g.setOverlay(s.overlay);
  else if ('lift' in s) {
    const q = tutorial.liftQueue(w);
    const tr = q && w.transports.get(q.trId);
    if (q && tr) { g.focusOn(q.level, tr.x + tr.w / 2); g.setTool({ kind: 'inspect' }); g.select({ kind: 'transport', id: tr.id }); }
  } else if ('crisis' in s) {
    const c = w.incidents.crises.find((x) => x.choice !== undefined);
    if (c) { const f = emergencies.focusOf(c, w); g.focusOn(f.focus.level, f.focus.x, f.roomId); }
  } else if (w.critic && w.persons.has(w.critic.pid)) { g.follow(w.critic.pid); g.select({ kind: 'person', id: w.critic.pid }); }
}

/** When the last tip was put away (real time), so tips never come one on top of another. */
let lastTipAt = 0;

/** One short tip the first time each new system turns up (after the coach's steps). */
export function CoachTip() {
  const g = useGame(['tick', 'ui', 'world']);
  const w = g.world;
  const [id, setId] = useState<string | null>(null);
  const [, setKey] = useState<string | null>(null);
  const tip = TIPS.find((t) => t.id === id);
  // quiet while building, and while the grand opening's crowd is still arriving
  const quiet = !g.tipsOn || tutorial.active(w) || blocked(g) || g.tool.kind !== 'inspect' || !!w.tutorial?.crowd;
  useEffect(() => {
    if (quiet || id || performance.now() - lastTipAt < TIP_RULES.GAP_S * 1000) return;
    const due = tutorial.tipDue(w, g.tipsSeen);
    if (due) setId(due);
  });
  useEffect(() => { setId(null); }, [w]);
  // the lift with the queue gets the gold outline while its tip is up
  const showing = !!tip && !quiet && !(isMobile() && g.selection);
  const q = showing && tip!.point === 'lift' ? tutorial.liftQueue(w) : null;
  const tr = q ? w.transports.get(q.trId) : undefined;
  g.coachHighlight = q && tr ? { x: tr.x * T, y: q.level * F, w: tr.w * T, h: ROOM_H } : null;
  useEffect(() => () => { game.coachHighlight = null; }, []);
  if (!showing || !tip) return null;
  const done = () => { g.markTipSeen(tip.id); lastTipAt = performance.now(); setId(null); };
  return (
    <Pointer aim={tipAim(g, tip)} onKey={setKey}>
      <div class="ct-head"><span class="ct-step">Tip</span><b>{tip.title}</b></div>
      <p>{tip.text}</p>
      <div class="row">
        <button class="primary small" onClick={() => { showTip(g, tip); done(); }}>Show me</button>
        <button class="ghost small" onClick={done}>Got it</button>
        <button class="link small ct-off" onClick={() => { done(); g.setTipsOn(false); g.showToast('Tips are off. Turn them back on in the Menu.'); }}>No more tips</button>
      </div>
    </Pointer>
  );
}
