/**
 * Mystery shoppers: when they come, what they notice, and the article they write.
 * Their walk through the building is ordinary visitor movement (people.ts calls the on* hooks
 * here); this module schedules visits, collects notes and turns them into an article.
 * Each paper sends its own critic with their own taste and voice; all the numbers and wording
 * live in data/reviews.ts.
 */
import { BALANCE } from '../data/balance';
import { BUSINESS, type MenuItem } from '../data/business';
import { XP } from '../data/levels';
import * as progress from './progress';
import { CRITICS, HEADLINES, ORDER_LINES, ORDER_VERBS, PART_GRIPE, PART_PRAISE, REVIEWS, SAY, VERDICTS, WEATHER_WORDS, type CriticDef, type ReviewMoment } from '../data/reviews';
import { ROOMS } from '../data/rooms';
import { SEASONS } from '../data/seasons';
import { STAR_RANKS } from '../data/stars';
import { DAY, HOUR, WEEKDAY_NAMES, clockText, durationText, hourOf, weekdayOf } from './time';
import type { Agent, Article, CriticVisit, Person, ReviewNote, ReviewPart, ReviewState, Room } from './types';
import { levelName, type World } from './world';
import * as business from './business';
import * as economy from './economy';
import * as people from './people';
import * as seasons from './seasons';
import * as triptime from './triptime';
import * as units from './units';
import * as lobby from './lobby';
import * as pets from './pets';
import { PETS } from '../data/pets';
import { GUIDE } from '../data/guide';
import * as brands from './brands';
import * as guide from './guide';
import * as upg from './upgrades';

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rand = (w: World, [a, b]: [number, number]) => w.rng.range(a, b);
/** The name on the sign (a tenant's brand, or your house brand), or the kind of room. */
const name = (r: Room) => r.brand?.name ?? ROOMS[r.kind].name;
/** "the ground floor", "3F", "B1". */
const floorText = (l: number) => (l === 0 ? 'the ground floor' : levelName(l));
const at = (r: Room) => (r.brand ? `${r.brand.name} on ${floorText(r.level)}` : `the ${name(r)} on ${floorText(r.level)}`);
const spot = (r: Room) => ({ level: r.level, x: r.x + r.w / 2 });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Lower-case the first letter, unless it starts with "I" (as in "I waited…"). */
const uncap = (s: string) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const priceText = (n: number) => (n < 20 ? `$${n.toFixed(2)}` : `$${Math.round(n)}`);

export function freshState(w: World): ReviewState {
  return { nextT: w.t + REVIEWS.FIRST_SURPRISE_DAYS * DAY, reason: 'surprise', buzz: 0, history: [], nextId: 1 };
}

