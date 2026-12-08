/**
 * Game: ties together the simulation (World), the renderer, input, build tools and saving.
 * The UI reads from the single `game` instance and listens for changes.
 */
import * as THREE from 'three';
import { newTiles, segsOf } from './sim/floors';
import { BALANCE } from './data/balance';
import { ROOMS, isHall, type RoomKind } from './data/rooms';
import { TRANSPORT, type TransportKind } from './data/transport';
import { World, levelName, type Check, type FloorPlan, type SaveData } from './sim/world';
import type { Article } from './sim/types';
import type { RaceResult } from './sim/racing';
import * as reviews from './sim/reviews';
import * as incidents from './sim/incidents';
import { catchUpSite, type AwayReport } from './sim/offline';
import * as siteplan from './sim/site';
import { SITE } from './data/site';
import * as updates from './updates';
import type { Update } from './data/updates';
import type { SeasonId } from './data/seasons';
import * as business from './sim/business';
import * as tutorial from './sim/tutorial';
import { Renderer, type Quality } from './render/renderer';
import type { Overlay } from './render/tower';
import { cloud } from './save/cloud';
import { audio } from './audio';
import { AudioBridge } from './audioBridge';
import { deleteLocal, lastSlot, loadLocal, saveLocal, syncSlot, type SyncResult } from './save/saves';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, ROOM_H = F - BALANCE.SLAB_M;
type Anchor = { start: { level: number; x: number }; cur: { level: number; x: number } };
/** Touch: how far (pixels) a finger can be from a preview's end handle, or outside the preview, and still grab it. */
const GRAB_PX = 40, GHOST_PAD_PX = 22;

export type Tool =
  | { kind: 'inspect' }
  | { kind: 'room'; room: RoomKind }
  | { kind: 'transport'; transport: TransportKind }
  | { kind: 'floor' }
  | { kind: 'move'; roomId: number }
  | { kind: 'demolish' };

export type Selection =
  | { kind: 'room'; id: number }
  | { kind: 'transport'; id: number }
  | { kind: 'person'; id: number }
  /** A floor (or the lobby) — dragged by its end handles to resize. */
  | { kind: 'strip'; level: number }
  | null;

export interface Placement {
  level: number; x: number; level2: number; x2: number;
  check: Check;
  /** Pixel position for the tooltip. */
  px: number; py: number;
  /** Set while dragging a floor's end handle. */
  resize?: { side: 'left' | 'right'; edge: number; added: number; removed: number };
  /** Demolish: the transport it would take down (an escalator can stand in front of a room). */
  tr?: number;
}

type Listener = (what: string) => void;

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;

export class Game {
  /** The tower you're in (the one built and shown side-on). */
  world!: World;
  /** Your first tower, which holds the whole site (the site plan, data/site.ts). */
  site!: World;
  /** Placing a new tower in the site view: where its outline is, and why it can't go there (null: it can). */
  placing: { place: siteplan.Placement; reason: string | null } | null = null;
  renderer!: Renderer;
  speed = 1;
  private lastSpeed = 1;
  tool: Tool = { kind: 'inspect' };
  selection: Selection = null;
  overlay: Overlay = 'none';
  placement: Placement | null = null;
  /** Touch: placement waiting for ✓ confirmation. */
  pendingConfirm = false;
  /** Touch: what the build preview was worked out from, so it can be dragged and stretched before ✓. */
  private anchor: Anchor | null = null;
  /** The kind of pointer used last ('mouse', 'touch' or 'pen'): touch gets bigger targets. */
  lastPointer = 'mouse';
  slot = 1;
  saveState: 'saved' | 'saving' | 'dirty' | 'error' = 'saved';
  lastSaved = 0;
  syncMsg = '';
  awayReport: AwayReport | null = null;
  starUp: number | null = null;
  /** A new season just started: its card shows (data/seasons.ts). */
  seasonCard: SeasonId | null = null;
  /** Levels just reached, from..to (shows the level-up card; it gathers any more that come before it's closed). */
  levelUp: { from: number; to: number } | null = null;
  gameOver: string | null = null;
  toast: { text: string; t: number } | null = null;
  conflict: Extract<SyncResult, { kind: 'conflict' }> | null = null;
  following: number | null = null;
  /**
   * Update notes on screen (the game waits while they're open). `live`: a newer version is out while
   * the game is open, so offer to reload; otherwise these are notes for the version just loaded.
   */
  whatsNew: { updates: Update[]; live: boolean } | null = null;
  private laterUpdate = 0;
  /** An article open for reading (the game waits while it's open). */
  article: Article | null = null;
  /** A race to watch (your horse ran): shown over the tower, the game paused. */
  race: RaceResult | null = null;
  /** The event card is tucked away so you can look at the tower (the game stays paused). */
  peekEvent = false;
  /** The floating marker over the mystery shopper (set by the UI). */
  criticTag: HTMLElement | null = null;
  private criticText = '';
  /** Build-menu switch: new rooms go on the market straight away (saved as a player preference). */
  openOnBuild = localStorage.getItem('tower-empire:open-on-build') !== '0';
  /** Menu → When the game is closed: game days the tower keeps running while you're away (0 = pause). */
  awayDays = (() => {
    const v = Number(localStorage.getItem('tower-empire:away-days'));
    return (BALANCE.OFFLINE_DAY_CHOICES as readonly number[]).includes(v) && localStorage.getItem('tower-empire:away-days') !== null ? v : BALANCE.OFFLINE_MAX_DAYS;
  })();
  private hiddenAt = 0;
  private listeners: Listener[] = [];
  private canvas!: HTMLCanvasElement;
  private lastFrame = 0;
  private uiTimer = 0;
  private saveTimer = 0;
  private cloudTimer = 0;
  /** Listening to each tower on the site. */
  private towerSubs = new Map<World, () => void>();
  private sound!: AudioBridge;

  // ───────────────────────── events ─────────────────────────
  on(fn: Listener) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  emit(what = 'ui') { for (const l of this.listeners) l(what); }
  showToast(text: string) { this.toast = { text, t: performance.now() }; this.emit(); }

