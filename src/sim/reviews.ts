/**
 * Mystery shoppers: when they come, what they notice, and the article they write.
 * Their walk through the building is ordinary visitor movement (people.ts calls the on* hooks
 * here); this module schedules visits, collects notes and turns them into an article.
 * All the numbers and wording live in data/reviews.ts.
 */
import { XP } from '../data/levels';
import * as progress from './progress';
import { HEADLINES, PAPERS, PART_GRIPE, PART_PRAISE, REVIEWS, VERDICTS } from '../data/reviews';
import { ROOMS } from '../data/rooms';
import { STAR_RANKS } from '../data/stars';
import { DAY, HOUR, durationText, hourOf } from './time';
import type { Agent, Article, Person, ReviewNote, ReviewPart, ReviewState, Room } from './types';
import { levelName, type World } from './world';
import * as business from './business';
import * as economy from './economy';
import * as people from './people';
import * as units from './units';

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rand = (w: World, [a, b]: [number, number]) => w.rng.range(a, b);
const name = (r: Room) => ROOMS[r.kind].name;
const at = (r: Room) => `the ${name(r)} on ${levelName(r.level)}`;
const spot = (r: Room) => ({ level: r.level, x: r.x + r.w / 2 });

export function freshState(w: World): ReviewState {
  return { nextT: w.t + REVIEWS.FIRST_SURPRISE_DAYS * DAY, reason: 'surprise', buzz: 0, history: [], nextId: 1 };
}

/** The next rank and its review bar, if everything else on its checklist is met. */
export function readyForReview(w: World): { rank: number; bar: number } | null {
  const next = STAR_RANKS[w.stars + 1];
  const rq = next?.requirements.find((q) => q.review !== undefined);
  if (!next || !rq) return null;
  if (!next.requirements.every((q) => q.review !== undefined || economy.reqStatus(w, q).met)) return null;
  return { rank: next.stars, bar: rq.review! };
}

/** The latest article written for a rank's promotion review. */
export function lastFor(w: World, rank: number): Article | undefined {
  for (let i = w.reviews.history.length - 1; i >= 0; i--) if (w.reviews.history[i].forRank === rank) return w.reviews.history[i];
  return undefined;
}

// ───────────────────────── schedule ─────────────────────────
/** Midnight: fade the buzz; arrange a promotion review once the rest of the checklist is met. */
export function endOfDay(w: World) {
  const s = w.reviews;
  s.buzz *= REVIEWS.BUZZ_FADE;
  if (Math.abs(s.buzz) < 0.01) s.buzz = 0;
  if (s.passed !== undefined && s.passed <= w.stars) s.passed = undefined;
  const ready = readyForReview(w);
  if (ready && s.passed !== ready.rank && s.reason !== 'promotion') {
    s.reason = 'promotion';
    s.nextT = Math.min(s.nextT, w.t + rand(w, REVIEWS.PROMO_DELAY_DAYS) * DAY);
    w.notify('good', `Your tower meets the rest of the ★${ready.rank} checklist. A mystery shopper will visit in the next ${Math.ceil(REVIEWS.PROMO_DELAY_DAYS[1])} days, unannounced, and needs to rate it ${ready.bar}★ or better. Keep the lifts quick and the floors clean.`);
  } else if (!ready && s.reason === 'promotion') {
    // fell short again before they came: the visit still happens, as a surprise review
    s.reason = 'surprise';
  }
}

/** Each game hour: send the shopper in when they're due, and see them out if they've stayed too long. */
export function hourly(w: World) {
  const c = w.critic;
  if (c) {
    const p = w.persons.get(c.pid);
    if (p && w.t - c.start > REVIEWS.MAX_HOURS * HOUR && !(p.ag?.dest.kind === 'exit')) people.goExit(w, p, 'leave');
    return;
  }
  if (w.t < w.reviews.nextT) return;
  const h = hourOf(w.t);
  if (h < REVIEWS.ARRIVE_HOURS[0] || h >= REVIEWS.ARRIVE_HOURS[1]) return;
  if (!people.criticVenues(w).length) { w.reviews.nextT = w.t + DAY; return; } // nothing to review yet
  begin(w);
}

