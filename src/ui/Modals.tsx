import { useState } from 'preact/hooks';
import { STAR_RANKS } from '../data/stars';
import { ROOMS, ROOM_ORDER } from '../data/rooms';
import { TRANSPORT, TRANSPORT_ORDER } from '../data/transport';
import { BALANCE, MAX_FLOORS_BY_STAR } from '../data/balance';
import { durationText } from '../sim/time';
import { Stars } from './TopBar';
import { ago, money, useGame } from './hooks';
import { ArticleView } from './PressView';
import { EventCard } from './EventView';
import * as tutorial from '../sim/tutorial';

function Modal({ children, onClose }: { children: preact.ComponentChildren; onClose?: () => void }) {
  return (
    <div class="modal-back" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div class="modal panel" role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

export function Modals() {
  const g = useGame(['ui', 'world']);
  const [welcomeName, setWelcomeName] = useState('');
  const [guided, setGuided] = useState(true);
  const firstRun = !localStorage.getItem('tower-empire:welcomed');

  if (g.gameOver) {
    return (
      <Modal>
        <h2>Foreclosed</h2>
        <p>{g.gameOver} Funds stayed below the limit for too long.</p>
        <div class="row"><button class="primary" onClick={() => g.newTower('My Tower', g.slot)}>Start a new tower</button></div>
      </Modal>
    );
  }
  if (g.conflict) {
    const c = g.conflict;
    return (
      <Modal>
        <h2>Two different saves</h2>
        <p>This device and the cloud both changed slot {g.slot} since they last synced. Which one should we keep?</p>
        <div class="choice">
          <button onClick={() => void g.resolveConflict('local')}><b>This device</b><span>{c.local.name} · day {c.local.day} · {money(c.local.funds)} · saved {ago(c.local.savedAt)}</span></button>
          <button onClick={() => void g.resolveConflict('cloud')}><b>Cloud</b><span>{c.remote.tower_name} · day {c.remote.game_day} · {money(c.remote.funds)} · saved {ago(Date.parse(c.remote.client_saved_at))}</span></button>
        </div>
      </Modal>
    );
  }
  if (g.awayReport) {
    const r = g.awayReport;
    const net = r.income - r.expenses;
    return (
      <Modal onClose={() => { g.awayReport = null; g.emit(); }}>
        <h2>While you were away</h2>
        <p class="muted">You were gone {durationText(0) && ''}{Math.round(r.realSeconds / 60) >= 60 ? `${Math.round(r.realSeconds / 3600)} h` : `${Math.max(1, Math.round(r.realSeconds / 60))} min`}. The tower ran for {r.days.toFixed(1)} in-game days.</p>
        <ul class="breakdown big">
          <li><span>Income</span><b class="pos">+{money(r.income)}</b></li>
          <li><span>Running costs</span><b class="neg">−{money(r.expenses)}</b></li>
          <li><span>Net</span><b class={net < 0 ? 'neg' : 'pos'}>{net >= 0 ? '+' : ''}{money(net)}</b></li>
          {r.movedIn > 0 && <li><span>New tenants</span><b>{r.movedIn}</b></li>}
          {r.movedOut > 0 && <li><span>Tenants who left</span><b class="neg">{r.movedOut}</b></li>}
        </ul>
        <div class="row"><button class="primary" onClick={() => { g.awayReport = null; g.emit(); }}>Back to the tower</button></div>
      </Modal>
    );
  }
  if (g.whatsNew) {
    const n = g.whatsNew;
    return (
      <Modal onClose={() => void g.closeWhatsNew(false)}>
        <div class="whats-new">
          <div class="wn-tag">{n.live ? 'Update available' : 'What\'s new'}</div>
          {n.updates.map((u) => (
            <section>
              <h2>{u.title}</h2>
              <div class="muted small">{u.date}</div>
              <ul>{u.items.map((t) => <li>{t}</li>)}</ul>
            </section>
          ))}
          {n.live && <p class="muted small">Your tower is saved before the game reloads.</p>}
          <div class="row">
            {n.live && <button onClick={() => void g.closeWhatsNew(false)}>Later</button>}
            <button class="primary" onClick={() => void g.closeWhatsNew(n.live)}>{n.live ? 'Update now' : 'Back to the tower'}</button>
          </div>
        </div>
      </Modal>
    );
  }
  if (g.article) {
    return (
      <Modal onClose={() => g.closeArticle()}>
        <ArticleView a={g.article} />
        <div class="row"><button class="primary" onClick={() => g.closeArticle()}>Back to the tower</button></div>
      </Modal>
    );
  }
  const ev = g.world.incidents.pending;
  if (ev && !g.peekEvent) {
    return (
      <Modal onClose={ev.result ? () => g.dismissEvent() : undefined}>
        <EventCard p={ev} />
      </Modal>
    );
  }
  if (g.starUp) {
    const rank = STAR_RANKS[g.starUp];
    const unlocks = [
      ...ROOM_ORDER.filter((k) => ROOMS[k].unlockStar === g.starUp).map((k) => ROOMS[k].name),
      ...TRANSPORT_ORDER.filter((k) => TRANSPORT[k].unlockStar === g.starUp).map((k) => TRANSPORT[k].name),
    ];
    return (
      <Modal onClose={() => { g.starUp = null; g.emit(); }}>
        <div class="starup">
          <Stars n={g.starUp} size={34} />
          <h2>{rank.title}</h2>
          <p>Your tower reached ★{g.starUp}. You can now build up to {MAX_FLOORS_BY_STAR[g.starUp]} floors.</p>
          {unlocks.length > 0 && <div class="chips">{unlocks.map((u) => <span class="chip">{u}</span>)}</div>}
          <button class="primary" onClick={() => { g.starUp = null; g.emit(); }}>Keep building</button>
        </div>
      </Modal>
    );
  }
  if (firstRun && g.world.rooms.size === 0) {
    return (
      <Modal>
        <h2>Tower Empire</h2>
        <p>You've bought an empty lot in the heart of the city and {money(BALANCE.START_FUNDS, false)} to spend. Build a vertical city, keep thousands of people moving, and climb to ★5.</p>
        <ol class="steps">
          <li><b>Paint a lobby</b> along the ground floor. People arrive from both ends.</li>
          <li><b>Add offices and apartments</b> above it.</li>
          <li><b>Connect floors</b> with stairs (short hops) and lifts (drag up to set the floors served).</li>
          <li><b>Watch the rush hours.</b> Long lift waits make tenants leave.</li>
        </ol>
        <form onSubmit={(e) => {
          e.preventDefault();
          const w = g.world;
          w.name = welcomeName.trim() || 'My Tower';
          localStorage.setItem('tower-empire:welcomed', '1');
          // the goal list takes over from the welcome tip, or the tip stays if they'd rather go it alone
          if (guided && !tutorial.active(w)) tutorial.restart(w);
          if (!guided && w.tutorial) { tutorial.close(w); g.goalsDone(); }
          if (guided) w.notices = w.notices.filter((n) => !n.text.startsWith('Welcome!'));
          else if (!w.notices.length) w.notify('info', 'Welcome! Start by painting a Lobby along the ground floor, then add offices above it with a lift or stairs.');
          g.setTool({ kind: 'room', room: 'lobby' }); g.emit('world'); void g.saveNow(false);
        }}>
          <label>Name your tower
            <input autoFocus maxLength={32} placeholder="e.g. Meridian Spire" value={welcomeName} onInput={(e) => setWelcomeName((e.target as HTMLInputElement).value)} />
          </label>
          <label class="check-row"><input type="checkbox" checked={guided} onChange={(e) => setGuided((e.target as HTMLInputElement).checked)} /> Guide me with a goal list (you can skip it any time)</label>
          <div class="row"><button class="primary" type="submit">Break ground</button></div>
        </form>
      </Modal>
    );
  }
  return null;
}
