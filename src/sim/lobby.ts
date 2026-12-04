/**
 * The lobby's look and features (numbers and wording in data/lobby.ts).
 * The look gives a "grand entrance" bonus everywhere; each feature does one job, wired in where
 * that job happens (visitors in people.ts, dirt in cleaning.ts, boarding in lifts.ts…).
 */
import { LOBBY_FEATURES, LOBBY_FX, LOBBY_STYLES, type LobbyFeature, type LobbyFeatureId, type LobbyStyle, type LobbyStyleId } from '../data/lobby';
import { BALANCE } from '../data/balance';
import type { World } from './world';

export interface LobbyState {
  style: LobbyStyleId;
  features: LobbyFeatureId[];
}

export const fresh = (): LobbyState => ({ style: 'standard', features: [] });

export function fromSave(d: Partial<LobbyState> | undefined): LobbyState {
  const style = LOBBY_STYLES.some((s) => s.id === d?.style) ? d!.style! : 'standard';
  const features = (d?.features ?? []).filter((f) => LOBBY_FEATURES.some((x) => x.id === f));
  return { style, features };
}

export const style = (w: World): LobbyStyle => LOBBY_STYLES.find((s) => s.id === w.lobby.style) ?? LOBBY_STYLES[0];
export const has = (w: World, f: LobbyFeatureId) => w.lobby.features.includes(f);
export const feature = (id: LobbyFeatureId): LobbyFeature => LOBBY_FEATURES.find((f) => f.id === id)!;

/** Lobby tiles on the ground floor. */
export function tiles(w: World): number {
  const s = w.strips.get(0);
  if (!s) return 0;
  let n = 0;
  for (let x = s.x0; x < s.x1; x++) if (w.roomAt(0, x)?.kind === 'lobby') n++;
  return n;
}

/** The next look up, if there is one. */
export function nextStyle(w: World): LobbyStyle | undefined {
  const i = LOBBY_STYLES.findIndex((s) => s.id === w.lobby.style);
  return LOBBY_STYLES[i + 1];
}

export const price = (w: World, s: LobbyStyle) => s.cost + s.perTile * tiles(w);

/** Why the lobby can't be restyled to `s` right now (null = it can). */
export function styleProblem(w: World, s: LobbyStyle): string | null {
  if (nextStyle(w)?.id !== s.id) return LOBBY_STYLES.indexOf(s) <= LOBBY_STYLES.indexOf(style(w)) ? 'Already done' : `Upgrade to ${nextStyle(w)?.name} first`;
  if (!w.sandbox && w.stars < s.unlockStar) return `Opens at ★${s.unlockStar}`;
  if (!tiles(w)) return 'Build a ground-floor lobby first';
  if (price(w, s) > w.funds) return 'Not enough funds';
  return null;
}

export function restyle(w: World, id: LobbyStyleId): boolean {
  const s = LOBBY_STYLES.find((x) => x.id === id);
  if (!s || styleProblem(w, s)) return false;
  w.charge(price(w, s), 'Lobby');
  w.lobby.style = s.id;
  w.version++;
  w.stateVersion++;
  w.notify('good', `Your lobby has a new ${s.name} look. Tenants are a little happier (+${s.sat}), visitors ${Math.round(s.visitors * 100)}% keener and rents ${Math.round(s.rent * 100)}% higher.`, { focus: focus(w) });
  w.emit('construct');
  return true;
}

/** Why a feature can't be bought right now (null = it can). */
export function featureProblem(w: World, id: LobbyFeatureId): string | null {
  const f = feature(id);
  if (has(w, id)) return 'Already installed';
  if (!w.sandbox && w.stars < f.unlockStar) return `Opens at ★${f.unlockStar}`;
  if (!tiles(w)) return 'Build a ground-floor lobby first';
  if (f.cost > w.funds) return 'Not enough funds';
  return null;
}

export function buy(w: World, id: LobbyFeatureId): boolean {
  if (featureProblem(w, id)) return false;
  const f = feature(id);
  w.charge(f.cost, 'Lobby');
  w.lobby.features.push(id);
  w.version++;
  w.stateVersion++;
  w.notify('good', `${f.icon} ${f.name} installed in the lobby. ${f.blurb}`, { focus: focus(w) });
  w.emit('construct');
  return true;
}

function focus(w: World) {
  const s = w.strips.get(0);
  return s ? { level: 0, x: (s.x0 + s.x1) / 2 } : undefined;
}

/** Daily running costs of the look and features. */
export function upkeep(w: World): number {
  return style(w).upkeep + w.lobby.features.reduce((t, f) => t + feature(f).upkeep, 0);
}

/** The "Grand entrance" line on homes and offices. */
export function satLine(w: World): { label: string; value: number } | null {
  const s = style(w);
  return s.sat ? { label: `Grand entrance: ${s.name} lobby`, value: s.sat } : null;
}

/** Visitors: the look, and the media wall. */
export const visitorMul = (w: World) => 1 + style(w).visitors + (has(w, 'media') ? LOBBY_FX.MEDIA_VISITORS : 0);
/** Rents of homes and offices. */
export const rentShare = (w: World) => style(w).rent;
/** How far visitors will go for a venue. */
export const visitorReach = (w: World) => (has(w, 'concierge') ? LOBBY_FX.CONCIERGE_REACH : 1);
/** Points added to a visitor's trip score. */
export const visitorTripBonus = (w: World) => (has(w, 'concierge') ? LOBBY_FX.CONCIERGE_TRIP : 0);
/** Share of the usual dirt a lobby floor picks up. */
export const dirtShare = (w: World) => (has(w, 'robots') ? LOBBY_FX.ROBOT_DIRT : 1);

/** Walking speed factor at a spot (`xm` in metres): moving walkways on lobby floors. */
export function walkFactor(w: World, level: number, xm: number): number {
  if (!has(w, 'walkways')) return 1;
  const k = w.roomAt(level, Math.floor(xm / BALANCE.TILE_M))?.kind;
  return k === 'lobby' || k === 'skyLobby' ? LOBBY_FX.WALKWAY_SPEED : 1;
}
/** Destination dispatch is working at this stop (a lobby floor). */
export function dispatchAt(w: World, level: number): boolean {
  if (!has(w, 'dispatch')) return false;
  if (level === 0) return true;
  if (level < 15 || level % 15 !== 0) return false; // sky lobbies are on floors 15, 30, 45…
  for (const id of w.grid.get(level)?.ids() ?? []) if (id && w.rooms.get(id)?.kind === 'skyLobby') return true;
  return false;
}
