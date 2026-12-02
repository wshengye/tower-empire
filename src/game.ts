/**
 * Game: ties together the simulation (World), the renderer, input, build tools and saving.
 * The UI reads from the single `game` instance and listens for changes.
 */
import { BALANCE } from './data/balance';
import { ROOMS, type RoomKind } from './data/rooms';
import { TRANSPORT, type TransportKind } from './data/transport';
import { World, levelName, type Check, type SaveData } from './sim/world';
import { catchUp, type AwayReport } from './sim/offline';
import { Renderer, type Quality } from './render/renderer';
import type { Overlay } from './render/tower';
import { cloud } from './save/cloud';
import { lastSlot, loadLocal, saveLocal, syncSlot, type SyncResult } from './save/saves';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, ROOM_H = F - BALANCE.SLAB_M;

export type Tool =
  | { kind: 'inspect' }
  | { kind: 'room'; room: RoomKind }
  | { kind: 'transport'; transport: TransportKind }
  | { kind: 'floor' }
  | { kind: 'demolish' };

export type Selection = { kind: 'room'; id: number } | { kind: 'transport'; id: number } | { kind: 'person'; id: number } | null;

export interface Placement {
  level: number; x: number; level2: number; x2: number;
  check: Check;
  /** Pixel position for the tooltip. */
  px: number; py: number;
}

type Listener = (what: string) => void;

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;

export class Game {
  world!: World;
  renderer!: Renderer;
  speed = 1;
  private lastSpeed = 1;
  tool: Tool = { kind: 'inspect' };
  selection: Selection = null;
  overlay: Overlay = 'none';
  placement: Placement | null = null;
  /** Touch: placement waiting for ✓ confirmation. */
  pendingConfirm = false;
  slot = 1;
  saveState: 'saved' | 'saving' | 'dirty' | 'error' = 'saved';
  lastSaved = 0;
  syncMsg = '';
  awayReport: AwayReport | null = null;
  starUp: number | null = null;
  gameOver: string | null = null;
  toast: { text: string; t: number } | null = null;
  conflict: Extract<SyncResult, { kind: 'conflict' }> | null = null;
  following: number | null = null;
  private listeners: Listener[] = [];
  private canvas!: HTMLCanvasElement;
  private lastFrame = 0;
  private uiTimer = 0;
  private saveTimer = 0;
  private cloudTimer = 0;
  private unsubWorld: (() => void) | null = null;

  // ───────────────────────── events ─────────────────────────
  on(fn: Listener) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  emit(what = 'ui') { for (const l of this.listeners) l(what); }
  showToast(text: string) { this.toast = { text, t: performance.now() }; this.emit(); }