/** Every step: the shopper has left the building, so write the article. */
export function update(w: World) {
  if (w.critic && !w.persons.has(w.critic.pid)) finish(w);
}

function begin(w: World) {
  const ready = w.reviews.reason === 'promotion' ? readyForReview(w) : null;
  const paper = w.rng.pick(PAPERS);
  w.critic = { pid: -1, start: w.t, paper, author: '', notes: [], visited: [], tried: [], forRank: ready?.rank, bar: ready?.bar };
  const p = people.spawnCritic(w);
  if (!p) { w.critic = null; w.reviews.nextT = w.t + HOUR; return; }
  // first impressions: the ground-floor lobby
  const dirt = w.hallDirt.get(0) ?? 0;
  const s0 = w.strips.get(0);
  const focus = s0 ? { level: 0, x: (s0.x0 + s0.x1) / 2 } : undefined;
  if (dirt >= 40) note(w, 'clean', 100 - dirt * REVIEWS.DIRT_PENALTY, '🧹 Dirty lobby', 'The ground-floor lobby was grubby: litter, scuffed floors, sticky doors.', focus);
  else if (dirt <= 15) note(w, 'clean', 96, '✨ Spotless lobby', 'The lobby was spotless when I walked in.', focus);
  else note(w, 'clean', 100 - dirt * REVIEWS.DIRT_PENALTY, '', 'The lobby could have done with a mop.', focus);
  w.notify('good', `🕵️ A mystery shopper from ${paper} just walked in${ready ? ` to judge your ★${ready.rank} bid` : ''}. Tap to follow them.`, { follow: p.id });
  w.emit('critic', p.id);
}

function note(w: World, part: ReviewPart, score: number, bubble: string, line: string, focus?: ReviewNote['focus']) {
  w.critic?.notes.push({ t: w.t, part, score: clamp(score), bubble, line, focus });
}

/** The thought bubble to show above the shopper right now ('' for none). */
export function bubble(w: World): string {
  const c = w.critic;
  if (!c) return '';
  for (let i = c.notes.length - 1; i >= 0; i--) {
    const n = c.notes[i];
    if (w.t - n.t > REVIEWS.BUBBLE_S) break;
    if (n.bubble) return n.bubble;
  }
  return '';
}

// ───────────────────────── what they notice (called from people.ts) ─────────────────────────
/** A trip ended: how long they waited for lifts and walked, and how the corridor looked. */
export function onTrip(w: World, p: Person, a: Agent, score: number) {
  if (!w.critic) return;
  const lift = a.legs.find((l) => l.t === 'lift');
  const dur = w.t - a.startT;
  const where = a.dest.kind === 'room' ? w.rooms.get(a.dest.roomId) : undefined;
  if (lift && a.waited >= REVIEWS.LONG_WAIT_S) {
    note(w, 'access', Math.min(score, 45 - (a.waited - REVIEWS.LONG_WAIT_S) * 1.5), `👎 Waited ${durationText(a.waited)}`, `I waited ${durationText(a.waited)} for a lift on ${levelName(lift.from)}.`, { level: lift.from, x: a.x });
  } else if (dur > REVIEWS.LONG_TRIP_S) {
    note(w, 'access', Math.min(score, 40), '😩 Long way round', `Getting ${where ? `to ${at(where)}` : 'out'} took ${durationText(dur)}.`, { level: a.level, x: a.x });
  } else if (lift && a.waited < REVIEWS.QUICK_WAIT_S) {
    note(w, 'access', Math.max(score, 88), '👍 Quick lift', 'The lifts came quickly. I barely waited.', { level: lift.from, x: a.x });
  } else {
    note(w, 'access', score, '', score >= 70 ? 'Getting around was easy.' : 'Getting around was slow.');
  }
  // the corridor on the floor they arrived at
  if (where && where.level !== 0) {
    const d = w.hallDirt.get(where.level) ?? 0;
    if (d >= 45 && !w.critic.notes.some((n) => n.bubble === `🧹 Grubby ${levelName(where.level)}`)) note(w, 'clean', 100 - d * REVIEWS.DIRT_PENALTY, `🧹 Grubby ${levelName(where.level)}`, `The corridor on ${levelName(where.level)} was grubby.`, spot(where));
  }
  void p;
}

