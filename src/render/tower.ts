/**
 * Draws the tower: structure, rooms, transport, people, vehicles, overlays and the build ghost.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALANCE } from '../data/balance';
import { CREWS, type Crew } from '../data/emergencies';
import { ROOMS, isFunctionRoom, isPlant, isHall, isHome, isHotelRoom, isOperated, isOutdoor, isVenue, needsSky, type RoomKind } from '../data/rooms';
import * as functions from '../sim/functions';
import { DEPTH, TRANSPORT } from '../data/transport';
import * as depth from '../sim/depth';
import { hash } from '../sim/rng';
import { roomPoint } from '../sim/people';
import { computeSat } from '../sim/economy';
import * as business from '../sim/business';
import type { Person, Room, Transport } from '../sim/types';
import type { World } from '../sim/world';
import { glow, loadModel, patchEmissive, type Model, type Part } from './assets';
import { cityGlow, tintLeaves } from './environment';
import type { SeasonId } from '../data/seasons';
import { InstancedModel } from './instanced';
import { HOUR, hourOf } from '../sim/time';
import { cleanerPose, dogSpots, eventStaffTags, homePool, kidPose, kidSpots, kidVenuePose, KID_SCALE, personPose, petSpot, restPose, setAnchors, spillPool, staffPoses, hasLife, waitPose, type Anchor, type Pose } from './roomlife';
import { DirtFx } from './dirtfx';
import * as cleaning from '../sim/cleaning';
import * as structure from '../sim/structure';
import * as neighbours from '../sim/neighbours';
import { RoomFx, isAsleepHour, roomMood, type RoomMood } from './roomfx';
import { BuildFx } from './buildfx';
import { CoachFx } from './coachfx';
import { LotFx } from './lotfx';
import { CLEARANCE } from '../data/clearance';
import { CrisisFx } from './crisisfx';
import * as emergencies from '../sim/emergencies';
import * as utilities from '../sim/utilities';
import { NETWORK_ORDER } from '../data/utilities';
import * as waste from '../sim/waste';
import { WASTE } from '../data/waste';
import { SECURITY } from '../data/security';
import { DRONES } from '../data/drones';
import type { LiftBank } from '../sim/lifts';
import { segsOf } from '../sim/floors';
import * as lobby from '../sim/lobby';
import * as racing from '../sim/racing';
import * as kids from '../sim/kids';
import * as upg from '../sim/upgrades';
import { UpgradeFx } from './upgradefx';

const T = BALANCE.TILE_M, F = BALANCE.FLOOR_M, D = BALANCE.ROOM_DEPTH_M, WK = BALANCE.WALKWAY_M, SLAB = BALANCE.SLAB_M;
const ROOM_H = F - SLAB;

export type Overlay = 'none' | 'satisfaction' | 'stress' | 'traffic' | 'noise' | 'dirt' | 'condition' | 'utilities';

export interface View { cx: number; cy: number; halfW: number; halfH: number; dist: number; quality: 'low' | 'medium' | 'high' }

const TOPS = ['#2d3e57', '#e8e4dc', '#7b2d3a', '#2f6b5e', '#d9a441', '#3b4f9a', '#a8b3bf', '#1d1f24', '#c4643c', '#5d4a7a', '#f2f2f2', '#36708a'];
const BOTTOMS = ['#22262e', '#3a4255', '#5a5146', '#1b2a3d', '#6e6e72', '#2e2a26', '#4b3b2f', '#8a8478'];
const SKINS = ['#f1d3bd', '#e0b593', '#c99572', '#a8714f', '#7d5038', '#5a3a28'];
const HAIR = ['#1c1714', '#3b2a1e', '#6b4a2f', '#a07a4c', '#d8c091', '#8c8c8c', '#2a1a12'];
/** Work clothes: staff of businesses you run (by business), and cleaners. */
/** Staff shirt colours for businesses you run (and cleaners). */
const UNIFORM: Record<string, string> = {
  cafe: '#2f5d50', restaurant: '#1d1f24', shop: '#e8e4dc', foodCourt: '#b23a32', cleaner: '#2a9d8f',
  bakery: '#f1e3c8', bubbleTea: '#e58fb5', noodleBar: '#2b2b2b', fastFood: '#d62828', fineDining: '#111318', bar: '#3a2e26',
  curryHouse: '#0f6b6b', trattoria: '#f4f1ea', sushiBar: '#f2efe6', steakhouse: '#1f1b18', koreanBbq: '#2b2d42',
  convenience: '#2f9e44', pharmacy: '#f8f9fa', bookshop: '#5c4033', florist: '#6a994e', electronics: '#1d4ed8', supermarket: '#e9c46a',
  dimSum: '#9b2226', thaiKitchen: '#2a9d8f', taqueria: '#e76f51', dessertParlour: '#f7a8c4',
  sportsStore: '#111111', toyStore: '#ef476f', jewellery: '#1b1b1b', beautyStore: '#f9f9f9', departmentStore: '#3d3a5c',
  gym: '#ff6b1a', salon: '#1f1f1f', clinic: '#cfe8ef', laundromat: '#5ea4d6', daycare: '#ffb703', spa: '#e8f1f2',
  cinema: '#7b2cbf', arcade: '#f72585', karaoke: '#560bad', rooftopBar: '#14213d',
  // the hotel: housekeepers in plum tunics, Front Desk clerks in burgundy blazers
  housekeeper: '#6d4c7d', frontDesk: '#7a1f2b',
  // events: a presenter in a navy suit; the Ballroom's waiters, bar staff and band in black
  conferenceRoom: '#24324f', ballroom: '#16181d',
  // destinations: deck guides in teal, gardeners in green, expo and arena crews in black
  observationDeck: '#1f6f8b', skyGarden: '#3e7d3a', expoHall: '#2d3142', skyArena: '#111111',
  skyPavilion: '#e0c36a', // pavilion hosts in champagne
  // kids: teachers in navy, Kids' Club leaders in bright orange
  school: '#2f4f7a', kidsClub: '#ff8c1a',
};
/** Leased places whose staff wear a uniform (teachers, club leaders). */
const KID_STAFF = new Set<RoomKind>(['school', 'kidsClub']);
/** Where the air taxi lands in the drone_port model (metres from the room's left edge, floor level, depth). */
const PAD_X = 14.3, PAD_Y = 0.15, PAD_Z = -4.0;
/** Air taxi livery: white body, the model's own trim. */
const droneColor = (p: Part, out: THREE.Color) => { if (p.role === 'tint' || p.name === 'placeholder') out.set('#eef3f7'); else out.setRGB(1, 1, 1); };
const CAR_PAINT = ['#e9ecef', '#1b1f24', '#7d8793', '#9c1f2b', '#1f4b7a', '#2e5e4e', '#c9a227', '#5b5f66'];

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
/** Dog and cat coats (the models' TINT_ parts). */
const COATS = ['#c8a165', '#3b2f2a', '#efe4cf', '#8a5a3b', '#d6d1c8', '#2b2b2b', '#b5762f', '#e0b878'];
const FWD = new THREE.Vector3(0, 0, 1);
/** Lift cars are squeezed front to back to fit three rows in the tower's depth (sim/depth.ts). */
const CAR_SCALE_Z = DEPTH.CAR_M / 3.5;

function heat(v: number, out: THREE.Color) {
  // 0 red → 50 amber → 100 green
  const t = Math.max(0, Math.min(1, v / 100));
  if (t < 0.5) out.setRGB(0.9, 0.2 + t * 1.2, 0.18); else out.setRGB(0.9 - (t - 0.5) * 1.5, 0.8, 0.25);
  return out;
}

/**
 * An emergency crew member at work: spread out along the spot, facing into the room (or the lift
 * doors, or the switchboard), shifting about a little.
 */
function crewPose(kind: string, at: { level: number; x: number }, k: number, n: number, t: number, pid: number): Pose {
  const spread = kind === 'lift' || kind === 'power' ? 0.9 : kind === 'collapse' ? 1.1 : 1.3;
  const x = at.x + (k - (n - 1) / 2) * spread + Math.sin(t * 0.7 + k * 2.1) * (kind === 'collapse' ? 0.08 : 0.25);
  // at a collapse they kneel just behind the patient (who lies at z −1.7)
  const z = kind === 'lift' ? 0.7 : kind === 'power' ? -2.2 : kind === 'collapse' ? -2.55 : -1.2 - hash(pid) * 0.8;
  return { x, y: at.level * F, z, yaw: Math.PI, sit: false, moving: false, busy: 1 };
}

/** Person materials already given the walking legs (the model is shared by every tower's view). */
const walkPatched = new WeakSet<THREE.Material>();

/** The trophy cabinet's place against the lobby's back wall, and where cups stand on its shelves (x from its middle, shelf height). */
const TROPHY_Z = -7.52;
const TROPHY_SLOTS: [number, number][] = [0.62, 1.22, 1.82].flatMap((y) => [[-0.52, y], [0, y], [0.52, y]] as [number, number][]);

