import { SiteBar } from './SiteView';
import { useEffect, useState } from 'preact/hooks';
import { ROOMS } from '../data/rooms';
import { TRANSPORT } from '../data/transport';
import { clockText } from '../sim/time';
import type { Notice } from '../sim/types';
import { game, isTouchDevice } from '../game';
import { BuildMenu } from './BuildMenu';
import { Inspector } from './Inspector';
import { MenuPanel } from './Menu';
import { Modals } from './Modals';
import { FinancePanel, OverlayPanel, RanksPanel } from './Panels';
import { TopBar } from './TopBar';
import { CleaningPanel } from './CleaningView';
import { CriticTag, PressPanel } from './PressView';
import { CrisisChips } from './EventView';
import { Coach, CoachTip } from './CoachView';
import { LevelUpCard } from './LevelView';
import { SeasonPanel } from './SeasonView';
import { PetsPanel } from './PetsView';
import { RacingPanel } from './RacingView';
import * as racing from '../sim/racing';
import * as pets from '../sim/pets';
import * as tutorial from '../sim/tutorial';
import { Icon } from './Icons';
import { isCramped, isMobile, PHONE_QUERY, useGame, useMedia, useRailSlots, useSwipeDown } from './hooks';

type PanelId = 'build' | 'overlays' | 'finance' | 'cleaning' | 'ranks' | 'season' | 'press' | 'pets' | 'racing' | 'menu' | 'feed' | null;

const TITLES: Record<Exclude<PanelId, null>, string> = {
  build: 'Build', overlays: 'Views', finance: 'Finances', cleaning: 'Cleaning', ranks: 'Star rank', season: 'Season', press: 'Press', pets: 'Pets', racing: 'Racing', menu: 'Menu', feed: 'Advisor',
};