/** They couldn't find a way to where they were going. */
export function onStuck(w: World, r?: Room) {
  note(w, 'access', 0, '❓ Can\'t get there', r ? `I couldn't find a way to ${at(r)}.` : 'I got lost: there was no way through.', r ? spot(r) : undefined);
}

/** A venue turned them away at the door. */
export function onTurnedAway(w: World, r: Room, why: 'closed' | 'full' | 'busy') {
  if (!w.critic) return;
  const text = why === 'closed' ? 'was closed' : why === 'full' ? 'was full' : 'was too short-staffed to serve me';
  note(w, 'venues', 5, `🚫 ${name(r)} ${why === 'busy' ? 'no staff' : why}`, `I tried ${at(r)}, but it ${text}.`, spot(r));
}

/** They got in: first impressions of the place (crowd, view, décor). */
export function onVenueIn(w: World, r: Room) {
  const c = w.critic;
  if (!c) return;
  c.visited.push(r.id);
  const cap = ROOMS[r.kind].capacity || 1;
  const fill = (r.inside ?? 0) / cap;
  if (r.level >= REVIEWS.VIEW_LEVEL) note(w, 'vibe', 96, '🌆 What a view', `The view from ${at(r)} was stunning.`, spot(r));
  if (units.installed(r).some((u) => u.id === 'decor')) note(w, 'vibe', 90, '🪴 Lovely décor', `${capital(at(r))} has been beautifully done up.`, spot(r));
  if (fill > 0.92) note(w, 'vibe', 35, '😣 Packed', `${capital(at(r))} was packed. I could barely move.`, spot(r));
  else if (fill < 0.15 && cap >= 8) note(w, 'vibe', 50, '🦗 Empty', `${capital(at(r))} was almost empty, which never feels great.`, spot(r));
  else note(w, 'vibe', 76, '', `${capital(at(r))} had a nice buzz.`, spot(r));
}