export class TowerView {
  group = new THREE.Group();
  private structure = new THREE.Group();
  private rooms = new Map<string, InstancedModel>();
  private leavesKey = '';
  private models = new Map<string, Model>();
  private crown?: InstancedModel;
  private shaft?: InstancedModel;
  private doors?: InstancedModel;
  private cabin?: InstancedModel;
  private cabinX?: InstancedModel;
  private cabinS?: InstancedModel;
  private stairs?: InstancedModel;
  private escalator?: InstancedModel;
  private person?: InstancedModel;
  private car?: InstancedModel;
  private train?: InstancedModel;
  private maglevShaft?: InstancedModel;
  private cabinM?: InstancedModel;
  private drone?: InstancedModel;
  private cart?: InstancedModel;
  /** Lobby feature props (concierge desk, kiosks, walkways, media wall) and the robot cleaners. */
  private lobbyProps = new Map<string, InstancedModel>();
  private robot?: InstancedModel;
  /** Pets: dogs (walking with their owners, in the relief rooms and runs, at home) and cats (at home). */
  private dog?: InstancedModel;
  private cat?: InstancedModel;
  private conciergeAt: THREE.Vector3 | null = null;
  private robotLanes: { level: number; xa: number; xb: number; n: number }[] = [];
  private truck?: InstancedModel;
  private bag?: InstancedModel;
  private dirt: DirtFx;
  private facade?: THREE.Mesh;
  private facadeMat: THREE.MeshStandardMaterial;
  private overlayMesh: THREE.InstancedMesh;
  private ghost: THREE.Mesh;
  private ghostEdges: THREE.LineSegments;
  private selBox: THREE.LineSegments;
  private version = -1;
  /** The tower drawn last frame: another one (a new game, or a load) is drawn from scratch. */
  private world: World | null = null;
  private personAnim = new THREE.Timer();
  overlay: Overlay = 'none';
  selectedRoom: number | null = null;
  selectedTransport: number | null = null;
  /** Selected floor (level) and, while dragging a handle, the previewed extent. */
  selectedStrip: number | null = null;
  stripPreview: { x0: number; x1: number } | null = null;
  /** A build tool is active: show the basement dig guide. */
  buildMode = false;
  followPerson: number | null = null;
  private fx: RoomFx;
  /** What installed upgrades look like in each room (render/upgradefx.ts). */
  private upgradeFx: UpgradeFx;
  private build: BuildFx;
  /** The tutorial coach's outline, and the grand opening's ribbon and confetti. */
  readonly coach: CoachFx;
  private lotFx: LotFx;
  private crisis: CrisisFx;
  /** Where people inside rooms were drawn this frame (for picking and follow-cam). */
  private roomPos = new Map<number, THREE.Vector3>();
  private roomSeen = new Set<number>();
  private staffCache = new Map<number, Person>();
  private lightKey = '';
  private night = 0;
  /** People drawn last frame (the sound uses it for crowd noise). */
  visiblePeople = 0;
  ready: Promise<void>;
  private slabMat = new THREE.MeshStandardMaterial({ color: '#3d434b', roughness: 0.45, metalness: 0.25 });
  private wallMat = new THREE.MeshStandardMaterial({ color: '#b9b6b0', roughness: 0.9, metalness: 0 });
  private cladMat = new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.35, metalness: 0.7 });
  /** Trusses and columns holding floor up over an outdoor room's open air (data/clearance.ts). */
  private steelMat = new THREE.MeshStandardMaterial({ color: '#56606c', roughness: 0.4, metalness: 0.6 });
  private trimMat: THREE.MeshStandardMaterial;

  constructor(parent: THREE.Object3D) {
    parent.add(this.group);
    this.group.add(this.structure);
    this.fx = new RoomFx(this.group);
    this.upgradeFx = new UpgradeFx(this.group);
    this.dirt = new DirtFx(this.group);
    this.build = new BuildFx(this.group);
    this.coach = new CoachFx(this.group);
    this.lotFx = new LotFx(this.group);
    this.crisis = new CrisisFx(this.group);
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#0d1b24', emissive: '#6fb9d8', emissiveIntensity: 0.4, roughness: 0.3 });
    patchEmissive(this.trimMat);

    this.facadeMat = new THREE.MeshStandardMaterial({
      color: '#7f9bb5', roughness: 0.12, metalness: 0.65, transparent: true, opacity: 0, depthWrite: false,
      emissive: '#ffd59a', emissiveIntensity: 0,
    });
    this.makeFacadeTextures();

    this.overlayMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false }),
      2048,
    );
    this.overlayMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(2048 * 3), 3);
    this.overlayMesh.count = 0;
    this.overlayMesh.frustumCulled = false;
    this.overlayMesh.renderOrder = 5;
    this.group.add(this.overlayMesh);

    const gg = new THREE.BoxGeometry(1, 1, 1);
    gg.translate(0.5, 0.5, -0.5);
    // drawn on top of everything so it stays visible through the soil when building underground
    this.ghost = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.25, depthWrite: false, depthTest: false }));
    this.ghostEdges = new THREE.LineSegments(new THREE.EdgesGeometry(gg), new THREE.LineBasicMaterial({ color: '#4ade80', depthTest: false }));
    this.ghostEdges.renderOrder = 6;
    this.ghost.add(this.ghostEdges);
    this.ghost.visible = false;
    this.ghost.renderOrder = 6;
    this.group.add(this.ghost);
    this.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(gg), new THREE.LineBasicMaterial({ color: '#7fe3ff', depthTest: false }));
    this.selBox.renderOrder = 6;
    this.selBox.visible = false;
    this.group.add(this.selBox);

    this.ready = this.loadAll();
  }

  /** Curtain-wall textures: one cell = 1 tile (2 m) × 1 floor; the pattern repeats every 8 tiles × 16 floors. */
  private makeFacadeTextures() {
    const COLS = 8, ROWS = 16, CW = 32, CH = 32;
    const make = (draw: (c: CanvasRenderingContext2D, x: number, y: number) => void) => {
      const cv = document.createElement('canvas');
      cv.width = COLS * CW; cv.height = ROWS * CH;
      const c = cv.getContext('2d')!;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) draw(c, x * CW, y * CH);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      return t;
    };
    this.facadeMat.map = make((c, x, y) => {
      const g = c.createLinearGradient(x, y, x + CW, y + CH);
      g.addColorStop(0, '#8fb0cc'); g.addColorStop(1, '#5d7d9c');
      c.fillStyle = g; c.fillRect(x, y, CW, CH);
      c.fillStyle = '#232a33';
      c.fillRect(x, y, CW, 3); c.fillRect(x, y, 1, CH); c.fillRect(x + CW - 1, y, 1, CH);
    });
    const rnd = (() => { let a = 99; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
    this.facadeMat.emissiveMap = make((c, x, y) => {
      c.fillStyle = '#000'; c.fillRect(x, y, CW, CH);
      if (rnd() < 0.58) { c.fillStyle = `hsl(${34 + rnd() * 14},${70 + rnd() * 20}%,${48 + rnd() * 22}%)`; c.fillRect(x + 2, y + 5, CW - 4, CH - 7); }
    });
  }

  private async loadAll() {
    // seats / standing spots inside rooms (written by the Blender scripts)
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}assets/manifest.json`);
      const man = (await res.json()) as { assets: Record<string, { anchors?: Anchor[] }> };
      for (const [name, a] of Object.entries(man.assets)) if (a.anchors) setAnchors(name, a.anchors);
    } catch { /* no manifest: simple fallback layouts are used */ }
    const want: [string, [number, number, number], string][] = [];
    for (const def of Object.values(ROOMS)) want.push([def.asset, [def.tiles * T, ROOM_H, D], def.color]);
    want.push(['lobby_entrance', [T, ROOM_H, D], '#c9b79c']);
    // lobby looks: every segment in each style (see data/lobby.ts)
    for (const look of ['modern', 'luxe', 'future']) {
      for (const seg of ['lobby_segment', 'lobby_entrance', 'sky_lobby_segment']) want.push([`${seg}_${look}`, [T, ROOM_H, D], look === 'future' ? '#2f3438' : look === 'luxe' ? '#e8e2d6' : '#e6e2da']);
    }
    const loaded = await Promise.all(want.map(([n, s, c]) => loadModel(n, { size: s, color: c })));
    loaded.forEach((m) => {
      this.models.set(m.name, m);
      this.rooms.set(m.name, new InstancedModel(m, this.group, 32, { receiveShadow: true }));
    });
    const [crown, shaft, doors, cabin, cabinX, cabinS, stairs, esc, person, car, train, cart, truck, bag, maglevShaft, cabinM, drone] = await Promise.all([
      loadModel('roof_crown', { size: [T, 1.5, 0.6], color: '#4b5563' }),
      loadModel('elevator_shaft', { size: [4, F, D], color: '#2b3038' }),
      loadModel('elevator_doors', { size: [4, 2.6, 0.3], color: '#9aa4ae' }),
      loadModel('elevator_cabin', { size: [3.2, 2.8, 3.5], color: '#d6dde5' }),
      loadModel('elevator_cabin_express', { size: [3.2, 2.8, 3.5], color: '#d9b45a' }),
      loadModel('elevator_cabin_service', { size: [3.2, 2.8, 3.5], color: '#9fb59a' }),
      loadModel('stairs', { size: [4, F, D], color: '#8a9bb0' }),
      loadModel('escalator', { size: [6, F, DEPTH.ESCALATOR_W_M], color: '#7fb0a8' }),
      loadModel('person', { size: [0.5, 1.75, 0.3], color: '#d0d4da' }),
      loadModel('car', { size: [4.6, 1.45, 1.9], color: '#9aa3ad' }),
      loadModel('metro_train', { size: [40, 3.6, 3], color: '#d8dde3' }),
      loadModel('cleaning_cart', { size: [0.9, 1.1, 0.5], color: '#3a8fb7' }),
      loadModel('bin_truck', { size: [8.6, 3.4, 2.5], color: '#2f7a4a' }),
      loadModel('bin_bag', { size: [0.55, 0.62, 0.55], color: '#1d2024' }),
      loadModel('maglev_shaft', { size: [8, F, D], color: '#27313a' }),
      loadModel('maglev_cabin', { size: [3.2, 2.8, 3.5], color: '#9ee6ef' }),
      loadModel('drone', { size: [4, 1.4, 4], color: '#e8eef4' }),
    ]);
    // placeholder fixes: cabins/people/cars use bottom-centre origins
    for (const m of [cabin, cabinX, cabinS, person, car, train, crown, cart, truck, bag, cabinM, drone]) {
      if (m.placeholder) for (const p of m.parts) p.geometry.translate(-m.size.x / 2, 0, m.size.z / 2);
    }
    if (doors.placeholder) for (const p of doors.parts) p.geometry.translate(0, 0, D - 1.2);
    this.crown = new InstancedModel(crown, this.group, 64);
    this.shaft = new InstancedModel(shaft, this.group, 64);
    this.doors = new InstancedModel(doors, this.group, 64);
    this.cabin = new InstancedModel(cabin, this.group, 8);
    this.cabinX = new InstancedModel(cabinX, this.group, 8);
    this.cabinS = new InstancedModel(cabinS, this.group, 8);
    this.stairs = new InstancedModel(stairs, this.group, 16);
    this.escalator = new InstancedModel(esc, this.group, 8);
    this.person = new InstancedModel(person, this.group, 256, { extraAttr: { name: 'aAnim', size: 3 }, castShadow: true });
    for (const mesh of this.person.meshes) this.patchWalk(mesh.material as THREE.MeshStandardMaterial);
    this.car = new InstancedModel(car, this.group, 32);
    this.train = new InstancedModel(train, this.group, 2);
    this.cart = new InstancedModel(cart, this.group, 16, { castShadow: true });
    this.truck = new InstancedModel(truck, this.group, 1, { castShadow: true });
    this.bag = new InstancedModel(bag, this.group, 320);
    this.maglevShaft = new InstancedModel(maglevShaft, this.group, 64);
    this.cabinM = new InstancedModel(cabinM, this.group, 12);
    this.drone = new InstancedModel(drone, this.group, 2, { castShadow: true });
    const props: [string, [number, number, number], string, number][] = [
      ['lobby_concierge', [3.2, 1.1, 1.2], '#5e3d27', 2], ['lobby_kiosk', [0.4, 1.3, 0.3], '#e8ecef', 16],
      ['lobby_walkway', [2, 0.1, 1.4], '#2b2f36', 160], ['lobby_media_wall', [7.6, 3.05, 0.17], '#1e1f22', 2],
      ['pet_sign', [0.5, 0.85, 0.35], '#3d7a5a', 24],
      // the racing stable's trophies (sim/racing.ts): a cabinet against the lobby's back wall, a cup on its shelves for each
      ['lobby_trophy_cabinet', [1.8, 2.3, 0.5], '#4a2f1f', 1], ['lobby_trophy_cup', [0.24, 0.42, 0.16], '#d4af37', TROPHY_SLOTS.length],
    ];
    const propModels = await Promise.all(props.map(([n, sz, c]) => loadModel(n, { size: sz, color: c })));
    propModels.forEach((m, i) => {
      if (m.placeholder) for (const p of m.parts) p.geometry.translate(-m.size.x / 2, 0, m.size.z / 2);
      this.lobbyProps.set(props[i][0], new InstancedModel(m, this.group, props[i][3], { receiveShadow: true }));
    });
    const robot = await loadModel('lobby_robot', { size: [0.58, 0.31, 0.58], color: '#f2f4f6' });
    if (robot.placeholder) for (const p of robot.parts) p.geometry.translate(-robot.size.x / 2, 0, robot.size.z / 2);
    this.robot = new InstancedModel(robot, this.group, 8, { castShadow: true });
    const [dog, cat] = await Promise.all([loadModel('dog', { size: [0.75, 0.5, 0.25], color: '#c8a165' }), loadModel('cat', { size: [0.5, 0.35, 0.2], color: '#8a8a8a' })]);
    for (const m of [dog, cat]) if (m.placeholder) for (const p of m.parts) p.geometry.translate(-m.size.x / 2, 0, m.size.z / 2);
    this.dog = new InstancedModel(dog, this.group, 160, { castShadow: true });
    this.cat = new InstancedModel(cat, this.group, 120, { castShadow: true });
    this.version = -1;
  }

  /**
   * Legs and arms swing in the vertex shader, driven by the per-instance aAnim (phase, amount, pose).
   * pose 1 = seated: thighs fold forward at the hip (y 0.9), shins hang from the knee (y 0.47),
   * forearms rest forward, and the body drops so the hips sit at y = 0 (the instance is placed at seat height).
   */
  private patchWalk(m: THREE.MeshStandardMaterial) {
    // every tower on the site shares the person model's materials: patch each once
    if (walkPatched.has(m)) return;
    walkPatched.add(m);
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (shader, r) => {
      prev?.call(m, shader, r);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aAnim;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float sw = sin(aAnim.x) * aAnim.y;
  float side = transformed.x >= 0.0 ? 1.0 : -1.0;
  if (aAnim.z > 0.5) {
    if (transformed.y < 0.9) {
      if (transformed.y >= 0.47) { float ny = 0.9 + transformed.z; transformed.z = 0.9 - transformed.y; transformed.y = ny; }
      else { transformed.z += 0.43; transformed.y += 0.43; }
    } else if (abs(transformed.x) > 0.2 && transformed.y < 1.52) {
      float a = -0.55 - abs(sw) * 0.35;
      float dy = transformed.y - 1.42; float dz = transformed.z;
      transformed.y = 1.42 + dy * cos(a) - dz * sin(a);
      transformed.z = dy * sin(a) + dz * cos(a);
    }
    transformed.y -= 0.9;
  } else if (transformed.y < 0.9) {
    float a = sw * 0.55 * side;
    float dy = transformed.y - 0.9; float dz = transformed.z;
    transformed.y = 0.9 + dy * cos(a) - dz * sin(a);
    transformed.z = dy * sin(a) + dz * cos(a);
  } else if (abs(transformed.x) > 0.2 && transformed.y < 1.52) {
    float a = -sw * 0.5 * side;
    float dy = transformed.y - 1.42; float dz = transformed.z;
    transformed.y = 1.42 + dy * cos(a) - dz * sin(a);
    transformed.z = dy * sin(a) + dz * cos(a);
  }
  if (aAnim.z < 0.5) transformed.y += abs(sw) * 0.035;
}`);
    };
    m.customProgramCacheKey = () => `walk2-${m.name}-${m.type}`;
    m.needsUpdate = true;
  }

  // ───────────────────────── static rebuild ─────────────────────────
  private rebuildStructure(w: World) {
    for (const c of [...this.structure.children]) { this.structure.remove(c); (c as THREE.Mesh).geometry?.dispose(); }
    const slabs: THREE.BufferGeometry[] = [], walls: THREE.BufferGeometry[] = [], clad: THREE.BufferGeometry[] = [], trims: THREE.BufferGeometry[] = [];
    const levels = [...w.strips.keys()];
    if (!levels.length) return;
    const minL = Math.min(...levels), maxL = Math.max(...levels);
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      return g;
    };
    for (let b = minL; b <= maxL + 1; b++) {
      // a slab under level b's floor and over level b-1's (twin towers: open air between them has none)
      const ivs: [number, number][] = [...segsOf(w.strips.get(b - 1)), ...segsOf(w.strips.get(b))];
      ivs.sort((p, q) => p[0] - q[0]);
      const merged: [number, number][] = [];
      for (const iv of ivs) { const last = merged[merged.length - 1]; if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]); else merged.push([...iv]); }
      // open sky over rooms that need it (a Drone Port's pad, the Sky Pavilion's glass canopy, terraces, the plaza): no roof slab there
      const openSky = (x: number) => { const r = w.roomAt(b - 1, x); return !!r && needsSky(r.kind) && !w.hasSlab(b, x); };
      for (const [m0, m1] of merged) {
        let x0 = m0;
        while (x0 < m1) {
          if (openSky(x0)) { x0++; continue; }
          let x1 = x0;
          while (x1 < m1 && !openSky(x1)) x1++;
          const e0 = x0 === m0 ? 0.25 : 0, e1 = x1 === m1 ? 0.25 : 0;
          slabs.push(box(x0 * T - e0, x1 * T + e1, b * F - SLAB, b * F, -D - 0.25, WK));
          trims.push(box(x0 * T - e0, x1 * T + e1, b * F - SLAB * 0.55, b * F - SLAB * 0.4, WK, WK + 0.03));
          x0 = x1;
        }
      }
    }
    for (const [l, s] of w.strips) {
      // back walls on tiles without a room or lift shaft (each tower on a floor split between twin towers)
      const g = w.grid.get(l), tg = w.tgrid.get(l);
      for (const [s0, s1] of segsOf(s)) {
        let run = -1;
        for (let x = s0; x <= s1; x++) {
          const tr = tg && x < s1 && tg.get(x) ? w.transports.get(tg.get(x)) : undefined;
          const empty = x < s1 && !g?.get(x) && !(tr && TRANSPORT[tr.kind].isLift);
          if (empty && run < 0) run = x;
          if (!empty && run >= 0) { walls.push(box(run * T, x * T, l * F, l * F + ROOM_H, -D - 0.2, -D)); run = -1; }
        }
        if (l >= 0) {
          // the cladding at each end of the floor (not beside an open-air terrace or plaza: those have low railings)
          const open = (x: number) => { const id = g?.get(x); const k = id ? w.rooms.get(id)?.kind : undefined; return !!k && isOutdoor(k); };
          if (!open(s0)) clad.push(box(s0 * T - 0.5, s0 * T, l * F, (l + 1) * F - SLAB, -D - 0.25, WK));
          if (!open(s1 - 1)) clad.push(box(s1 * T, s1 * T + 0.5, l * F, (l + 1) * F - SLAB, -D - 0.25, WK));
        }
      }
    }
    // floor held up over an outdoor room's open air (data/clearance.ts): a steel truss under it, front and
    // back; on heavy support, thick columns from its outer end (and every few tiles) down to the floor below.
    // Resting on two buildings needs no columns: the towers either side carry the truss.
    const steel: THREE.BufferGeometry[] = [];
    const TRUSS_H = 1.1, BAR = 0.14;
    for (const l of levels) {
      for (const sp of w.spans(l)) {
        const top = l * F - SLAB, bot = top - TRUSS_H, xa = sp.a * T, xb = sp.b * T;
        for (const z of [WK - 0.2, -D + 0.2]) {
          steel.push(box(xa, xb, top - 0.16, top, z - 0.12, z + 0.12), box(xa, xb, bot, bot + 0.2, z - 0.12, z + 0.12));
          for (let x = sp.a; x <= sp.b; x++) steel.push(box(x * T - BAR / 2, x * T + BAR / 2, bot, top, z - 0.09, z + 0.09));
          const len = Math.hypot(T, TRUSS_H), ang = Math.atan2(TRUSS_H, T);
          for (let x = sp.a; x < sp.b; x++) {
            const g = new THREE.BoxGeometry(len, BAR, BAR);
            g.rotateZ((x - sp.a) % 2 ? -ang : ang);
            g.translate((x + 0.5) * T, (top + bot) / 2, z);
            steel.push(g);
          }
        }
        if (sp.kind !== 'heavy') continue;
        const leftHeld = w.hasSlab(l - 1, sp.a - 1), rightHeld = w.hasSlab(l - 1, sp.b);
        const cols = new Set<number>(); // tile positions (centre of the column)
        const ends = new Set<number>(); // the outer ends: columns front and back there, the rest at the back only (so the room stays in view)
        const E = CLEARANCE.COLUMN_EVERY;
        if (!rightHeld) { ends.add(sp.b - 0.25); for (let c = sp.b - 0.25; c > sp.a + (leftHeld ? 1 : 0); c -= E) cols.add(c); }
        if (!leftHeld) { ends.add(sp.a + 0.25); for (let c = sp.a + 0.25; c < sp.b - (rightHeld ? 1 : 0); c += E) cols.add(c); }
        for (const c of cols) {
          // down to the first floor under it (the outdoor room's), or the ground
          const tx = Math.min(sp.b - 1, Math.max(sp.a, Math.floor(c)));
          let foot = 0;
          for (let m = l - 1; m >= 0; m--) if (w.hasSlab(m, tx)) { foot = m * F; break; }
          for (const z of ends.has(c) ? [WK - 0.55, -D + 0.55] : [-D + 0.55]) steel.push(box(c * T - 0.35, c * T + 0.35, foot, bot, z - 0.35, z + 0.35));
        }
      }
    }
    const add = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = false) => {
      if (!geos.length) return;
      const m = new THREE.Mesh(mergeGeometries(geos, false)!, mat);
      m.receiveShadow = shadow;
      this.structure.add(m);
      geos.forEach((g) => g.dispose());
    };
    add(slabs, this.slabMat, true);
    add(steel, this.steelMat, true);
    add(walls, this.wallMat, true);
    add(clad, this.cladMat);
    add(trims, this.trimMat);
    this.rebuildFacade(w);
  }

  private rebuildFacade(w: World) {
    if (this.facade) { this.group.remove(this.facade); this.facade.geometry.dispose(); }
    const geos: THREE.BufferGeometry[] = [];
    for (const [l, s] of w.strips) {
      if (l < 0) continue;
      for (const [a0, a1] of segsOf(s)) {
        // glass across the floor, with gaps where an open-air terrace or plaza is
        let s0 = a0;
        while (s0 < a1) {
          const open = (x: number) => { const k = w.roomAt(l, x)?.kind; return !!k && isOutdoor(k); };
          if (open(s0)) { s0++; continue; }
          let s1 = s0;
          while (s1 < a1 && !open(s1)) s1++;
          const wdt = (s1 - s0) * T;
          const g = new THREE.PlaneGeometry(wdt, F);
          g.translate(s0 * T + wdt / 2, l * F + F / 2, WK + 0.05);
          const uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (s0 * T + uv.getX(i) * wdt) / (8 * T), (l + uv.getY(i)) / 16);
          geos.push(g);
          s0 = s1;
        }
      }
    }
    if (!geos.length) { this.facade = undefined; return; }
    this.facade = new THREE.Mesh(mergeGeometries(geos, false)!, this.facadeMat);
    this.facade.renderOrder = 4;
    this.group.add(this.facade);
    geos.forEach((g) => g.dispose());
  }

  /** A power cut is on (rooms on emergency lighting, lift cabins dim). */
  private powerCut = false;
  /** A room on fire: lit orange from inside. */
  private fireColor = (p: Part, out: THREE.Color) => { if (p.role === 'emit') out.setRGB(1, 0.42, 0.12); else out.setRGB(1, 0.78, 0.62); };
  /** A lobby in a power cut. */
  private darkColor = (p: Part, out: THREE.Color) => { const k = p.role === 'emit' ? 0.08 : 1 - this.night * 0.6; out.setRGB(k, k, k); };

  private roomColor(r: Room, mood: RoomMood): (p: Part, out: THREE.Color) => void {
    const vacant = r.status === 'vacant';
    const blocked = !!r.noAccess && !isHall(r.kind);
    const dim = 1 - (1 - mood.light) * this.night * 0.82; // rooms with the lights off look darker inside at night
    return (p, out) => {
      if (p.role === 'emit') {
        if (blocked) out.setRGB(0.04, 0.04, 0.05);
        else if (mood.sleeping) out.setRGB(0.06, 0.09, 0.26); // blue night-light
        else out.setRGB(mood.light, mood.light, mood.light);
        return;
      }
      if (blocked) out.setRGB(0.6, 0.42, 0.42);
      else if (vacant) out.setRGB(0.5 * dim, 0.52 * dim, 0.58 * dim);
      else if (mood.sleeping) out.setRGB(dim * 0.62, dim * 0.7, dim * 1.15);
      else out.setRGB(dim, dim, dim);
    };
  }

  private rebuildRooms(w: World) {
    for (const im of this.rooms.values()) im.begin();
    this.crown?.begin(); this.shaft?.begin(); this.maglevShaft?.begin(); this.stairs?.begin(); this.escalator?.begin();
    const s0 = w.strips.get(0);
    const look = lobby.style(w).id;
    // the street: past the ends of the ground floor, or out on the plaza (the lobby has its doors there)
    const outside = (x: number) => { if (!s0 || x < s0.x0 || x >= s0.x1) return true; const k = w.roomAt(0, x)?.kind; return !!k && isOutdoor(k); };
    const h = hourOf(w.t);
    const moods: { r: Room; mood: RoomMood }[] = [];
    // emergencies: a power cut puts every room on emergency lighting; a fire lights its room orange
    this.powerCut = w.incidents.crises.some((c) => c.kind === 'power');
    const hit = new Map<number, string>();
    for (const c of w.incidents.crises) if (c.roomId !== undefined) hit.set(c.roomId, c.kind);
    for (const r of w.rooms.values()) {
      const def = ROOMS[r.kind];
      let mood = roomMood(r, h, isVenue(r.kind) && r.status !== 'vacant' ? business.isOpenNow(w, r, h) : undefined);
      if (hit.has(r.id)) mood = { ...mood, light: 1, sign: null, shutter: 0 };
      else if (this.powerCut && r.kind === 'generator') mood = { ...mood, light: 1 }; // it's running
      else if (this.powerCut) mood = { ...mood, light: Math.min(mood.light, 0.08), sleeping: false };
      if (!isHall(r.kind)) moods.push({ r, mood });
      let asset = def.asset;
      if (isHall(r.kind)) {
        // lifts and stairs stand on lobby tiles — their models replace the lobby there
        const tr = w.transportAt(r.level, r.x);
        if (tr && TRANSPORT[tr.kind].isLift) continue;
        if (r.kind === 'lobby' && s0 && (outside(r.x - 1) || outside(r.x + 1))) asset = 'lobby_entrance';
        if (look !== 'standard' && (r.kind === 'lobby' || r.kind === 'skyLobby')) asset = `${asset}_${look}`;
      }
      const im = this.rooms.get(asset);
      if (!im) continue;
      tmpM.makeTranslation(r.x * T, r.level * F, 0);
      if (asset.startsWith('lobby_entrance') && s0 && outside(r.x + 1) && !outside(r.x - 1)) {
        // mirror the right-hand entrance
        tmpM.makeScale(-1, 1, 1).premultiply(new THREE.Matrix4().makeTranslation((r.x + 1) * T, r.level * F, 0));
      }
      im.add(tmpM, hit.get(r.id) === 'fire' ? this.fireColor : this.powerCut && isHall(r.kind) ? this.darkColor : this.roomColor(r, mood));
    }
    // roof parapets on exposed roof tiles
    if (this.crown) {
      for (const [l, s] of w.strips) {
        if (l < 0) continue;
        for (const [s0, s1] of segsOf(s)) {
          for (let x = s0; x < s1; x++) {
            if (w.hasSlab(l + 1, x)) continue;
            const k = w.roomAt(l, x)?.kind;
            if (k && needsSky(k)) continue; // a landing pad, the glass crown, a terrace or the plaza has no parapet
            tmpM.makeTranslation((x + 0.5) * T, (l + 1) * F, WK - 0.35);
            this.crown.add(tmpM, this.crownColor);
          }
        }
      }
    }
    // lift shafts: one per spot (lifts may stand one behind another), lit in the front lift's colour
    const shaftAt = new Map<string, { x: number; l: number; tr: Transport }>();
    for (const tr of w.transports.values()) {
      const def = TRANSPORT[tr.kind];
      if (def.sharedShafts && this.maglevShaft) {
        // a maglev: one segment holds both shafts, whatever the number of cabins
        for (let l = tr.bottom; l <= tr.top; l++) {
          tmpM.makeTranslation(tr.x * T, l * F, 0);
          this.maglevShaft.add(tmpM, (p, out) => { if (p.role === 'emit') out.setRGB(0.5, 0.95, 1); else out.setRGB(1, 1, 1); });
        }
      } else if (def.isLift && this.shaft) {
        for (let c = 0; c < depth.columns(tr); c++) for (let l = tr.bottom; l <= tr.top; l++) {
          const x = tr.x + c * def.tiles, key = `${x}:${l}`, had = shaftAt.get(key);
          if (!had || depth.firstRow(tr) < depth.firstRow(had.tr)) shaftAt.set(key, { x, l, tr });
        }
      } else if (tr.kind === 'escalator') {
        // in the front atrium, over the walkway in front of the shopfronts
        tmpM.makeTranslation(tr.x * T, tr.bottom * F, DEPTH.ESCALATOR_Z_M + DEPTH.ESCALATOR_W_M / 2);
        this.escalator?.add(tmpM);
      } else {
        tmpM.makeTranslation(tr.x * T, tr.bottom * F, 0);
        this.stairs?.add(tmpM);
      }
    }
    for (const { x, l, tr } of shaftAt.values()) {
      const def = TRANSPORT[tr.kind];
      tmpM.makeTranslation(x * T, l * F, 0);
      const [er, eg, eb] = def.expressOnly ? [1, 0.8, 0.4] : def.staffOnly ? [0.45, 1, 0.55] : [0.8, 0.9, 1];
      this.shaft!.add(tmpM, (p, out) => { if (p.role === 'emit') out.setRGB(er, eg, eb); else out.setRGB(1, 1, 1); });
    }
    for (const im of this.rooms.values()) im.end();
    this.placeLobbyProps(w, outside);
    this.fx.rebuild(moods);
    this.upgradeFx.rebuild(w.rooms.values(), neighbours.halls(w));
    this.crown?.end(); this.shaft?.end(); this.maglevShaft?.end(); this.stairs?.end(); this.escalator?.end();
  }

  // ───────────────────────── per frame ─────────────────────────
  update(w: World, view: View, night: number) {
    if (!this.person) return; // still loading
    this.personAnim.update();
    const dt = Math.min(0.1, this.personAnim.getDelta());
    if (w !== this.world) { this.world = w; this.version = -1; }
    if (w.version !== this.version) {
      this.version = w.version;
      this.lightKey = '';
      this.rebuildStructure(w);
    }
    // rooms are redrawn when something changes, and every quarter hour so lights follow who's inside
    const lightKey = `${w.stateVersion}|${Math.floor(w.t / (HOUR / 4))}|${Math.round(night * 8)}`;
    if (lightKey !== this.lightKey) {
      this.lightKey = lightKey;
      this.night = night;
      this.rebuildRooms(w);
    }
    glow.value = 0.85 + night * 0.15;
    this.trimMat.emissiveIntensity = 0.12 + night * 0.4; // floor-edge strips: a thin accent, not a neon bar
    this.updateFacade(view, night);
    this.updateLifts(w);
    this.updatePeople(w, view);
    this.updateVehicles(w);
    this.updateOverlay(w);
    this.dirt.update(w, dt, view.dist < 260 && this.overlay === 'none');
    this.updateSelection(w);
    this.fx.update(dt, this.personAnim.getElapsed(), view.dist < 200);
    this.upgradeFx.setVisible(view.dist < 600);
    this.crisis.update(w, this.personAnim.getElapsed(), view.dist);
    this.build.updateGuide(w, this.buildMode);
    this.lotFx.update(w);
    this.coach.update(dt, this.personAnim.getElapsed());
    const ss = this.selectedStrip !== null ? (this.stripPreview ?? w.strips.get(this.selectedStrip)) : undefined;
    this.build.setHandles(ss ? this.selectedStrip : null, ss?.x0, ss?.x1);
  }

  /** Touch build preview: show its end handles (or hide them with null). */
  setGhostHandles(kind: 'h' | 'v' | null, a?: THREE.Vector3, b?: THREE.Vector3) { this.build.setGhostHandles(kind, a, b); }
  /** World position of a build preview's end handle (A = left/bottom, B = right/top), if shown. */
  ghostHandleWorld(end: 'a' | 'b'): THREE.Vector3 | null {
    const h = end === 'a' ? this.build.ghostA : this.build.ghostB;
    return h.visible ? h.position : null;
  }

  /** World position of a floor-resize handle, if shown. */
  handleWorld(side: 'left' | 'right'): THREE.Vector3 | null {
    const h = side === 'left' ? this.build.handleL : this.build.handleR;
    return h.visible ? h.position : null;
  }

  /** Trees in open-air rooms (the Pocket Park, the Terrace Garden) follow the seasons like the street trees. */
  setSeason(id: SeasonId) {
    const key = `${id}|${this.rooms.size}`;
    if (key === this.leavesKey) return;
    this.leavesKey = key;
    const open = new Set((Object.keys(ROOMS) as RoomKind[]).filter(isOutdoor).map((k) => ROOMS[k].asset));
    for (const [asset, im] of this.rooms) if (open.has(asset)) tintLeaves(im.model.parts, id);
  }

  private updateFacade(view: View, night: number) {
    if (!this.facade) return;
    const t = Math.max(0, Math.min(1, (view.dist - 420) / 260));
    this.facadeMat.opacity = t * 0.97;
    this.facadeMat.emissiveIntensity = t * (0.04 + night * 0.55);
    this.facade.visible = t > 0.01;
  }

  /** Lift cabins: soft interior light, walls a little darker at night so they don't glare. */
  private cabinColor = (p: Part, out: THREE.Color) => {
    const k = p.role === 'emit' ? (this.powerCut ? 0.18 : 0.7 - this.night * 0.15) : 1 - this.night * 0.3;
    out.setRGB(k, k, k);
  };
  /** A jammed car: its lights flash amber. */
  private brokenCabinColor = (p: Part, out: THREE.Color) => {
    if (p.role !== 'emit') { const k = 1 - this.night * 0.3; out.setRGB(k, k, k); return; }
    const on = Math.sin(this.personAnim.getElapsed() * 7) > 0;
    out.setRGB(on ? 1 : 0.2, on ? 0.55 : 0.1, on ? 0.05 : 0.02);
  };
  /** A car being serviced: a steady, warm work light. */
  private serviceCabinColor = (p: Part, out: THREE.Color) => {
    if (p.role !== 'emit') { const k = 1 - this.night * 0.3; out.setRGB(k, k, k); return; }
    out.setRGB(0.95, 0.75, 0.35);
  };
  /** Lift doors: brushed steel, toned down so it doesn't flare in direct light. */
  private doorColor = (p: Part, out: THREE.Color) => {
    const k = p.role === 'emit' ? 0.6 : 0.78 - this.night * 0.12;
    out.setRGB(k, k, k);
  };
  /** Service Lift doors are painted a sage green-grey so they stand apart from the guest lifts. */
  private serviceDoorColor = (p: Part, out: THREE.Color) => {
    const k = p.role === 'emit' ? 0.6 : 0.78 - this.night * 0.12;
    if (p.role === 'emit') out.setRGB(k, k, k); else out.setRGB(k * 0.72, k * 0.9, k * 0.74);
  };
  /** Roof crown: the light bars are an accent, a little brighter after dark. */
  private crownColor = (p: Part, out: THREE.Color) => {
    const k = p.role === 'emit' ? 0.35 + this.night * 0.25 : 1;
    out.setRGB(k, k, k);
  };

  private doorAt = new Map<string, { x: number; l: number; row: number; staff: boolean; open: number }>();
  private updateLifts(w: World) {
    if (!this.cabin || !this.cabinX || !this.cabinS || !this.cabinM || !this.doors) return;
    this.cabin.begin(); this.cabinX.begin(); this.cabinS.begin(); this.cabinM.begin(); this.doors.begin();
    // landing doors: one pair per shaft and stop, opening when any car in that shaft (front or behind) is there
    const doorAt = this.doorAt;
    doorAt.clear();
    for (const b of w.banks.values()) {
      const tr = b.tr;
      if (b.def.sharedShafts) { this.drawMaglev(b); continue; }
      const im = b.def.expressOnly ? this.cabinX : b.def.staffOnly ? this.cabinS : this.cabin;
      for (const c of b.cars) {
        const color = c.broken ? this.brokenCabinColor : c.service ? this.serviceCabinColor : this.cabinColor;
        // a double-deck car is two cabins, one on top of the other (sim/lifts.ts)
        for (let deck = 0; deck < b.decks; deck++) {
          tmpM.compose(tmpV.set(b.carX(c.idx), (c.pos + deck) * F, b.carZ(c.idx)), tmpQ.identity(), tmpS.set(1, 1, CAR_SCALE_Z));
          im.add(tmpM, color);
        }
      }
      const row = depth.firstRow(tr), cols = depth.columns(tr);
      for (const l of b.stops) {
        for (let col = 0; col < cols; col++) {
          const x = tr.x + col * b.def.tiles, key = `${x}:${l}`;
          let open = 0;
          for (const c of b.cars) if (depth.carSlot(tr, c.idx).col === col && b.atFloor(c, l) && c.door > open) open = c.door;
          const had = doorAt.get(key);
          if (!had) doorAt.set(key, { x, l, row, staff: !!b.def.staffOnly, open });
          else {
            if (row < had.row) { had.row = row; had.staff = !!b.def.staffOnly; }
            had.open = Math.max(had.open, open);
          }
        }
      }
    }
    for (const d of doorAt.values()) {
      const doorColor = d.staff ? this.serviceDoorColor : this.doorColor;
      if (d.open > 0.15) {
        // sliding open: squash the doors toward the frame
        const s = 1 - d.open * 0.92;
        tmpM.compose(tmpV.set(d.x * T + (1 - s) * 2, d.l * F, 0), tmpQ.identity(), tmpS.set(s, 1, 1));
      } else tmpM.makeTranslation(d.x * T, d.l * F, 0);
      this.doors.add(tmpM, doorColor);
    }
    this.cabin.end(); this.cabinX.end(); this.cabinS.end(); this.cabinM.end(); this.doors.end();
  }

  /** A maglev: its cabins (wherever they are on the loop) and a pair of doors per shaft at each stop. */
  private drawMaglev(b: LiftBank) {
    const tr = b.tr, half = (b.def.tiles / 2) * T, mid = tr.x * T + half;
    for (const c of b.cars) {
      tmpM.makeTranslation(b.carX(c.idx), c.pos * F, -1);
      this.cabinM!.add(tmpM, c.broken ? this.brokenCabinColor : this.cabinColor);
    }
    for (const l of b.stops) {
      for (let k = 0; k < 2; k++) {
        const x = tr.x * T + k * half;
        const car = b.cars.find((c) => Math.abs(c.pos - l) < 0.05 && c.door > 0.15 && (b.carX(c.idx) < mid) === (k === 0));
        if (car) {
          const s = 1 - car.door * 0.92;
          tmpM.compose(tmpV.set(x + (1 - s) * 2, l * F, 0), tmpQ.identity(), tmpS.set(s, 1, 1));
        } else tmpM.makeTranslation(x, l * F, 0);
        this.doors!.add(tmpM, this.doorColor);
      }
    }
  }

  /** Shop and restaurant staff aren't simulated; they get a stable made-up look. Front Desk clerks wear the hotel's blazer. */
  private staffPerson(seed: number, deskId?: number): Person {
    let p = this.staffCache.get(seed);
    if (!p) {
      p = { id: -1 - seed, kind: deskId !== undefined ? 'staff' : 'worker', work: deskId, name: 'Staff', mode: 'walk', look: Math.floor(hash(seed * 5 + 1) * 0xffffff), stress: 0, commuter: false, where: 'room' } as Person;
      this.staffCache.set(seed, p);
    }
    return p;
  }

  /** On-call crew waiting in a Maintenance Room or Security Office (not simulated until they're called out). */
  private crewPerson(roomId: number, k: number, crew: Crew): Person {
    const seed = 900_000 + roomId * 8 + k;
    let p = this.staffCache.get(seed);
    if (!p) {
      p = { id: -1 - seed, kind: 'responder', crew, name: 'Crew', mode: 'walk', look: Math.floor(hash(seed * 5 + 1) * 0xffffff), stress: 0, commuter: false, where: 'room' } as Person;
      this.staffCache.set(seed, p);
    }
    return p;
  }

  /** Room kind by id, refreshed each frame for staff uniforms. */
  private workKind = new Map<number, string>();

  private personColor(p: Person) {
    const stressMode = this.overlay === 'stress';
    const h = p.look;
    // the mystery shopper wears a camel trench coat; emergency crews wear their uniforms
    const crew = p.crew ? CREWS[p.crew] : undefined;
    const uniform = crew ? crew.uniform : p.critic ? '#b5832f' : p.kind === 'cleaner' ? (p.house ? UNIFORM.housekeeper : UNIFORM.cleaner) : p.kind === 'staff' && p.work !== undefined ? UNIFORM[this.workKind.get(p.work) ?? ''] : undefined;
    return (part: Part, out: THREE.Color) => {
      if (stressMode && (part.name.includes('top') || part.name.includes('bottom'))) { heat(100 - p.stress, out); return; }
      if (part.name.includes('top') && uniform) out.set(uniform);
      else if (part.name.includes('top')) out.set(TOPS[h % TOPS.length]);
      else if (part.name.includes('bottom')) out.set(crew ? crew.trousers : p.critic ? '#23272f' : BOTTOMS[(h >> 4) % BOTTOMS.length]);
      else if (part.name.toLowerCase().includes('skin')) out.set(SKINS[(h >> 8) % SKINS.length]);
      else if (part.name.toLowerCase().includes('hair')) out.set(HAIR[(h >> 12) % HAIR.length]);
      else if (part.name === 'placeholder') out.set(p.kind === 'visitor' ? '#f0c27a' : p.kind === 'resident' ? '#8fd18a' : '#8fb8ff');
      else out.setRGB(1, 1, 1);
    };
  }

  private updatePeople(w: World, view: View) {
    const im = this.person!;
    const cart = this.cart!;
    // pets load after the people; until then they're simply not drawn
    const dog = this.dog, cat = this.cat;
    im.begin(); cart.begin(); dog?.begin(); cat?.begin();
    const show = view.dist < 340;
    im.visible = show; cart.visible = show;
    if (dog) dog.visible = show;
    if (cat) cat.visible = show;
    if (this.robot) this.robot.visible = show;
    if (!show) { im.end(); cart.end(); dog?.end(); cat?.end(); this.roomPos.clear(); this.visiblePeople = 0; return; }
    this.workKind.clear();
    for (const r of w.rooms.values()) if (business.isRun(r) || r.kind === 'frontDesk' || isFunctionRoom(r.kind) || KID_STAFF.has(r.kind)) this.workKind.set(r.id, r.kind);
    // the kids (family homes' children) are drawn kid-sized wherever they are
    const kidSet = new Set<number>();
    for (const r of w.rooms.values()) if (kids.hasKids(r)) for (let i = 2; i < r.occupants.length; i++) kidSet.add(r.occupants[i]);
    /** A cleaner's trolley, beside or ahead of them. */
    const putCart = (x: number, y: number, z: number, facing: number) => {
      if (!visible(x, y)) return;
      tmpQ.setFromAxisAngle(UP, facing >= 0 ? 0 : Math.PI);
      tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(1, 1, 1));
      cart.add(tmpM, (p, out) => { if (p.role === 'tint' || p.name === 'placeholder') out.set('#3a8fb7'); else out.setRGB(1, 1, 1); });
    };
    const t = this.personAnim.getElapsed();
    /** A pet (yaw 0 = facing +x); `seed` keeps each pet's coat the same wherever it's drawn (its home's id). */
    const putPet = (m: InstancedModel | undefined, x: number, y: number, z: number, yaw: number, seed: number) => {
      if (!m || !visible(x, y)) return;
      tmpQ.setFromAxisAngle(UP, yaw);
      tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(1, 1, 1));
      const coat = COATS[Math.floor(hash(seed * 31 + 7) * COATS.length) % COATS.length];
      m.add(tmpM, (p, out) => { if (p.role === 'tint' || p.name === 'placeholder') out.set(coat); else out.setRGB(1, 1, 1); });
    };
    const x0 = view.cx - view.halfW - 4, x1 = view.cx + view.halfW + 4;
    const y0 = view.cy - view.halfH - 6, y1 = view.cy + view.halfH + 6;
    const visible = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const place = (p: Person, x: number, y: number, z: number, facing: number, moving: boolean) => {
      if (!visible(x, y)) return;
      const yaw = facing === 0 ? 0 : facing > 0 ? Math.PI / 2 : -Math.PI / 2;
      tmpQ.setFromAxisAngle(UP, yaw);
      const s = kidSet.has(p.id) ? KID_SCALE : 1;
      tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(s, s, s));
      const phase = t * 9 + hash(p.id) * 6.28;
      im.add(tmpM, this.personColor(p), [phase, moving ? 1 : 0, 0]);
    };
    // people waiting at lifts and riding in cars, placed by queue order
    const placed = new Set<number>();
    for (const b of w.banks.values()) {
      for (const [q, dirSign] of [[b.qUp, 1], [b.qDown, -1]] as const) {
        for (const [level, ids] of q) {
          ids.forEach((pid, k) => {
            const p = w.persons.get(pid);
            if (!p) return;
            placed.add(pid);
            const col = k % 6, row = Math.floor(k / 6);
            place(p, b.centerX + (col - 2.5) * 0.55 + dirSign * 0.2, level * F, 0.5 + row * 0.42, 0, false);
            if (p.walking) putPet(dog, b.centerX + (col - 2.5) * 0.55 + dirSign * 0.2 + 0.28, level * F, 0.75 + row * 0.42, -Math.PI / 2, p.home ?? p.id);
          });
        }
      }
      for (const c of b.cars) {
        const onDeck = [0, 0];
        for (const pid of c.riders) {
          const p = w.persons.get(pid);
          if (!p) continue;
          placed.add(pid);
          // double-deck cars: riders getting off at the upper floor of a pair stand on the upper deck
          const deck = b.deckOf(w, pid), k = onDeck[deck]++, y = (c.pos + deck) * F;
          const cz = b.carZ(c.idx);
          place(p, b.carX(c.idx) + ((k % 4) - 1.5) * 0.62, y, cz - 0.45 - Math.floor(k / 4) * 0.5, 0, false);
          if (p.walking) putPet(dog, b.carX(c.idx) + ((k % 4) - 1.5) * 0.62 + 0.25, y, cz - 0.2 - Math.floor(k / 4) * 0.5, -Math.PI / 2, p.home ?? p.id);
        }
      }
    }
    for (const pid of w.active) {
      if (placed.has(pid)) continue;
      const p = w.persons.get(pid);
      const a = p?.ag;
      if (!p || !a) continue;
      if (a.phase === 'walk') {
        place(p, a.x, a.level * F, 1 + a.lane * 0.45, a.facing, true);
        if (p.kind === 'cleaner') putCart(a.x + a.facing * 0.85, a.level * F, 1 + a.lane * 0.45, a.facing);
        // out walking the dog: it trots a step ahead, on the lead
        if (p.walking) putPet(dog, a.x + (a.facing >= 0 ? 0.8 : -0.8), a.level * F, 1.25 + a.lane * 0.45, a.facing >= 0 ? 0 : Math.PI, p.home ?? p.id);
      } else if (a.phase === 'stairs') {
        const f = Math.min(1, (a.sT ?? 0) / (a.sDur ?? 1));
        const x = (a.sFromX ?? a.x) + ((a.sToX ?? a.x) - (a.sFromX ?? a.x)) * f;
        const y = ((a.sFrom ?? a.level) + ((a.sTo ?? a.level) - (a.sFrom ?? a.level)) * f) * F;
        place(p, x, y, a.sEsc ? DEPTH.ESCALATOR_Z_M : -2.2, a.facing, true);
      } else if (a.phase === 'platform') {
        const st = a.dest.kind === 'exit' && a.dest.roomId !== undefined ? w.rooms.get(a.dest.roomId) : undefined;
        const wp = st?.kind === 'dronePort' ? waitPose(st, p.id) : null;
        if (wp) place(p, wp.x, wp.y, wp.z, 0, false);
        else if (st) place(p, roomPoint(st, p.id), st.level * F + 1, -1.2 - hash(p.id * 3) * 2, 0, false);
      }
    }
    // people inside rooms: at desks and tables, browsing racks, moving about (see roomlife.ts)
    const seen = this.roomSeen;
    seen.clear();
    const burning = new Set(w.incidents.crises.filter((c) => c.kind === 'fire').map((c) => c.roomId));
    if (view.dist < 260) {
      const byRoom = new Map<number, number[]>();
      const staffIn = new Map<number, Person[]>();
      for (const p of w.persons.values()) {
        if (p.where !== 'room' || p.roomId === undefined) continue;
        if (p.kind === 'cleaner' || p.kind === 'responder') continue; // drawn below: cleaners with their trolley, crews at the emergency
        if (p.kind === 'staff') { let s = staffIn.get(p.roomId); if (!s) { s = []; staffIn.set(p.roomId, s); } s.push(p); continue; }
        let a = byRoom.get(p.roomId);
        if (!a) { a = []; byRoom.set(p.roomId, a); }
        a.push(p.id);
      }
      const putPose = (p: Person, pose: Pose, scale = 1) => {
        tmpQ.setFromAxisAngle(UP, pose.yaw);
        tmpM.compose(tmpV.set(pose.x, pose.y, pose.z), tmpQ, tmpS.set(scale, scale, scale));
        const ph = hash(p.id) * 6.28;
        im.add(tmpM, this.personColor(p), pose.moving ? [t * 9 + ph, 1, 0] : [t * (pose.sit ? 12 : 2) + ph, pose.busy, pose.sit ? 1 : 0]);
      };
      for (const r of w.rooms.values()) {
        if (!hasLife(r.kind)) continue;
        if ((r.x + r.w) * T < x0 || r.x * T > x1 || (r.level + 1) * F < y0 || r.level * F > y1) continue;
        const pids = byRoom.get(r.id);
        if (pids) {
          pids.sort((a, b) => a - b);
          const pool = homePool(r, w.t), spill = spillPool(r);
          const taken = new Uint8Array(pool.length);
          // a family's children (everyone after the two parents) play in the kids' room
          const kidRoom = r.tenant === 'family' ? kidSpots(r.kind).length : 0;
          let kidN = 0;
          pids.forEach((pid, i) => {
            const nth = kidRoom ? r.occupants.indexOf(pid) : -1;
            if (nth >= 2 && nth - 2 < kidRoom) {
              const awake = personPose(r, pid, pool[0] ?? spill[0], w.t);
              const kp = awake && kidPose(r, nth - 2, w.t);
              if (kp) { putPose(w.persons.get(pid)!, kp, KID_SCALE); seen.add(pid); }
              return;
            }
            const p = w.persons.get(pid)!;
            // kids out of the house (the Tower School, the Kids' Club, a playground): at the kids' spots
            const kid = kidSet.has(pid);
            if (kid && !isHome(r.kind)) {
              const kp = kidVenuePose(r, pid, kidN++, w.t);
              if (kp) { putPose(p, kp, KID_SCALE); seen.add(pid); return; }
            }
            // each person keeps the same spot while they stay (preferred spot from their id)
            let home: Anchor | undefined;
            if (pool.length) {
              const k = Math.floor(hash(pid * 7 + 3) * pool.length);
              for (let j = 0; j < pool.length; j++) { const s = (k + j) % pool.length; if (!taken[s]) { taken[s] = 1; home = pool[s]; break; } }
            }
            if (!home && spill.length) {
              // overflow shares the spare spots: each extra person on a spot stands a little to one side (big crowds spread out)
              const a = spill[i % spill.length], lap = Math.min(3, Math.floor(i / spill.length));
              home = lap ? { ...a, type: 'stand', x: a.x + (hash(pid * 13 + 1) - 0.5) * 1.3 * lap, z: a.z + (hash(pid * 29 + 2) - 0.5) * 0.5 * lap } : a;
            }
            if (!home) return;
            const pose = personPose(r, pid, home, w.t);
            if (!pose) return;
            putPose(p, pose, kid ? KID_SCALE : 1);
            let v = this.roomPos.get(pid);
            if (!v) { v = new THREE.Vector3(); this.roomPos.set(pid, v); }
            v.set(pose.x, pose.y + (pose.sit ? 0.25 : 1), pose.z);
            seen.add(pid);
          });
        }
        // pets: dogs out on the turf with their walkers; at home, the household's dog or cat while someone's in and awake
        if (r.kind === 'petRelief' || r.kind === 'dogRun') {
          const walkers = (pids ?? []).map((id) => w.persons.get(id)!).filter((p) => p.walking);
          const sp = dogSpots(r);
          walkers.forEach((p, k) => {
            const s = sp[k % sp.length];
            const ph = hash(p.id * 3) * 6.28;
            // dogs in the run chase about; in the relief room they potter on the spot
            const run = r.kind === 'dogRun' ? 1.1 : 0.15;
            const dx = Math.sin(t * 0.9 + ph) * run;
            putPet(dog, s.x + dx, s.y, s.z, Math.cos(t * 0.9 + ph) >= 0 ? 0 : Math.PI, p.home ?? p.id);
          });
        } else if (r.pet && isHome(r.kind) && (r.inside ?? 0) > 0 && !isAsleepHour(hourOf(w.t))) {
          const walker = r.pet === 'dog' ? w.persons.get(r.occupants[0]) : undefined;
          if (!walker?.walking) {
            const s = petSpot(r, r.pet === 'cat');
            putPet(r.pet === 'cat' ? cat : dog, s.x, r.level * F, s.z, -Math.PI / 2 + (hash(r.id) - 0.5) * 1.2, r.id);
          }
        }
        if (burning.has(r.id)) continue; // everyone's out of a burning room
        if (business.isRun(r)) {
          // your own staff, at the counter while they're in (they commute, so they arrive before opening)
          const team = (staffIn.get(r.id) ?? []).sort((a, b) => a.id - b.id);
          staffPoses(r, w.t, true, team.length).forEach((s, k) => putPose(team[k], s.pose));
        } else if (r.kind === 'frontDesk') for (const s of staffPoses(r, w.t, true)) putPose(this.staffPerson(s.seed, r.id), s.pose);
        else if (isFunctionRoom(r.kind)) {
          // an event's staff are in from half an hour before the start
          const ev = functions.current(w, r);
          if (ev && hourOf(w.t) >= ev.start - 0.5) for (const s of staffPoses(r, w.t, true, undefined, eventStaffTags(r.kind, functions.typeOf(ev.type)))) putPose(this.staffPerson(s.seed, r.id), s.pose);
        }
        else for (const s of staffPoses(r, w.t, business.isOpenNow(w, r))) putPose(this.staffPerson(s.seed, KID_STAFF.has(r.kind) ? r.id : undefined), s.pose);
        // daycare: the kids dropped off today, until closing
        if (r.kind === 'daycare' && r.status !== 'vacant' && business.withinHours(r, hourOf(w.t), w.t)) {
          const n = Math.min(kidSpots(r.kind).length, r.customersToday);
          for (let k = 0; k < n; k++) { const kp = kidPose(r, k, w.t); if (kp) putPose(this.staffPerson(r.id * 97 + k + 50_000), kp, KID_SCALE); }
        }
      }
      // emergency crews at work, and the on-call crews waiting in their rooms
      for (const c of w.incidents.crises) {
        if (c.arrivedT === undefined) continue;
        c.pids.forEach((pid, k) => {
          const p = w.persons.get(pid);
          if (!p || p.where !== 'room') return;
          const pose = crewPose(c.kind, c.work, k, c.pids.length, t, pid);
          if (visible(pose.x, pose.y)) { putPose(p, pose); seen.add(pid); }
        });
      }
      // maintenance crews servicing a lift car, at its landing
      for (const j of w.liftJobs) {
        if (j.arrivedT === undefined) continue;
        j.pids.forEach((pid, k) => {
          const p = w.persons.get(pid);
          if (!p || p.where !== 'room') return;
          const pose = crewPose('lift', j.work, k, j.pids.length, t, pid);
          if (visible(pose.x, pose.y)) { putPose(p, pose); seen.add(pid); }
        });
      }
      // someone who collapsed: lying on their side on the floor until it's over
      for (const c of w.incidents.crises) {
        if (c.kind !== 'collapse') continue;
        const px = c.work.x, py = c.work.level * F + 0.25;
        if (!visible(px, py)) continue;
        tmpQ.setFromAxisAngle(FWD, Math.PI / 2);
        tmpM.compose(tmpV.set(px + 0.85, py, -1.7), tmpQ, tmpS.set(1, 1, 1));
        im.add(tmpM, this.personColor(this.staffPerson(700_000 + c.id)), [0, 0, 0]);
      }
      for (const r of w.rooms.values()) {
        if (r.kind !== 'maintenance' && r.kind !== 'security' && r.kind !== 'securityHq' && r.kind !== 'medicalBay') continue;
        // a Security HQ's patrols are out walking (drawn below); the rest watch the cameras
        const hq = r.kind === 'securityHq';
        const n = ROOMS[r.kind].capacity - emergencies.crewOut(w, r.id) - (hq ? SECURITY.PATROLLERS : 0);
        for (let k = 0; k < n; k++) {
          const pose = restPose(r, k);
          if (pose && visible(pose.x, pose.y)) putPose(this.crewPerson(r.id, k, hq ? 'security' : r.kind === 'medicalBay' ? 'medics' : r.kind as Crew), pose);
        }
      }
      // Security HQ patrols: walking the length of the lobby, shop or venue they've stopped at
      for (const pid of w.patrolPids) {
        const p = w.persons.get(pid);
        if (!p || p.where !== 'room' || p.roomId === undefined) continue;
        const r = w.rooms.get(p.roomId);
        if (!r || r.kind === 'securityHq') continue;
        const [xa, xb] = this.walkSpan(w, r);
        const { pose } = cleanerPose(p.id * 7 + 3, w.t, r.level, xa, xb);
        if (!visible(pose.x, pose.y)) continue;
        putPose(p, pose);
        seen.add(pid);
      }
      // cleaners: mopping the place they're cleaning, or waiting in the janitor's room
      let rest = 0;
      for (const pid of w.cleanerPids) {
        const p = w.persons.get(pid);
        if (!p || p.where !== 'room' || p.roomId === undefined) continue;
        const r = w.rooms.get(p.roomId);
        if (!r) continue;
        if (r.kind === 'janitor' || r.kind === 'linenRoom') {
          const pose = restPose(r, rest++);
          if (pose && visible(pose.x, pose.y)) putPose(p, pose);
          continue;
        }
        const [xa, xb] = this.walkSpan(w, r);
        const { pose, facing } = cleanerPose(p.id, w.t, r.level, xa, xb);
        if (!visible(pose.x, pose.y)) continue;
        putPose(p, pose);
        putCart(pose.x + facing * 0.85, pose.y, pose.z, facing);
        seen.add(pid);
      }
    }
    // the lobby's concierge behind the desk, and robot cleaners gliding up and down the lobbies
    if (this.conciergeAt && visible(this.conciergeAt.x, this.conciergeAt.y)) place(this.staffPerson(9001, -1), this.conciergeAt.x, this.conciergeAt.y, this.conciergeAt.z, 0, false);
    const robot = this.robot;
    if (robot) {
      robot.begin();
      for (const lane of this.robotLanes) {
        for (let k = 0; k < lane.n; k++) {
          const len = Math.max(1, lane.xb - lane.xa);
          const u = ((t * 0.6 + k * len * 0.47 + lane.level * 3.1) % (2 * len)) ;
          const fwd = u < len;
          const x = lane.xa + (fwd ? u : 2 * len - u);
          const y = lane.level * F;
          if (!visible(x, y)) continue;
          tmpQ.setFromAxisAngle(UP, fwd ? Math.PI / 2 : -Math.PI / 2);
          tmpM.compose(tmpV.set(x, y, k === 0 ? -1.4 : -3.2), tmpQ, tmpS.set(1, 1, 1));
          robot.add(tmpM, (p, out) => { if (p.role === 'emit') out.setScalar(this.powerCut ? 0.1 : 1); else out.setRGB(1, 1, 1); });
        }
      }
      robot.end();
    }
    for (const pid of this.roomPos.keys()) if (!seen.has(pid)) this.roomPos.delete(pid);
    this.visiblePeople = im.size;
    im.end(); cart.end(); dog?.end(); cat?.end();
  }

  /** Lobby features: the concierge desk, kiosks by the lifts, walkways along the corridor, the media wall; and where robots roam. */
  private placeLobbyProps(w: World, outside: (x: number) => boolean) {
    for (const im of this.lobbyProps.values()) im.begin();
    this.conciergeAt = null;
    this.robotLanes = [];
    const dim = this.powerCut;
    const color = (p: Part, out: THREE.Color) => { if (p.role === 'emit') out.setScalar(dim ? 0.08 : 1); else out.setRGB(1, 1, 1); };
    const put = (name: string, x: number, y: number, z: number) => {
      tmpM.makeTranslation(x, y, z);
      this.lobbyProps.get(name)?.add(tmpM, color);
    };
    const lobbyTile = (level: number, x: number) => { const k = w.roomAt(level, x)?.kind; return (k === 'lobby' || k === 'skyLobby') && !w.transportAt(level, x); };
    const levels = [...w.strips.keys()].filter((l) => l === 0 || (l > 0 && l % 15 === 0 && w.roomAt(l, w.strips.get(l)!.x0)?.kind === 'skyLobby'));
    const s0 = w.strips.get(0);
    if (lobby.has(w, 'walkways')) {
      for (const l of levels) {
        const s = w.strips.get(l)!;
        for (let x = s.x0; x < s.x1; x++) if (lobbyTile(l, x) && !(l === 0 && (outside(x - 1) || outside(x + 1)))) put('lobby_walkway', (x + 0.5) * T, l * F, 1.45);
      }
    }
    if (lobby.has(w, 'dispatch')) {
      for (const tr of w.transports.values()) {
        if (!TRANSPORT[tr.kind].isLift) continue;
        for (const l of levels) {
          if (l < tr.bottom || l > tr.top) continue;
          const x = lobbyTile(l, tr.x - 1) ? tr.x - 1 : lobbyTile(l, tr.x + tr.w) ? tr.x + tr.w : null;
          if (x !== null) put('lobby_kiosk', (x + 0.5) * T, l * F, -0.7);
        }
      }
    }
    // the desk and the screen go on stretches of free lobby: the desk near the left-hand doors, the screen near the middle
    const run = (n: number, from: number, to: number, step: number) => {
      for (let x = from; step > 0 ? x <= to : x >= to; x += step) {
        let ok = true;
        for (let i = 0; i < n && ok; i++) ok = lobbyTile(0, x + i) && !outside(x + i - 1) && !outside(x + i + 1);
        if (ok) return x;
      }
      return null;
    };
    if (s0 && lobby.has(w, 'concierge')) {
      const x = run(2, s0.x0 + 1, s0.x1 - 2, 1);
      if (x !== null) { put('lobby_concierge', (x + 1) * T, 0, -4.6); this.conciergeAt = new THREE.Vector3((x + 1) * T, 0, -5.5); }
    }
    let media: number | null = null;
    if (s0 && lobby.has(w, 'media')) {
      const mid = Math.round((s0.x0 + s0.x1) / 2) - 2;
      let x: number | null = null;
      for (let d = 0; d < s0.x1 - s0.x0 && x === null; d++) x = run(4, mid + d, mid + d, 1) ?? run(4, mid - d, mid - d, 1);
      if (x !== null) { put('lobby_media_wall', (x + 2) * T, 0, -7.72); media = x; }
    }
    // the trophy cabinet: the first tower's lobby, near its right-hand end, clear of the media wall
    const cups = !w.host && s0 ? Math.min(TROPHY_SLOTS.length, racing.trophies(w)) : 0;
    if (cups > 0 && s0) {
      let x: number | null = null;
      for (let c = s0.x1 - 2; c >= s0.x0 + 1 && x === null; c--) {
        if (media !== null && c >= media - 1 && c <= media + 4) continue;
        x = run(1, c, c, 1);
      }
      if (x !== null) {
        const cx = (x + 0.5) * T;
        put('lobby_trophy_cabinet', cx, 0, TROPHY_Z);
        for (let i = 0; i < cups; i++) put('lobby_trophy_cup', cx + TROPHY_SLOTS[i][0], TROPHY_SLOTS[i][1], TROPHY_Z - 0.036); // the middle of the shelf's depth (blender/tower_assets/lobby_trophies.py)
      }
    }
    if (lobby.has(w, 'robots')) {
      for (const l of levels) { const s = w.strips.get(l)!; this.robotLanes.push({ level: l, xa: (s.x0 + 1) * T, xb: (s.x1 - 1) * T, n: l === 0 ? 2 : 1 }); }
    }
    // a "pets welcome" board at the left end of each pet floor's corridor
    for (const l of w.pets.floors) {
      const s = w.strips.get(l);
      if (s) put('pet_sign', s.x0 * T + 0.6, l * F, 0.35);
    }
    for (const im of this.lobbyProps.values()) im.end();
  }

  /** The stretch (metres) a patrol or cleaner walks in a room: a lobby's whole floor (their tower's part, on a split floor). */
  private walkSpan(w: World, r: Room): [number, number] {
    if (!isHall(r.kind)) return [r.x * T, (r.x + r.w) * T];
    const seg = segsOf(w.strips.get(r.level)).find(([a, b]) => r.x >= a && r.x < b);
    return seg ? [seg[0] * T, seg[1] * T] : [r.x * T, (r.x + r.w) * T];
  }

  private updateVehicles(w: World) {
    const car = this.car!, train = this.train!, drone = this.drone!;
    car.begin(); train.begin(); drone.begin();
    for (const r of w.rooms.values()) {
      if (r.kind === 'carPark') {
        const n = Math.min(8, Math.ceil((r.parked ?? 0) / 5));
        for (let k = 0; k < n; k++) {
          const row = k % 2, col = Math.floor(k / 2);
          tmpM.makeTranslation(r.x * T + 2.8 + col * 4.9, r.level * F, row ? -6.3 : -3.3);
          const paint = CAR_PAINT[Math.floor(hash(r.id * 31 + k) * CAR_PAINT.length)];
          car.add(tmpM, (p, out) => { if (p.role === 'tint' || p.name === 'placeholder') out.set(paint); else out.setRGB(1, 1, 1); });
        }
      } else if (r.kind === 'metro') {
        const st = w.trains.get(r.id);
        if (!st || st.phase === 'none') continue;
        const cx = (r.x + r.w / 2) * T;
        const ease = (f: number) => f * f * (3 - 2 * f);
        let x = cx;
        if (st.phase === 'in') x = cx - 260 * (1 - ease(Math.min(1, st.t / 1.4)));
        if (st.phase === 'out') x = cx + 260 * ease(Math.min(1, st.t / 1.4));
        tmpM.makeTranslation(x, r.level * F, -6);
        train.add(tmpM);
      } else if (r.kind === 'dronePort') {
        // the air taxi swoops in from the side, settles on the open-air pad, and climbs away the other way
        const st = w.pads.get(r.id);
        if (!st || st.phase === 'none') continue;
        const pad = new THREE.Vector3(r.x * T + PAD_X, r.level * F + PAD_Y, PAD_Z); // the marked pad in the drone_port model
        const side = hash(r.id) < 0.5 ? -1 : 1;
        const ease = (f: number) => f * f * (3 - 2 * f);
        let dx = 0, dy = 0;
        if (st.phase === 'in') { const f = 1 - ease(Math.min(1, st.t / DRONES.LAND_S)); dx = side * 70 * f; dy = 30 * f * f; }
        if (st.phase === 'out') { const f = ease(Math.min(1, st.t / DRONES.LAND_S)); dx = -side * 70 * f; dy = 30 * f * f; }
        // the model's nose points +x: face the way it flies (always away from `side`), with a little yaw as it banks
        const heading = side > 0 ? Math.PI : 0;
        tmpQ.setFromAxisAngle(UP, heading + (st.phase === 'dwell' ? 0 : side * (st.phase === 'in' ? -0.25 : 0.25)));
        tmpM.compose(tmpV.set(pad.x + dx, pad.y + dy, pad.z), tmpQ, tmpS.set(1, 1, 1));
        drone.add(tmpM, droneColor);
      }
    }
    car.end(); train.end(); drone.end();
    this.updateWaste(w);
  }

  /**
   * Rubbish: bags on the floor of each Bin Store (they fill evenly), then at the kerb beside the tower,
   * then strewn further along the pavement once the bins are full. The truck drives up the back street
   * at 6:00, stops beside the tower while the crew load up, and drives off behind the building.
   */
  private updateWaste(w: World) {
    const bag = this.bag, truck = this.truck;
    if (!bag || !truck) return;
    bag.begin(); truck.begin();
    const s = w.waste, s0 = w.strips.get(0);
    const stores = waste.binStores(w);
    const storeCap = waste.storeBags(w);
    const inStores = Math.min(s.pile, storeCap);
    const putBag = (x: number, y: number, z: number, seed: number) => {
      const k = hash(seed);
      tmpQ.setFromAxisAngle(UP, k * Math.PI * 2);
      const sc = 0.85 + hash(seed + 7) * 0.3;
      tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(sc, sc * (0.9 + hash(seed + 3) * 0.2), sc));
      bag.add(tmpM);
      tmpS.set(1, 1, 1);
    };
    // 16 places on a Bin Store's open floor (two layers of 4 × 2), one bag drawn per 5 bags
    if (storeCap > 0) {
      const n = Math.round((inStores / storeCap) * 16);
      for (const r of stores) {
        for (let k = 0; k < n; k++) {
          const col = k % 4, row = Math.floor(k / 4) % 2, layer = Math.floor(k / 8);
          const j = hash(r.id * 97 + k) - 0.5;
          putBag(r.x * T + 1.3 + col * 1.05 + j * 0.25, r.level * F + layer * 0.42, -(1.5 + row * 0.85 + j * 0.2), r.id * 131 + k);
        }
      }
    }
    // the kerb beside the tower: one bag drawn per 2 bags, then the overflow spreading along the pavement
    if (s0) {
      const side = waste.kerbSide(w);
      const edge = side > 0 ? s0.x1 * T : s0.x0 * T;
      const atKerb = Math.max(0, s.pile - storeCap);
      const n = Math.min(60, Math.round(atKerb / 2));
      for (let k = 0; k < n; k++) {
        const col = k % 7, row = Math.floor(k / 7) % 4, layer = Math.floor(k / 28);
        const j = hash(k * 13 + 5) - 0.5;
        putBag(edge + side * (0.9 + col * 0.66 + j * 0.2), layer * 0.4, -(0.9 + row * 0.7 + j * 0.2), 9000 + k);
      }
      // the truck: in along the back street, a stop beside the tower, off behind it
      const tr = s.truck;
      if (tr.phase !== 'none') {
        const stop = edge + tr.side * 8;
        const ease = (f: number) => Math.min(1, Math.max(0, f));
        let x = stop;
        if (tr.phase === 'in') { const f = ease(tr.t / WASTE.TRUCK_IN_S); x = stop + tr.side * 180 * (1 - f) * (1 - f); }
        if (tr.phase === 'out') { const f = ease(tr.t / WASTE.TRUCK_OUT_S); x = stop - tr.side * 220 * f * f; }
        // it drives toward −side: the model's front is +x
        tmpQ.setFromAxisAngle(UP, tr.side > 0 ? Math.PI : 0);
        tmpM.compose(tmpV.set(x, 0, -10.6), tmpQ, tmpS.set(1, 1, 1));
        truck.add(tmpM);
      }
    }
    bag.end(); truck.end();
  }

  private updateOverlay(w: World) {
    const om = this.overlayMesh;
    let n = 0;
    const col = new THREE.Color();
    const put = (x0: number, x1: number, y0: number, y1: number, z: number, c: THREE.Color) => {
      if (n >= 2048) return;
      tmpM.compose(tmpV.set((x0 + x1) / 2, (y0 + y1) / 2, z), tmpQ.identity(), tmpS.set(x1 - x0, y1 - y0, 1));
      om.setMatrixAt(n, tmpM);
      om.setColorAt(n, c);
      n++;
    };
    if (this.overlay === 'satisfaction' || this.overlay === 'noise') {
      for (const r of w.rooms.values()) {
        if (isOperated(r.kind)) continue;
        if (r.status === 'vacant') { col.setRGB(0.35, 0.38, 0.45); }
        else if (this.overlay === 'satisfaction') heat(r.sat, col);
        else {
          const noise = computeSat(w, r).parts.find((p) => p.label.startsWith('Noisy'))?.value ?? 0;
          heat(100 + noise * 4, col);
        }
        put(r.x * T + 0.1, (r.x + r.w) * T - 0.1, r.level * F + 0.05, r.level * F + ROOM_H - 0.05, 0.03, col);
      }
    } else if (this.overlay === 'dirt') {
      for (const r of w.rooms.values()) {
        if (isHome(r.kind) || r.kind === 'janitor' || r.kind === 'linenRoom' || r.kind === 'frontDesk' || isHall(r.kind)) continue;
        // hotel rooms show whether they've been made up
        heat(100 - (isHotelRoom(r.kind) ? r.dirt ?? 0 : cleaning.dirtOf(w, r)), col);
        put(r.x * T + 0.1, (r.x + r.w) * T - 0.1, r.level * F + 0.05, r.level * F + ROOM_H - 0.05, 0.03, col);
      }
      for (const [level, d] of w.hallDirt) {
        heat(100 - d, col);
        for (let x = (w.strips.get(level)?.x0 ?? 0); x < (w.strips.get(level)?.x1 ?? 0); x++) {
          const r = w.roomAt(level, x);
          if (r && isHall(r.kind) && !w.transportAt(level, x)) put(x * T + 0.02, (x + 1) * T - 0.02, level * F + 0.05, level * F + 0.9, 0.03, col);
        }
      }
    } else if (this.overlay === 'condition') {
      // green: like new · red: worn out · blue: the steel that holds the tower up
      for (const r of w.rooms.values()) {
        if (r.kind === 'outrigger' || r.kind === 'windDamper') col.setRGB(0.29, 0.55, 0.94);
        else if (structure.wearGroup(r.kind)) heat(100 - (r.wear ?? 0) * 1.1, col);
        else continue;
        put(r.x * T + 0.1, (r.x + r.w) * T - 0.1, r.level * F + 0.05, r.level * F + ROOM_H - 0.05, 0.03, col);
      }
      // floors that sway (past an Outrigger Truss's span) or rock in the wind: a purple band under the ceiling
      col.setRGB(0.66, 0.33, 0.97);
      for (const [level, s] of w.strips) {
        if (level < 1 || (structure.swayAt(w, level) <= 0 && !structure.windy(w, level))) continue;
        put(s.x0 * T, s.x1 * T, level * F + ROOM_H - 0.75, level * F + ROOM_H - 0.05, 0.06, col);
      }
    } else if (this.overlay === 'utilities') {
      // green: your plant rooms cover it · amber: the city tops it up · red: short · blue: a plant room
      for (const r of w.rooms.values()) {
        if (isPlant(r.kind)) col.setRGB(0.29, 0.55, 0.94);
        else {
          const need = utilities.demandOf(r.kind);
          let worst = 1, city = false;
          NETWORK_ORDER.forEach((n, i) => {
            if (need[i] <= 0) return;
            worst = Math.min(worst, utilities.shareAt(w, n, r.level));
            if ((w.util.nets[n].city.get(r.level) ?? 0) > 0.01) city = true;
          });
          if (worst < 0.999) heat(worst * 45, col);
          else if (city) col.setRGB(0.9, 0.78, 0.18);
          else col.setRGB(0.29, 0.8, 0.25);
        }
        put(r.x * T + 0.1, (r.x + r.w) * T - 0.1, r.level * F + 0.05, r.level * F + ROOM_H - 0.05, 0.03, col);
      }
    } else if (this.overlay === 'traffic') {
      for (const b of w.banks.values()) {
        for (const l of b.stops) {
          const q = b.queueLen(l);
          if (!q) continue;
          heat(100 - Math.min(100, q * 7), col);
          put(b.tr.x * T, (b.tr.x + b.tr.w) * T, l * F + 0.05, l * F + ROOM_H - 0.05, 0.03, col);
        }
      }
      for (const r of w.rooms.values()) {
        if (!isVenue(r.kind) || r.status === 'vacant') continue;
        const fill = (r.inside ?? 0) / Math.max(1, upg.capacity(r));
        heat(100 - fill * 100, col);
        put(r.x * T + 0.1, (r.x + r.w) * T - 0.1, r.level * F + 0.05, r.level * F + 0.6, 0.03, col);
      }
    }
    om.count = n;
    om.instanceMatrix.needsUpdate = true;
    if (om.instanceColor) om.instanceColor.needsUpdate = true;
  }

  private updateSelection(w: World) {
    const sel = this.selBox;
    if (this.selectedRoom !== null) {
      const r = w.rooms.get(this.selectedRoom);
      if (r) {
        sel.visible = true;
        sel.position.set(r.x * T, r.level * F, WK);
        sel.scale.set(r.w * T, ROOM_H, D + WK);
        return;
      }
    }
    if (this.selectedStrip !== null) {
      const s = this.stripPreview ?? w.strips.get(this.selectedStrip);
      if (s) {
        sel.visible = true;
        sel.position.set(s.x0 * T, this.selectedStrip * F, WK);
        sel.scale.set((s.x1 - s.x0) * T, ROOM_H, D + WK);
        return;
      }
    }
    if (this.selectedTransport !== null) {
      const tr = w.transports.get(this.selectedTransport);
      if (tr) {
        sel.visible = true;
        sel.position.set(tr.x * T, tr.bottom * F, WK);
        sel.scale.set(tr.w * T, (tr.top - tr.bottom) * F + ROOM_H, D + WK);
        return;
      }
    }
    sel.visible = false;
  }

  /** Show the build preview box (metres). */
  showGhost(x: number, y: number, w: number, h: number, ok: boolean | string) {
    this.ghost.visible = true;
    this.ghost.position.set(x, y, WK);
    this.ghost.scale.set(w, h, D + WK);
    const c = typeof ok === 'string' ? ok : ok ? '#4ade80' : '#f87171';
    (this.ghost.material as THREE.MeshBasicMaterial).color.set(c);
    (this.ghostEdges.material as THREE.LineBasicMaterial).color.set(c);
  }
  hideGhost() { this.ghost.visible = false; this.showFloorGhosts([]); this.build.setGhostHandles(null); }

  private floorGhosts: THREE.Mesh[] = [];
  /** Floor the game will build for you along with the thing being placed: see-through blue slabs. */
  showFloorGhosts(spans: { level: number; x0: number; x1: number }[]) {
    while (this.floorGhosts.length < spans.length) {
      const m = new THREE.Mesh(this.ghost.geometry, new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.4, depthWrite: false, depthTest: false }));
      const e = new THREE.LineSegments(this.ghostEdges.geometry, new THREE.LineBasicMaterial({ color: '#7dd3fc', depthTest: false }));
      m.renderOrder = e.renderOrder = 5;
      m.add(e);
      this.group.add(m);
      this.floorGhosts.push(m);
    }
    this.floorGhosts.forEach((m, i) => {
      const s = spans[i];
      m.visible = !!s;
      if (!s) return;
      m.position.set(s.x0 * T, s.level * F - SLAB, WK);
      m.scale.set((s.x1 - s.x0) * T, SLAB * 2, D + WK);
    });
  }

  /** Where a person is drawn right now (for follow-cam). */
  personPosition(w: World, pid: number): THREE.Vector3 | null {
    const p = w.persons.get(pid);
    if (!p) return null;
    const a = p.ag;
    if (a) {
      if (a.phase === 'ride' && a.bank !== undefined) {
        const b = w.banks.get(a.bank);
        const c = b?.cars[a.car ?? 0];
        if (b && c) return new THREE.Vector3(b.carX(c.idx), c.pos * F + 1, 0);
      }
      if (a.phase === 'stairs') {
        const f = Math.min(1, (a.sT ?? 0) / (a.sDur ?? 1));
        return new THREE.Vector3((a.sFromX ?? a.x) + ((a.sToX ?? a.x) - (a.sFromX ?? a.x)) * f, ((a.sFrom ?? 0) + ((a.sTo ?? 0) - (a.sFrom ?? 0)) * f) * F + 1, 0);
      }
      return new THREE.Vector3(a.x, a.level * F + 1, 0);
    }
    if (p.where === 'room' && p.roomId !== undefined) {
      const v = this.roomPos.get(pid);
      if (v) return v.clone();
      const r = w.rooms.get(p.roomId);
      if (r) return new THREE.Vector3(roomPoint(r, p.id), r.level * F + 1, 0);
    }
    return null;
  }

  /** Find the person drawn nearest to a world point (metres), within a radius. */
  pickPerson(w: World, x: number, y: number, radius: number): number | null {
    let best: number | null = null, bd = radius * radius;
    const test = (pid: number) => {
      const pos = this.personPosition(w, pid);
      if (!pos) return;
      const dx = pos.x - x, dy = pos.y - 0.2 - y;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = pid; }
    };
    for (const pid of w.active) test(pid);
    for (const pid of this.roomPos.keys()) test(pid);
    return best;
  }

  setQualityShadows(on: boolean) {
    this.person?.meshes.forEach((m) => (m.castShadow = on));
  }

  get nightGlow() { return cityGlow.value; }
}
