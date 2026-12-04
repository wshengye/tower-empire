/**
 * Seasons in the UI: the season chip by the clock, the Season panel (forecast, what the season
 * brings, goals, festival) and the card when a new season starts. Numbers are in data/seasons.ts.
 */
import { OUTDOOR, SEASON, SEASONS, WEATHER, type SeasonId } from '../data/seasons';
import type { RoomKind } from '../data/rooms';
import * as seasons from '../sim/seasons';
import type { World } from '../sim/world';
import { useGame, money } from './hooks';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Top bar: "☀️ Summer 4/30 · ⛈️". */
export function SeasonChip({ onClick }: { onClick: () => void }) {
  const g = useGame(['tick']);
  const w = g.world;
  const s = seasons.season(w);
  const wx = WEATHER[seasons.weather(w)];
  const title = `${s.name}, day ${seasons.dayInSeason(w)} of ${SEASON.DAYS} · today: ${wx.name}`;
  return (
    <button class="tb-season" onClick={onClick} title={title} aria-label={title} data-coach="season">
      <span>{s.emoji}</span><span class="hide-sm">{s.name}</span><span class="ss-day">{seasons.dayInSeason(w)}/{SEASON.DAYS}</span><span class="ss-wx">{wx.emoji}</span>
    </button>
  );
}

function GoalRows({ w }: { w: World }) {
  return (
    <ul class="reqs">
      {w.season.goals.map((goal) => {
        const st = seasons.goalStatus(w, goal);
        return (
          <li class={st.met ? 'met' : ''}>
            <div class="req-row"><span>{st.met ? '✓' : '○'} {seasons.goalText(goal)}</span><b>{st.text}</b></div>
            <div class="req-bar"><span style={{ width: `${st.progress * 100}%` }} /></div>
            <div class="muted small">Reward: {money(goal.reward)} and {goal.xp} XP</div>
          </li>
        );
      })}
    </ul>
  );
}

export function SeasonPanel() {
  const g = useGame(['tick']);
  const w = g.world;
  const id = seasons.seasonId(w);
  const s = SEASONS[id];
  const trouble = seasons.trouble(w);
  const next = SEASONS[SEASON.ORDER[(SEASON.ORDER.indexOf(id) + 1) % 4]];
  const last = w.season.last;
  return (
    <div class="panel-body season-panel">
      <div class="season-head">
        <span class="season-emoji">{s.emoji}</span>
        <div>
          <div class="rank-title">{s.name}</div>
          <div class="muted small">Year {seasons.yearOf(w)} · day {seasons.dayInSeason(w)} of {SEASON.DAYS} · {next.name} in {seasons.daysLeft(w)} {seasons.daysLeft(w) === 1 ? 'day' : 'days'}</div>
        </div>
      </div>
      <h4>Forecast</h4>
      <div class="forecast">
        {seasons.forecast(w).map((f, i) => {
          const wx = WEATHER[f.weather];
          return (
            <div class={`fc-day ${i === 0 ? 'today' : ''}`} title={trouble ? wx.note : wx.name}>
              <span class="fc-name">{i === 0 ? 'Today' : DAY_NAMES[f.day % 7]}</span>
              <span class="fc-emoji">{wx.emoji}</span>
              <span class="fc-wx">{wx.name}</span>
            </div>
          );
        })}
      </div>
      <p class="small muted">{trouble ? `Today: ${WEATHER[seasons.weather(w)].note}` : 'From ★2 the weather brings trouble too: rain and snow keep visitors away, storms ground air taxis, heatwaves push power use up.'}</p>
      <h4>What {s.name.toLowerCase()} brings</h4>
      <ul class="star-changes">{s.notes.map((n) => <li>{n}</li>)}</ul>
      <h4>Season goals</h4>
      {w.season.goals.length ? <GoalRows w={w} /> : (
        <p class="small muted">{w.stars < SEASON.GOALS_STAR ? `From ★${SEASON.GOALS_STAR}, every season sets three goals that pay cash and XP when it ends.` : 'Goals for this season start next season (there wasn\'t long enough left when they began).'}</p>
      )}
      {last && <p class="small muted">Last season: {last.met} of {last.of} goals met{last.met ? `, +${money(last.money)} and +${last.xp} XP` : ''}.</p>}
      <h4>Festival</h4>
      <p class="small muted">
        {seasons.festivalOn(w) ? `${s.festival.name} is on now: the lobby is decorated and festival crowds are in.`
          : w.stars < SEASON.FESTIVAL_STAR ? `From ★${SEASON.FESTIVAL_STAR}, the city invites your tower to join each season's festival (this season: ${s.festival.name}).`
          : w.season.festivalOffered === w.season.index ? `${s.festival.name} has come and gone this season.`
          : `${s.festival.name}: the city will invite you about day ${SEASON.FESTIVAL_DAY} of the season.`}
      </p>
    </div>
  );
}