function ToolLabel() {
  const g = useGame(['tool', 'placement']);
  const t = g.tool;
  const p = g.placement;
  // touch: confirm a floor resize (drag of an end handle) even though no build tool is active
  if (t.kind === 'inspect') {
    if (!p?.resize || !g.pendingConfirm) return null;
    return (
      <div class="toolbanner">
        <span><b>Resize floor</b> <span class={p.check.ok ? '' : 'neg'}>· {g.describePlacement()}</span></span>
        <span class="confirm">
          <button class="primary" data-coach="confirm" disabled={!p.check.ok} onClick={() => g.commitPlacement()} aria-label="Confirm"><Icon.check /></button>
          <button onClick={() => g.cancelPlacement()} aria-label="Cancel"><Icon.close /></button>
        </span>
      </div>
    );
  }
  const moving = t.kind === 'move' ? g.world.rooms.get(t.roomId) : undefined;
  const name = t.kind === 'room' ? ROOMS[t.room].name : t.kind === 'transport' ? TRANSPORT[t.transport].name : t.kind === 'floor' ? 'Empty Floor' : t.kind === 'move' ? `Move ${moving ? ROOMS[moving.kind].name : 'room'}` : 'Demolish';
  const stop = () => { const id = t.kind === 'move' ? t.roomId : null; g.setTool({ kind: 'inspect' }); if (id !== null) g.select({ kind: 'room', id }); };
  if (isTouchDevice()) {
    // touch: tap to drop the preview, drag it (or a lobby's, floor's or lift's ends) into place, then ✓
    const span = g.spanKind();
    const hint = !p ? (t.kind === 'demolish' ? 'Tap what to demolish' : 'Tap where it should go')
      : t.kind === 'demolish' ? 'Tap ✓ to demolish'
      : span === 'h' ? 'Drag it, or pull its ◀ ▶ ends' : span === 'v' ? 'Drag it, or pull its ▲ ▼ ends' : 'Drag it to move it';
    return (
      <div class={`toolbanner touch ${t.kind === 'demolish' ? 'danger' : ''}`}>
        <div class="tb-row">
          <span class="tb-text"><b>{name}</b> {p && <span class={p.check.ok ? '' : 'neg'}>· {g.describePlacement()}</span>}</span>
          <button class="ghost" onClick={stop} aria-label={t.kind === 'move' ? 'Cancel move' : 'Stop building'}>{t.kind === 'move' ? 'Cancel' : 'Done'}</button>
        </div>
        <div class="tb-row">
          <span class="tb-hint muted">{hint}</span>
          <span class="confirm">
            {g.pendingConfirm && p && <button class="primary" data-coach="confirm" disabled={!p.check.ok} onClick={() => g.commitPlacement()} aria-label="Confirm"><Icon.check /></button>}
            {g.pendingConfirm && p && <button onClick={() => g.cancelPlacement()} aria-label="Cancel placement"><Icon.close /></button>}
            {!g.pendingConfirm && <button onClick={() => g.undo()} disabled={!g.world.lastUndo} aria-label="Undo last build"><Icon.undo /></button>}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div class={`toolbanner ${t.kind === 'demolish' ? 'danger' : ''}`}>
      <span><b>{name}</b> {p ? <span class={p.check.ok ? '' : 'neg'}>· {g.describePlacement()}</span> : <span class="muted">· {t.kind === 'transport' && TRANSPORT[t.transport].isLift ? 'drag up/down' : 'tap the tower'}</span>}</span>
      {g.pendingConfirm && p && (
        <span class="confirm">
          <button class="primary" data-coach="confirm" disabled={!p.check.ok} onClick={() => g.commitPlacement()} aria-label="Confirm"><Icon.check /></button>
          <button onClick={() => g.cancelPlacement()} aria-label="Cancel placement"><Icon.close /></button>
        </span>
      )}
      <button class="ghost" onClick={stop} aria-label={t.kind === 'move' ? 'Cancel move' : 'Stop building'}>{t.kind === 'move' ? 'Cancel' : 'Done'}</button>
    </div>
  );
}

function PlacementTip() {
  const g = useGame(['placement']);
  const p = g.placement;
  if (!p || g.pendingConfirm || isMobile()) return null;
  return <div class={`tip ${p.check.ok ? '' : 'bad'}`} style={{ left: `${p.px + 16}px`, top: `${p.py + 14}px` }}>{g.describePlacement()}</div>;
}

/** What tapping a notice does: follow someone, open an article, or show a place. */
function openNotice(n: Notice) {
  const g = game;
  // a message from another tower on the site: go there first
  if (n.tower !== undefined && (n.tower !== g.world.towerId || g.inSite) && (n.focus || n.follow !== undefined)) g.enterTower(n.tower, false);
  if (n.follow !== undefined && g.world.persons.has(n.follow)) { g.follow(n.follow); g.select({ kind: 'person', id: n.follow }); return; }
  if (n.article !== undefined) { g.openArticle(n.article); return; }
  if (n.focus) g.focusOn(n.focus.level, n.focus.x, n.roomId);
}
const tappable = (n: Notice) => !!n.focus || n.article !== undefined || (n.follow !== undefined && (n.tower !== undefined && n.tower !== game.world.towerId || game.world.persons.has(n.follow)));

/** Pop-ups under the top bar. `sheetOpen`: a phone's bottom sheet is up, so the level-up card waits for it to close. */
function Toasts({ sheetOpen }: { sheetOpen: boolean }) {
  const g = useGame(['notice', 'ui', 'select']);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const recent = g.world.notices.filter((n) => n.level !== 'info' && n.toast !== false).slice(0, 3);
  const [seen, setSeen] = useState<Record<number, number>>({});
  useEffect(() => {
    const s = { ...seen };
    let changed = false;
    for (const n of recent) if (!s[n.id]) { s[n.id] = Date.now(); changed = true; }
    if (changed) setSeen(s);
  });
  // identical messages (e.g. after skipping ahead several days) show once, with a count
  const visible: { n: (typeof recent)[number]; count: number }[] = [];
  for (const n of recent) {
    if (now - (seen[n.id] ?? now) >= 6000) continue;
    const same = visible.find((v) => v.n.text === n.text);
    if (same) same.count++; else visible.push({ n, count: 1 });
  }
  const toast = g.toast && performance.now() - g.toast.t < 2600 ? g.toast : null;
  return (
    <div class="toasts" aria-live="polite">
      <LevelUpCard held={sheetOpen} />
      {toast && <div class="toast plain">{toast.text}</div>}
      {visible.map(({ n, count }) => (
        <button class={`toast ${n.level}`} onClick={() => openNotice(n)}>{n.text}{count > 1 && <span class="toast-count"> ×{count}</span>}</button>
      ))}
    </div>
  );
}

function Feed() {
  const g = useGame(['notice', 'tick']);
  return (
    <div class="panel-body feed">
      {g.world.notices.length === 0 && <p class="muted">Nothing yet.</p>}
      {g.world.notices.map((n: Notice) => (
        <button class={`feed-item ${n.level}`} onClick={() => openNotice(n)} disabled={!tappable(n)}>
          <span class="when">{clockText(n.t)}</span>
          <span>{n.text}</span>
        </button>
      ))}
    </div>
  );
}

export function App() {
  const g = useGame(['tool', 'select', 'world', 'ui']);
  const [panel, setPanel] = useState<PanelId>(null);
  const mobile = useMedia(PHONE_QUERY);
  const toggle = (p: PanelId) => {
    const next = panel === p ? null : p;
    if (next && g.selection && isCramped()) g.select(null);
    setPanel(next);
  };
  const tool = g.tool.kind;
  const closeOnMobile = () => { if (mobile) setPanel(null); };
  const swipe = useSwipeDown(() => setPanel(null));

  // the optional tools, in the order they claim rail space; whatever doesn't fit under the top bar goes into More
  type Extra = { id: Exclude<PanelId, null> | 'undo'; icon: preact.JSX.Element; label: string };
  const extras: Extra[] = [
    { id: 'finance', icon: <Icon.chart />, label: 'Finances' },
    { id: 'cleaning', icon: <Icon.clean />, label: 'Cleaning' },
    { id: 'ranks', icon: <Icon.star />, label: 'Rank' },
    { id: 'press', icon: <Icon.news />, label: 'Press' },
    ...(pets.isOpen(g.world) ? [{ id: 'pets', icon: <Icon.paw />, label: 'Pets' } as Extra] : []),
    ...(racing.on(g.site) ? [{ id: 'racing', icon: <Icon.horseshoe />, label: 'Racing' } as Extra] : []),
    { id: 'feed', icon: <Icon.bell />, label: 'Advisor' },
    { id: 'undo', icon: <Icon.undo />, label: 'Undo' },
  ];
  const slots = useRailSlots(mobile, extras.length);
  const onRail = extras.slice(0, slots);
  // phones held upright keep Season in More too (the top bar has no room to spell it out)
  const inMore = [...extras.slice(slots), ...(mobile ? [{ id: 'season', icon: <Icon.season />, label: 'Season' } as Extra] : [])];
  const menuLabel = inMore.length ? 'More' : 'Menu';

  useEffect(() => { if (g.selection && isCramped()) setPanel(null); }, [g.selection]);
  // panels opened from outside the toolbar (the coach's "Show me")
  useEffect(() => { if (g.panelReq) { setPanel(g.panelReq); g.panelReq = null; } });
  // opening Rank ticks the coach's "See what ★2 needs" step
  useEffect(() => { if (panel === 'ranks') tutorial.seen(g.world, 'rank'); }, [panel]);

  const btn = (id: PanelId | 'inspect' | 'demolish' | 'site', icon: preact.JSX.Element, label: string, onClick: () => void, active: boolean) => (
    <button class={`tbtn ${active ? 'on' : ''}`} onClick={onClick} aria-pressed={active} title={label} data-coach={id === 'build' && panel === 'build' ? undefined : id ?? undefined}>
      {icon}<span>{label}</span>
    </button>
  );

  // the site view: your towers and Add a tower, with the top bar and pop-ups (panels from the top bar still open)
  if (g.inSite) {
    return (
      <div class="ui">
        <TopBar onRanks={() => toggle('ranks')} onSeason={() => toggle('season')} />
        {panel ? (
          <section class={`side panel site-side ${panel}`} aria-label={TITLES[panel]}>
            <div class="grab" aria-hidden="true" {...swipe} />
            <div class="side-head"><h3>{TITLES[panel]}</h3><button class="x" onClick={() => setPanel(null)} aria-label="Close"><Icon.close /></button></div>
            {panel === 'ranks' && <RanksPanel />}
            {panel === 'season' && <SeasonPanel />}
          </section>
        ) : <SiteBar />}
        <Toasts sheetOpen={false} />
        <Modals />
      </div>
    );
  }

  return (
    <div class="ui">
      <TopBar onRanks={() => toggle('ranks')} onSeason={() => toggle('season')} />
      <nav class="toolbar" aria-label="Tools">
        {btn('inspect', <Icon.inspect />, 'Inspect', () => { g.setTool({ kind: 'inspect' }); setPanel(null); }, tool === 'inspect' && panel === null)}
        {btn('build', <Icon.build />, 'Build', () => toggle('build'), panel === 'build' || tool === 'room' || tool === 'transport' || tool === 'floor')}
        {btn('demolish', <Icon.demolish />, 'Demolish', () => { g.setTool(tool === 'demolish' ? { kind: 'inspect' } : { kind: 'demolish' }); setPanel(null); }, tool === 'demolish')}
        {btn('overlays', <Icon.layers />, 'Views', () => toggle('overlays'), panel === 'overlays' || g.overlay !== 'none')}
        {btn('site', <Icon.site />, 'Site', () => { setPanel(null); g.flyToSite(); }, false)}
        {onRail.map((x) => x.id !== 'undo' && btn(x.id, x.icon, x.label, () => toggle(x.id as PanelId), panel === x.id))}
        {btn('menu', <Icon.menu />, menuLabel, () => toggle('menu'), panel === 'menu' || inMore.some((x) => x.id === panel))}
        {onRail.some((x) => x.id === 'undo') && (
          <button class="tbtn undo" onClick={() => g.undo()} title="Undo last build (Ctrl+Z)" disabled={!g.world.lastUndo}><Icon.undo /><span>Undo</span></button>
        )}
      </nav>
      {panel && (
        <section class={`side panel ${panel}`} aria-label={TITLES[panel]}>
          <div class="grab" aria-hidden="true" {...swipe} />
          <div class="side-head">
            <h3>{panel === 'menu' ? menuLabel : TITLES[panel]}</h3>
            <button class="x" onClick={() => setPanel(null)} aria-label="Close"><Icon.close /></button>
          </div>
          {/* the tools that didn't fit on the rail (or the bottom bar), as a grid at the top of More */}
          {panel === 'menu' && inMore.length > 0 && (
            <div class="more-tools" role="group" aria-label="More tools">
              {inMore.map((x) => x.id === 'undo'
                ? <button class="mtool" onClick={() => g.undo()} disabled={!g.world.lastUndo} title="Undo last build (Ctrl+Z)">{x.icon}<span>{x.label}</span></button>
                : <button class="mtool" data-coach={`mini:${x.id}`} onClick={() => setPanel(x.id as PanelId)}>{x.icon}<span>{x.label}</span></button>)}
            </div>
          )}
          {panel === 'build' && <BuildMenu onPicked={closeOnMobile} />}
          {panel === 'overlays' && <OverlayPanel onPicked={closeOnMobile} />}
          {panel === 'finance' && <FinancePanel />}
          {panel === 'cleaning' && <CleaningPanel />}
          {panel === 'ranks' && <RanksPanel />}
          {panel === 'season' && <SeasonPanel />}
          {panel === 'press' && <PressPanel />}
          {panel === 'pets' && <PetsPanel />}
          {panel === 'racing' && <RacingPanel />}
          {panel === 'menu' && <MenuPanel />}
          {panel === 'feed' && <Feed />}
        </section>
      )}
      <ToolLabel />
      <Inspector />
      <PlacementTip />
      <CriticTag />
      <Toasts sheetOpen={mobile && (panel !== null || g.selection !== null)} />
      <Modals />
      {game.following !== null && <button class="follow-chip" onClick={() => g.follow(null)}><Icon.follow /> Following · tap to stop</button>}
      {g.site.cardTower && g.peekEvent && <button class="peek-chip primary" onClick={() => g.peek(false)}>Paused · back to the decision</button>}
      <CrisisChips />
      <Coach panel={panel} />
      <CoachTip />
    </div>
  );
}