  // ───────────────────────── startup ─────────────────────────
  async start(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const q = (localStorage.getItem('tower-empire:quality') as Quality | null) ?? (isTouchDevice() ? 'low' : 'high');
    this.renderer = new Renderer(canvas, q);
    this.sound = new AudioBridge(this.renderer);
    const slot = lastSlot();
    let loaded = false;
    if (slot) {
      const rec = await loadLocal(slot);
      if (rec) { this.slot = slot; this.useWorld(World.fromSave(rec.data), rec.data); loaded = true; }
    }
    if (!loaded) this.useWorld(World.create('My Tower', this.guidedDefault()));
    // what's new since this player last looked; then keep an eye out for newer versions
    const unseen = updates.unseenOnLoad(!localStorage.getItem('tower-empire:welcomed'));
    if (unseen.length) this.whatsNew = { updates: unseen, live: false };
    setInterval(() => void this.checkForUpdate(), updates.CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.checkForUpdate(); });
    document.addEventListener('visibilitychange', () => this.awayInBackground());
    this.bindInput();
    // browsers only allow sound after the player touches the page: start it on the first tap, click or key
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    // a soft click for buttons in the HUD (the ✓ that builds something makes its own sound)
    document.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement | null)?.closest?.('button, [role="switch"], .card');
      if (b && !b.closest('.confirm')) audio.play('click', { volume: 0.6 });
    }, { capture: true });
    window.addEventListener('resize', () => this.renderer.resize());
    window.visualViewport?.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.saveNow(true); });
    window.addEventListener('pagehide', () => { void this.saveNow(false); });
    void cloud.init().then(() => {
      // back from an email's sign-in link: say how it went (on the first screen, it opens "Load my towers")
      // (an expired link mid-game stays up as a notice; on the first screen "Load my towers" shows it too)
      if (cloud.linkError) { if (this.welcoming()) this.showToast(cloud.linkError); else this.world.notify('warn', `✉️ ${cloud.linkError} (Menu → Cloud saves)`); }
      else if (cloud.fromLink && !this.welcoming()) this.showToast(`Signed in as ${cloud.email}.`);
      return this.cloudReady();
    });
    cloud.on(() => this.emit());
    requestAnimationFrame((t) => this.frame(t));
  }

  setAwayDays(days: number) {
    this.awayDays = days;
    localStorage.setItem('tower-empire:away-days', String(days));
    this.emit();
  }

  /**
   * A tab or phone app left in the background can't run the game, so coming back after a while
   * counts as being away, the same as closing the game (and follows the same setting).
   */
  private awayInBackground() {
    if (document.hidden) { this.hiddenAt = Date.now(); return; }
    const away = this.hiddenAt ? (Date.now() - this.hiddenAt) / 1000 : 0;
    this.hiddenAt = 0;
    if (away < BALANCE.OFFLINE_MIN_HIDDEN_MIN * 60 || this.gameOver || this.awayReport) return;
    const rep = catchUpSite(this.site, away, this.awayDays);
    if (!rep) return;
    this.awayReport = rep;
    this.saveState = 'dirty';
    this.emit('world');
  }

  /** Is there a newer version on the site? If so, pop up its notes (once per version, unless updated). */
  async checkForUpdate() {
    if (this.whatsNew?.live) return;
    const newer = await updates.fetchNewer();
    if (!newer.length || newer[0].id <= this.laterUpdate) return;
    this.whatsNew = { updates: newer, live: true };
    this.emit('ui');
  }

  /** Close the update notes. `reload`: save, then load the new version. */
  async closeWhatsNew(reload: boolean) {
    const n = this.whatsNew;
    this.whatsNew = null;
    this.emit('ui');
    if (!n) return;
    if (!n.live) { updates.markSeen(updates.LATEST); return; }
    if (!reload) { this.laterUpdate = n.updates[0].id; return; }
    updates.markSeen(n.updates[0].id);
    await this.saveNow(false);
    location.reload();
  }

  private async cloudReady() {
    // on the welcome screen the player chooses: a new tower, or one of theirs from the cloud
    if (!cloud.user || this.welcoming()) return;
    const res = await syncSlot(this.slot);
    this.handleSync(res);
  }

  /** Just signed in (Menu): sync the tower being played. */
  async afterSignIn() {
    if (cloud.user && !this.welcoming()) this.handleSync(await syncSlot(this.slot));
  }

  /**
   * Load one of the player's towers from the cloud into its slot (welcome screen or Menu).
   * Returns an error to show, or null. If this device has unsynced changes in that slot, the
   * usual "two different saves" choice comes up instead of overwriting them.
   */
  async loadFromCloud(slot: number): Promise<string | null> {
    const local = await loadLocal(slot);
    const unsynced = !!local && local.data.rooms.length > 0 && local.meta.revision !== local.meta.syncedRevision;
    const res = await syncSlot(slot, unsynced ? undefined : 'cloud');
    if (res.kind === 'offline') return res.reason;
    this.slot = slot;
    this.markWelcomed();
    if (res.kind === 'downloaded') {
      this.useWorld(World.fromSave(res.data), res.data);
      this.showToast(`Welcome back to ${res.data.name}.`);
      void this.saveNow(false);
    } else {
      // this device's copy is as new as the cloud's, or both changed (then the player picks)
      if (local) this.useWorld(World.fromSave(local.data), local.data);
      if (res.kind === 'conflict') this.conflict = res;
    }
    this.emit('world');
    return null;
  }

  /** The welcome screen's new tower goes in `slot` (one with no tower in the cloud). */
  async startFreshIn(slot: number) {
    const old = this.slot;
    if (slot === old) return;
    this.slot = slot;
    // the empty lot autosaved while the welcome screen was up isn't worth keeping
    const rec = await loadLocal(old);
    if (rec && rec.data.rooms.length === 0) await deleteLocal(old);
  }

  handleSync(res: SyncResult) {
    if (res.kind === 'downloaded') {
      this.useWorld(World.fromSave(res.data), res.data);
      this.showToast('Loaded a newer save from the cloud.');
    } else if (res.kind === 'conflict') {
      this.conflict = res;
    } else if (res.kind === 'uploaded') {
      this.syncMsg = 'Synced to cloud';
    } else if (res.kind === 'offline' && cloud.enabled) {
      this.syncMsg = `Cloud: ${res.reason}`;
    }
    this.emit();
  }

  async resolveConflict(keep: 'local' | 'cloud') {
    this.conflict = null;
    this.handleSync(await syncSlot(this.slot, keep));
  }

  /** Switch to a world (new or loaded). Applies offline catch-up when loading a save. */
  useWorld(w: World, fromSave?: SaveData) {
    for (const f of this.towerSubs.values()) f();
    this.towerSubs.clear();
    this.site = w;
    this.world = w;
    this.placing = null;
    this.renderer.focus(w, 0);
    this.renderer.jumpTo(w, 'tower', 0);
    w.openOnBuild = this.openOnBuild;
    this.selection = null;
    this.following = null;
    this.placement = null;
    this.awayReport = null;
    this.article = null;
    this.race = null;
    this.gameOver = null;
    this.levelUp = null;
    if (fromSave?.savedAt) {
      const away = (Date.now() - fromSave.savedAt) / 1000;
      const before = w.level;
      const rep = catchUpSite(w, away, this.awayDays);
      if (rep && rep.days >= 0.05) this.awayReport = rep;
      // levels reached while away show on the level-up card once the report is closed
      if (w.level > before) this.levelUp = { from: before + 1, to: w.level };
    }
    this.listenTowers();
    this.frameTower(w);
    this.emit('world');
  }

  /** Listen to every tower on the site (called again when one is added). */
  private listenTowers() {
    for (const t of this.site.towers) {
      if (this.towerSubs.has(t)) continue;
      this.towerSubs.set(t, t.on((type, payload) => {
        if (type === 'starUp') { this.starUp = payload as number; this.emit(); }
        if (type === 'season') { this.seasonCard = payload as SeasonId; this.emit(); }
        if (type === 'levelUp') { this.levelUp = { from: this.levelUp?.from ?? (payload as number), to: payload as number }; this.emit(); }
        if (type === 'gameOver') { this.gameOver = payload as string; this.speed = 0; this.emit(); }
        if (type === 'construct') { this.saveState = 'dirty'; this.listenTowers(); }
        if (type === 'notice') this.emit('notice');
        if (type === 'article') { this.article = payload as Article; this.emit('ui'); }
        if (type === 'race') { this.race = payload as RaceResult; this.emit('ui'); }
        if (type === 'event') { this.peekEvent = false; this.emit('ui'); }
        // the other towers' lifts and tills are out of earshot
        if (t === this.world || t === this.site) this.sound.onWorldEvent(type, payload);
      }));
    }
  }

  /** Point the side-on camera at a tower; an empty lot is shown with the ground floor in the middle of the screen, about 60 m of it across. */
  private frameTower(w: World) {
    const s0 = w.strips.get(0);
    if (w.rooms.size === 0 && !s0) {
      const perDist = this.renderer.halfW / Math.max(1, this.renderer.dist);
      this.renderer.target.set(((w.lot.x0 + w.lot.x1) * T) / 2, F * 1.2, 0);
      this.renderer.dist = Math.max(55, Math.min(220, 30 / Math.max(0.01, perDist)));
    } else {
      this.renderer.target.set(s0 ? ((s0.x0 + s0.x1) / 2) * T : ((w.lot.x0 + w.lot.x1) * T) / 2, Math.max(12, w.floorsAbove * F * 0.4), 0);
      this.renderer.dist = Math.max(90, Math.min(400, w.floorsAbove * F * 1.6));
    }
    this.renderer.clampCamera(w);
  }

  // ───────────────────────── the site plan (data/site.ts) ─────────────────────────
  /** In the site view (or flying out to it). */
  get inSite() { return this.renderer.mode === 'site'; }

  /** Fly out to the site view (the Site button). */
  flyToSite() {
    if (this.inSite || this.renderer.flying) return;
    this.setTool({ kind: 'inspect' });
    this.select(null);
    this.following = null;
    const r = this.renderer, towers = this.site.towers;
    // over the middle of the site's towers, from in front of the tower you're in
    const cs = towers.map((t) => siteplan.centre(t.place, t.lot));
    const cx = cs.reduce((n, c) => n + c.x, 0) / cs.length, cz = cs.reduce((n, c) => n + c.z, 0) / cs.length;
    const spread = Math.max(...towers.map((t, i) => Math.hypot(cs[i].x - cx, cs[i].z - cz) + ((t.lot.x1 - t.lot.x0) * T) / 2));
    r.siteCam.x = cx; r.siteCam.z = cz;
    r.siteCam.yaw = Renderer.yawFacing(this.world.place);
    // far enough back that the towers fit across the screen (a phone held upright needs more)
    const across = Math.tan(THREE.MathUtils.degToRad(r.camera.fov / 2)) * Math.min(1.6, r.camera.aspect);
    r.siteCam.dist = Math.max(330, Math.min(900, (spread * 1.2) / across));
    r.clampSite(this.site);
    // the site panel is on the right except on phones held upright (styles.css): centre the towers in the space left of it
    if (!matchMedia('(max-width: 760px) and (orientation: portrait)').matches) r.panSite(-160, 0, this.site);
    r.flyTo(this.site, 'site');
    this.emit('world');
  }

  /** Fly into a tower from the site view (or go straight there: `fly` false). */
  enterTower(id: number, fly = true) {
    const t = this.site.tower(id);
    if (!t) return;
    this.placing = null;
    if (t !== this.world) {
      this.setTool({ kind: 'inspect' });
      this.select(null);
      this.following = null;
      this.world = t;
      t.openOnBuild = this.openOnBuild;
      this.frameTower(t);
    } else if (!this.inSite) return;
    if (fly) this.renderer.flyTo(this.site, 'tower', id); else this.renderer.jumpTo(this.site, 'tower', id);
    this.renderer.tower.overlay = this.overlay;
    this.emit('world');
  }

  /** A new tower's land is this wide (the lot every tower starts with). */
  private newLot() { return { x0: 0, x1: BALANCE.LOT_TILES }; }

  /** Where a tower turned `rot` stands with the middle of its lot at (x, z), snapped to the site's grid. */
  private placeAround(x: number, z: number, rot: number): siteplan.Placement {
    const lot = this.newLot();
    const off = siteplan.toSite({ x: 0, z: 0, rot }, ((lot.x0 + lot.x1) / 2) * T, (BALANCE.WALKWAY_M - BALANCE.ROOM_DEPTH_M) / 2);
    const snap = (v: number) => Math.round(v / SITE.SNAP_M) * SITE.SNAP_M;
    return { x: snap(x - off.x), z: snap(z - off.z), rot: ((rot % 4) + 4) % 4 };
  }

  /** Site view: Add a tower. Its outline starts on free ground, facing your first tower across a lawn if there's room. */
  startPlaceTower() {
    const next = siteplan.nextTower(this.site);
    if (next.reason) { this.showToast(next.reason); return; }
    const home = siteplan.centre(this.site.place, this.site.lot);
    let found: siteplan.Placement | null = null;
    // rings out from the middle of your first tower, starting in front of it; each spot tries facing in first
    for (let r = 110; r <= SITE.RADIUS_M - 100 && !found; r += 50) {
      const n = Math.max(8, Math.round((2 * Math.PI * r) / 60));
      for (let i = 0; i < n && !found; i++) {
        const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((2 * Math.PI) / n);
        const x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r;
        // facing in: the front looks back towards the middle (the front of a tower turned `rot` faces (sin, cos) of rot quarters)
        const facing = ((Math.round(a / (Math.PI / 2)) + 2) % 4 + 4) % 4;
        for (const rot of [facing, (facing + 1) % 4, (facing + 3) % 4]) {
          const p = this.placeAround(x, z, rot);
          if (!siteplan.landBlocked(this.site, p, this.newLot())) { found = p; break; }
        }
      }
    }
    this.placing = { place: found ?? this.placeAround(home.x, home.z + 200, 2), reason: null };
    this.checkPlacing();
    const c = siteplan.centre(this.placing.place, this.newLot());
    this.renderer.siteCam.x = c.x * 0.5 + this.renderer.siteCam.x * 0.5; this.renderer.siteCam.z = c.z * 0.5 + this.renderer.siteCam.z * 0.5;
    this.renderer.clampSite(this.site);
    this.emit('ui');
  }

  private checkPlacing() {
    const p = this.placing;
    if (!p) return;
    p.reason = siteplan.landBlocked(this.site, p.place, this.newLot()) ?? siteplan.nextTower(this.site).reason ?? null;
  }

  /** Move the outline so the middle of its lot is at a point on the site. */
  movePlacing(x: number, z: number) {
    const p = this.placing;
    if (!p) return;
    p.place = this.placeAround(x, z, p.place.rot);
    this.checkPlacing();
    this.emit('ui');
  }

  /** Turn the outline a quarter about the middle of its lot. */
  turnPlacing() {
    const p = this.placing;
    if (!p) return;
    const c = siteplan.centre(p.place, this.newLot());
    p.place = this.placeAround(c.x, c.z, p.place.rot + 1);
    this.checkPlacing();
    audio.play('click');
    this.emit('ui');
  }

  cancelPlacing() { this.placing = null; this.emit('ui'); }

  /** Point a Sky Link (in the tower you're in) at another tower on the site. */
  setLink(roomId: number, tower: number) {
    if (this.world.setLink(roomId, tower)) { this.saveState = 'dirty'; this.emit('ui'); }
  }

  /** Buy the land where the outline is, and fly in to start the new tower. */
  confirmPlacing() {
    const p = this.placing;
    if (!p) return;
    const res = this.site.addTower(p.place);
    if (typeof res === 'string') { p.reason = res; this.showToast(res); this.emit('ui'); return; }
    this.placing = null;
    this.listenTowers();
    this.saveState = 'dirty';
    audio.play('build');
    this.enterTower(res.towerId);
  }

  /** Is a screen point over the outline being placed? */
  private onPlacing(px: number, py: number): boolean {
    const p = this.placing, g = this.renderer.siteGround(px, py);
    if (!p || !g) return false;
    const f = siteplan.footprint(p.place, this.newLot());
    return g.x >= f.x0 && g.x <= f.x1 && g.z >= f.z0 && g.z <= f.z1;
  }

  /** New towers start with the tutorial coach until the player has finished or skipped it once. */
  guidedDefault(): boolean { return localStorage.getItem('tower-empire:goalsDone') !== '1'; }
  /** This player's first tower: the coach's first steps must be done before Skip appears. */
  firstTower(): boolean { return this.guidedDefault(); }
  /** Remember that this player has been through (or skipped) the coach. */
  goalsDone() { localStorage.setItem('tower-empire:goalsDone', '1'); }

  // ───────────────────────── tutorial coach ─────────────────────────
  /**
   * Coach tips for new things (data/tutorial.ts TIPS): on for new players, off for players who'd
   * been through the getting-started goals before the coach existed (they can switch them on).
   */
  tipsOn = (() => {
    const v = localStorage.getItem('tower-empire:coachTips');
    if (v === 'on' || v === 'off') return v === 'on';
    const on = localStorage.getItem('tower-empire:goalsDone') !== '1';
    localStorage.setItem('tower-empire:coachTips', on ? 'on' : 'off');
    return on;
  })();
  /** Tips this player has seen (each shows once). */
  tipsSeen: string[] = (() => { try { const a = JSON.parse(localStorage.getItem('tower-empire:tipsSeen') ?? '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } })();
  setTipsOn(on: boolean) { this.tipsOn = on; localStorage.setItem('tower-empire:coachTips', on ? 'on' : 'off'); this.emit(); }
  markTipSeen(id: string) {
    if (this.tipsSeen.includes(id)) return;
    this.tipsSeen = [...this.tipsSeen, id];
    localStorage.setItem('tower-empire:tipsSeen', JSON.stringify(this.tipsSeen));
    this.emit();
  }
  /** Skip the coach's steps (no grand opening). */
  skipCoach() { tutorial.close(this.world); this.goalsDone(); this.renderer.tower.coach.setOutline(null); this.emit(); }

  /** The outline where the coach suggests building, and the grand opening's ribbon (worked out when the tower changes). */
  private coachKey = '';
  private coachBox: { x: number; y: number; w: number; h: number } | null = null;
  /** The same outline in tiles, and what it's for (a room or transport kind): the build preview snaps to it. */
  private coachTiles: { kind: string; o: tutorial.Outline } | null = null;
  private coachMarks(w: World) {
    const fx = this.renderer.tower.coach;
    const cur = tutorial.active(w) && !this.welcoming(w) ? tutorial.current(w) : null;
    const build = !!cur && ('room' in cur.show || 'transport' in cur.show);
    const key = build ? `${w.version}|${cur!.id}|${w.funds >= 0}` : '';
    if (key !== this.coachKey) {
      this.coachKey = key;
      const o = build ? tutorial.outline(w, cur!) : null;
      this.coachBox = o ? { x: o.x0 * T, y: o.level * F, w: (o.x1 - o.x0) * T, h: (o.level2 - o.level) * F + ROOM_H } : null;
      const s = cur?.show;
      this.coachTiles = o && s ? { kind: 'room' in s ? s.room : 'transport' in s ? s.transport : '', o } : null;
    }
    fx.setOutline(this.coachHighlight ?? this.coachBox);
    const spot = tutorial.openingSoon(w) ? tutorial.ribbonSpot(w) : null;
    fx.setRibbon(spot ? { x: spot.x * T, y: spot.level * F } : null);
    // the grand opening's pop-up comes up as soon as it's due
    const due = tutorial.openingDue(w);
    if (due !== this.openingWasDue) { this.openingWasDue = due; this.emit('ui'); }
  }
  private openingWasDue = false;
  /** Where the coach's outline is (metres), for the tip beside it. */
  coachOutline() { return this.coachBox; }
  /** A coach tip marking something on the tower (the lift with a queue), in metres; null when none. */
  coachHighlight: { x: number; y: number; w: number; h: number } | null = null;

  /** The grand opening: cut the ribbon (the gift, the crowd, confetti) and look at the lobby. */
  cutRibbon() {
    const w = this.world;
    const spot = tutorial.ribbonSpot(w);
    if (!tutorial.cutRibbon(w)) return;
    this.goalsDone();
    if (spot) {
      // the lobby a little below the middle of the screen, clear of the notices under the top bar
      this.renderer.target.set(spot.x * T, spot.level * F + 6, 0);
      this.renderer.dist = Math.min(this.renderer.dist, 42);
      this.renderer.clampCamera(w);
      this.renderer.tower.coach.cut({ x: spot.x * T, y: spot.level * F });
    }
    audio.play('starUp');
    this.saveState = 'dirty';
    this.emit('world');
  }

  newTower(name: string, slot: number, guided = this.guidedDefault()) {
    this.slot = slot;
    this.useWorld(World.create(name || 'My Tower', guided));
    this.speed = 1;
    void this.saveNow(true);
  }

  async loadSlot(slot: number) {
    const rec = await loadLocal(slot);
    if (!rec) return;
    this.slot = slot;
    this.useWorld(World.fromSave(rec.data), rec.data);
    if (cloud.user) this.handleSync(await syncSlot(slot));
  }

  loadData(data: SaveData, slot: number) {
    this.slot = slot;
    this.useWorld(World.fromSave(data));
    void this.saveNow(true);
  }

  async saveNow(cloudToo: boolean) {
    try {
      this.saveState = 'saving';
      const meta = await saveLocal(this.slot, this.site.toSave());
      this.lastSaved = meta.savedAt;
      this.saveState = 'saved';
      if (cloudToo && cloud.user && !this.welcoming()) this.handleSync(await syncSlot(this.slot));
    } catch (e) {
      this.saveState = 'error';
      console.error(e);
    }
    this.emit();
  }

  // ───────────────────────── speed, tools, selection ─────────────────────────
  setSpeed(s: number) {
    if (this.gameOver) return;
    if (s > 0) this.lastSpeed = s;
    this.speed = s;
    this.emit();
  }
  togglePause() { this.setSpeed(this.speed === 0 ? this.lastSpeed || 1 : 0); }

  setTool(t: Tool) {
    this.tool = t;
    this.placement = null;
    this.pendingConfirm = false;
    this.anchor = null;
    this.renderer.tower.hideGhost();
    this.renderer.tower.buildMode = t.kind === 'room' || t.kind === 'floor' || t.kind === 'transport' || t.kind === 'move';
    if (t.kind !== 'inspect') this.select(null);
    this.emit('tool');
  }

  setOpenOnBuild(on: boolean) {
    this.openOnBuild = on;
    this.world.openOnBuild = on;
    localStorage.setItem('tower-empire:open-on-build', on ? '1' : '0');
    this.emit();
  }

  /** Open or close an empty room for rent. */
  setRoomOpen(id: number, open: boolean) {
    const r = this.world.rooms.get(id);
    const run = !!r && business.isRun(r);
    if (this.world.setRoomOpen(id, open)) {
      audio.play(open ? 'open' : 'close');
      this.showToast(run ? (open ? 'Open for business.' : 'Closed until you reopen it.') : open ? 'Open for rent — tenants can move in.' : 'Taken off the market.');
    }
  }

  /** Pick up an empty room to move it. */
  startMove(roomId: number) {
    const r = this.world.rooms.get(roomId);
    if (!r) return;
    const why = this.world.moveBlocker(r);
    if (why) { this.showToast(why); return; }
    this.setTool({ kind: 'move', roomId });
  }

  select(sel: Selection) {
    this.selection = sel;
    const tv = this.renderer.tower;
    tv.selectedRoom = sel?.kind === 'room' ? sel.id : null;
    tv.selectedTransport = sel?.kind === 'transport' ? sel.id : null;
    tv.selectedStrip = sel?.kind === 'strip' ? sel.level : null;
    tv.stripPreview = null;
    if (sel?.kind !== 'person') this.following = null;
    this.emit('select');
  }

  follow(pid: number | null) { this.following = pid; this.emit(); }

  /** A side panel something outside the toolbar asked to open (a coach tip's "Show me"); App picks it up. */
  panelReq: 'finance' | 'ranks' | 'cleaning' | 'pets' | 'season' | 'build' | 'press' | 'racing' | null = null;
  openPanel(p: NonNullable<Game['panelReq']>) { this.panelReq = p; this.emit('ui'); }

  setOverlay(o: Overlay) {
    this.overlay = o;
    this.renderer.tower.overlay = o;
    this.emit();
  }

  focusOn(level: number, x: number, roomId?: number) {
    this.renderer.target.set(x * T, level * F + 2, 0);
    this.renderer.dist = Math.min(this.renderer.dist, 110);
    this.renderer.clampCamera(this.world);
    if (roomId !== undefined && this.world.rooms.has(roomId)) { this.setTool({ kind: 'inspect' }); this.select({ kind: 'room', id: roomId }); }
  }

  undo() {
    if (this.world.undo()) this.showToast('Undone — fully refunded.');
  }

  /** The welcome screen is up (first visit, empty lot): the clock waits. */
  private welcomed = !!localStorage.getItem('tower-empire:welcomed');
  welcoming(w = this.world) { return !this.welcomed && w.rooms.size === 0; }
  markWelcomed() { this.welcomed = true; localStorage.setItem('tower-empire:welcomed', '1'); }

  // ───────────────────────── placement ─────────────────────────
  private tileAt(px: number, py: number) {
    const p = this.renderer.screenToWorld(px, py);
    if (!p) return null;
    return { x: p.x / T, level: Math.floor(p.y / F), wx: p.x, wy: p.y };
  }

  private computePlacement(start: { level: number; x: number }, cur: { level: number; x: number; wy?: number }, px: number, py: number): Placement | null {
    const w = this.world, t = this.tool;
    if (t.kind === 'room') {
      const def = ROOMS[t.room];
      if (def.paint) {
        const xa = Math.floor(start.x), xb = Math.floor(cur.x);
        return { level: start.level, x: Math.min(xa, xb), level2: start.level, x2: Math.max(xa, xb), check: w.checkPaint(t.room, start.level, xa, xb), px, py };
      }
      // over the tutorial coach's outline, the room snaps onto it
      const c = this.coachTiles;
      const onOutline = c?.kind === t.room && cur.level === c.o.level && cur.x >= c.o.x0 - 0.5 && cur.x < c.o.x1 + 0.5;
      const x = onOutline ? c!.o.x0 : Math.round(cur.x - def.tiles / 2);
      return { level: cur.level, x, level2: cur.level, x2: x + def.tiles - 1, check: w.checkRoom(t.room, cur.level, x), px, py };
    }
    if (t.kind === 'move') {
      const r = w.rooms.get(t.roomId);
      if (!r) return null;
      const x = Math.round(cur.x - r.w / 2);
      return { level: cur.level, x, level2: cur.level, x2: x + r.w - 1, check: w.checkMove(t.roomId, cur.level, x), px, py };
    }
    if (t.kind === 'floor') {
      const xa = Math.floor(start.x), xb = Math.floor(cur.x);
      return { level: start.level, x: Math.min(xa, xb), level2: start.level, x2: Math.max(xa, xb), check: w.checkFloor(start.level, xa, xb), px, py };
    }
    if (t.kind === 'transport') {
      const def = TRANSPORT[t.transport];
      // started on the tutorial coach's outline: the lift snaps onto it (a tap gives its whole span)
      const c = this.coachTiles;
      const onOutline = c?.kind === t.transport && start.level >= c.o.level && start.level <= c.o.level2 && start.x >= c.o.x0 - 0.5 && start.x < c.o.x1 + 0.5;
      const x = onOutline ? c!.o.x0 : Math.round(start.x - def.tiles / 2);
      if (onOutline && def.isLift && start.level === cur.level) return { level: c!.o.level, x, level2: c!.o.level2, x2: x + def.tiles - 1, check: w.checkTransport(t.transport, x, c!.o.level, c!.o.level2), px, py };
      if (!def.isLift) {
        const xx = Math.round(cur.x - def.tiles / 2);
        return { level: cur.level, x: xx, level2: cur.level + 1, x2: xx + def.tiles - 1, check: w.checkTransport(t.transport, xx, cur.level, cur.level + 1), px, py };
      }
      let bottom = Math.min(start.level, cur.level), top = Math.max(start.level, cur.level);
      if (top === bottom) top = bottom + 1;
      return { level: bottom, x, level2: top, x2: x + def.tiles - 1, check: w.checkTransport(t.transport, x, bottom, top), px, py };
    }
    if (t.kind === 'demolish') {
      const tile = Math.floor(cur.x);
      // an escalator runs in front of the shops: it's the target only near its moving stairs
      const tr = w.transportAt(cur.level, tile) ?? w.escalatorAt(cur.level, cur.x, cur.wy);
      if (tr) return { level: tr.bottom, x: tr.x, level2: tr.top, x2: tr.x + tr.w - 1, check: { ok: true, cost: -tr.builtCost * BALANCE.DEMOLISH_REFUND }, px, py, tr: tr.id };
      const r = w.roomAt(cur.level, tile);
      if (r) return { level: r.level, x: r.x, level2: r.level, x2: r.x + r.w - 1, check: { ok: true, cost: -ROOMS[r.kind].cost * BALANCE.DEMOLISH_REFUND }, px, py };
      return { level: cur.level, x: tile, level2: cur.level, x2: tile, check: { ok: false, reason: 'Nothing to demolish', cost: 0 }, px, py };
    }
    return null;
  }

  private showPlacement(p: Placement | null) {
    this.placement = p;
    const tv = this.renderer.tower;
    if (!p) { this.anchor = null; tv.hideGhost(); tv.stripPreview = null; this.emit('placement'); return; }
    tv.showFloorGhosts(p.check.ok ? this.newFloorSpans(p.check.floors) : []);
    if (p.resize) {
      // green = new floor, amber = tiles trimmed off, red = not allowed
      const c = p.check as Check & { x0?: number; x1?: number };
      tv.stripPreview = p.check.ok && c.x0 !== undefined && c.x1 !== undefined ? { x0: c.x0, x1: c.x1 } : null;
      const colour = !p.check.ok ? '#f87171' : p.resize.removed ? '#fbbf24' : '#4ade80';
      tv.showGhost(p.x * T, p.level * F, (p.x2 - p.x + 1) * T, ROOM_H, colour);
      this.emit('placement');
      return;
    }
    const t = this.tool;
    const isTransport = t.kind === 'transport';
    const h = isTransport ? (p.level2 - p.level) * F + ROOM_H : ROOM_H;
    tv.showGhost(p.x * T, p.level * F, (p.x2 - p.x + 1) * T, h, p.check.ok && t.kind !== 'demolish');
    if (t.kind === 'demolish' && p.check.ok) tv.showGhost(p.x * T, p.level * F, (p.x2 - p.x + 1) * T, (p.level2 - p.level) * F + ROOM_H, false);
    this.updateGhostHandles();
    this.emit('placement');
  }

  // ── touch building: tap to drop a preview, drag it or its ends, then ✓ ──
  /** Does the current tool build a run of tiles (lobby, floor: 'h') or a span of floors (lift: 'v')? */
  spanKind(): 'h' | 'v' | null {
    const t = this.tool;
    if (t.kind === 'floor' || (t.kind === 'room' && ROOMS[t.room].paint)) return 'h';
    if (t.kind === 'transport' && TRANSPORT[t.transport].isLift) return 'v';
    return null;
  }

  /** Where a tap drops the preview: runs start 10 tiles wide, lifts reach the top floor (as far as they can). */
  private dropAnchor(tile: { level: number; x: number }): Anchor {
    const k = this.spanKind(), level = tile.level, t = this.tool;
    if (k === 'h') {
      const n = 10, lot = this.world.lot;
      const a = Math.max(lot.x0, Math.min(lot.x1 - n, Math.floor(tile.x) - n / 2));
      return { start: { level, x: a + 0.5 }, cur: { level, x: a + n - 0.5 } };
    }
    if (k === 'v' && t.kind === 'transport') {
      // floorsAbove counts floors from the ground up, so the top floor is one less
      const top = Math.max(level + 1, Math.min(this.world.floorsAbove - 1, level + TRANSPORT[t.transport].maxSpan - 1));
      return { start: { level, x: tile.x }, cur: { level: top, x: tile.x } };
    }
    return { start: { level, x: tile.x }, cur: { level, x: tile.x } };
  }

  /** Show the preview for the current anchor, waiting for ✓. */
  private applyAnchor(px: number, py: number) {
    const a = this.anchor;
    if (!a) return;
    const p = this.computePlacement(a.start, a.cur, px, py);
    if (!p) return;
    this.pendingConfirm = true;
    this.showPlacement(p);
  }

  /** The ◀ ▶ (or ▲ ▼) handles at the ends of a touch preview of a lobby, floor or lift. */
  private updateGhostHandles() {
    const p = this.placement, k = this.spanKind(), tv = this.renderer.tower;
    if (!p || !this.anchor || !k || p.resize) { tv.setGhostHandles(null); return; }
    const z = BALANCE.WALKWAY_M + 0.3;
    if (k === 'h') {
      const y = p.level * F + ROOM_H / 2;
      tv.setGhostHandles('h', new THREE.Vector3(p.x * T - 1.6, y, z), new THREE.Vector3((p.x2 + 1) * T + 1.6, y, z));
    } else {
      const x = ((p.x + p.x2 + 1) / 2) * T;
      tv.setGhostHandles('v', new THREE.Vector3(x, p.level * F - 1.6, z), new THREE.Vector3(x, p.level2 * F + ROOM_H + 1.6, z));
    }
  }

  /** Which end handle of the touch preview (if any) is under this screen point. */
  private ghostHandleHit(px: number, py: number): 'a' | 'b' | null {
    let best: 'a' | 'b' | null = null, bd = GRAB_PX;
    for (const end of ['a', 'b'] as const) {
      const p = this.renderer.tower.ghostHandleWorld(end);
      if (!p) continue;
      const s = this.renderer.worldToScreen(p);
      const d = Math.hypot(s.x - px, s.y - py);
      if (d < bd) { bd = d; best = end; }
    }
    return best;
  }

  /** Is this screen point on (or just around) the preview? */
  private onGhost(px: number, py: number): boolean {
    const p = this.placement;
    if (!p) return false;
    const a = this.renderer.worldToScreen(new THREE.Vector3(p.x * T, p.level * F, 0));
    const b = this.renderer.worldToScreen(new THREE.Vector3((p.x2 + 1) * T, p.level2 * F + ROOM_H, 0));
    return px >= Math.min(a.x, b.x) - GHOST_PAD_PX && px <= Math.max(a.x, b.x) + GHOST_PAD_PX
      && py >= Math.min(a.y, b.y) - GHOST_PAD_PX && py <= Math.max(a.y, b.y) + GHOST_PAD_PX;
  }

  commitPlacement() {
    const p = this.placement, t = this.tool, w = this.world;
    this.pendingConfirm = false;
    if (!p) return;
    let res: Check | null = null;
    if (p.resize) {
      const r = w.resizeStrip(p.level, p.resize.side, p.resize.edge);
      audio.play(!r.ok ? 'buildFail' : p.resize.removed ? 'demolish' : 'build');
      if (!r.ok) this.showToast(r.reason ?? 'Cannot resize here');
      else if (p.resize.removed) this.showToast(`Trimmed ${p.resize.removed} tile${p.resize.removed > 1 ? 's' : ''} — refunded $${Math.round(-r.cost).toLocaleString()}`);
      else this.showToast(`Extended by ${p.resize.added} tile${p.resize.added > 1 ? 's' : ''} for $${Math.round(r.cost).toLocaleString()}`);
      this.showPlacement(null);
      return;
    }
    if (t.kind === 'move') {
      const r = w.moveRoom(t.roomId, p.level, p.x);
      if (!r.ok) { audio.play('buildFail'); this.showToast(r.reason ?? 'Cannot move here'); this.showPlacement(null); return; }
      audio.play('move');
      this.showToast(`Moved for $${Math.round(r.cost).toLocaleString()}`);
      const id = t.roomId;
      this.setTool({ kind: 'inspect' });
      this.select({ kind: 'room', id });
      return;
    }
    if (t.kind === 'room') res = ROOMS[t.room].paint ? w.paintRooms(t.room, p.level, p.x, p.x2) : w.placeRoom(t.room, p.level, p.x);
    else if (t.kind === 'floor') res = w.buildFloor(p.level, p.x, p.x2);
    else if (t.kind === 'transport') res = w.placeTransport(t.transport, p.x, p.level, p.level2);
    else if (t.kind === 'demolish') {
      if (p.tr !== undefined ? w.demolishTransport(p.tr) : w.demolishAt(p.level, p.x)) { audio.play('demolish'); this.showToast('Demolished — 50% refunded.'); }
      else audio.play('buildFail');
      res = null;
    }
    if (res) audio.play(res.ok ? 'build' : 'buildFail');
    if (res && !res.ok) this.showToast(res.reason ?? 'Cannot build here');
    else if (res) this.showToast(`Built for $${Math.round(res.cost).toLocaleString()}`);
    this.showPlacement(null);
  }

  cancelPlacement() {
    this.pendingConfirm = false;
    this.showPlacement(null);
  }

  /** Which floor-resize handle (if any) is under this screen point. */
  private handleHit(px: number, py: number): 'left' | 'right' | null {
    if (this.selection?.kind !== 'strip') return null;
    let best: 'left' | 'right' | null = null, bd = 34;
    for (const side of ['left', 'right'] as const) {
      const p = this.renderer.tower.handleWorld(side);
      if (!p) continue;
      const s = this.renderer.worldToScreen(p);
      const d = Math.hypot(s.x - px, s.y - py);
      if (d < bd) { bd = d; best = side; }
    }
    return best;
  }

  /** Preview resizing the selected floor by dragging one end to the screen point. */
  private resizePlacement(side: 'left' | 'right', px: number, py: number): Placement | null {
    if (this.selection?.kind !== 'strip') return null;
    const level = this.selection.level;
    const s = this.world.strips.get(level);
    const tile = this.tileAt(px, py);
    if (!s || !tile) return null;
    const edge = Math.max(this.world.lot.x0, Math.min(this.world.lot.x1, Math.round(tile.x)));
    const c = this.world.checkResize(level, side, edge);
    const old = side === 'left' ? s.x0 : s.x1;
    const a = Math.min(old, edge), b = Math.max(old, edge);
    return { level, x: a, level2: level, x2: Math.max(a, b - 1), check: c, px, py, resize: { side, edge, added: c.added, removed: c.removed } };
  }

  // ───────────────────────── input ─────────────────────────
  private bindInput() {
    const c = this.canvas;
    const pointers = new Map<number, { x: number; y: number; sx: number; sy: number; button: number; type: string }>();
    let mode: 'none' | 'pan' | 'build' | 'pinch' | 'tap' | 'resize' | 'ghost-move' | 'ghost-end' | 'site-drag' = 'none';
    /** Site view: where on the ground the outline being placed was grabbed, and where it was. */
    let siteGrab: { x: number; z: number; cx: number; cz: number } | null = null;
    let resizeSide: 'left' | 'right' = 'right';
    // touch: dragging the preview (from where, and what it was) or one of its ends (which anchor point)
    let ghostFrom: { tile: { level: number; x: number; wy: number }; a: Anchor } | null = null;
    let ghostEnd: 'start' | 'cur' = 'cur';
    let buildStart: { level: number; x: number } | null = null;
    let pinch = { d: 0, mx: 0, my: 0 };
    let moved = false;

    const building = () => this.tool.kind !== 'inspect';

    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      if (this.renderer.flying) return;
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, type: e.pointerType });
      this.lastPointer = e.pointerType;
      moved = false;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        mode = 'pinch';
        if (!this.pendingConfirm) this.showPlacement(null);
        buildStart = null;
        return;
      }
      if (e.button === 1 || e.button === 2) { mode = 'pan'; return; }
      if (this.inSite) {
        // site view: drag the outline being placed, or move the view; a tap flies into a tower (or drops the outline)
        const g = this.placing && this.onPlacing(e.clientX, e.clientY) ? this.renderer.siteGround(e.clientX, e.clientY) : null;
        if (g && this.placing) {
          const ctr = siteplan.centre(this.placing.place, this.newLot());
          siteGrab = { x: g.x, z: g.z, cx: ctr.x, cz: ctr.z };
          mode = 'site-drag';
        } else mode = 'tap';
        return;
      }
      const hit = !building() ? this.handleHit(e.clientX, e.clientY) : null;
      if (hit) {
        mode = 'resize';
        resizeSide = hit;
        this.pendingConfirm = false;
        this.showPlacement(this.resizePlacement(hit, e.clientX, e.clientY));
        return;
      }
      if (building() && e.pointerType !== 'mouse') {
        // touch: one finger moves the view and a tap drops the preview; the preview (or its ends) can be dragged before ✓
        const a = this.anchor;
        if (this.pendingConfirm && a) {
          const end = this.ghostHandleHit(e.clientX, e.clientY);
          if (end) {
            const k = this.spanKind();
            const low: 'start' | 'cur' = (k === 'v' ? a.start.level <= a.cur.level : a.start.x <= a.cur.x) ? 'start' : 'cur';
            ghostEnd = end === 'a' ? low : low === 'start' ? 'cur' : 'start';
            const tile = this.tileAt(e.clientX, e.clientY);
            if (!tile) return;
            ghostFrom = { tile, a: { start: { ...a.start }, cur: { ...a.cur } } };
            mode = 'ghost-end';
            return;
          }
          const tile = this.tileAt(e.clientX, e.clientY);
          if (tile && this.onGhost(e.clientX, e.clientY)) {
            ghostFrom = { tile, a: { start: { ...a.start }, cur: { ...a.cur } } };
            mode = 'ghost-move';
            return;
          }
        }
        mode = 'tap';
        return;
      }
      if (building()) {
        const tile = this.tileAt(e.clientX, e.clientY);
        if (!tile) return;
        mode = 'build';
        this.pendingConfirm = false;
        buildStart = { level: tile.level, x: tile.x };
        this.showPlacement(this.computePlacement(buildStart, buildStart, e.clientX, e.clientY));
      } else {
        mode = 'tap';
      }
    });

    c.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) {
        if (this.inSite) { if (e.pointerType === 'mouse') c.style.cursor = this.placing && this.onPlacing(e.clientX, e.clientY) ? 'move' : this.renderer.pickTower(this.site, e.clientX, e.clientY) ? 'pointer' : ''; return; }
        // mouse hover (no button): preview
        if (e.pointerType === 'mouse' && building() && !this.pendingConfirm) {
          const tile = this.tileAt(e.clientX, e.clientY);
          if (tile) this.showPlacement(this.computePlacement(tile, tile, e.clientX, e.clientY));
        }
        if (e.pointerType === 'mouse') c.style.cursor = !building() && this.handleHit(e.clientX, e.clientY) ? 'ew-resize' : '';
        return;
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > 6) moved = true;
      if (mode === 'pinch' && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (this.inSite) {
          if (pinch.d > 0) this.renderer.zoomSite(pinch.d / d, this.site);
          this.renderer.panSite(mx - pinch.mx, my - pinch.my, this.site);
        } else {
          if (pinch.d > 0) this.renderer.zoomAt(mx, my, pinch.d / d, this.world);
          this.renderer.panPixels(mx - pinch.mx, my - pinch.my, this.world);
        }
        pinch = { d, mx, my };
        this.following = null;
      } else if (mode === 'site-drag' && siteGrab) {
        const g = this.renderer.siteGround(e.clientX, e.clientY);
        if (g) this.movePlacing(siteGrab.cx + g.x - siteGrab.x, siteGrab.cz + g.z - siteGrab.z);
      } else if (mode === 'pan' || (mode === 'tap' && moved)) {
        mode = 'pan';
        if (this.inSite) this.renderer.panSite(dx, dy, this.site);
        else this.renderer.panPixels(dx, dy, this.world);
        this.following = null;
      } else if (mode === 'build' && buildStart) {
        const tile = this.tileAt(e.clientX, e.clientY);
        if (tile) this.showPlacement(this.computePlacement(buildStart, tile, e.clientX, e.clientY));
      } else if (mode === 'resize') {
        const pl = this.resizePlacement(resizeSide, e.clientX, e.clientY);
        if (pl) this.showPlacement(pl);
      } else if (mode === 'ghost-move' && ghostFrom) {
        const tile = this.tileAt(e.clientX, e.clientY);
        if (!tile) return;
        const dx = Math.round(tile.x - ghostFrom.tile.x), dl = tile.level - ghostFrom.tile.level, a = ghostFrom.a;
        this.anchor = { start: { level: a.start.level + dl, x: a.start.x + dx }, cur: { level: a.cur.level + dl, x: a.cur.x + dx } };
        this.applyAnchor(e.clientX, e.clientY);
      } else if (mode === 'ghost-end' && this.anchor && ghostFrom) {
        // the end moves as far as the finger has, in whole floors or tiles
        const tile = this.tileAt(e.clientX, e.clientY);
        if (!tile) return;
        const pt = ghostFrom.a[ghostEnd];
        this.anchor[ghostEnd] = this.spanKind() === 'v'
          ? { level: pt.level + Math.round((tile.wy - ghostFrom.tile.wy) / F), x: pt.x }
          : { level: pt.level, x: pt.x + Math.round(tile.x - ghostFrom.tile.x) };
        this.applyAnchor(e.clientX, e.clientY);
      }
    });

    const up = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (!p) return;
      if (mode === 'pinch') { if (pointers.size === 0) mode = 'none'; return; }
      if (mode === 'site-drag') { mode = 'none'; siteGrab = null; return; }
      if (this.inSite) {
        if (mode === 'tap' && !moved) {
          if (this.placing) { const g = this.renderer.siteGround(e.clientX, e.clientY); if (g) { this.movePlacing(g.x, g.z); audio.play('click'); } }
          else { const t = this.renderer.pickTower(this.site, e.clientX, e.clientY); if (t) this.enterTower(t.towerId); }
        }
        mode = 'none';
        return;
      }
      if (mode === 'ghost-move' || mode === 'ghost-end') { mode = 'none'; ghostFrom = null; return; } // the preview waits for ✓
      if ((mode === 'build' || mode === 'resize') && this.placement) {
        if (mode === 'resize' && !this.placement.resize?.added && !this.placement.resize?.removed) this.cancelPlacement();
        else if (p.type === 'mouse') this.commitPlacement();
        else this.pendingConfirm = true, this.emit('placement');
      } else if (mode === 'tap' && !moved) {
        if (building()) {
          // touch: drop the preview here (or move it here, if one is already waiting)
          const tile = this.tileAt(e.clientX, e.clientY);
          if (tile) { this.anchor = this.dropAnchor(tile); this.applyAnchor(e.clientX, e.clientY); audio.play('click'); }
        } else this.pick(e.clientX, e.clientY);
      }
      mode = 'none';
      buildStart = null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); mode = 'none'; });
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size && !this.pendingConfirm) this.showPlacement(null); });

    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = Math.exp((e.ctrlKey ? e.deltaY * 3 : e.deltaY) * 0.0015);
      if (this.inSite) this.renderer.zoomSite(f, this.site);
      else this.renderer.zoomAt(e.clientX, e.clientY, f, this.world);
    }, { passive: false });

    const keys = new Set<string>();
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      keys.add(e.key.toLowerCase());
      if (this.inSite) {
        // site view: Esc backs out of placing (or flies back in), R turns the outline, Enter buys it, Q / E turn the view
        if (e.key === 'Escape') { if (this.placing) this.cancelPlacing(); else this.enterTower(this.world.towerId); }
        else if (e.key.toLowerCase() === 'r') this.turnPlacing();
        else if (e.key === 'Enter' && this.placing && !this.placing.reason) this.confirmPlacing();
        else if (e.key.toLowerCase() === 'q') this.renderer.turnSite(-1);
        else if (e.key.toLowerCase() === 'e') this.renderer.turnSite(1);
        else if (e.key === ' ') { e.preventDefault(); this.togglePause(); }
        else if (e.key === '=' || e.key === '+') this.renderer.zoomSite(0.85, this.site);
        else if (e.key === '-') this.renderer.zoomSite(1.18, this.site);
        return;
      }
      if (e.key === 'Escape') { if (this.placement) this.cancelPlacement(); else if (this.tool.kind !== 'inspect') this.setTool({ kind: 'inspect' }); else this.select(null); }
      else if (e.key === ' ') { e.preventDefault(); this.togglePause(); }
      else if (e.key === '1') this.setSpeed(1);
      else if (e.key === '2') this.setSpeed(2);
      else if (e.key === '3') this.setSpeed(4);
      else if (e.key === '0') this.setSpeed(0);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') this.setTool({ kind: 'demolish' });
      else if (e.key === '=' || e.key === '+') this.renderer.dist *= 0.85;
      else if (e.key === '-') this.renderer.dist *= 1.18;
    });
    window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    this.panKeys = keys;
  }
  private panKeys = new Set<string>();

  private pick(px: number, py: number) {
    const tile = this.tileAt(px, py);
    if (!tile) return;
    const w = this.world;
    // a fingertip covers more of the screen than a mouse pointer: about 22 px either way
    const finger = this.lastPointer === 'mouse' ? 0 : (22 * 2 * this.renderer.halfH) / Math.max(1, this.canvas.clientHeight);
    const pid = this.renderer.dist < 200 ? this.renderer.tower.pickPerson(w, tile.wx, tile.wy, Math.max(0.6, this.renderer.dist / 140, finger)) : null;
    if (pid !== null) { this.select({ kind: 'person', id: pid }); return; }
    const tx = Math.floor(tile.x);
    const tr = w.transportAt(tile.level, tx) ?? w.escalatorAt(tile.level, tile.x, tile.wy);
    if (tr) { this.select({ kind: 'transport', id: tr.id }); return; }
    const r = w.roomAt(tile.level, tx);
    if (r && !isHall(r.kind)) { this.select({ kind: 'room', id: r.id }); return; }
    if (r || w.hasSlab(tile.level, tx)) { this.select({ kind: 'strip', level: tile.level }); return; }
    this.select(null);
  }

  // ───────────────────────── loop ─────────────────────────
  private frame(now: number) {
    const dt = this.lastFrame ? Math.min(0.1, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    const w = this.world, site = this.site;
    if (!this.gameOver && this.speed > 0 && !this.awayReport && !this.whatsNew && !this.article && !this.race && !site.cardTower && !this.welcoming(site) && !tutorial.holdsClock(site)) site.advance(dt * this.speed);
    // keyboard panning
    const k = this.panKeys, r = this.renderer;
    if (this.inSite) {
      const px = 600 * dt;
      const kx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
      const ky = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
      if (kx || ky) r.panSite(-kx * px, -ky * px, site);
    } else {
      const sp = r.dist * 0.9 * dt;
      if (k.has('a') || k.has('arrowleft')) r.target.x -= sp;
      if (k.has('d') || k.has('arrowright')) r.target.x += sp;
      if (k.has('w') || k.has('arrowup')) r.target.y += sp;
      if (k.has('s') || k.has('arrowdown')) r.target.y -= sp;
    }
    if (this.following !== null) {
      const pos = r.tower.personPosition(w, this.following);
      if (pos) { r.target.x += (pos.x - r.target.x) * Math.min(1, dt * 4); r.target.y += (pos.y - r.target.y) * Math.min(1, dt * 4); }
      else this.following = null;
    }
    r.clampCamera(w);
    this.coachMarks(w);
    r.render(site, w, this.placing ? { place: this.placing.place, ok: !this.placing.reason } : null);
    this.placeCriticTag();
    this.sound.frame(w, dt, this.speed === 0 || !!this.awayReport || !!this.whatsNew || !!this.gameOver || !!this.article || !!this.race || !!site.cardTower, this.speed);
    // UI refresh ~6 Hz
    this.uiTimer += dt;
    if (this.uiTimer > 0.16) { this.uiTimer = 0; this.emit('tick'); }
    // autosave
    this.saveTimer += dt;
    this.cloudTimer += dt;
    if (this.saveTimer > BALANCE.AUTOSAVE_LOCAL_S) { this.saveTimer = 0; void this.saveNow(false); }
    if (this.cloudTimer > BALANCE.AUTOSAVE_CLOUD_S) { this.cloudTimer = 0; if (cloud.user) void this.saveNow(true); }
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Keep the mystery shopper's marker and thought bubble over their head. */
  private placeCriticTag() {
    const el = this.criticTag;
    if (!el) return;
    const w = this.world, c = w.critic;
    const pos = c && this.renderer.dist < 340 && this.renderer.mode === 'tower' && !this.renderer.flying ? this.renderer.tower.personPosition(w, c.pid) : null;
    if (!pos) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
    pos.y += 1.3; // just above their head
    const s = this.renderer.worldToScreen(pos);
    el.style.display = '';
    el.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`;
    const text = reviews.bubble(w);
    if (text !== this.criticText) {
      this.criticText = text;
      const b = el.querySelector('.bubble') as HTMLElement | null;
      if (b) { b.textContent = text; b.style.display = text ? '' : 'none'; }
    }
  }

  openArticle(id: number) {
    this.article = this.site.reviews.history.find((a) => a.id === id) ?? null;
    this.emit('ui');
  }

  closeArticle() { this.article = null; this.emit('ui'); }
  closeRace() { this.race = null; this.emit('ui'); }

  // ───────────────────────── event cards ─────────────────────────
  // the card can be any tower's (an emergency in your second tower is that tower's card)
  chooseEvent(i: number) { const t = this.site.cardTower; if (t) incidents.choose(t, i); this.emit('ui'); }
  dismissEvent() { const t = this.site.cardTower; if (t) incidents.dismiss(t); this.peekEvent = false; this.emit('ui'); }
  /** Tuck the card away to look at the place it's about (still paused), or bring it back. */
  peek(on: boolean) {
    const t = this.site.cardTower, p = t?.incidents.pending;
    this.peekEvent = on && !!p;
    // go to the tower the card is about to look
    if (this.peekEvent && t && (this.world !== t || this.inSite)) this.enterTower(t.towerId, false);
    if (this.peekEvent && p?.focus) this.focusOn(p.focus.level, p.focus.x, p.subject);
    this.emit('ui');
  }

  /** The tiles a floor plan adds, level by level (runs beside the floor already there, or a new twin tower's). */
  private newFloorSpans(plan?: FloorPlan) {
    const out: { level: number; x0: number; x1: number }[] = [];
    if (!plan) return out;
    for (const [level, h] of plan.add) {
      for (const [x0, x1] of newTiles(segsOf(this.world.strips.get(level)), segsOf(h))) out.push({ level, x0, x1 });
    }
    return out;
  }

  describePlacement(): string {
    const p = this.placement;
    if (!p) return '';
    if (!p.check.ok) return p.check.reason ?? 'Cannot build here';
    // floor the game builds for you (missing floors underneath, gaps) is in the price; say so
    const fc = p.check.floorCost ?? 0;
    // floor held up over an outdoor room's open air (data/clearance.ts) costs more: say how it's held
    const sp = p.check.floors?.span;
    const held = sp ? (sp.bridge && !sp.heavy ? 'resting on the towers either side' : 'on a heavy truss and columns') : '';
    const floors = fc > 0 ? ` (incl. $${Math.round(fc).toLocaleString()} of floor${sp ? `, ${held} over the ${ROOMS[sp.over].name}` : ''})` : '';
    if (p.resize) {
      if (p.resize.removed) return `Trim ${p.resize.removed} tile${p.resize.removed > 1 ? 's' : ''} · refund $${Math.round(-p.check.cost).toLocaleString()}`;
      return `Extend ${p.resize.added} tile${p.resize.added > 1 ? 's' : ''} · $${Math.round(p.check.cost).toLocaleString()}`;
    }
    if (this.tool.kind === 'move') return `Move here · $${Math.round(p.check.cost).toLocaleString()}${floors}`;
    const where = p.level === p.level2 ? levelName(p.level) : `${levelName(p.level)}–${levelName(p.level2)}`;
    if (this.tool.kind === 'demolish') return `Demolish · refund $${Math.round(-p.check.cost).toLocaleString()}`;
    if (p.check.note) return `${where} · $${Math.round(p.check.cost).toLocaleString()}${floors} · ${p.check.note}`;
    // the Floor tool far enough from the tower starts a twin tower (sim/floors.ts): say so before it happens
    const twin = [...(p.check.floors?.add ?? [])].some(([l, s]) => s.gap && !this.world.strips.get(l)?.gap);
    return `${where} · $${Math.round(p.check.cost).toLocaleString()}${floors}${twin ? ' · starts a twin tower' : ''}`;
  }
}

export const game = new Game();
