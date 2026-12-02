import { useEffect, useReducer } from 'preact/hooks';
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
