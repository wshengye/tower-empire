import { StarChanges } from './LevelView';
import { useEffect, useState } from 'preact/hooks';
import { STAR_RANKS } from '../data/stars';
import { BALANCE } from '../data/balance';
import { durationText } from '../sim/time';
import { Stars } from './TopBar';
import { ago, money, useGame } from './hooks';
import { ArticleView } from './PressView';
import { EventCard } from './EventView';
import { RaceView } from './RacingView';
import * as tutorial from '../sim/tutorial';
import { TUTORIAL } from '../data/tutorial';
import { SeasonCard } from './SeasonView';
import { CloudTowers, EmailCode, freeSlot } from './SignIn';
import { cloud } from '../save/cloud';
import { game } from '../game';

function Modal({ children, onClose, cls }: { children: preact.ComponentChildren; onClose?: () => void; cls?: string }) {
  return (
    <div class="modal-back" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div class={`modal panel${cls ? ` ${cls}` : ''}`} role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

export function Modals() {
  const g = useGame(['ui', 'world']);
  const [welcomeName, setWelcomeName] = useState('');
  const [guided, setGuided] = useState(true);
  // a player's first tower always gets the coach (they can skip it once the first steps are done)
  const mustCoach = game.firstTower();
  const [welcomeStep, setWelcomeStep] = useState<'choose' | 'new' | 'load'>('choose');
  // opened from the sign-in link in an email: straight to picking a tower
  useEffect(() => {
    const check = () => { if (cloud.fromLink && cloud.user && !cloud.isGuest) setWelcomeStep((s) => (s === 'choose' ? 'load' : s)); };
    check();
    return cloud.on(check);
  }, []);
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
  if (g.race) {
    return (
      <Modal cls="race-modal">
        <RaceView res={g.race} />
      </Modal>
    );
  }
  const evTower = g.site.cardTower, ev = evTower?.incidents.pending;
  if (evTower && ev && !g.peekEvent) {
    return (
      <Modal onClose={ev.result ? () => g.dismissEvent() : undefined}>
        <EventCard p={ev} w={evTower} />
      </Modal>
    );
  }
  if (g.starUp) {
    const rank = STAR_RANKS[g.starUp];
    return (
      <Modal onClose={() => { g.starUp = null; g.emit(); }}>
        <div class="starup">
          <Stars n={g.starUp} size={34} />
          <h2>{rank.title}</h2>
          <p>Your tower reached ★{g.starUp}. It's a bigger game from here.</p>
          <StarChanges star={g.starUp} />
          <button class="primary" onClick={() => { g.starUp = null; g.emit(); }}>Keep building</button>
        </div>
      </Modal>
    );
  }
  if (g.seasonCard) {
    const close = () => { g.seasonCard = null; g.emit(); };
    return <Modal onClose={close}><SeasonCard id={g.seasonCard} onClose={close} /></Modal>;
  }
  if (tutorial.openingDue(g.world) && !g.welcoming()) {
    // the tutorial coach's reward: every first step done
    return (
      <Modal>
        <div class="opening">
          <div class="opening-bow" aria-hidden="true">🎀</div>
          <h2>Grand opening</h2>
          <p><b>{g.world.name}</b> is ready for its first visitors. The ribbon is up in the lobby, a crowd is gathering outside, and the city has sent a gift of <b>{money(TUTORIAL.OPENING.GIFT, false)}</b> to celebrate.</p>
          <button class="primary big" onClick={() => g.cutRibbon()}>✂️ Cut the ribbon</button>
        </div>
      </Modal>
    );
  }
  if (firstRun && g.world.rooms.size === 0) {
    // played before? Load a tower from the cloud instead of starting on an empty lot
    const step = cloud.enabled ? welcomeStep : 'new';
    if (step === 'choose') {
      return (
        <Modal>
          <h2>Tower Empire</h2>
          <p>Build a vertical city, keep thousands of people moving, and climb to ★5.</p>
          <div class="choice">
            <button class="primary" onClick={() => setWelcomeStep('new')}><b>Start a new tower</b><span style={{ color: 'rgba(255,255,255,0.88)' }}>An empty lot in the heart of the city and {money(BALANCE.START_FUNDS, false)} to spend.</span></button>
            <button onClick={() => setWelcomeStep('load')}><b>Load my towers</b><span>Played before? Sign in with your email and carry on where you left off.</span></button>
          </div>
        </Modal>
      );
    }
    if (step === 'load') {
      return <Modal><WelcomeLoad onBack={() => setWelcomeStep('choose')} onNew={() => setWelcomeStep('new')} /></Modal>;
    }
    return (
      <Modal>
        <h2>{cloud.enabled ? 'A new tower' : 'Tower Empire'}</h2>
        <p>You've bought an empty lot in the heart of the city and {money(BALANCE.START_FUNDS, false)} to spend. Build a vertical city, keep thousands of people moving, and climb to ★5.</p>
        {mustCoach || guided ? (
          <p class="callout small">🎀 A coach will show you what to press, step by step: a lobby, an office, a lift, your first tenants. Finish the steps for your tower's <b>grand opening</b>.</p>
        ) : (
          <ol class="steps">
            <li><b>Paint a lobby</b> along the ground floor. People arrive from both ends.</li>
            <li><b>Add offices and apartments</b> above it.</li>
            <li><b>Connect floors</b> with stairs (short hops) and lifts (drag up to set the floors served).</li>
            <li><b>Watch the rush hours.</b> Long lift waits make tenants leave.</li>
          </ol>
        )}
        <form onSubmit={(e) => {
          e.preventDefault();
          const w = g.world;
          const coach = mustCoach || guided;
          w.name = welcomeName.trim() || 'My Tower';
          g.markWelcomed();
          // the coach takes over from the welcome tip, or the tip stays if they'd rather go it alone
          if (coach && !tutorial.active(w)) tutorial.restart(w);
          if (!coach && w.tutorial) { tutorial.close(w); g.goalsDone(); }
          if (coach) w.notices = w.notices.filter((n) => !n.text.startsWith('Welcome!'));
          else if (!w.notices.length) w.notify('info', 'Welcome! Start by painting a Lobby along the ground floor, then add offices above it with a lift or stairs.');
          g.setTool({ kind: 'room', room: 'lobby' }); g.emit('world'); void g.saveNow(false);
        }}>
          <label>Name your tower
            <input autoFocus maxLength={32} placeholder="e.g. Meridian Spire" value={welcomeName} onInput={(e) => setWelcomeName((e.target as HTMLInputElement).value)} />
          </label>
          {!mustCoach && <label class="check-row"><input type="checkbox" checked={guided} onChange={(e) => setGuided((e.target as HTMLInputElement).checked)} /> Coach me through the first steps (you can skip it any time)</label>}
          <div class="row">
            <button class="primary" type="submit">Break ground</button>
            {cloud.enabled && <button type="button" onClick={() => setWelcomeStep('choose')}>Back</button>}
          </div>
        </form>
      </Modal>
    );
  }
  return null;
}

/** Welcome screen → Load my towers: sign in with an emailed code, then pick a tower. */
function WelcomeLoad({ onBack, onNew }: { onBack: () => void; onNew: () => void }) {
  const [codeDone, setCodeDone] = useState(false);
  // signed in with the code here, or by the email's link (this tab or another)
  const signedIn = codeDone || (!!cloud.user && !cloud.isGuest);
  const [free, setFree] = useState<number | null | undefined>(undefined);
  const g = game;
  const startNew = async () => { if (free) await g.startFreshIn(free); onNew(); };
  return (
    <>
      <h2>Load my towers</h2>
      {!signedIn ? (
        <>
          <p>Type the email you saved your towers with. We'll email you a code to type here (or a link to open), so there's no password to remember.</p>
          {cloud.linkError && <p class="callout bad small">{cloud.linkError}</p>}
          <EmailCode create={false} onSignedIn={() => setCodeDone(true)} />
        </>
      ) : (
        <>
          <p class="small">Signed in as <b>{cloud.email}</b>. Which tower would you like to carry on with?</p>
          <CloudTowers onPick={(slot) => g.loadFromCloud(slot)} onList={(l) => setFree(freeSlot(l))}
            empty={<p class="callout small">No towers are saved to this email yet. Start a new one and it will be kept here.</p>} />
          {free === null && <p class="muted small">All {BALANCE.SAVE_SLOTS} slots hold a tower. To start a new one, load a tower first, then use Menu → Towers → New.</p>}
        </>
      )}
      <div class="row">
        <button type="button" onClick={onBack}>Back</button>
        {signedIn && free && <button type="button" onClick={() => void startNew()}>Start a new tower instead</button>}
      </div>
    </>
  );
}
