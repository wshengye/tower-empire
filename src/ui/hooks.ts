import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { game } from '../game';

/** Re-render when the game emits any of the given events (default: everything). */
export function useGame(events?: string[]) {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => game.on((what) => { if (!events || events.includes(what)) force(0); }), []);
  return game;
}

export function money(n: number, compact = true): string {
  const sign = n < 0 ? '−' : '';
  const a = Math.abs(n);
  if (compact && a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (compact && a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (compact && a >= 1e4) return `${sign}$${(a / 1e3).toFixed(1)}k`;
  return `${sign}$${Math.round(a).toLocaleString()}`;
}

export function ago(ts: number): string {
  if (!ts) return 'never';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

/** Phone held upright: tools along the bottom, panels as bottom sheets. Sideways phones keep the side rail. */
export const PHONE_QUERY = '(max-width: 760px) and (orientation: portrait)';
export const isMobile = () => window.matchMedia(PHONE_QUERY).matches;
/** Too narrow for a panel on the left and the inspector on the right at once: tapping the tower closes the panel. */
export const isCramped = () => isMobile() || window.innerWidth < 820;

/** True while the media query matches; re-renders when it flips (turning a phone, resizing the window). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}

/** The side rail always shows this many buttons: Inspect, Build, Demolish, Views, Site and Menu/More. */
const RAIL_CORE = 6;
/** Room kept clear under the rail (styles.css .toolbar max-height), and the rule above Undo (.tbtn.undo margin-top). */
const RAIL_BOTTOM = 8, UNDO_GAP = 6;

/**
 * How many of the optional tools (in order, Undo last) fit on the side rail under the top bar;
 * the rest move into More. It measures the real rail, so it follows the CSS: buttons are shorter
 * on short screens, and the top bar is slimmer on phones held sideways. `off` (phones held upright,
 * which use the bottom bar) gives 0.
 */
export function useRailSlots(off: boolean, total: number): number {
  const [slots, setSlots] = useState(total);
  useEffect(() => {
    if (off) return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const bar = document.querySelector<HTMLElement>('.toolbar');
        const btn = bar?.querySelector<HTMLElement>('.tbtn');
        if (!bar || !btn) return;
        const cs = getComputedStyle(bar);
        const px = (v: string) => parseFloat(v) || 0;
        const chrome = px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
        const gap = px(cs.rowGap), h = btn.getBoundingClientRect().height;
        const room = window.innerHeight - bar.getBoundingClientRect().top - RAIL_BOTTOM - chrome;
        const need = (k: number) => (RAIL_CORE + k) * h + (RAIL_CORE + k - 1) * gap + (k === total ? UNDO_GAP : 0);
        let k = total;
        while (k > 0 && need(k) > room) k--;
        setSlots(k);
      });
    };
    measure();
    const top = document.querySelector('.topbar');
    const ro = new ResizeObserver(measure);
    if (top) ro.observe(top);
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [off, total]);
  return off ? 0 : Math.min(slots, total);
}

/**
 * Phones: drag a bottom sheet down by its top strip to close it. Spread the result onto a `.grab`
 * element inside the sheet; the sheet follows the finger and closes if it's pulled down far enough.
 */
export function useSwipeDown(onClose: () => void) {
  const s = useRef<{ id: number; y: number; el: HTMLElement | null } | null>(null);
  const reset = () => { const el = s.current?.el; if (el) { el.style.transform = ''; el.style.transition = ''; } s.current = null; };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      const el = (e.currentTarget as HTMLElement).parentElement;
      s.current = { id: e.pointerId, y: e.clientY, el };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      if (el) el.style.transition = 'none';
    },
    onPointerMove: (e: PointerEvent) => {
      const v = s.current;
      if (!v || v.id !== e.pointerId || !v.el) return;
      v.el.style.transform = `translateY(${Math.max(0, e.clientY - v.y)}px)`;
    },
    onPointerUp: (e: PointerEvent) => {
      const v = s.current;
      const pulled = v && v.id === e.pointerId ? e.clientY - v.y : 0;
      reset();
      if (pulled > 60) onClose();
    },
    onPointerCancel: reset,
  };
}