  // ───────────────────────── startup ─────────────────────────
  async start(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const q = (localStorage.getItem('tower-empire:quality') as Quality | null) ?? (isTouchDevice() ? 'low' : 'high');
    this.renderer = new Renderer(canvas, q);
    const slot = lastSlot();
    let loaded = false;
    if (slot) {
      const rec = await loadLocal(slot);
      if (rec) { this.slot = slot; this.useWorld(World.fromSave(rec.data), rec.data); loaded = true; }
    }
    if (!loaded) this.useWorld(World.create('My Tower'));
    this.bindInput();
    window.addEventListener('resize', () => this.renderer.resize());
    window.visualViewport?.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.saveNow(true); });
    window.addEventListener('pagehide', () => { void this.saveNow(false); });
    void cloud.init().then(() => this.cloudReady());
    cloud.on(() => this.emit());
    requestAnimationFrame((t) => this.frame(t));
  }

  private async cloudReady() {
    if (!cloud.user) return;
    const res = await syncSlot(this.slot);
    this.handleSync(res);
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
    this.unsubWorld?.();
    this.world = w;
    this.selection = null;
    this.following = null;
    this.placement = null;
    this.awayReport = null;
    this.gameOver = null;
    if (fromSave?.savedAt) {
      const away = (Date.now() - fromSave.savedAt) / 1000;
      const rep = catchUp(w, away);
      if (rep && rep.days >= 0.05) this.awayReport = rep;
    }
    this.unsubWorld = w.on((type, payload) => {
      if (type === 'starUp') { this.starUp = payload as number; this.emit(); }
      if (type === 'gameOver') { this.gameOver = payload as string; this.speed = 0; this.emit(); }
      if (type === 'construct') { this.saveState = 'dirty'; }
      if (type === 'notice') this.emit('notice');
    });
    // frame the tower
    const s0 = w.strips.get(0);
    this.renderer.target.set(s0 ? ((s0.x0 + s0.x1) / 2) * T : BALANCE.LOT_TILES, Math.max(12, w.floorsAbove * F * 0.4), 0);
    this.renderer.dist = Math.max(90, Math.min(400, w.floorsAbove * F * 1.6));
    this.renderer.clampCamera(w);
    this.emit('world');
  }

  newTower(name: string, slot: number) {
    this.slot = slot;
    this.useWorld(World.create(name || 'My Tower'));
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
      const meta = await saveLocal(this.slot, this.world.toSave());
      this.lastSaved = meta.savedAt;
      this.saveState = 'saved';
      if (cloudToo && cloud.user) this.handleSync(await syncSlot(this.slot));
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
    this.renderer.tower.hideGhost();
    if (t.kind !== 'inspect') this.select(null);
    this.emit('tool');
  }

  select(sel: Selection) {
    this.selection = sel;
    const tv = this.renderer.tower;
    tv.selectedRoom = sel?.kind === 'room' ? sel.id : null;
    tv.selectedTransport = sel?.kind === 'transport' ? sel.id : null;
    if (sel?.kind !== 'person') this.following = null;
    this.emit('select');
  }

  follow(pid: number | null) { this.following = pid; this.emit(); }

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

  // ───────────────────────── placement ─────────────────────────
  private tileAt(px: number, py: number) {
    const p = this.renderer.screenToWorld(px, py);
    if (!p) return null;
    return { x: p.x / T, level: Math.floor(p.y / F), wx: p.x, wy: p.y };
  }

  private computePlacement(start: { level: number; x: number }, cur: { level: number; x: number }, px: number, py: number): Placement | null {
    const w = this.world, t = this.tool;
    if (t.kind === 'room') {
      const def = ROOMS[t.room];
      if (def.paint) {
        const xa = Math.floor(start.x), xb = Math.floor(cur.x);
        return { level: start.level, x: Math.min(xa, xb), level2: start.level, x2: Math.max(xa, xb), check: w.checkPaint(t.room, start.level, xa, xb), px, py };
      }
      const x = Math.round(cur.x - def.tiles / 2);
      return { level: cur.level, x, level2: cur.level, x2: x + def.tiles - 1, check: w.checkRoom(t.room, cur.level, x), px, py };
    }
    if (t.kind === 'floor') {
      const xa = Math.floor(start.x), xb = Math.floor(cur.x);
      return { level: start.level, x: Math.min(xa, xb), level2: start.level, x2: Math.max(xa, xb), check: w.checkFloor(start.level, xa, xb), px, py };
    }
    if (t.kind === 'transport') {
      const def = TRANSPORT[t.transport];
      const x = Math.round(start.x - def.tiles / 2);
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
      const tr = w.transportAt(cur.level, tile);
      if (tr) return { level: tr.bottom, x: tr.x, level2: tr.top, x2: tr.x + tr.w - 1, check: { ok: true, cost: -tr.builtCost * BALANCE.DEMOLISH_REFUND }, px, py };
      const r = w.roomAt(cur.level, tile);
      if (r) return { level: r.level, x: r.x, level2: r.level, x2: r.x + r.w - 1, check: { ok: true, cost: -ROOMS[r.kind].cost * BALANCE.DEMOLISH_REFUND }, px, py };
      return { level: cur.level, x: tile, level2: cur.level, x2: tile, check: { ok: false, reason: 'Nothing to demolish', cost: 0 }, px, py };
    }
    return null;
  }

  private showPlacement(p: Placement | null) {
    this.placement = p;
    const tv = this.renderer.tower;
    if (!p) { tv.hideGhost(); this.emit('placement'); return; }
    const t = this.tool;
    const isTransport = t.kind === 'transport';
    const h = isTransport ? (p.level2 - p.level) * F + ROOM_H : ROOM_H;
    tv.showGhost(p.x * T, p.level * F, (p.x2 - p.x + 1) * T, h, p.check.ok && t.kind !== 'demolish');
    if (t.kind === 'demolish' && p.check.ok) tv.showGhost(p.x * T, p.level * F, (p.x2 - p.x + 1) * T, (p.level2 - p.level) * F + ROOM_H, false);
    this.emit('placement');
  }

  commitPlacement() {
    const p = this.placement, t = this.tool, w = this.world;
    this.pendingConfirm = false;
    if (!p) return;
    let res: Check | null = null;
    if (t.kind === 'room') res = ROOMS[t.room].paint ? w.paintRooms(t.room, p.level, p.x, p.x2) : w.placeRoom(t.room, p.level, p.x);
    else if (t.kind === 'floor') res = w.buildFloor(p.level, p.x, p.x2);
    else if (t.kind === 'transport') res = w.placeTransport(t.transport, p.x, p.level, p.level2);
    else if (t.kind === 'demolish') {
      if (w.demolishAt(p.level, p.x)) this.showToast('Demolished — 50% refunded.');
      res = null;
    }
    if (res && !res.ok) this.showToast(res.reason ?? 'Cannot build here');
    else if (res) this.showToast(`Built for $${Math.round(res.cost).toLocaleString()}`);
    this.showPlacement(null);
  }

  cancelPlacement() {
    this.pendingConfirm = false;
    this.showPlacement(null);
  }

  // ───────────────────────── input ─────────────────────────
  private bindInput() {
    const c = this.canvas;
    const pointers = new Map<number, { x: number; y: number; sx: number; sy: number; button: number; type: string }>();
    let mode: 'none' | 'pan' | 'build' | 'pinch' | 'tap' = 'none';
    let buildStart: { level: number; x: number } | null = null;
    let pinch = { d: 0, mx: 0, my: 0 };
    let moved = false;

    const building = () => this.tool.kind !== 'inspect';

    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, type: e.pointerType });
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
        // mouse hover (no button): preview
        if (e.pointerType === 'mouse' && building() && !this.pendingConfirm) {
          const tile = this.tileAt(e.clientX, e.clientY);
          if (tile) this.showPlacement(this.computePlacement(tile, tile, e.clientX, e.clientY));
        }
        return;
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > 6) moved = true;
      if (mode === 'pinch' && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (pinch.d > 0) this.renderer.zoomAt(mx, my, pinch.d / d, this.world);
        this.renderer.panPixels(mx - pinch.mx, my - pinch.my, this.world);
        pinch = { d, mx, my };
        this.following = null;
      } else if (mode === 'pan' || (mode === 'tap' && moved)) {
        mode = 'pan';
        this.renderer.panPixels(dx, dy, this.world);
        this.following = null;
      } else if (mode === 'build' && buildStart) {
        const tile = this.tileAt(e.clientX, e.clientY);
        if (tile) this.showPlacement(this.computePlacement(buildStart, tile, e.clientX, e.clientY));
      }
    });

    const up = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (!p) return;
      if (mode === 'pinch') { if (pointers.size === 0) mode = 'none'; return; }
      if (mode === 'build' && this.placement) {
        if (p.type === 'mouse') this.commitPlacement();
        else this.pendingConfirm = true, this.emit('placement');
      } else if (mode === 'tap' && !moved) {
        this.pick(e.clientX, e.clientY);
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
      this.renderer.zoomAt(e.clientX, e.clientY, f, this.world);
    }, { passive: false });

    const keys = new Set<string>();
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      keys.add(e.key.toLowerCase());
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
    const pid = this.renderer.dist < 200 ? this.renderer.tower.pickPerson(w, tile.wx, tile.wy, Math.max(0.6, this.renderer.dist / 140)) : null;
    if (pid !== null) { this.select({ kind: 'person', id: pid }); return; }
    const tx = Math.floor(tile.x);
    const tr = w.transportAt(tile.level, tx);
    if (tr) { this.select({ kind: 'transport', id: tr.id }); return; }
    const r = w.roomAt(tile.level, tx);
    if (r) { this.select({ kind: 'room', id: r.id }); return; }
    this.select(null);
  }

  // ───────────────────────── loop ─────────────────────────
  private frame(now: number) {
    const dt = this.lastFrame ? Math.min(0.1, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    const w = this.world;
    if (!this.gameOver && this.speed > 0 && !this.awayReport) w.advance(dt * this.speed);
    // keyboard panning
    const k = this.panKeys, r = this.renderer;
    const sp = r.dist * 0.9 * dt;
    if (k.has('a') || k.has('arrowleft')) r.target.x -= sp;
    if (k.has('d') || k.has('arrowright')) r.target.x += sp;
    if (k.has('w') || k.has('arrowup')) r.target.y += sp;
    if (k.has('s') || k.has('arrowdown')) r.target.y -= sp;
    if (this.following !== null) {
      const pos = r.tower.personPosition(w, this.following);
      if (pos) { r.target.x += (pos.x - r.target.x) * Math.min(1, dt * 4); r.target.y += (pos.y - r.target.y) * Math.min(1, dt * 4); }
      else this.following = null;
    }
    r.clampCamera(w);
    r.render(w);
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

  describePlacement(): string {
    const p = this.placement;
    if (!p) return '';
    if (!p.check.ok) return p.check.reason ?? 'Cannot build here';
    const where = p.level === p.level2 ? levelName(p.level) : `${levelName(p.level)}–${levelName(p.level2)}`;
    if (this.tool.kind === 'demolish') return `Demolish · refund $${Math.round(-p.check.cost).toLocaleString()}`;
    return `${where} · $${Math.round(p.check.cost).toLocaleString()}`;
  }
}

export const game = new Game();