/** The card when a new season starts. */
export function SeasonCard({ id, onClose }: { id: SeasonId; onClose: () => void }) {
  const g = useGame(['tick']);
  const w = g.world;
  const s = SEASONS[id];
  return (
    <div class="starup season-card">
      <div class="season-emoji big">{s.emoji}</div>
      <h2>{s.name} is here</h2>
      <p class="muted">Year {seasons.yearOf(w)}. {SEASON.DAYS} days until {SEASONS[SEASON.ORDER[(SEASON.ORDER.indexOf(id) + 1) % 4]].name.toLowerCase()}.</p>
      <ul class="star-changes">{s.notes.map((n) => <li>{n}</li>)}</ul>
      {w.season.last && <p class="small">Last season: {w.season.last.met} of {w.season.last.of} goals met{w.season.last.met ? `, +${money(w.season.last.money)} and +${w.season.last.xp} XP` : ''}.</p>}
      {w.season.goals.length > 0 && (
        <>
          <h4>This season's goals</h4>
          <ul class="season-goals">{w.season.goals.map((goal) => <li>{seasons.goalText(goal)} <span class="muted">· {money(goal.reward)} + {goal.xp} XP</span></li>)}</ul>
        </>
      )}
      <button class="primary" onClick={onClose}>On we go</button>
    </div>
  );
}

/** Inspector: how the season and today's weather treat an open-air place, and when it shuts. */
export function OutdoorSection({ w, kind }: { w: World; kind: RoomKind }) {
  const s = seasons.season(w);
  const trouble = seasons.trouble(w);
  const wx = WEATHER[seasons.weather(w)];
  const rule = OUTDOOR.rooms[kind];
  const shut = seasons.outdoorClosed(w, kind);
  const pct = (m: number) => (m >= 1 ? `+${Math.round((m - 1) * 100)}%` : `−${Math.round((1 - m) * 100)}%`);
  const shutWx = [...OUTDOOR.shutIn, ...(rule?.shutIn ?? [])].map((x) => WEATHER[x].name.toLowerCase());
  return (
    <section>
      <h4>Outdoors</h4>
      {shut && <div class="callout warn">{shut}.</div>}
      <p class="small muted">
        Open to the sky. {s.name}: {s.outdoor === 1 ? 'a normal season' : `${pct(s.outdoor)} customers`}
        {trouble ? <>; today ({wx.emoji} {wx.name}): {seasons.outdoorMul(w, kind) === 0 || shut ? 'shut' : `${pct(seasons.outdoorMul(w, kind) / s.outdoor)} on top`}.</> : '. From ★2 the weather matters too.'}
      </p>
      <p class="small muted">
        Shuts for the day in {shutWx.join(', ').replace(/, ([^,]*)$/, ' or $1')} (from ★2){rule?.closedIn?.length ? `, and all ${rule.closedIn.join(' and ')}` : ''}. Tenants don't hold a shut day or a quiet season against you.
      </p>
    </section>
  );
}
