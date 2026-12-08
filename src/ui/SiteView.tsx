/**
 * The site view's controls (the site plan, data/site.ts): your towers (tap one to fly in), turning the
 * view, Add a tower, and while a new tower's outline is being placed: Turn, Buy the land, Cancel.
 */
import { game } from '../game';
import { SITE } from '../data/site';
import { AMENITY } from '../data/tenants';
import * as siteplan from '../sim/site';
import type { Room } from '../sim/types';
import type { World } from '../sim/world';
import { Icon } from './Icons';
import { money, useGame } from './hooks';
import { durationText } from '../sim/time';

export function SiteBar() {
  const g = useGame(['ui', 'world', 'tick']);
  const site = g.site;
  const next = siteplan.nextTower(site);
  const p = g.placing;
  if (p) {
    return (
      <div class="toolbanner touch site-place" role="group" aria-label={`Place Tower ${next.n}`}>
        <div class="tb-row">
          <span class={`tb-text ${p.reason ? 'neg' : ''}`}>
            <b>Tower {next.n}</b> · {p.reason ?? 'Drag the outline, or tap where it goes. Its front faces the arrow.'}
          </span>
        </div>
        <div class="tb-row">
          <button onClick={() => g.turnPlacing()} title="Turn (R)"><Icon.turnR /> Turn</button>
          <button class="primary grow" disabled={!!p.reason} onClick={() => g.confirmPlacing()}>Buy the land · {money(next.cost)}</button>
          <button onClick={() => g.cancelPlacing()} aria-label="Cancel" title="Cancel (Esc)"><Icon.close /></button>
        </div>
      </div>
    );
  }
  const full = next.n > SITE.MAX_TOWERS;
  return (
    <section class="panel sitebar" aria-label="Your site">
      <div class="side-head">
        <h3>Your site</h3>
        <button class="ghost icon" title="Turn the view (Q)" aria-label="Turn the view left" onClick={() => g.renderer.turnSite(-1)}><Icon.turnL /></button>
        <button class="ghost icon" title="Turn the view (E)" aria-label="Turn the view right" onClick={() => g.renderer.turnSite(1)}><Icon.turnR /></button>
      </div>
      <div class="panel-body">
        <div class="site-towers">
          {site.towers.map((t) => (
            <button class={`site-tower ${t === g.world ? 'on' : ''}`} onClick={() => g.enterTower(t.towerId)}>
              <b>{t.name}</b>
              <span>{t === g.world ? 'You were here · ' : ''}{t.floorsAbove} floor{t.floorsAbove === 1 ? '' : 's'} · {t.population} people</span>
            </button>
          ))}
        </div>
        <p class="small muted">Tap a tower to fly in. Your towers share one bank balance, star rating and level; each keeps its own tenants, reputation and Finances.</p>
        {!full && (
          <button class="primary wide" disabled={!!next.reason} onClick={() => g.startPlaceTower()}>
            Add Tower {next.n} · land {money(next.cost)}
          </button>
        )}
        {next.reason && <p class="small muted why">{next.reason}{!full && next.reason.startsWith('Tower') ? ` (★${next.star} on the Rank panel)` : ''}.</p>}
        {site.towers.length > 1 && <p class="small muted">Your towers are joined across the lawn: each one's shops, cafés, gyms and green space count as in reach for the other, with the walk added (longer in bad weather). A Sky Link or an Underground Concourse (rooms, from ★3) makes the crossing quicker, and a concourse also shares a Metro Station or Car Park.</p>}
      </div>
    </section>
  );
}

/** Inspector: which tower a Sky Link or Underground Concourse goes to, how long the crossing is, and (a concourse) what it shares. */
export function TowerLinkSection({ w, r }: { w: World; r: Room }) {
  const others = w.towers.filter((t) => t !== w);
  const to = r.link !== undefined ? w.tower(r.link) : undefined;
  const under = r.kind === 'concourse';
  const cross = to ? (under ? siteplan.concourseSeconds(w, to) : siteplan.crossingSeconds(w, to)) : 0;
  const lawn = to ? siteplan.groundSeconds(w, to, 'clear') : 0;
  const far = cross >= AMENITY.NONE_S ? 'Too far apart: nothing across counts.' : cross > AMENITY.FULL_S ? 'A long crossing: places across count for less.' : 'A short crossing.';
  const metro = under ? siteplan.sharedVia(w, 'metro') : null;
  const park = under ? siteplan.sharedVia(w, 'carPark') : null;
  const shares = [metro?.via === r ? `${metro.tower.name}'s Metro Station` : '', park?.via === r ? `${park.tower.name}'s Car Park` : ''].filter(Boolean);
  return (
    <section>
      <h4>Goes to</h4>
      {others.length ? (
        <div class="seg" role="group" aria-label="Goes to">
          {others.map((t) => <button class={t === to ? 'on' : ''} aria-pressed={t === to} onClick={() => game.setLink(r.id, t.towerId)}>{t.name}</button>)}
        </div>
      ) : <p class="small">No other tower on your site any more.</p>}
      {to && (
        <div class="facts">
          <div><span>Crossing</span><b>{durationText(cross)}</b></div>
          <div><span>Across the lawn instead</span><b>{durationText(lawn)}{under ? '' : ' (longer in bad weather)'}</b></div>
        </div>
      )}
      <p class="small muted">{to ? `${far} ` : ''}Its shops, cafés, gyms and green space count as in reach for this tower's people, with the crossing added{under ? ', whatever the weather' : ''}. Nobody actually walks across.</p>
      {under && (shares.length
        ? <p class="small">Shares {shares.join(' and ')}: people who'd come by {metro?.via === r && park?.via === r ? 'train or car' : metro?.via === r ? 'train' : 'car'} arrive and leave through here.</p>
        : <p class="small muted">If this tower has no Metro Station or Car Park and the tower it goes to does, people arrive and leave through here.</p>)}
    </section>
  );
}