/** Leaving a venue: cleanliness, service and prices. */
export function onVenueDone(w: World, r: Room) {
  if (!w.critic) return;
  const d = r.dirt ?? 0;
  if (d >= 40) note(w, 'clean', 100 - d * REVIEWS.DIRT_PENALTY, '🤢 Needs a clean', `${capital(at(r))} needed a good clean.`, spot(r));
  else if (d <= 10) note(w, 'clean', 95, '✨ Spotless', `${capital(at(r))} was spotless.`, spot(r));
  else note(w, 'clean', 100 - d * REVIEWS.DIRT_PENALTY, '', `${capital(at(r))} was clean enough.`, spot(r));

  if (business.isRun(r)) {
    const skill = business.avgSkill(w, r);
    const lo = Math.floor(skill), hi = Math.min(5, lo + 1);
    let q = REVIEWS.SKILL_SCORE[lo] + (REVIEWS.SKILL_SCORE[hi] - REVIEWS.SKILL_SCORE[lo]) * (skill - lo);
    const vr = business.valueRatio(w, r);
    const over = (vr - 1) * 10;
    q += over > 0 ? -over * REVIEWS.OVERPRICE_PER_10 : -over * REVIEWS.OVERPRICE_PER_10 * 0.5;
    if (vr > 1.15) note(w, 'venues', q, '💸 Pricey', `Prices at ${at(r)} were steep for what you get.`, spot(r));
    else if (vr < 0.92) note(w, 'venues', q, '💰 Bargain', `${capital(at(r))} was a bargain.`, spot(r));
    else if (skill >= 3.8) note(w, 'venues', q, '😋 Great service', `The staff at ${at(r)} really knew what they were doing.`, spot(r));
    else if (skill <= 2.2) note(w, 'venues', q, '🙄 Slow service', `Service at ${at(r)} was slow and muddled.`, spot(r));
    else note(w, 'venues', q, '', `${capital(at(r))} was decent.`, spot(r));
  } else {
    const q = REVIEWS.LEASED_BASE + units.installed(r).length * 6 + (r.sat - 60) * 0.3;
    if (q >= 78) note(w, 'venues', q, '😋 Loved it', `${capital(at(r))} was excellent.`, spot(r));
    else if (q < 55) note(w, 'venues', q, '😐 Meh', `${capital(at(r))} felt tired and half-hearted.`, spot(r));
    else note(w, 'venues', q, '', `${capital(at(r))} was perfectly pleasant.`, spot(r));
  }
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Lower-case the first letter, unless it starts with "I" (as in "I waited…"). */
const uncap = (s: string) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

// ───────────────────────── the article ─────────────────────────
function band<T>(table: [number, T][], stars: number): T {
  for (const [min, v] of table) if (stars >= min) return v;
  return table[table.length - 1][1];
}

function listText(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function finish(w: World) {
  const c = w.critic!;
  w.critic = null;
  const s = w.reviews;
  // variety: how many different kinds of place to eat, drink and shop are open
  const kinds = new Set(people.criticVenues(w).map((r) => r.kind)).size;
  let variety = REVIEWS.VARIETY[0][1];
  for (const [n, v] of REVIEWS.VARIETY) if (kinds >= n) variety = v;
  c.notes.push({ t: w.t, part: 'venues', score: variety, bubble: '', line: kinds >= 6 ? `There's real choice here: ${kinds} different kinds of places to eat, drink and shop.` : kinds <= 1 ? 'There is only one kind of place to go.' : `There are ${kinds} kinds of places to eat, drink and shop.` });
  if (!c.visited.length) c.notes.push({ t: w.t, part: 'venues', score: 10, bubble: '🚫', line: 'I never managed to get into a single place.' });

  const parts: Partial<Record<ReviewPart, number>> = {};
  for (const part of Object.keys(REVIEWS.WEIGHTS) as ReviewPart[]) {
    const ns = c.notes.filter((n) => n.part === part);
    if (!ns.length) continue;
    const mean = ns.reduce((t, n) => t + n.score, 0) / ns.length;
    const low = Math.min(...ns.map((n) => n.score));
    parts[part] = Math.round(mean * (1 - REVIEWS.WORST_MOMENT_WEIGHT) + low * REVIEWS.WORST_MOMENT_WEIGHT);
  }
  let num = 0, den = 0;
  for (const [part, v] of Object.entries(parts) as [ReviewPart, number][]) { num += v * REVIEWS.WEIGHTS[part]; den += REVIEWS.WEIGHTS[part]; }
  const worstScore = Math.min(...Object.values(parts));
  const score = den ? (num / den) * (1 - REVIEWS.WORST_PART_WEIGHT) + worstScore * REVIEWS.WORST_PART_WEIGHT : 50;
  const stars = clamp(Math.round((1 + (4 * score) / 100) * 2) / 2, 1, 5);

  // the words
  const tower = w.name || 'this tower';
  const headline = w.rng.pick(band(HEADLINES, stars)).replace('{tower}', tower);
  const stops = c.visited.map((id) => w.rooms.get(id)).filter((r): r is Room => !!r);
  const hours = (w.t - c.start) / HOUR;
  const body: string[] = [];
  body.push(`I spent ${hours < 1.5 ? 'an hour' : `about ${Math.round(hours)} hours`} at ${tower}, a ★${w.stars} tower of ${w.floorsAbove} floor${w.floorsAbove === 1 ? '' : 's'}${stops.length ? `, stopping at ${listText(stops.map(at))}` : ''}.`);
  const good = c.notes.filter((n) => n.score >= 70).sort((a, b) => b.score - a.score);
  const bad = c.notes.filter((n) => n.score <= 45).sort((a, b) => a.score - b.score);
  const ranked = (Object.entries(parts) as [ReviewPart, number][]).sort((a, b) => b[1] - a[1]);
  const best = ranked[0], worst = ranked[ranked.length - 1];
  const unique = (ns: ReviewNote[]) => [...new Map(ns.map((n) => [n.line, n])).values()];
  /** Notable moments (with a thought bubble) first, then the everyday ones. */
  const lines = (ns: ReviewNote[], part: ReviewPart) => {
    const notable = ns.filter((n) => n.part === part && n.bubble);
    return unique(notable.length ? notable : ns.filter((n) => n.part === part)).slice(0, 2).map((n) => n.line).join(' ');
  };
  if (best && best[1] >= 65) body.push(`${PART_PRAISE[best[0]]} ${lines(good, best[0])}`.trim());
  else body.push('I struggled to find much to praise.');
  if (worst && worst !== best && worst[1] < 60) body.push(`${PART_GRIPE[worst[0]]} ${lines(bad, worst[0])}`.trim());
  else if (bad.some((n) => n.bubble)) body.push(`The low point: ${uncap(bad.find((n) => n.bubble)!.line)}`);
  else body.push('Honestly, I had to look hard to find fault.');
  body.push(w.rng.pick(band(VERDICTS, stars)));

  // what it does
  const repDelta = Math.round((stars - 3) * REVIEWS.REP_PER_STAR);
  w.reputation = clamp(w.reputation + repDelta);
  const buzz = (stars - 3) * REVIEWS.BUZZ_PER_STAR;
  s.buzz = clamp(s.buzz + buzz, -0.3, 0.4);
  const forRank = c.forRank !== undefined && c.forRank === w.stars + 1 ? c.forRank : undefined;
  const passed = forRank !== undefined ? stars >= (c.bar ?? 0) : undefined;
  if (forRank !== undefined) {
    if (passed) { s.passed = forRank; s.reason = 'surprise'; s.nextT = w.t + rand(w, REVIEWS.SURPRISE_DAYS) * DAY; }
    else { s.reason = 'promotion'; s.nextT = w.t + REVIEWS.RETRY_DAYS * DAY; }
  } else {
    s.nextT = w.t + rand(w, REVIEWS.SURPRISE_DAYS) * DAY;
    if (s.reason === 'promotion' && readyForReview(w)) s.nextT = Math.min(s.nextT, w.t + rand(w, REVIEWS.PROMO_DELAY_DAYS) * DAY);
  }

  const article: Article = {
    id: s.nextId++, day: Math.floor(w.t / DAY), paper: c.paper, author: c.author, headline, stars, body,
    liked: unique(good.filter((n) => n.bubble)).slice(0, 3).map((n) => ({ text: n.line, focus: n.focus })),
    disliked: unique(bad.filter((n) => n.bubble)).slice(0, 3).map((n) => ({ text: n.line, focus: n.focus })),
    parts, forRank, bar: forRank !== undefined ? c.bar : undefined, passed, repDelta, buzz,
  };
  s.history.push(article);
  if (s.history.length > REVIEWS.KEEP) s.history.splice(0, s.history.length - REVIEWS.KEEP);
  const verdict = forRank === undefined ? '' : passed ? ` That's the ★${forRank} review passed.` : ` ★${forRank} needed ${c.bar}★: they'll send someone again in about ${REVIEWS.RETRY_DAYS} days.`;
  w.notify(stars >= 3 ? 'good' : 'warn', `📰 ${c.paper} gave ${tower} ${stars}★: "${headline}".${verdict} Tap to read.`, { article: article.id });
  w.emit('article', article);
  progress.gain(w, XP.REVIEW_PER_STAR * stars, `${stars}★ review`);
  economy.checkStars(w);
}
