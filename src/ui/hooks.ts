import { useEffect, useReducer, useRef } from 'preact/hooks';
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

export const isMobile = () => window.matchMedia('(max-width: 760px)').matches;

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