/** The critic on a visit (by id, or by paper for anything older). */
export function criticOf(c: Pick<CriticVisit, 'critic' | 'paper'>): CriticDef {
  return CRITICS.find((x) => x.id === c.critic) ?? CRITICS.find((x) => x.paper === c.paper) ?? CRITICS[0];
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
  const ready = w.host ? null : readyForReview(w); // the promotion review is at the site's first tower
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

/** Send a critic in now (a random one, not the last paper again, unless `id` picks one). */
export function begin(w: World, id?: string) {
  const ready = w.reviews.reason === 'promotion' ? readyForReview(w) : null;
  const last = w.reviews.history[w.reviews.history.length - 1];
  const cr = CRITICS.find((x) => x.id === id) ?? w.rng.pick(CRITICS.filter((x) => x.paper !== last?.paper));
  w.critic = {
    pid: -1, start: w.t, paper: cr.paper, author: cr.name, critic: cr.id, notes: [], visited: [], tried: [],
    waits: [], spent: 0, bought: [], top: 0, stops: [], used: [], forRank: ready?.rank, bar: ready?.bar,
  };
  const p = people.spawnCritic(w);
  if (!p) { w.critic = null; w.reviews.nextT = w.t + HOUR; return; }
  p.name = cr.name;
  // first impressions: the ground-floor lobby
  const dirt = w.hallDirt.get(0) ?? 0;
  const s0 = w.strips.get(0);
  const focus = s0 ? { level: 0, x: (s0.x0 + s0.x1) / 2 } : undefined;
  if (dirt >= 40) note(w, 'clean', 100 - dirt * REVIEWS.DIRT_PENALTY, '🧹 Dirty lobby', say(w, 'lobbyDirty'), focus);
  else if (dirt <= 15) note(w, 'clean', 96, '✨ Spotless lobby', say(w, 'lobbySpotless'), focus);
  else note(w, 'clean', 100 - dirt * REVIEWS.DIRT_PENALTY, '', say(w, 'lobbyOk'), focus);
  // the lobby's look and features
  const ls = lobby.style(w);
  if (ls.vibe) note(w, 'vibe', 70 + ls.vibe, `✨ ${ls.name} lobby`, ls.critic, focus);
  const first = w.rooms.get(w.critic.tried[0]);
  if (lobby.has(w, 'concierge') && first) note(w, 'access', 92, '🛎️ Helpful concierge', say(w, 'concierge', { place: at(first) }), focus);
  if (lobby.has(w, 'media')) note(w, 'vibe', 84, '📺 Media wall', say(w, 'mediaWall'), focus);
  if (lobby.has(w, 'robots')) note(w, 'clean', 92, '🤖 Robot cleaners', say(w, 'robots'), focus);
  if (lobby.has(w, 'walkways')) note(w, 'access', 88, '🛤️ Moving walkways', say(w, 'walkways'), focus);
  // a pet-friendly tower (and whether the dog owners clean up)
  const petTier = pets.tierDef(w.pets.tier);
  if (petTier) note(w, 'vibe', 74 + 4 * petTier.tier, `🐾 ${petTier.name} pet-friendly`, PETS.CRITIC_TIER.replace('{tier}', petTier.name), focus);
  if (pets.recentComplaints(w).filter((c) => c.kind === 'mess').length >= PETS.CRITIC_MESS_AT) note(w, 'clean', 55, '🐾 Pet mess', PETS.CRITIC_MESS, focus);
  w.notify('good', `🕵️ ${cr.name}, ${cr.beat} at ${cr.paper}, just walked in${ready ? ` to judge your ★${ready.rank} bid` : ''}. They care most about ${cr.cares}. Tap to follow them.`, { follow: p.id });
  w.emit('critic', p.id);
}

function note(w: World, part: ReviewPart, score: number, bubble: string, line: string | Said, focus?: ReviewNote['focus']) {
  const text = typeof line === 'string' ? line : line.text;
  w.critic?.notes.push({ t: w.t, part, score: clamp(score), bubble, line: text, focus, moment: typeof line === 'string' ? undefined : line.m });
}

// ───────────────────────── wording ─────────────────────────
type Vars = Record<string, string | number>;
/** A filled-in sentence and the moment it describes. */
interface Said { text: string; m: ReviewMoment }

/** Fill {placeholders}; {Place} capitalises {place}. Unknown ones are left as they are. */
export function fill(text: string, vars: Vars): string {
  return text.replace(/\{(\w+)\}/g, (all, k: string) => {
    if (vars[k] !== undefined) return String(vars[k]);
    const lower = k.charAt(0).toLowerCase() + k.slice(1);
    if (lower !== k && vars[lower] !== undefined) return capital(String(vars[lower]));
    return all;
  });
}

/** Lines that suit this kind of place: untagged ones, plus "food:" or "other:" ones to match. */
const suits = (pool: string[] | undefined, cat?: 'food' | 'other') =>
  (pool ?? []).filter((t) => { const tag = /^(food|other):/.exec(t)?.[1]; return !tag || tag === cat; });

/** The critic's own wording for a moment (or the everyday wording), filled in. They avoid saying the same thing twice. */
function say(w: World, m: ReviewMoment, vars: Vars = {}, cat?: 'food' | 'other'): Said {
  const c = w.critic;
  const own = suits(c ? criticOf(c).say[m] : undefined, cat);
  const everyday = suits(SAY[m], cat);
  const unused = (pool: string[]) => pool.filter((t) => !c?.used?.includes(t));
  // their own words first, then everyday ones they haven't used, and only then a repeat
  const pick = [unused(own), unused(everyday), own, everyday].find((p) => p.length) ?? [];
  const text = w.rng.pick(pick) ?? '';
  c?.used?.push(text);
  return { text: fill(text.replace(/^(food|other):/, ''), { clock: clockText(w.t), ...weatherVars(w), ...vars }), m };
}

function weatherVars(w: World): Vars {
  const [adj, noun] = WEATHER_WORDS[seasons.weather(w)] ?? ['fine', 'weather'];
  return seasons.on(w) ? { weather: adj, weatherNoun: noun } : { weather: 'fine', weatherNoun: 'weather' };
}

/** "a rainy Tuesday in autumn" (or just "a Tuesday" without seasons). */
function whenText(w: World, t: number): string {
  const day = WEEKDAY_NAMES[weekdayOf(t)];
  if (!seasons.on(w)) return `a ${day}`;
  const adj = (WEATHER_WORDS[seasons.weather(w)] ?? ['fine'])[0];
  return `${/^[aeiou]/.test(adj) ? 'an' : 'a'} ${adj} ${day} in ${SEASONS[seasons.seasonId(w)].name.toLowerCase()}`;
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

// ───────────────────────── what they notice (called from people.ts and lifts.ts) ─────────────────────────
/** They stepped into a lift car: remember how full it was. */
export function onBoard(w: World, riders: number, cap: number, level: number) {
  const c = w.critic;
  if (!c) return;
  const n = Math.max(0, riders - 1);
  if (!c.ride || n > c.ride.n) c.ride = { n, cap, level };
}

/** A trip ended: how long they waited for lifts and how long the rest took, against a fair trip. */
export function onTrip(w: World, p: Person, a: Agent, score: number) {
  const c = w.critic;
  if (!c) return;
  const cr = criticOf(c);
  const tt = triptime.measure(a, w.t);
  const lift = a.legs.find((l) => l.t === 'lift');
  const where = a.dest.kind === 'room' ? w.rooms.get(a.dest.roomId) : undefined;
  const from = c.at !== undefined ? w.rooms.get(c.at) : undefined;
  const v: Vars = { from: from ? at(from) : 'the street', to: where ? at(where) : 'the street', time: durationText(tt.wait + tt.travel), over: durationText(tt.travel - tt.fair) };
  let said = false;
  if (lift) {
    c.waits?.push(a.waited);
    const vw = { ...v, wait: durationText(a.waited), floor: floorText(lift.from) };
    const long = REVIEWS.LONG_WAIT_S * cr.patience;
    if (a.waited >= long) {
      note(w, 'access', Math.min(score, 45 - (a.waited - long) * 1.5), `👎 Waited ${durationText(a.waited)}`, say(w, 'waitLong', vw), { level: lift.from, x: a.x });
      said = true;
    } else if (a.waited < REVIEWS.QUICK_WAIT_S * cr.patience) {
      note(w, 'access', Math.max(score, 88), '👍 Quick lift', say(w, 'waitQuick', vw), { level: lift.from, x: a.x });
      said = true;
    }
  }
  const ride = c.ride;
  c.ride = undefined;
  if (ride && ride.cap >= 4 && ride.n + 1 >= ride.cap * REVIEWS.CROWDED_SHARE) {
    note(w, 'access', REVIEWS.CROWDED_SCORE - (cr.crowdCare - 1) * 30, '😣 Packed lift', say(w, 'crowded', { n: ride.n, floor: floorText(ride.level) }), { level: ride.level, x: a.x });
    said = true;
  }
  if (tt.travel - tt.fair > REVIEWS.TRIP_OVER_S) {
    note(w, 'access', Math.min(score, 40), '😩 Long way round', say(w, 'tripLong', v), { level: a.level, x: a.x });
  } else if (!said) {
    note(w, 'access', score, '', say(w, score >= 70 ? 'tripOk' : 'tripSlow', v));
  }
  // the corridor on the floor they arrived at
  if (where && where.level !== 0) {
    const d = w.hallDirt.get(where.level) ?? 0;
    const bub = `🧹 Grubby ${levelName(where.level)}`;
    if (d >= 45 && !c.notes.some((n) => n.bubble === bub)) note(w, 'clean', 100 - d * REVIEWS.DIRT_PENALTY, bub, `The corridor on ${floorText(where.level)} was grubby.`, spot(where));
  }
  void p;
}

/** They couldn't find a way to where they were going. */
export function onStuck(w: World, r?: Room) {
  note(w, 'access', 0, '❓ Can\'t get there', r ? say(w, 'stuck', { place: at(r) }) : say(w, 'lost'), r ? spot(r) : undefined);
}

/** A venue turned them away at the door. */
export function onTurnedAway(w: World, r: Room, why: 'closed' | 'full' | 'busy') {
  if (!w.critic) return;
  note(w, 'venues', 5, `🚫 ${name(r)} ${why === 'busy' ? 'no staff' : why}`, say(w, why === 'busy' ? 'noStaff' : why, { place: at(r) }), spot(r));
}

/** They got in: first impressions of the place (crowd, view, décor, the weather outdoors). */
export function onVenueIn(w: World, r: Room) {
  const c = w.critic;
  if (!c) return;
  c.visited.push(r.id);
  c.top = Math.max(c.top ?? 0, r.level);
  const v = { place: at(r), height: `${r.level * BALANCE.FLOOR_M} m` };
  const cap = upg.capacity(r) || 1;
  const full = (r.inside ?? 0) / cap;
  if (r.level >= REVIEWS.VIEW_LEVEL) note(w, 'vibe', 96, '🌆 What a view', say(w, 'view', v), spot(r));
  if (units.installed(r).some((u) => u.id === 'decor')) note(w, 'vibe', 90, '🪴 Lovely décor', say(w, 'decor', v), spot(r));
  if (ROOMS[r.kind].outdoor && seasons.on(w)) {
    const wx = seasons.weather(w);
    if (wx === 'clear') note(w, 'vibe', 92, '☀️ Lovely out here', say(w, 'outdoorNice', v), spot(r));
    else if (wx !== 'cloudy') note(w, 'vibe', 45, `🌧️ ${capital((WEATHER_WORDS[wx] ?? ['', 'weather'])[1])}`, say(w, 'outdoorPoor', v), spot(r));
  }
  if (full > 0.92) note(w, 'vibe', 35, '😣 Packed', say(w, 'packed', v), spot(r));
  else if (full < 0.15 && cap >= 8) note(w, 'vibe', 50, '🦗 Empty', say(w, 'empty', v), spot(r));
  else note(w, 'vibe', 76, '', say(w, 'buzzy', v), spot(r));
}

/** What they had at a venue: one or two things off its menu, at what they cost. */
function order(w: World, r: Room): { text: string; items: string[]; total: number; verb: string } {
  const menu = BUSINESS[r.kind]?.menu ?? [];
  if (!menu.length) return { text: fill(ORDER_LINES.browse[0], { place: at(r) }), items: [], total: 0, verb: '' };
  let picks = menu.filter((m) => w.rng.chance(Math.min(0.9, m.pop * 1.4))).slice(0, 2);
  if (!picks.length) picks = [menu.reduce((a, b) => (b.pop > a.pop ? b : a))];
  const cost = (m: MenuItem) => (business.isRun(r) ? business.priceOf(w, r, m) : Math.round(business.fairPrice(w, r, m) * 10) / 10);
  const total = picks.reduce((t, m) => t + cost(m), 0);
  const items = picks.map((m) => `the ${m.name.replace(/\s*\(.*\)/, '').toLowerCase()}`);
  const verb = ORDER_VERBS[ROOMS[r.kind].category] ?? 'paid for';
  return { text: fill(ORDER_LINES.only[0], { place: at(r), verb, items: listText(items), price: priceText(total) }), items, total, verb };
}

/** A member of staff on duty, by first name, and their job. */
function someone(w: World, r: Room): { staff: string; role: string } {
  const team = business.staffOf(w, r.id).filter((s) => business.onDuty(w, s));
  const s = team.length ? w.rng.pick(team) : undefined;
  if (!s) return { staff: 'the manager', role: 'manager' };
  return { staff: s.name.split(' ')[0], role: (business.role(r, s.role)?.name ?? 'staff').toLowerCase() };
}

/** Leaving a venue: cleanliness, what they had, service and prices. */
export function onVenueDone(w: World, r: Room) {
  const c = w.critic;
  if (!c) return;
  const cr = criticOf(c);
  c.at = r.id;
  const v = { place: at(r) };
  const d = r.dirt ?? 0;
  if (d >= 40) note(w, 'clean', 100 - d * REVIEWS.DIRT_PENALTY, '🤢 Needs a clean', say(w, 'dirty', v), spot(r));
  else if (d <= 10) note(w, 'clean', 95, '✨ Spotless', say(w, 'spotless', v), spot(r));
  else note(w, 'clean', 100 - d * REVIEWS.DIRT_PENALTY, '', say(w, 'cleanOk', v), spot(r));

  const o = order(w, r);
  c.spent = (c.spent ?? 0) + o.total;
  if (ROOMS[r.kind].category === 'food') c.bought?.push(...o.items);
  const cat = ROOMS[r.kind].category === 'food' ? 'food' : 'other';
  /** What they had, then what they thought of it. */
  const verdict = (m: ReviewMoment, vars: Vars = {}): Said => { const sd = say(w, m, { ...v, ...vars }, cat); verdictText = sd.text; return { text: `${o.text} ${sd.text}`, m }; };
  let verdictText = '';
  if (business.isRun(r)) {
    const skill = business.avgSkill(w, r);
    const lo = Math.floor(skill), hi = Math.min(5, lo + 1);
    let q = REVIEWS.SKILL_SCORE[lo] + (REVIEWS.SKILL_SCORE[hi] - REVIEWS.SKILL_SCORE[lo]) * (skill - lo);
    const vr = business.valueRatio(w, r);
    const over = (vr - 1) * 10;
    q += (over > 0 ? -over * REVIEWS.OVERPRICE_PER_10 : -over * REVIEWS.OVERPRICE_PER_10 * 0.5) * cr.priceCare;
    const who = someone(w, r);
    if (vr > 1.15) note(w, 'venues', q, '💸 Pricey', verdict('pricey', who), spot(r));
    else if (vr < 0.92) note(w, 'venues', q, '💰 Bargain', verdict('bargain', who), spot(r));
    else if (skill >= 3.8) note(w, 'venues', q, '😋 Great service', verdict('greatService', who), spot(r));
    else if (skill <= 2.2) note(w, 'venues', q, '🙄 Slow service', verdict('slowService', who), spot(r));
    else note(w, 'venues', q, '', verdict('decent', who), spot(r));
  } else {
    // a leased place: how happy the tenant is, its fit-out, and its food (or, for a shop, how posh it is)
    let q = REVIEWS.LEASED_BASE + units.installed(r).length * 6 + (r.sat - 60) * 0.3;
    if (brands.isFood(r.kind)) q = 0.4 * q + 0.6 * guide.quality(w, r);
    else if (r.brand?.level) q += (r.brand.level - 2) * 6;
    if (q >= 78) note(w, 'venues', q, '😋 Loved it', verdict('leasedGreat'), spot(r));
    else if (q < 55) note(w, 'venues', q, '😐 Meh', verdict('leasedMeh'), spot(r));
    else note(w, 'venues', q, '', verdict('leasedOk'), spot(r));
  }
  const spoons = guide.spoonsOf(r);
  if (spoons) note(w, 'venues', 84 + spoons * 5, `${GUIDE.ICON} ${guide.spoonWord(spoons)}`, GUIDE.CRITIC_NOTE.replace('{name}', name(r)).replace('{n}', String(spoons)).replace('{spoons}', spoons === 1 ? GUIDE.SPOON : `${GUIDE.SPOON}s`), spot(r));
  c.stops?.push({ place: at(r), verb: o.verb, items: listText(o.items), price: priceText(o.total), verdict: verdictText, line: c.notes[c.notes.length - 1].line });
}

// ───────────────────────── the article ─────────────────────────
function band<T>(table: [number, T][], stars: number): T {
  for (const [min, v] of table) if (stars >= min) return v;
  return table[table.length - 1][1];
}

function listText(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** The fact each critic always mentions, from what they saw. */
function beatLine(w: World, c: CriticVisit, cr: CriticDef): string {
  const waits = c.waits ?? [];
  switch (cr.focus) {
    case 'waits': {
      if (!waits.length) return 'I never needed a lift, which is its own kind of efficient.';
      const avg = waits.reduce((t, x) => t + x, 0) / waits.length, worst = Math.max(...waits);
      return `Across ${waits.length} lift ride${waits.length === 1 ? '' : 's'} I waited ${durationText(avg)} on average${waits.length > 1 ? `, ${durationText(worst)} at worst` : ''}.`;
    }
    case 'spend':
      return (c.spent ?? 0) > 0 ? `All told I spent ${priceText(c.spent!)}.` : 'I didn\'t spend a cent, mostly because I couldn\'t.';
    case 'menu':
      return c.bought?.length ? `In all I tried ${listText([...new Set(c.bought)].slice(0, 5))}.` : 'I never got to taste a thing.';
    case 'family': {
      const fun = new Set([...w.rooms.values()].filter((r) => ROOMS[r.kind].draw > 0 && !r.noAccess).filter((r) => ['leisure'].includes(ROOMS[r.kind].category) || ['bubbleTea', 'fastFood', 'arcade', 'bakery'].includes(r.kind)).map((r) => ROOMS[r.kind].name));
      return fun.size >= 2 ? `For families there's ${listText([...fun].slice(0, 4).map((n) => `the ${n}`))}.` : fun.size === 1 ? `For families there's the ${[...fun][0]}, and not much else.` : 'There\'s very little here for kids to do.';
    }
    case 'height':
      return (c.top ?? 0) >= 5 ? `The highest I got was ${floorText(c.top!)}, ${c.top! * BALANCE.FLOOR_M} m up.` : (c.top ?? 0) >= 1 ? `I never got higher than ${floorText(c.top!)}; a tower should make more of its height.` : 'I never made it off the ground floor.';
    default: {
      const yesterday = w.stats[w.stats.length - 1]?.visitors;
      return `It's home and workplace to about ${w.population.toLocaleString()} people${yesterday ? `, and ${yesterday.toLocaleString()} visitors came through yesterday` : ''}.`;
    }
  }
}

function finish(w: World) {
  const c = w.critic!;
  const cr = criticOf(c);
  const s = w.reviews;
  // variety: how many different kinds of place to eat, drink and shop are open
  const kinds = new Set(people.criticVenues(w).map((r) => r.kind)).size;
  let variety = REVIEWS.VARIETY[0][1];
  for (const [n, v] of REVIEWS.VARIETY) if (kinds >= n) variety = v;
  c.notes.push({ t: w.t, part: 'venues', score: variety, bubble: '', line: say(w, kinds >= 6 ? 'varietyRich' : kinds <= 1 ? 'varietyPoor' : 'varietyMid', { n: kinds }).text });
  if (!c.visited.length) c.notes.push({ t: w.t, part: 'venues', score: 10, bubble: '🚫', line: say(w, 'neverIn').text });
  w.critic = null;

  const parts: Partial<Record<ReviewPart, number>> = {};
  for (const part of Object.keys(cr.weights) as ReviewPart[]) {
    const ns = c.notes.filter((n) => n.part === part);
    if (!ns.length) continue;
    const mean = ns.reduce((t, n) => t + n.score, 0) / ns.length;
    const low = Math.min(...ns.map((n) => n.score));
    parts[part] = Math.round(mean * (1 - REVIEWS.WORST_MOMENT_WEIGHT) + low * REVIEWS.WORST_MOMENT_WEIGHT);
  }
  let num = 0, den = 0;
  for (const [part, v] of Object.entries(parts) as [ReviewPart, number][]) { num += v * cr.weights[part]; den += cr.weights[part]; }
  const worstScore = Math.min(...Object.values(parts));
  const score = den ? (num / den) * (1 - REVIEWS.WORST_PART_WEIGHT) + worstScore * REVIEWS.WORST_PART_WEIGHT : 50;
  const stars = clamp(Math.round((1 + (4 * score) / 100) * 2) / 2, 1, 5);

  // the words
  const tower = w.name || 'this tower';
  const headline = w.rng.pick(band(cr.headlines.length ? cr.headlines : HEADLINES, stars)).replace('{tower}', tower);
  const stops = c.visited.map((id) => w.rooms.get(id)).filter((r): r is Room => !!r);
  const hours = (w.t - c.start) / HOUR;
  const floors = w.floorsAbove;
  const body: string[] = [];
  body.push(`${fill(w.rng.pick(cr.intro), {
    clock: clockText(c.start), when: whenText(w, c.start), hours: hours < 1.5 ? 'an hour' : `about ${Math.round(hours)} hours`,
    tower, stars: w.stars, floors: `${floors} floor${floors === 1 ? '' : 's'}`, stops: stops.length ? listText([...new Set(stops.map(at))]) : 'nowhere I could get into',
  })} ${beatLine(w, c, cr)}`);
  const good = c.notes.filter((n) => n.score >= 70).sort((a, b) => b.score - a.score);
  const bad = c.notes.filter((n) => n.score <= 45).sort((a, b) => a.score - b.score);
  const ranked = (Object.entries(parts) as [ReviewPart, number][]).sort((a, b) => b[1] - a[1]);
  const best = ranked[0], worst = ranked[ranked.length - 1];
  // the middle paragraph tells what they had at each stop, so the rest leaves those lines out
  const st = c.stops ?? [];
  const told = new Set(st.map((x) => x.line));
  if (st.length) {
    body.push(st.map((x, i) => {
      const which = !x.verb ? ORDER_LINES.browse : st.length === 1 ? ORDER_LINES.only : i === 0 ? ORDER_LINES.first : i === st.length - 1 ? ORDER_LINES.last : ORDER_LINES.next;
      return `${fill(w.rng.pick(which), x)} ${x.verdict}`.trim();
    }).join(' '));
  }
  /** One note per moment (two quick lifts make one point), leaving out what's already been told. */
  const unique = (ns: ReviewNote[], skipTold = true) => [...new Map(ns.filter((n) => !skipTold || !told.has(n.line)).map((n) => [n.moment ?? n.line, n])).values()];
  /** Notable moments (with a thought bubble) first, then the everyday ones. */
  const lines = (ns: ReviewNote[], part: ReviewPart) => {
    const notable = ns.filter((n) => n.part === part && n.bubble);
    return unique(notable.length ? notable : ns.filter((n) => n.part === part)).slice(0, 2).map((n) => n.line).join(' ');
  };
  if (best && best[1] >= 65) body.push(`${cr.praise?.[best[0]] ?? PART_PRAISE[best[0]]} ${lines(good, best[0])}`.trim());
  else body.push('I struggled to find much to praise.');
  if (worst && worst !== best && worst[1] < 60) body.push(`${cr.gripe?.[worst[0]] ?? PART_GRIPE[worst[0]]} ${lines(bad, worst[0])}`.trim());
  else if (bad.some((n) => n.bubble)) body.push(`The low point: ${uncap(bad.find((n) => n.bubble)!.line)}`);
  else body.push('Honestly, I had to look hard to find fault.');
  body.push(w.rng.pick(band(cr.verdicts.length ? cr.verdicts : VERDICTS, stars)));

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
    id: s.nextId++, day: Math.floor(w.t / DAY), paper: c.paper, author: c.author, beat: cr.beat, critic: cr.id, headline, stars, body,
    liked: unique(good.filter((n) => n.bubble), false).slice(0, 3).map((n) => ({ text: n.line, focus: n.focus })),
    disliked: unique(bad.filter((n) => n.bubble), false).slice(0, 3).map((n) => ({ text: n.line, focus: n.focus })),
    parts, forRank, bar: forRank !== undefined ? c.bar : undefined, passed, repDelta, buzz,
  };
  s.history.push(article);
  if (s.history.length > REVIEWS.KEEP) s.history.splice(0, s.history.length - REVIEWS.KEEP);
  const verdict = forRank === undefined ? '' : passed ? ` That's the ★${forRank} review passed.` : ` ★${forRank} needed ${c.bar}★: they'll send someone again in about ${REVIEWS.RETRY_DAYS} days.`;
  w.notify(stars >= 3 ? 'good' : 'warn', `📰 ${c.author} (${c.paper}) gave ${tower} ${stars}★: "${headline}".${verdict} Tap to read.`, { article: article.id });
  w.emit('article', article);
  progress.gain(w, XP.REVIEW_PER_STAR * stars, `${stars}★ review`);
  economy.checkStars(w);
}
