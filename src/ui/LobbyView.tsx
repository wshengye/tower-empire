/**
 * The lobby's look and add-on features, shown in the Inspector when you tap the ground-floor lobby.
 */
import { useState } from 'preact/hooks';
import { LOBBY_FEATURES, LOBBY_STYLES, type LobbyStyle } from '../data/lobby';
import * as lobby from '../sim/lobby';
import type { World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money } from './hooks';

const pct = (v: number) => `+${Math.round(v * 100)}%`;

function bonusText(s: LobbyStyle): string {
  if (!s.sat) return 'No bonus.';
  return `Tenants +${s.sat} happiness · visitors ${pct(s.visitors)} · rents ${pct(s.rent)} · critics' first impression +${s.vibe}`;
}

/** Look (four styles, one step at a time) and features. */
export function LobbySection({ w }: { w: World }) {
  const [ask, setAsk] = useState<string | null>(null);
  const cur = lobby.style(w);
  const next = lobby.nextStyle(w);
  const restyle = (s: LobbyStyle) => {
    setAsk(null);
    if (!lobby.restyle(w, s.id)) { game.showToast(lobby.styleProblem(w, s) ?? 'Can\'t restyle now'); return; }
    audio.play('build');
    game.emit();
  };
  const buy = (id: (typeof LOBBY_FEATURES)[number]['id']) => {
    if (!lobby.buy(w, id)) { game.showToast(lobby.featureProblem(w, id) ?? 'Can\'t install that'); return; }
    audio.play('build');
    game.emit();
  };
  const upkeep = lobby.upkeep(w);
  return (
    <>
      <section>
        <h4>Lobby look</h4>
        <p class="small muted">One look for the whole lobby (sky lobbies follow it). Each step up makes the grand entrance grander. Now: <b>{cur.name}</b>.</p>
        <div class="lobby-styles">
          {LOBBY_STYLES.map((s) => {
            const done = LOBBY_STYLES.indexOf(s) <= LOBBY_STYLES.indexOf(cur);
            const isNext = next?.id === s.id;
            const why = isNext ? lobby.styleProblem(w, s) : null;
            const price = lobby.price(w, s);
            return (
              <div class={`lobby-style ${s.id === cur.id ? 'current' : ''} ${done ? 'done' : ''}`}>
                <img src={`${import.meta.env.BASE_URL}assets/thumbs/${s.id === 'standard' ? 'lobby_segment' : `lobby_segment_${s.id}`}.png`} alt="" loading="lazy" />
                <div class="lobby-style-body">
                  <b>{s.id === cur.id ? '✓ ' : ''}{s.name}</b>
                  <div class="small muted">{s.blurb}</div>
                  <div class="small">{bonusText(s)}</div>
                  {s.upkeep > 0 && <div class="small muted">Upkeep {money(s.upkeep)}/day</div>}
                  {isNext && (ask === s.id
                    ? <div class="staff-row"><button class="primary" disabled={!!why} onClick={() => restyle(s)}>Restyle for {money(price)}</button><button onClick={() => setAsk(null)}>Cancel</button></div>
                    : <div class="staff-row"><button disabled={!!why} onClick={() => setAsk(s.id)}>{why ?? `Upgrade (${money(price)})`}</button></div>)}
                  {!done && !isNext && <div class="small muted">🔒 After {LOBBY_STYLES[LOBBY_STYLES.indexOf(s) - 1].name}{w.stars < s.unlockStar ? ` · opens at ★${s.unlockStar}` : ''}</div>}
                </div>
              </div>
            );
          })}
        </div>
        <p class="small muted">Price: a base cost plus a little for every lobby tile ({lobby.tiles(w)} now), so restyle before you widen.</p>
      </section>
      <section>
        <h4>Lobby features</h4>
        {LOBBY_FEATURES.map((f) => {
          const done = lobby.has(w, f.id);
          const why = done ? null : lobby.featureProblem(w, f.id);
          return (
            <div class={`staff upg${done ? ' done' : ''}`}>
              <div class="staff-top"><b>{done ? '✓ ' : ''}{f.icon} {f.name}</b><span class="tag">{money(f.upkeep)}/day</span></div>
              <div class="small muted">{f.blurb}</div>
              {!done && (
                <div class="staff-row">
                  <button class="primary" disabled={!!why} onClick={() => buy(f.id)}>Install ({money(f.cost)})</button>
                  {why && <span class="small muted">{why}</span>}
                </div>
              )}
            </div>
          );
        })}
        {upkeep > 0 && <p class="small muted">Lobby upkeep: {money(upkeep)} a day in all.</p>}
      </section>
    </>
  );
}
