/**
 * Press: the mystery shopper's floating marker, the article pop-up and the Press tab.
 */
import { CRITICS, PART_NAMES } from '../data/reviews';
import { criticOf } from '../sim/reviews';
import type { Article, ReviewPart } from '../sim/types';
import { game } from '../game';
import { Icon } from './Icons';
import { useGame } from './hooks';
import { GuideSection } from './VenueView';
import { CityColumn } from './CityView';
import { RacingColumn } from './RacingView';

/** "★★★½" for 3.5. */
export function starText(n: number): string {
  return '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '');
}

function followCritic() {
  const c = game.world.critic;
  if (!c) return;
  game.follow(c.pid);
  game.select({ kind: 'person', id: c.pid });
}

/** Marker over the shopper's head, with their latest thought. Moved every frame by the game. */
export function CriticTag() {
  return (
    <div class="critic-tag" ref={(el) => { game.criticTag = el; }} style={{ display: 'none' }}>
      <div class="bubble" style={{ display: 'none' }} />
      <button class="badge" data-coach="critic" onClick={followCritic} title="Mystery shopper: tap to follow" aria-label="Follow the mystery shopper">🕵️</button>
    </div>
  );
}

function Point({ text, focus }: { text: string; focus?: { level: number; x: number } }) {
  if (!focus) return <li>{text}</li>;
  return <li><button class="link" onClick={() => { game.closeArticle(); game.focusOn(focus.level, focus.x); }}>{text}</button></li>;
}

export function ArticleView({ a }: { a: Article }) {
  const parts = Object.entries(a.parts) as [ReviewPart, number][];
  const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
  return (
    <article class="article">
      <div class="masthead">{a.paper}</div>
      <div class="dateline">Day {a.day + 1} · Mystery shopper review</div>
      <h2 class="headline">{a.headline}</h2>
      <div class="byline"><span>By {a.author}{a.beat ? `, ${a.beat}` : ''}</span> <span class="stars-big" aria-label={`${a.stars} out of 5 stars`}>{starText(a.stars)}</span> <span class="muted">{a.stars} / 5</span></div>
      {a.forRank !== undefined && (
        <div class={`verdict ${a.passed ? 'pass' : 'fail'}`}>
          {a.passed ? `✓ ★${a.forRank} review passed` : `✗ ★${a.forRank} needs ${a.bar}★ or better. Another shopper will come in about a week.`}
        </div>
      )}
      {a.body.map((p) => <p>{p}</p>)}
      <div class="pros-cons">
        {a.liked.length > 0 && <div><h4>Liked</h4><ul>{a.liked.map((x) => <Point {...x} />)}</ul></div>}
        {a.disliked.length > 0 && <div><h4>Didn't like</h4><ul>{a.disliked.map((x) => <Point {...x} />)}</ul></div>}
      </div>
      <h4>Scores</h4>
      <ul class="part-scores">
        {parts.map(([k, v]) => (
          <li><span>{PART_NAMES[k]}</span><span class="req-bar"><span style={{ width: `${v}%`, background: v >= 65 ? 'var(--good)' : v >= 45 ? 'var(--mid)' : 'var(--bad)' }} /></span><b>{v}</b></li>
        ))}
      </ul>
      <p class="effects muted small">
        Reputation {a.repDelta >= 0 ? '+' : '−'}{Math.abs(a.repDelta)} · visitors {pct(a.buzz)} for a few days{a.buzz === 0 ? ' (no change)' : ''}
      </p>
    </article>
  );
}

export function PressPanel() {
  const g = useGame(['tick', 'ui']);
  const w = g.world;
  const list = w.reviews.history.slice().reverse();
  return (
    <div class="panel-body">
      {w.critic && (
        <div class="callout">
          <span>🕵️ <b>{w.critic.author}</b> ({criticOf(w.critic).beat}, {w.critic.paper}) is in the tower now. They care most about {criticOf(w.critic).cares}.</span>
          <button onClick={followCritic}><Icon.follow /> Follow</button>
        </div>
      )}
      <CityColumn w={w} />
      <RacingColumn w={w} />
      {w.reviews.buzz !== 0 && (
        <p class="muted small">Press buzz: visitors {w.reviews.buzz > 0 ? '+' : '−'}{Math.round(Math.abs(w.reviews.buzz) * 100)}% (fading day by day).</p>
      )}
      {list.length === 0 && <p class="muted">No reviews yet. A mystery shopper drops in every week or two, and when you're up for promotion.</p>}
      <div class="press-list">
        {list.map((a) => (
          <button class="press-item" onClick={() => g.openArticle(a.id)}>
            <span class="press-stars">{starText(a.stars)}<small>{a.stars}</small></span>
            <span class="press-text">
              <b>{a.headline}</b>
              <span class="muted small">{a.paper} · day {a.day + 1}{a.forRank !== undefined ? ` · ★${a.forRank} review ${a.passed ? 'passed' : 'failed'}` : ''}</span>
            </span>
          </button>
        ))}
      </div>
      <GuideSection w={w} />
      <h4>The critics</h4>
      <p class="muted small">Each paper sends the same critic every time, and each judges different things most.</p>
      <ul class="critic-list">
        {CRITICS.map((c) => {
          const last = list.find((a) => a.critic === c.id || (!a.critic && a.paper === c.paper));
          return (
            <li>
              <span><b>{c.name}</b> <span class="muted small">{c.beat}, {c.paper}</span><br /><span class="small">Cares most about {c.cares}.</span></span>
              <span class="press-stars">{last ? <>{starText(last.stars)}<small>{last.stars}</small></> : <small class="muted">not yet</small>}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
