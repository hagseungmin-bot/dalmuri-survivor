import { Sound } from "./audio";
import { updateEnemies } from "./ai";
import type { Fly } from "./fling";
import { hurtCar, nearCar, toggleCar, updateCar, type Car } from "./car";
import { CARDS, ENEMIES, isFinale, spawnTable, type Card, type EnemyType } from "./data";
import { Fx } from "./fx";
import { MATS, MAT_IDS, MAT_MAX, POTION_HEAL, VENDOR_NAME, cleanBag, newBag, shieldBroken, shieldById, type Bag, type MatId, type Offer, type VendorKind } from "./craft";
import { SWORDS, swordById, type Sword } from "./shop";
import type { Msg } from "./net";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ev = { k: string; [x: string]: any };
import { ALLY_RGB, C, TAU, clamp, rand } from "./util";
import { updateWeapons } from "./weapons";

export interface Enemy {
  type: EnemyType; x: number; y: number; r: number; hp: number; maxHp: number; speed: number; dmg: number; xp: number;
  flash: number; slow: number; t: number; face: number; cd: number; bladeCd: number;
  boss: boolean; tier: number; burn: number; burnD: number; poi: number; poiD: number; dotT: number; dead: boolean; kx: number; ky: number; phase: number; ai: number; ai2: number; big: boolean;
  frozen: number;
  id: number; nx?: number; ny?: number;
  fly?: Fly;
}
export interface Shot {
  x: number; y: number; vx: number; vy: number; dmg: number; pierce: number; life: number; r: number;
  hostile: boolean; rgb: string; hits: Enemy[]; homing: number;
}
export interface Gem { x: number; y: number; v: number; rgb: string; magnet: boolean; vs: number; t: number; heart: boolean; coin: boolean }
export interface Shroom { x: number; y: number; t: number }
export interface Arc { a: number; t: number; max: number; rgb: string; half: number; R: number }
export interface Cine { t: number; dur: number; x: number; y: number; title: string; sub: string; slam: boolean }
export interface Strike { x: number; y: number; t: number; delay: number; r: number; dmg: number; kind: "meteor" | "slam"; hit: boolean; rgb?: string; spawn?: number; fin?: boolean }
export interface Wave { x: number; y: number; r: number; max: number; speed: number; dmg: number; hits: Enemy[]; fin?: boolean }
export interface MatNode { x: number; y: number; id: MatId; t: number; prog: number }
export interface MatDrop { x: number; y: number; id: MatId; t: number; vs: number }
export interface Bomb { x0: number; y0: number; x1: number; y1: number; t: number; dur: number }
export interface Zone { x: number; y: number; r: number; life: number; max: number; kind: "fire" | "elec"; dmg: number; tick: number }
export interface Vendor { kind: VendorKind; x: number; y: number; t: number; max: number; offers: Offer[] }
export interface Decal { x: number; y: number; r: number; life: number; max: number; rgb: string }
export interface Ghost { x: number; y: number; face: number; life: number }
// 같이 하는 다른 사람이에요.
export interface Ally {
  slot: number; name: string; ci: number;
  x: number; y: number; tx: number; ty: number; vx: number; vy: number;
  face: number; hp: number; maxHp: number; lvl: number; kills: number;
  down: number; parry: number; inv: boolean; dash: boolean; anim: number; maker: boolean; seen: boolean; raw: number[];
}
export type HitRep = [number, number, number, number, number];
export const REVIVE_TIME = 20;

// 서로 대전: 몬스터 없는 경기장에서 칼·패링·대시로만 싸워요.
export const DUEL_HP = 100;
export const DUEL_DMG = 20;
export const DUEL_WINDUP = 0.18;
export const DUEL_SLASH_CD = 0.5;
export const DUEL_STUN = 0.9;
export const DUEL_COUNT = 3.2;
export const DUEL_BODY = 30;
export const DUEL_WINS = 2;
export const ARENA = { cx: 0, cy: 24, a: 560, b: 300 };
export const ZONE_START = 25;
export const ZONE_SHRINK = 40;
export const ZONE_MIN = 0.3;
export const ZONE_DPS = 14;
export const zoneScale = (ft: number) => 1 - (1 - ZONE_MIN) * clamp((ft - ZONE_START) / ZONE_SHRINK, 0, 1);
export const inArena = (x: number, y: number, s = 1, pad = 0) => {
  const nx = (x - ARENA.cx) / (ARENA.a * s - pad);
  const ny = (y - ARENA.cy) / (ARENA.b * s - pad);
  return nx * nx + ny * ny <= 1;
};
export interface Duel {
  ph: "count" | "fight" | "end";
  rd: number; cnt: number; ft: number; stun: number; mute: number;
  wins: Record<number, number>; win: number; order: number[]; zoneT: number; over: boolean;
}
export interface DuelStrike { x: number; y: number; a: number; half: number; R: number; t: number; max: number; rgb: string; from: number }
const ETYPES = Object.keys(ENEMIES) as EnemyType[];
export interface HeroState {
  x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; face: number; inv: number;
  dashT: number; dashCd: number; dashDx: number; dashDy: number; ghostT: number;
  lvl: number; xp: number; xpNext: number; kills: number; anim: number;
  weapons: Record<string, number>; passives: Record<string, number>; cd: Record<string, number>;
  cash: number; rerolls: number; slashCd: number; parryT: number; parryCd: number; parryFx: number;
}
export interface RunSave {
  v: 1; at: number;
  time: number; evIdx: number; acc: number; shroomT: number; bladeAng: number;
  floor?: number; floorCash?: number; ph?: number;
  sword: string; pending: number; swordQ?: number[];
  hero: HeroState; enemies: Enemy[]; gems: Gem[]; shrooms: Shroom[]; shots: Shot[];
  bag?: Bag; vendorT?: number; nodes?: MatNode[]; lv?: string;
}
export const RUN_VERSION = 1;
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const isPt = (o: unknown) => !!o && num((o as { x: unknown }).x) && num((o as { y: unknown }).y);
const known = (r: Record<string, number>, kind: "weapon" | "passive") =>
  Object.fromEntries(
    Object.entries(r || {})
      .filter(([id, v]) => num(v) && CARDS.some((c) => c.id === id && c.kind === kind))
      .map(([id, v]) => [id, Math.min(10, Math.max(1, Math.floor(v)))]),
  );

export function isRunSave(x: unknown): x is RunSave {
  const r = x as RunSave | null;
  if (!r || r.v !== RUN_VERSION || !num(r.time) || r.time < 0 || r.time >= WIN_TIME || !num(r.evIdx)) return false;
  if (r.floor !== undefined && !(num(r.floor) && r.floor >= 1 && r.floor <= MAX_FLOOR)) return false;
  const h = r.hero;
  if (!h || !isPt(h) || !num(h.hp) || !num(h.maxHp) || !num(h.lvl) || !num(h.xp) || !num(h.xpNext) || !h.weapons || !h.passives || !h.cd) return false;
  return [r.enemies, r.gems, r.shrooms, r.shots].every(Array.isArray);
}
export const SLASH_R = 150;
export const SLASH_HALF = 1.05;
export const PARRY_TIME = 0.28;
export const PARRY_CD = 1.2;
export const MAKER_PARRY_TIME = 1.15;
export const MAKER_PARRY_CD = 0.3;
export const SLASH_CD = 0.42;
const BOSS_INTRO: Record<string, [string, string]> = {
  king: ["슬라임 킹", "끈적이는 왕좌의 주인이 깨어났어요"],
  queen: ["슬라임 퀸", "탑의 여왕이 보석 왕관을 쓰고 나타났어요"],
};

export const HEAL_CARD: Card = { id: "heal", kind: "passive", name: "회복 간식", max: 1, rgb: C.red, desc: ["체력을 40% 회복해요"] };
export const WIN_TIME = 600;
export const MAX_FLOOR = 10;
export const FLOOR_INTRO = 2.8;
export const floorHpMul = (f: number) => 1 + 0.25 * (f - 1);
export const floorDmgMul = (f: number) => 1 + 0.15 * (f - 1);
const xpFor = (l: number) => Math.floor(5 + l * 6 + l * l * 0.45);
export function bombPos(b: Bomb) {
  const p = Math.min(1, b.t / b.dur);
  return { x: b.x0 + (b.x1 - b.x0) * p, y: b.y0 + (b.y1 - b.y0) * p - Math.sin(p * Math.PI) * 130 };
}

const EVENTS: { t: number; kind: "ring" | "boss"; type?: EnemyType; n?: number; both?: boolean }[] = [
  { t: 40, kind: "ring", type: "bat", n: 18 },
  { t: 95, kind: "ring", type: "slime", n: 30 },
  { t: 150, kind: "ring", type: "bat", n: 34 },
  { t: 180, kind: "boss", type: "king" },
  { t: 240, kind: "ring", type: "skull", n: 24 },
  { t: 300, kind: "ring", type: "ghost", n: 26 },
  { t: 360, kind: "boss", type: "queen" },
  { t: 420, kind: "ring", type: "mage", n: 14 },
  { t: 480, kind: "ring", type: "bat", n: 60 },
  { t: 540, kind: "boss", both: true },
];

export class World {
  fx: Fx;
  snd: Sound;
  hero!: HeroState;
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  gems: Gem[] = [];
  strikes: Strike[] = [];
  waves: Wave[] = [];
  decals: Decal[] = [];
  ghosts: Ghost[] = [];
  blades: { x: number; y: number; a: number }[] = [];
  timers: { t: number; fn: () => void }[] = [];
  bladeAng = 0;
  input = { x: 0, y: 0, fwd: false, back: false, left: false, right: false, art1: false, art2: false, dash: false, slash: false, parry: false, gather: false, gatherHold: false, potion: false, bomb: false, aim: false, ax: 0, ay: 0 };
  shrooms: Shroom[] = [];
  nodes: MatNode[] = [];
  drops: MatDrop[] = [];
  bombs: Bomb[] = [];
  zones: Zone[] = [];
  bag: Bag = newBag();
  car: Car | null = null;
  vendor: Vendor | null = null;
  vendorT = 90;
  lastVendor: VendorKind | "" = "";
  makerShield = false;
  canWitch = true;
  canSmith = true;
  wantMarket = false;
  target: "" | "shroom" | "node" | "vendor" | "car" = "";
  nearNode = -1;
  nodeT = 3;
  potionCd = 0;
  bombCd = 0;
  parryPaid = false;
  hintT = 0;
  fin: Record<string, number> = {};
  shieldT = 30;
  arcs: Arc[] = [];
  cine: Cine | null = null;
  near = -1;
  sword: Sword = SWORDS[0];
  perks: Record<string, number> = {};
  revived = false;
  shroomT = 12;
  rumble: (power: number, ms: number) => void = () => {};
  cam = { x: 0, y: 0 };
  camV = { x: 0, y: 0 };
  lead = { x: 0, y: 0 };
  zoom = 1;
  zoomV = 0;
  calm = false;
  time = 0;
  state: "play" | "dead" | "won" | "cleared" = "play";
  floor = 1;
  floorCash = 0;
  floorIntro = 0;
  endT = 0;
  pending = 0;
  choices: Card[] = [];
  hitstop = 0;
  slowT = 0;
  banner = { text: "", t: 0, rgb: C.gold };
  acc = 0;
  evIdx = 0;
  gemCombo = 0;
  gemT = 0;
  grid: Enemy[][] = Array.from({ length: 4096 }, () => []);
  used: Enemy[][] = [];

  // 멀티플레이: 방장 PC가 몬스터를 계산하고, 손님은 받은 몬스터를 보며 싸워요. 내 몸(체력·피격·보상)은 내 PC가 정해요.
  mp: "" | "host" | "guest" = "";
  meSlot = 0;
  meName = "";
  allies: Ally[] = [];
  coop = 1;
  down = 0;
  hold = false;
  evs: Ev[] = [];
  hits: HitRep[] = [];
  viz: Ev[] = [];
  allyArcs: (Arc & { ally: Ally })[] = [];
  eid = 1;
  mirror = new Map<number, Enemy>();
  duel: Duel | null = null;
  dstrikes: DuelStrike[] = [];
  dev: (string | number)[][] = [];
  rec: { g: number[][]; m: number[][] } | null = null;
  stat: number[][] = [];
  reqs: number[][] = [];

  constructor(fx: Fx, snd: Sound) {
    this.fx = fx;
    this.snd = snd;
    this.reset();
  }

  reset(startAt = 0, floor = 1) {
    this.hero = {
      x: 0, y: 0, vx: 0, vy: 0, hp: 100 + 12 * (this.perks.hp || 0), maxHp: 100 + 12 * (this.perks.hp || 0), face: 1, inv: 0, dashT: 0, dashCd: 0, dashDx: 1, dashDy: 0, ghostT: 0,
      lvl: 1, xp: 0, xpNext: xpFor(1), kills: 0, anim: 0, weapons: { bolt: 1 }, passives: {}, cd: {},
      cash: 0, rerolls: 0, slashCd: 0, parryT: 0, parryCd: 0, parryFx: 0,
    };
    this.revived = false;
    this.duel = null;
    this.car = null;
    this.clearNet();
    this.shrooms = []; this.arcs = []; this.cine = null; this.near = -1; this.shroomT = 12;
    this.input.slash = false; this.input.parry = false; this.input.gather = false; this.input.gatherHold = false; this.input.potion = false; this.input.bomb = false;
    this.bag = newBag();
    this.bag.maker = this.makerShield;
    this.resetField();
    this.vendorT = rand(80, 110); this.lastVendor = "";
    this.enemies = []; this.shots = []; this.gems = []; this.strikes = []; this.waves = [];
    this.decals = []; this.ghosts = []; this.blades = []; this.timers = [];
    this.time = startAt; this.state = "play"; this.endT = 0; this.pending = 0; this.choices = [];
    this.hitstop = 0; this.slowT = 0; this.acc = 0; this.bladeAng = 0; this.gemCombo = 0;
    this.floor = floor; this.floorCash = 0; this.floorIntro = FLOOR_INTRO;
    this.evIdx = EVENTS.filter((e) => e.t < startAt).length;
    this.cam = { x: 0, y: 0 };
    this.banner.t = 0;
    this.fx.clear();
  }

  // 패시브 레벨. 10레벨은 종결 효과가 따로 붙고, 일반 효과는 9레벨까지만 쌓여요.
  pl(id: string) { return this.hero.passives[id] || 0; }
  fl(id: string) { return Math.min(9, this.pl(id)); }
  finale(id: string) { return this.pl(id) >= 10; }
  get dmgMul() { return 1 + 0.12 * this.fl("power") + (this.finale("power") ? 0.48 : 0); }
  get cdMul() { return Math.pow(0.93, this.fl("haste")) * (this.finale("haste") ? 0.8 : 1); }
  get speedMul() { return 1 + 0.06 * this.fl("speed") + (this.finale("speed") ? 0.26 : 0) + 0.03 * (this.perks.speed || 0); }
  get magnetR() { return 95 * (1 + 0.35 * this.fl("magnet") + (this.finale("magnet") ? 1.3 : 0) + 0.15 * (this.perks.magnet || 0)) * (this.car?.occ ? 1.9 : 1); }
  get xpMul() { return 1 + 0.12 * this.fl("wisdom") + (this.finale("wisdom") ? 0.6 : 0) + 0.06 * (this.perks.wisdom || 0); }
  get cashMul() { return 1 + 0.15 * (this.perks.coin || 0); }
  get critP() { return 0.1 + 0.04 * (this.perks.crit || 0) + (this.finale("power") ? 0.15 : 0); }
  addCash(v: number) {
    const n = Math.max(v, Math.round(v * this.cashMul));
    this.hero.cash += n;
    this.floorCash += n;
  }

  private resetField() {
    this.nodes = []; this.drops = []; this.bombs = []; this.zones = [];
    this.vendor = null; this.wantMarket = false; this.target = ""; this.nearNode = -1;
    this.nodeT = 2; this.potionCd = 0; this.bombCd = 0; this.parryPaid = false; this.hintT = 0; this.fin = {}; this.shieldT = 30;
  }

  after(t: number, fn: () => void) { this.timers.push({ t, fn }); }

  tips: Record<string, boolean> = {};
  onTip: () => void = () => {};

  // 처음 한 번만 알려 주는 안내예요(이 기기에 기억해요)
  tip(id: string, text: string, rgb = C.cyan) {
    if (this.tips[id] || this.banner.t > 0) return;
    this.tips[id] = true;
    this.onTip();
    this.say(text, rgb);
  }

  // 같은 안내가 연달아 뜨지 않게 해요
  hint(text: string, rgb = C.pink) {
    if (this.hintT > 0) return;
    this.hintT = 2.2;
    this.say(text, rgb);
  }

  say(text: string, rgb = C.gold) { this.banner = { text, t: 2.6, rgb }; }

  nearest(x: number, y: number, n: number, range: number) {
    const out: Enemy[] = [];
    const ds: number[] = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.r;
      if (d > range) continue;
      let i = 0;
      while (i < out.length && ds[i] < d) i++;
      if (i < n) {
        out.splice(i, 0, e);
        ds.splice(i, 0, d);
        if (out.length > n) { out.pop(); ds.pop(); }
      }
    }
    return out;
  }

  shoot(x: number, y: number, a: number, dmg: number, pierce: number, o: { rgb?: string; homing?: number; speed?: number; r?: number; life?: number } = {}) {
    const sp = o.speed ?? 640;
    this.shots.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, pierce, life: o.life ?? 1.3, r: o.r ?? 9, hostile: false, rgb: o.rgb ?? C.violet, hits: [], homing: o.homing ?? 3 });
  }

  orb(x: number, y: number, a: number, speed: number, dmg: number, rgb = C.pink, r = 8) {
    if (this.shots.length > 360) return;
    const vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
    this.shots.push({ x, y, vx, vy, dmg, pierce: 1, life: 7, r, hostile: true, rgb, hits: [], homing: 0 });
    if (this.mp === "host") this.evs.push({ k: "hs", v: [Math.round(x), Math.round(y), Math.round(vx), Math.round(vy), Math.round(dmg * 10) / 10, r, rgb] });
  }

  // 보스의 내리치기예요. 방장이 만들면 손님 PC에도 같은 자리에 생겨요(손님 쪽에서는 몬스터를 따로 만들지 않아요).
  strike(s: Strike) {
    this.strikes.push(s);
    if (this.mp === "host") this.evs.push({ k: "st", v: [Math.round(s.x), Math.round(s.y), s.delay, s.r, Math.round(s.dmg * 10) / 10, s.rgb || "", s.spawn ?? 4] });
  }

  // 방장이 외치는 안내예요. 손님 화면에도 같이 떠요.
  shout(text: string, rgb = C.gold, warn = false) {
    this.say(text, rgb);
    if (this.mp === "host") this.evs.push({ k: "say", s: text, c: rgb, w: warn ? 1 : 0 });
  }

  spawnEnemy(type: EnemyType, x: number, y: number, hpMul = 1) {
    const d = ENEMIES[type];
    const t = this.time;
    const boss = type === "king" || type === "queen";
    const scale = boss ? 1 + t / 600 : 1 + t / 130 + Math.pow(t / 330, 2) * 1.5;
    const fh = floorHpMul(this.floor);
    const hp = d.hp * scale * hpMul * fh * this.hpCoop;
    const e: Enemy = {
      id: this.eid++, type, x, y, r: d.r, hp, maxHp: hp, speed: d.speed * (1 + Math.min(0.45, t / 1000)) * rand(0.93, 1.07),
      dmg: d.dmg * (1 + t / 700) * floorDmgMul(this.floor), xp: d.xp * fh, flash: 0, slow: 0, t: rand(0, 5), face: 1, cd: rand(1, 3), bladeCd: 0,
      boss, tier: 0, burn: 0, burnD: 0, poi: 0, poiD: 0, dotT: 0, dead: false, kx: 0, ky: 0, phase: rand(0, TAU), ai: boss ? 2 : 0, ai2: 0, big: d.r > 30, frozen: 0,
    };
    this.enemies.push(e);
    return e;
  }

  private spawnOne() {
    const tb = spawnTable(this.time);
    let sum = 0;
    for (const [, w] of tb) sum += w;
    let r = rand(0, sum);
    let type = tb[0][0];
    for (const [t, w] of tb) { if ((r -= w) <= 0) { type = t; break; } }
    const a = rand(0, TAU);
    const f = this.focus();
    const zs = 1 / Math.min(1, this.zoom);
    this.spawnEnemy(type, f.x + Math.cos(a) * rand(700, 760) * zs, f.y + Math.sin(a) * rand(420, 470) * zs);
  }

  get hpCoop() { return 1 + 0.4 * (this.coop - 1); }

  private runEvent(ev: (typeof EVENTS)[number]) {
    if (ev.kind === "ring") {
      const hs = this.heroes();
      const n = hs.length > 1 ? Math.ceil(ev.n! * 0.75) : ev.n!;
      for (const h of hs) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          const x = h.x + Math.cos(a) * 560;
          const y = h.y + Math.sin(a) * 340;
          this.spawnEnemy(ev.type!, x, y);
          this.fx.burst(x, y, ENEMIES[ev.type!].rgb, 4, 160, 0.5, 4);
        }
      }
      this.shout("몬스터 떼가 몰려와요!", C.pink, true);
      this.fx.flash(C.pink, 0.18);
      this.snd.play("warn");
    } else {
      const h = this.focus();
      const types: EnemyType[] = ev.both ? ["king", "queen"] : [ev.type!];
      const tier = EVENTS.slice(0, EVENTS.indexOf(ev) + 1).filter((x) => x.kind === "boss").length;
      types.forEach((t, i) => {
        const e = this.spawnEnemy(t, h.x + (i ? 260 : -260), h.y - 430, ev.both ? 0.9 : 1);
        e.tier = tier;
        this.fx.ring(e.x, e.y, 20, 260, 0.9, ENEMIES[t].rgb, 8);
      });
      const names = types.map((t) => BOSS_INTRO[t]);
      const bs = this.enemies.slice(-types.length);
      const title = names.map((n) => n[0]).join(" · ");
      const sub = ev.both ? "탑의 왕과 여왕이 함께 나타났어요" : names[0][1];
      if (this.mp) {
        this.shout(`${title} 등장!  ${sub}`, C.red, true);
      } else {
        this.cine = {
          t: 0, dur: 3.8, slam: false,
          x: bs.reduce((a, b) => a + b.x, 0) / bs.length, y: bs.reduce((a, b) => a + b.y, 0) / bs.length,
          title, sub,
        };
      }
      this.fx.flash(C.red, 0.4);
      this.snd.play("warn");
    }
  }

  hurtEnemy(e: Enemy, base: number, o: { kx?: number; ky?: number } = {}) {
    if (e.dead) return;
    const crit = Math.random() < this.critP;
    const dmg = base * this.dmgMul * (crit ? 2 : 1);
    this.land(e, dmg, o.kx || 0, o.ky || 0, crit);
  }

  // 한 번 맞은 모습을 보여 줘요. 손님은 방장에게 알리기만 하고, 쓰러지는 건 방장이 정해요.
  private land(e: Enemy, dmg: number, kx: number, ky: number, crit: boolean) {
    const guest = this.mp === "guest";
    if (guest) this.hits.push([e.id, Math.round(dmg * 10) / 10, Math.round(kx), Math.round(ky), crit ? 1 : 0]);
    e.hp -= dmg;
    if (guest) e.hp = Math.max(1, e.hp);
    e.flash = 0.09;
    if (!guest) {
      const k = e.boss ? 0.05 : e.big ? 0.4 : 1;
      e.kx = clamp(e.kx + kx * k, -420, 420);
      e.ky = clamp(e.ky + ky * k, -420, 420);
    }
    if (crit || e.boss || this.fx.texts.length < 36) this.fx.text(e.x, e.y - e.r - 8, String(Math.round(dmg)), crit ? "#ffd24a" : "#ffffff", crit ? 28 : 18);
    if (crit) this.fx.burst(e.x, e.y, C.gold, 6, 280, 0.3, 3, true);
    this.snd.play("hit");
    if (!guest && e.hp <= 0) this.kill(e);
  }

  // 불·독·느려짐·얼음이에요. 손님이 건 것은 방장의 진짜 몬스터에도 걸리도록 알려요.
  status(e: Enemy, s: { burn?: number; burnD?: number; poi?: number; poiD?: number; slow?: number; frozen?: number }, report = true) {
    if (s.burn !== undefined) { e.burn = s.burn; e.burnD = s.burnD ?? 0; }
    if (s.poi !== undefined) { e.poi = s.poi; e.poiD = s.poiD ?? 0; }
    if (s.slow) e.slow = Math.max(e.slow, s.slow);
    if (s.frozen) e.frozen = s.frozen;
    if (report && this.mp === "guest") this.stat.push([e.id, s.burn ?? -1, s.burnD ?? 0, s.poi ?? -1, s.poiD ?? 0, s.slow ?? 0, s.frozen ?? 0]);
  }

  hurtHero(dmg: number) {
    const h = this.hero;
    if (h.inv > 0 || this.state !== "play" || this.down > 0) return;
    if (this.car?.occ) { hurtCar(this, dmg * 0.75); return; }
    if (h.parryT > 0) { this.parrySuccess(); return; }
    for (const n of this.nodes) n.prog = 0;
    h.hp -= dmg;
    this.rumble(Math.min(1, 0.45 + dmg / 40), 260);
    h.inv = 0.85;
    this.fx.shake(0.55);
    this.fx.flash(C.red, 0.4);
    this.fx.burst(h.x, h.y, C.red, 16, 340, 0.5, 4);
    this.fx.ring(h.x, h.y, 10, 90, 0.35, C.red, 5);
    this.fx.text(h.x, h.y - 70, `-${Math.round(dmg)}`, "#ff6a7a", 26);
    this.snd.play("hurt");
    if (!this.mp) this.hitstop = 0.07;
    if (h.hp <= 0 && this.perks.revive && !this.revived) {
      this.revived = true;
      h.hp = h.maxHp * 0.5;
      h.inv = 2.2;
      this.fx.flash(C.white, 0.6);
      this.fx.ring(h.x, h.y, 10, 420, 0.8, C.pink, 8);
      this.fx.burst(h.x, h.y, C.pink, 40, 600, 0.9, 5);
      this.fx.text(h.x, h.y - 90, "부활!", "#ffd0f0", 38);
      this.say("달빛 부적이 빛나며 다시 일어났어요", C.pink);
      this.snd.play("level");
      return;
    }
    if (h.hp <= 0 && this.mp) { this.goDown(); return; }
    if (h.hp <= 0) {
      h.hp = 0;
      this.state = "dead";
      this.endT = 0;
      this.fx.burst(h.x, h.y, C.pink, 80, 700, 1.4, 6);
      this.fx.burst(h.x, h.y, C.white, 30, 500, 0.8, 4, true);
      for (let i = 0; i < 4; i++) this.fx.ring(h.x, h.y, 10, 200 + i * 120, 0.8 + i * 0.2, i % 2 ? C.violet : C.pink, 6);
      this.fx.shake(1);
      this.snd.play("boom");
      this.snd.play("over");
    }
  }

  dropGem(x: number, y: number, v: number, heart = false, coin = false) {
    if (this.rec) { this.rec.g.push([Math.round(x), Math.round(y), Math.round(v * 100) / 100, heart ? 1 : 0, coin ? 1 : 0]); return; }
    this.addGem(x, y, v, heart, coin);
  }

  private addGem(x: number, y: number, v: number, heart = false, coin = false) {
    const rgb = coin ? C.gold : heart ? C.red : v >= 20 ? C.pink : v >= 5 ? C.green : C.cyan;
    this.gems.push({ x, y, v, rgb, magnet: false, vs: 0, t: rand(0, 6), heart, coin });
    if (this.gems.length > 420) {
      const g = this.gems.shift()!;
      if (g.coin) this.addCash(g.v);
      else if (!g.heart) this.hero.xp += g.v * this.xpMul;
    }
  }

  kill(e: Enemy) {
    if (e.dead) return;
    e.dead = true;
    const host = this.mp === "host";
    const prev = this.rec;
    if (host) this.rec = { g: [], m: [] };
    this.killFx(e);
    if (e.frozen > 0) this.shatter(e);
    this.dropMats(e);
    if (e.boss) {
      for (let i = 0; i < 16; i++) this.dropGem(e.x + rand(-90, 90), e.y + rand(-90, 90), e.xp / 8);
      this.dropGem(e.x, e.y, 0, true);
      for (let i = 0; i < 8; i++) this.dropGem(e.x + rand(-80, 80), e.y + rand(-80, 80), 4, false, true);
    } else {
      this.dropGem(e.x, e.y, e.xp);
      if (Math.random() < (e.big ? 0.6 : 0.1)) this.dropGem(e.x - 8, e.y + 4, e.big ? 4 : 1, false, true);
      if (Math.random() < (e.type === "golem" ? 0.25 : 0.005)) this.dropGem(e.x + 10, e.y, 0, true);
    }
    if (host) {
      const r = this.rec!;
      this.rec = prev;
      this.reward(e.x, e.y, r.g, r.m);
      this.evs.push({ k: "die", i: e.id, x: Math.round(e.x), y: Math.round(e.y), b: e.boss ? 1 : 0, ty: e.type, g: r.g, m: r.m });
    } else if (!this.mp) this.hero.kills++;
  }

  // 몬스터가 쓰러지는 모습이에요(소리·불꽃·보스의 큰 연출). 보상은 따로 나눠요.
  killFx(e: Pick<Enemy, "type" | "x" | "y" | "r" | "boss">) {
    const d = ENEMIES[e.type];
    const f = this.fx;
    f.burst(e.x, e.y, d.rgb, 8 + e.r * 0.5, 300 + e.r * 4, 0.55, 4 + e.r * 0.08);
    f.burst(e.x, e.y, C.white, 4 + e.r * 0.2, 260, 0.3, 3, true);
    f.ring(e.x, e.y, 4, e.r * 2, 0.35, d.rgb, 3);
    this.snd.play("kill", rand(0.8, 1.3));
    if (e.boss) {
      this.rumble(0.9, 450);
      for (let i = 0; i < 5; i++) f.ring(e.x, e.y, 10, 150 + i * 130, 0.7 + i * 0.15, i % 2 ? C.white : d.rgb, 8);
      f.burst(e.x, e.y, d.rgb, 120, 800, 1.3, 7);
      f.shake(1);
      f.flash(C.white, 0.7);
      if (!this.mp) { this.hitstop = 0.22; this.slowT = 1.2; }
      this.snd.play("boom");
      this.say("보스를 쓰러뜨렸어요!", C.gold);
    } else if (e.r > 30) f.shake(0.25);
  }

  // 잡은 몬스터의 보상은 근처에 있는 모두가 받아요(내 몫이 줄지 않아요). 보상이 멀리 떨어진 사람에게는 가지 않아요.
  reward(x: number, y: number, g: number[][], m: number[][]) {
    const h = this.hero;
    if (this.down > 0 || Math.hypot(h.x - x, h.y - y) > 1500) return;
    h.kills++;
    for (const d of g) this.addGem(d[0], d[1], d[2], !!d[3], !!d[4]);
    for (const d of m) this.putMat(d[0], d[1], MAT_IDS[d[2]]);
  }

  private shatter(e: Enemy) {
    const f = this.fx;
    e.frozen = 0;
    f.burst(e.x, e.y, C.ice, 18, 420, 0.6, 4);
    f.ring(e.x, e.y, 6, 90, 0.35, C.ice, 5);
    if (this.shots.length > 300) return;
    const n = 8;
    const off = rand(0, TAU);
    for (let i = 0; i < n; i++) this.shoot(e.x, e.y, off + (i / n) * TAU, 16 + this.hero.lvl * 0.5, 2, { rgb: C.ice, homing: 0, speed: 520, r: 8, life: 0.7 });
  }

  private dropMat(x: number, y: number, id: MatId) {
    if (this.rec) { this.rec.m.push([Math.round(x), Math.round(y), MAT_IDS.indexOf(id)]); return; }
    this.putMat(x, y, id);
  }

  private putMat(x: number, y: number, id: MatId) {
    if (!id || this.drops.length >= 36) return;
    this.drops.push({ x, y, id, t: 0, vs: 0 });
  }

  private dropMats(e: Enemy) {
    const at = (id: MatId, n = 1) => { for (let k = 0; k < n; k++) this.dropMat(e.x + rand(-26, 26), e.y + rand(-20, 20), id); };
    if (e.boss) { at("herb", 3); at("scrap", 4); at("cloth", 3); at("dust", 2); return; }
    const r = Math.random();
    switch (e.type) {
      case "slime": if (r < 0.03) at("herb"); break;
      case "bat": if (r < 0.035) at("cloth"); break;
      case "ghost": if (r < 0.05) at("dust"); break;
      case "skull": if (r < 0.06) at("scrap"); break;
      case "mage": if (r < 0.1) at("dust"); break;
      case "golem": if (r < 0.5) at("scrap", Math.random() < 0.5 ? 2 : 1); else if (r < 0.65) at("cloth"); break;
    }
  }

  private levelFx() {
    const h = this.hero;
    this.fx.burst(h.x, h.y, C.gold, 50, 520, 1, 5);
    this.fx.burst(h.x, h.y, C.white, 20, 400, 0.6, 3, true);
    for (let i = 0; i < 3; i++) this.fx.ring(h.x, h.y + 30, 10, 200 + i * 90, 0.6 + i * 0.15, i % 2 ? C.white : C.gold, 5);
    this.fx.flash(C.gold, 0.3);
    this.fx.text(h.x, h.y - 90, "LEVEL UP!", "#ffe27a", 34);
    this.snd.play("level");
    this.slowT = 0.5;
  }

  rollChoices() {
    const h = this.hero;
    const pool: { c: Card; w: number }[] = [];
    for (const c of CARDS) {
      const have = (c.kind === "weapon" ? h.weapons : h.passives)[c.id] || 0;
      if (have < c.max) pool.push({ c, w: (c.kind === "weapon" ? (have ? 1.1 : 1.5) : 0.7) * (1 + have * 0.07) });
    }
    const out: Card[] = [];
    while (out.length < 3 && pool.length) {
      let sum = 0;
      for (const p of pool) sum += p.w;
      let r = rand(0, sum);
      let i = 0;
      for (; i < pool.length - 1; i++) { if ((r -= pool[i].w) <= 0) break; }
      out.push(pool[i].c);
      pool.splice(i, 1);
    }
    while (out.length < 3) out.push(HEAL_CARD);
    this.choices = out;
  }

  get rerollCost() { return 10 + 5 * this.hero.rerolls; }

  reroll() {
    const c = this.rerollCost;
    if (this.hero.cash < c) return false;
    this.hero.cash -= c;
    this.hero.rerolls++;
    this.rollChoices();
    this.snd.play("card", 1.4);
    return true;
  }

  choose(i: number) {
    const c = this.choices[i];
    if (!c) return;
    const h = this.hero;
    if (c.id === "heal") h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.4);
    else {
      const book = c.kind === "weapon" ? h.weapons : h.passives;
      const before = book[c.id] || 0;
      book[c.id] = before + 1;
      if (c.id === "hp") {
        const add = before + 1 >= c.max ? 120 : 25;
        h.maxHp += add;
        h.hp = Math.min(h.maxHp, h.hp + add + h.maxHp * 0.2);
      }
      if (isFinale(c, before)) this.finaleFx(c);
    }
    this.snd.play("card");
    this.pending--;
    this.choices = [];
    if (this.pending > 0) this.rollChoices();
  }

  private finaleFx(c: Card) {
    const h = this.hero;
    const f = this.fx;
    f.flash(C.white, 0.7);
    f.shake(0.7);
    for (let i = 0; i < 5; i++) f.ring(h.x, h.y + 20, 10, 220 + i * 120, 0.8 + i * 0.12, i % 2 ? C.white : c.rgb, 8);
    f.burst(h.x, h.y, c.rgb, 70, 640, 1.1, 5);
    f.burst(h.x, h.y, C.white, 24, 500, 0.7, 3, true);
    this.say(`종결 달성!  ${c.finale!.name}`, c.rgb);
    this.snd.play("win");
  }

  // ── 멀티플레이 ─────────────────────────────────────────────

  // 멀티플레이 판을 준비해요(reset 다음에 불러요). players 는 방에 모인 사람들이에요.
  setupMulti(role: "host" | "guest", me: number, players: { slot: number; name: string }[]) {
    this.mp = role;
    this.meSlot = me;
    this.meName = players.find((p) => p.slot === me)?.name ?? "";
    this.coop = Math.max(1, players.length);
    this.allies = players.filter((p) => p.slot !== me).map((p) => ({
      slot: p.slot, name: p.name, ci: p.slot, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, face: 1, hp: 100, maxHp: 100, lvl: 1, kills: 0,
      down: 0, parry: 0, inv: false, dash: false, anim: 0, maker: false, seen: false, raw: [],
    }));
    const sx = [-70, 70, -70, 70][me] ?? 0, sy = [-30, -30, 50, 50][me] ?? 0;
    this.hero.x = sx;
    this.hero.y = sy;
    this.cam = { x: sx, y: sy };
  }

  endMulti() {
    this.mp = "";
    this.duel = null;
    this.meSlot = 0;
    this.meName = "";
    this.coop = 1;
    this.allies = [];
    this.clearNet();
  }

  clearNet() {
    this.down = 0;
    this.hold = false;
    this.evs = []; this.hits = []; this.viz = []; this.stat = []; this.reqs = []; this.allyArcs = [];
    this.dstrikes = []; this.dev = [];
    this.mirror.clear();
    this.rec = null;
  }

  // 몬스터가 쫓아갈 수 있는 사람들(서 있는 사람만)이에요.
  heroes(): { x: number; y: number; vx: number; vy: number }[] {
    const h = this.hero;
    if (!this.allies.length) return [h];
    const out: { x: number; y: number; vx: number; vy: number }[] = this.down > 0 ? [] : [h];
    for (const a of this.allies) if (a.down <= 0) out.push(a);
    return out.length ? out : [h];
  }

  focus() {
    const hs = this.heroes();
    return hs.length === 1 ? hs[0] : hs[Math.floor(Math.random() * hs.length)];
  }

  private goDown() {
    const h = this.hero;
    const f = this.fx;
    h.hp = 0;
    this.down = REVIVE_TIME;
    h.vx = h.vy = 0;
    h.dashT = 0;
    h.parryT = 0;
    this.arcs = [];
    this.blades.length = 0;
    f.burst(h.x, h.y, C.pink, 60, 600, 1.2, 5);
    f.burst(h.x, h.y, C.white, 24, 460, 0.7, 4, true);
    for (let i = 0; i < 3; i++) f.ring(h.x, h.y, 10, 200 + i * 120, 0.8 + i * 0.2, i % 2 ? C.violet : C.pink, 6);
    f.shake(0.8);
    this.snd.play("boom");
    this.say(`쓰러졌어요! ${REVIVE_TIME}초 뒤 동료 곁에서 일어나요`, C.pink);
  }

  private downTick(dt: number) {
    this.down -= dt;
    if (this.down > 0) return;
    this.down = 0;
    const h = this.hero;
    const a = this.allies.find((o) => o.down <= 0);
    if (a) { h.x = a.x + rand(-70, 70); h.y = a.y + rand(-50, 50); }
    h.hp = h.maxHp * 0.5;
    h.inv = 2.5;
    this.fx.flash(C.white, 0.4);
    this.fx.ring(h.x, h.y, 10, 380, 0.8, C.cyan, 8);
    this.fx.burst(h.x, h.y, C.cyan, 40, 560, 0.9, 5);
    this.fx.text(h.x, h.y - 90, "다시 일어났어요!", "#bff4ff", 32);
    this.say("다시 일어났어요! 잠깐은 안전해요", C.cyan);
    this.snd.play("level");
  }

  // 모두가 한꺼번에 쓰러지면 끝이에요.
  wipe() {
    if (this.state !== "play") return;
    if (this.mp === "host") this.evs.push({ k: "over" });
    const h = this.hero;
    h.hp = 0;
    this.down = 0;
    this.state = "dead";
    this.endT = 0;
    this.fx.burst(h.x, h.y, C.pink, 80, 700, 1.4, 6);
    this.fx.shake(1);
    this.snd.play("over");
  }

  private tweenAllies(dt: number) {
    const k = Math.min(1, dt * 12);
    for (const a of this.allies) {
      a.x += (a.tx - a.x) * k;
      a.y += (a.ty - a.y) * k;
      a.anim += dt * (Math.hypot(a.vx, a.vy) > 30 ? 9 : 2.2);
      if (a.down > 0 && !this.duel) a.down = Math.max(0.01, a.down - dt);
    }
    for (let i = this.allyArcs.length - 1; i >= 0; i--) if ((this.allyArcs[i].t += dt) >= this.allyArcs[i].max) this.allyArcs.splice(i, 1);
  }

  // 손님: 방장이 계산한 몬스터가 부드럽게 따라와요.
  private follow(dt: number) {
    const k = Math.min(1, dt * 14);
    for (const e of this.enemies) {
      if (e.dead || e.nx === undefined) continue;
      e.x += (e.nx - e.x) * k;
      e.y += (e.ny! - e.y) * k;
      e.t += dt;
      e.flash -= dt;
      e.bladeCd -= dt;
    }
  }

  // ── 서로 대전 ─────────────────────────────────────────────

  setupDuel(role: "host" | "guest", me: number, players: { slot: number; name: string }[]) {
    this.setupMulti(role, me, players);
    this.duel = { ph: "count", rd: 0, cnt: DUEL_COUNT, ft: 0, stun: 0, mute: 0, wins: {}, win: -2, order: players.map((p) => p.slot).sort((a, b) => a - b), zoneT: 0, over: false };
    this.floorIntro = 0;
    this.hero.maxHp = this.hero.hp = DUEL_HP;
    this.cam = { x: 0, y: 0 };
    this.dstrikes = [];
    this.dev = [];
  }

  // 자리는 모인 사람 수에 맞춰 경기장 안쪽 고리에 고르게 정해요.
  duelSpawn(slot: number) {
    const d = this.duel!;
    const n = d.order.length;
    const i = Math.max(0, d.order.indexOf(slot));
    const ang = n === 2 ? (i === 0 ? Math.PI : 0) : -Math.PI / 2 + (i * TAU) / n + (n === 4 ? Math.PI / 4 : 0);
    return { x: Math.round(ARENA.cx + ARENA.a * 0.55 * Math.cos(ang)), y: Math.round(ARENA.cy + ARENA.b * 0.55 * Math.sin(ang)) };
  }

  // 새 판을 시작해요: 모두 제자리에서 체력을 채우고 숫자를 세요.
  duelRound(rd: number, wins: Record<number, number>, order?: number[]) {
    const d = this.duel;
    if (!d) return;
    if (order && order.length) d.order = order.slice();
    d.rd = rd; d.wins = { ...wins }; d.ph = "count"; d.cnt = DUEL_COUNT; d.ft = 0; d.stun = 0; d.win = -2; d.mute = 0.45; d.zoneT = 0; d.over = false;
    const h = this.hero;
    const p = this.duelSpawn(this.meSlot);
    h.x = p.x; h.y = p.y; h.vx = h.vy = 0;
    h.hp = h.maxHp = DUEL_HP;
    h.inv = 0; h.dashT = 0; h.dashCd = 0; h.slashCd = 0; h.parryT = 0; h.parryCd = 0; h.parryFx = 0;
    h.face = p.x < 0 ? 1 : -1;
    this.down = 0;
    this.arcs = []; this.dstrikes = []; this.allyArcs = []; this.ghosts = [];
    this.input.slash = this.input.parry = this.input.dash = false;
    for (const a of this.allies) {
      const s = this.duelSpawn(a.slot);
      a.x = a.tx = s.x; a.y = a.ty = s.y; a.vx = a.vy = 0;
      a.hp = a.maxHp = DUEL_HP; a.down = 0; a.parry = 0; a.inv = false; a.dash = false; a.seen = true;
      a.face = s.x < 0 ? 1 : -1;
      a.raw = [s.x, s.y, 0, 0, a.face, DUEL_HP, DUEL_HP, 1, a.kills, 0, 0, 0, 0, 0];
    }
    this.fx.clear();
    this.snd.play("bell");
  }

  duelFight() {
    const d = this.duel;
    if (!d) return;
    d.ph = "fight"; d.ft = 0; d.cnt = 0;
    this.hero.inv = 0;
    this.fx.ring(this.hero.x, this.hero.y, 10, 260, 0.5, C.gold, 6);
    this.snd.play("warn");
  }

  duelEnd(win: number, wins: Record<number, number>, over = false) {
    const d = this.duel;
    if (!d) return;
    d.ph = "end"; d.win = win; d.wins = { ...wins }; d.over = over;
    const h = this.hero;
    h.inv = Math.max(h.inv, 5);
    if (win === this.meSlot && this.down <= 0) {
      for (let i = 0; i < 4; i++) this.fx.ring(h.x, h.y, 10, 220 + i * 140, 0.8 + i * 0.15, i % 2 ? C.white : C.gold, 7);
      this.fx.burst(h.x, h.y, C.gold, 50, 560, 1, 5);
      this.snd.play("win");
    } else this.snd.play("bell");
  }

  // 경기장에 남은 사람(서 있는 사람)의 자리 번호예요.
  duelAlive(): number[] {
    const out: number[] = [];
    if (this.down <= 0) out.push(this.meSlot);
    for (const a of this.allies) if (a.down <= 0 && a.hp > 0) out.push(a.slot);
    return out;
  }

  duelHp(slot: number) {
    if (slot === this.meSlot) return this.hero.hp;
    return this.allies.find((a) => a.slot === slot)?.hp ?? 0;
  }

  private keepInArena() {
    const h = this.hero;
    const aa = ARENA.a - 26, bb = ARENA.b - 20;
    const nx = (h.x - ARENA.cx) / aa, ny = (h.y - ARENA.cy) / bb;
    const m = Math.hypot(nx, ny);
    if (m <= 1) return;
    h.x = ARENA.cx + (nx / m) * aa;
    h.y = ARENA.cy + (ny / m) * bb;
    const gx = nx / aa, gy = ny / bb;
    const gn = Math.hypot(gx, gy) || 1;
    const vn = (h.vx * gx + h.vy * gy) / gn;
    if (vn > 0) { h.vx -= (gx / gn) * vn; h.vy -= (gy / gn) * vn; }
  }

  private stepDuel(dt: number) {
    const d = this.duel!;
    const h = this.hero;
    const f = this.fx;
    const i = this.input;
    this.time += dt;
    this.hitstop = 0;
    for (let k = this.timers.length - 1; k >= 0; k--) {
      if ((this.timers[k].t -= dt) <= 0) { const t = this.timers[k]; this.timers.splice(k, 1); t.fn(); }
    }
    if (d.mute > 0) d.mute -= dt;
    if (d.ph === "count") {
      d.cnt = Math.max(0, d.cnt - dt);
      if (d.cnt <= 0) this.duelFight();
    } else if (d.ph === "fight") d.ft += dt;
    if (d.stun > 0) d.stun -= dt;
    const fight = d.ph === "fight";
    const out = this.down > 0;
    i.potion = i.bomb = i.gather = i.gatherHold = false;
    if (!fight || out || d.stun > 0) {
      i.dash = i.slash = i.parry = false;
      i.x = i.y = 0;
    }
    if (!fight) h.inv = Math.max(h.inv, 0.3);
    if (out) { h.vx = h.vy = 0; h.dashT = 0; }
    else { this.moveHero(dt); this.combat(dt); this.keepInArena(); }
    if (fight && !out && !inArena(h.x, h.y, zoneScale(d.ft))) {
      h.hp -= ZONE_DPS * dt;
      if ((d.zoneT -= dt) <= 0) {
        d.zoneT = 0.45;
        f.burst(h.x, h.y + 30, C.red, 8, 260, 0.4, 3);
        f.flash(C.red, 0.14);
        this.snd.play("hurt", 0.5);
      }
      if (h.hp <= 0) this.duelKO();
    }
    for (let k = this.dstrikes.length - 1; k >= 0; k--) {
      const st = this.dstrikes[k];
      if ((st.t += dt) >= st.max) { this.dstrikes.splice(k, 1); this.duelLand(st); }
    }
    this.tweenAllies(dt);
    for (let k = this.ghosts.length - 1; k >= 0; k--) if ((this.ghosts[k].life -= dt) <= 0) this.ghosts.splice(k, 1);
    this.cam.x = 0;
    this.cam.y = 0;
    f.update(dt);
  }

  private duelSlash() {
    const h = this.hero;
    const a = this.aimAngle();
    const sw = SWORDS[0];
    h.slashCd = DUEL_SLASH_CD;
    if (Math.abs(Math.cos(a)) > 0.25) h.face = Math.cos(a) > 0 ? 1 : -1;
    if (h.dashT <= 0) { h.vx += Math.cos(a) * 200; h.vy += Math.sin(a) * 200; }
    this.arcs.push({ a, t: 0, max: 0.22, rgb: sw.rgb, half: sw.half, R: sw.range });
    this.viz.push({ k: "arc", v: [Math.round(a * 100) / 100, sw.half, sw.range, sw.rgb, DUEL_WINDUP] });
    this.snd.play("blade", 0.55);
  }

  // 다른 사람이 칼을 휘둘렀어요. 잠깐 뒤에 그 자리를 베고, 그 사이에 피하거나 막을 수 있어요.
  duelArc(al: Ally, a: number, half: number, R: number, wind: number) {
    const d = this.duel;
    if (!d || d.ph !== "fight" || this.dstrikes.length > 12) return;
    this.dstrikes.push({ x: al.x, y: al.y, a, half, R, t: 0, max: wind, rgb: ALLY_RGB[al.ci % ALLY_RGB.length], from: al.slot });
  }

  private duelLand(s: DuelStrike) {
    const d = this.duel!;
    const h = this.hero;
    if (d.ph !== "fight" || this.down > 0) return;
    const dx = h.x - s.x, dy = h.y - s.y;
    const dist = Math.hypot(dx, dy);
    if (dist > s.R + DUEL_BODY) return;
    let da = Math.atan2(dy, dx) - s.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > s.half + Math.atan2(DUEL_BODY, Math.max(dist, 1))) return;
    const f = this.fx;
    if (h.parryT > 0) {
      this.parrySuccess();
      this.dev.push(["pry", s.from]);
      return;
    }
    if (h.inv > 0 || h.dashT > 0) { f.text(h.x, h.y - 122, "회피!", "#9fe8ff", 26); return; }
    h.hp -= DUEL_DMG;
    h.inv = 0.5;
    const n = dist || 1;
    h.vx += (dx / n) * 800;
    h.vy += (dy / n) * 800;
    this.rumble(0.7, 220);
    f.shake(0.5);
    f.flash(C.red, 0.35);
    f.burst(h.x, h.y, C.red, 16, 340, 0.5, 4);
    f.ring(h.x, h.y, 10, 90, 0.35, C.red, 5);
    f.text(h.x, h.y - 122, `-${DUEL_DMG}`, "#ff6a7a", 28);
    this.snd.play("hurt");
    this.dev.push(["hit", s.from, DUEL_DMG]);
    if (h.hp <= 0) this.duelKO();
  }

  private duelKO() {
    const h = this.hero;
    const f = this.fx;
    h.hp = 0;
    this.down = 1;
    h.vx = h.vy = 0;
    h.dashT = 0;
    h.parryT = 0;
    this.arcs = [];
    f.burst(h.x, h.y, C.pink, 60, 600, 1.2, 5);
    f.burst(h.x, h.y, C.white, 24, 460, 0.7, 4, true);
    for (let i = 0; i < 3; i++) f.ring(h.x, h.y, 10, 200 + i * 120, 0.8 + i * 0.2, i % 2 ? C.violet : C.pink, 6);
    f.shake(0.8);
    this.snd.play("boom");
  }

  // 방장이 전해 준, 나에게 온 사건이에요: 내 칼이 맞았거나(hit), 패링당했어요(pry).
  duelEvent(from: number, ev: (string | number)[]) {
    const d = this.duel;
    if (!d || d.ph === "count") return;
    const al = this.allies.find((o) => o.slot === from);
    const h = this.hero;
    if (ev[0] === "hit") {
      h.kills++;
      this.snd.play("kill", 1.2);
      this.rumble(0.35, 90);
      if (al) this.fx.burst(al.x, al.y, C.gold, 12, 360, 0.4, 3, true);
    } else if (ev[0] === "pry" && this.down <= 0 && d.ph === "fight") {
      d.stun = DUEL_STUN;
      h.dashT = 0;
      h.slashCd = Math.max(h.slashCd, DUEL_STUN);
      h.vx = h.vy = 0;
      if (al) {
        const dx = h.x - al.x, dy = h.y - al.y, n = Math.hypot(dx, dy) || 1;
        h.vx = (dx / n) * 520;
        h.vy = (dy / n) * 520;
      }
      this.fx.text(h.x, h.y - 140, "패링당했어요!", "#ff9aaa", 26);
      this.fx.ring(h.x, h.y, 10, 160, 0.4, C.pink, 5);
      this.fx.shake(0.4);
      this.snd.play("zap");
    }
  }

  // 내 모습을 숫자 몇 개로 줄여요.
  me(): number[] {
    const h = this.hero;
    return [
      Math.round(h.x), Math.round(h.y), Math.round(h.vx), Math.round(h.vy), h.face, Math.round(h.hp), Math.round(h.maxHp), h.lvl, h.kills,
      Math.ceil(this.down), h.parryT > 0 ? 1 : this.duel && this.duel.stun > 0 ? 2 : 0, h.inv > 0 && h.dashT <= 0 ? 1 : 0, h.dashT > 0 ? 1 : 0, this.bag.maker ? 1 : 0,
    ];
  }

  setAlly(slot: number, v: number[]) {
    const a = this.allies.find((o) => o.slot === slot);
    if (!a || v.length < 14) return;
    if (this.duel && this.duel.mute > 0) return;
    if (this.duel && a.seen && v[5] <= a.hp - 5 && this.duel.ph === "fight") {
      this.fx.text(a.x, a.y - 122, `-${Math.round(a.hp - v[5])}`, "#ff8a9a", 24);
      this.fx.burst(a.x, a.y, C.red, 10, 300, 0.4, 3);
    }
    a.raw = v;
    a.tx = v[0]; a.ty = v[1]; a.vx = v[2]; a.vy = v[3]; a.face = v[4]; a.hp = v[5]; a.maxHp = v[6]; a.lvl = v[7]; a.kills = v[8];
    a.down = v[9]; a.parry = v[10]; a.inv = !!v[11]; a.dash = !!v[12]; a.maker = !!v[13];
    if (!a.seen) { a.seen = true; a.x = a.tx; a.y = a.ty; }
  }

  // 방장 → 손님 한 사람에게 줄 지금 모습이에요. 그 사람 화면 근처의 몬스터만 보내고, 처음 보내는 몬스터에만 변하지 않는 값을 붙여요.
  snapFor(slot: number, known: Set<number>): Msg {
    const g = this.allies.find((a) => a.slot === slot);
    const cx = g ? g.tx : this.hero.x, cy = g ? g.ty : this.hero.y;
    const e: number[][] = [];
    const now: number[] = [];
    for (const o of this.enemies) {
      if (o.dead) continue;
      if (!o.boss && (Math.abs(o.x - cx) > 1150 || Math.abs(o.y - cy) > 700)) continue;
      const fl = (o.boss ? 1 : 0) | (o.big ? 2 : 0) | (o.frozen > 0 ? 4 : 0) | (o.burn > 0 ? 8 : 0) | (o.poi > 0 ? 16 : 0) | (o.slow > 0 ? 32 : 0) | (o.face > 0 ? 64 : 0);
      const row = [o.id, ETYPES.indexOf(o.type), Math.round(o.x), Math.round(o.y), Math.max(1, Math.round(o.hp)), fl];
      if (!known.has(o.id)) row.push(Math.round(o.maxHp), Math.round(o.dmg * 10) / 10, o.tier);
      now.push(o.id);
      e.push(row);
    }
    known.clear();
    for (const id of now) known.add(id);
    const a: number[][] = [[0, ...this.me()]];
    for (const o of this.allies) if (o.slot !== slot && o.seen) a.push([o.slot, ...o.raw]);
    return { t: "s", ti: Math.round(this.time * 100) / 100, e, a };
  }

  // 손님: 방장이 보낸 모습을 반영해요.
  applySnap(m: Msg) {
    if (this.state !== "play") return;
    this.time = m.ti;
    for (const r of m.a as number[][]) this.setAlly(r[0], r.slice(1));
    const seen = new Set<number>();
    for (const r of m.e as number[][]) {
      const id = r[0];
      const type = ETYPES[r[1]];
      if (!type) continue;
      seen.add(id);
      const fl = r[5];
      let e = this.mirror.get(id);
      if (!e) {
        const d = ENEMIES[type];
        e = {
          id, type, x: r[2], y: r[3], nx: r[2], ny: r[3], r: d.r, hp: r[4], maxHp: r[6] ?? r[4], speed: d.speed, dmg: r[7] ?? 10, xp: 0, flash: 0, slow: 0, t: rand(0, 5), face: fl & 64 ? 1 : -1, cd: 0, bladeCd: 0,
          boss: false, tier: r[8] ?? 0, burn: 0, burnD: 0, poi: 0, poiD: 0, dotT: 0, dead: false, kx: 0, ky: 0, phase: rand(0, TAU), ai: 0, ai2: 0, big: d.r > 30, frozen: 0,
        };
        this.mirror.set(id, e);
        this.enemies.push(e);
      } else {
        if (r.length > 6) { e.maxHp = r[6]; e.dmg = r[7]; e.tier = r[8]; }
        if (r[4] < e.hp - 0.5) e.flash = Math.max(e.flash, 0.09);
      }
      e.nx = r[2]; e.ny = r[3]; e.hp = r[4]; e.face = fl & 64 ? 1 : -1;
      e.boss = !!(fl & 1);
      e.frozen = fl & 4 ? 1 : 0;
      e.burn = fl & 8 ? 1 : 0;
      e.poi = fl & 16 ? 1 : 0;
      e.slow = fl & 32 ? 1 : 0;
    }
    for (const [id, e] of this.mirror) if (!seen.has(id)) { e.dead = true; this.mirror.delete(id); }
  }

  // 손님: 방장이 알려 준 사건 하나를 반영해요.
  applyEv(ev: Ev) {
    switch (ev.k) {
      case "hs": {
        const v = ev.v as [number, number, number, number, number, number, string];
        if (this.shots.length <= 360) this.shots.push({ x: v[0], y: v[1], vx: v[2], vy: v[3], dmg: v[4], pierce: 1, life: 7, r: v[5], hostile: true, rgb: v[6], hits: [], homing: 0 });
        break;
      }
      case "st": {
        const v = ev.v as [number, number, number, number, number, string, number];
        this.strikes.push({ x: v[0], y: v[1], t: 0, delay: v[2], r: v[3], dmg: v[4], kind: "slam", hit: false, rgb: v[5] || undefined, spawn: 0 });
        break;
      }
      case "say":
        this.say(ev.s, ev.c);
        if (ev.w) { this.fx.flash(ev.c, 0.25); this.snd.play("warn"); }
        break;
      case "die": {
        const ty = ev.ty as EnemyType;
        const e = this.mirror.get(ev.i);
        if (e) { e.dead = true; this.mirror.delete(ev.i); }
        const near = Math.hypot(this.hero.x - ev.x, this.hero.y - ev.y) < 1000;
        if (ev.b || near) this.killFx({ type: ty, x: ev.x, y: ev.y, r: ENEMIES[ty].r, boss: !!ev.b });
        this.reward(ev.x, ev.y, ev.g, ev.m);
        break;
      }
      case "v": this.addViz(ev.s, ev.l); break;
      case "dr": this.duelRound(ev.rd, ev.wins || {}, ev.order); break;
      case "de": this.duelEnd(ev.win, ev.wins || {}, !!ev.over); break;
      case "clear": this.endFloor(); break;
      case "over": this.wipe(); break;
    }
  }

  // 다른 사람의 칼 베기 모습이에요. 방장이 받으면 다른 손님에게도 전해 줘요.
  addViz(slot: number, list: Ev[], relay = false) {
    const al = this.allies.find((o) => o.slot === slot);
    if (!al) return;
    for (const v of list) {
      if (v.k !== "arc" || this.allyArcs.length > 40) continue;
      const [a, half, R, rgb, wind] = v.v as [number, number, number, string, number?];
      if (this.duel && wind) {
        this.allyArcs.push({ ally: al, a, t: -wind, max: 0.22, rgb, half, R });
        this.duelArc(al, a, half, R, wind);
      } else this.allyArcs.push({ ally: al, a, t: 0, max: 0.22, rgb, half, R });
    }
    if (relay && list.length) this.evs.push({ k: "v", s: slot, l: list });
  }

  // 방장: 손님이 때렸다고 알려 온 것을 진짜 몬스터에 반영해요.
  applyHits(list: HitRep[], stats: number[][]) {
    if (!list.length && !stats.length) return;
    const m = new Map<number, Enemy>();
    for (const e of this.enemies) if (!e.dead) m.set(e.id, e);
    for (const r of list) {
      const e = m.get(r[0]);
      if (e && r[1] > 0 && r[1] < 1e6) this.land(e, r[1], r[2], r[3], !!r[4]);
    }
    for (const r of stats) {
      const e = m.get(r[0]);
      if (!e || e.dead) continue;
      this.status(e, { burn: r[1] >= 0 ? r[1] : undefined, burnD: r[2], poi: r[3] >= 0 ? r[3] : undefined, poiD: r[4], slow: r[5], frozen: r[6] }, false);
    }
  }

  serialize(): RunSave {
    const h = this.hero;
    return {
      v: RUN_VERSION, at: Date.now(),
      time: this.time, evIdx: this.evIdx, acc: this.acc, shroomT: this.shroomT, bladeAng: this.bladeAng,
      floor: this.floor, floorCash: this.floorCash, ph: this.perks.hp || 0,
      sword: this.sword.id, pending: this.pending,
      hero: { ...h, weapons: { ...h.weapons }, passives: { ...h.passives }, cd: { ...h.cd } },
      enemies: this.enemies.filter((e) => !e.dead).map((e) => ({ ...e })),
      gems: this.gems.map((g) => ({ ...g })),
      shrooms: this.shrooms.map((s) => ({ ...s })),
      shots: this.shots.filter((s) => s.hostile).map((s) => ({ ...s, hits: [] })),
      bag: { ...this.bag, mats: { ...this.bag.mats }, sdur: { ...this.bag.sdur } },
      vendorT: this.vendor ? 40 : this.vendorT, lv: this.lastVendor,
      nodes: this.nodes.map((n) => ({ ...n, prog: 0 })),
    };
  }

  restore(s: RunSave) {
    this.reset(0, clamp(Math.round(s.floor ?? 1), 1, MAX_FLOOR));
    this.floorCash = Math.max(0, s.floorCash ?? 0);
    const h = s.hero;
    this.hero = { ...h, weapons: known(h.weapons, "weapon"), passives: known(h.passives, "passive"), cd: { ...h.cd } };
    const me = this.hero;
    const dh = 12 * ((this.perks.hp || 0) - (s.ph ?? 0));
    if (dh) { me.maxHp = Math.max(20, me.maxHp + dh); if (dh > 0) me.hp += dh; }
    me.hp = clamp(me.hp, 1, me.maxHp);
    me.vx = me.vy = 0;
    me.dashT = 0;
    me.inv = 2;
    me.parryT = 0;
    this.time = s.time; this.evIdx = s.evIdx; this.acc = s.acc; this.shroomT = s.shroomT; this.bladeAng = s.bladeAng;
    this.sword = swordById(s.sword);
    this.pending = Math.max(0, s.pending - (Array.isArray(s.swordQ) ? s.swordQ.length : 0));
    this.enemies = s.enemies.filter((e) => isPt(e) && ENEMIES[e.type] && num(e.hp)).map((e) => ({ ...e, tier: e.tier ?? 0, dead: false, flash: 0, frozen: 0 }));
    this.gems = s.gems.filter(isPt).map((g) => ({ ...g }));
    this.shrooms = s.shrooms.filter(isPt).map((m) => ({ ...m }));
    this.shots = s.shots.filter(isPt).map((o) => ({ ...o, hits: [] }));
    this.bag = cleanBag(s.bag);
    this.lastVendor = s.lv === "witch" || s.lv === "smith" ? s.lv : "";
    this.vendorT = num(s.vendorT) ? clamp(s.vendorT as number, 20, 240) : rand(60, 100);
    this.nodes = (Array.isArray(s.nodes) ? s.nodes : []).filter((n) => isPt(n) && MATS[n.id as MatId]).slice(0, 4).map((n) => ({ x: n.x, y: n.y, id: n.id, t: num(n.t) ? n.t : 0, prog: 0 }));
    for (const b of this.used) b.length = 0;
    this.used.length = 0;
    this.cam = { x: me.x, y: me.y };
    this.say("이어서 시작해요! 잠깐은 안전해요", C.cyan);
  }

  private moveHero(dt: number) {
    const h = this.hero;
    const inp = this.input;
    let ix = inp.x, iy = inp.y;
    const m = Math.hypot(ix, iy);
    if (m > 1) { ix /= m; iy /= m; }
    const sp = 235 * this.speedMul;
    h.dashCd -= dt;
    h.inv -= dt;
    if (this.car?.occ) {
      h.anim += dt * 2.2;
      this.regen(dt);
      return;
    }
    if (inp.dash && h.dashCd <= 0 && h.dashT <= 0) {
      const dx = m > 0.1 ? ix : h.face;
      const dy = m > 0.1 ? iy : 0;
      const n = Math.hypot(dx, dy) || 1;
      h.dashDx = dx / n; h.dashDy = dy / n; h.dashT = 0.2; h.dashCd = 1.4 * (1 - 0.06 * (this.perks.dash || 0)) * (this.finale("speed") ? 0.75 : 1);
      h.inv = Math.max(h.inv, 0.38);
      this.fx.ring(h.x, h.y + 40, 10, 130, 0.4, C.cyan, 5);
      this.fx.burst(h.x, h.y + 20, C.cyan, 20, 300, 0.4, 3, true);
      this.snd.play("dash");
    }
    if (h.dashT > 0) {
      h.dashT -= dt;
      h.vx = h.dashDx * 860;
      h.vy = h.dashDy * 860;
      h.ghostT -= dt;
      if (h.ghostT <= 0) { h.ghostT = 0.028; this.ghosts.push({ x: h.x, y: h.y, face: h.face, life: 0.32 }); }
    } else {
      const k = Math.min(1, dt * 12);
      h.vx += (ix * sp - h.vx) * k;
      h.vy += (iy * sp - h.vy) * k;
    }
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    if (Math.abs(h.vx) > 25) h.face = h.vx > 0 ? 1 : -1;
    h.anim += dt * (Math.hypot(h.vx, h.vy) > 30 ? 9 : 2.2);
    this.regen(dt);
    if (Math.random() < dt * 22) this.fx.emit(h.x + rand(-16, 16), h.y + rand(30, 56), rand(-12, 12), rand(-40, -10), 0.9, 2.4, Math.random() < 0.5 ? C.violet : C.cyan, 1, 0);
  }

  private regen(dt: number) {
    const h = this.hero;
    const reg = 0.6 * this.fl("regen") + (this.finale("regen") ? 2.4 : 0) + (this.finale("hp") ? 1 : 0) + 0.3 * (this.perks.regen || 0);
    if (reg) h.hp = Math.min(h.maxHp, h.hp + reg * dt);
  }

  get parryDur() { return (this.bag.maker ? MAKER_PARRY_TIME : PARRY_TIME) + 0.04 * (this.perks.parry || 0); }
  get parryCdMax() { return this.bag.maker ? MAKER_PARRY_CD : PARRY_CD; }

  aimAngle() {
    const h = this.hero;
    const i = this.input;
    if (i.aim) return Math.atan2(i.ay - h.y, i.ax - h.x);
    if (this.duel) {
      let best = 520;
      let ang = h.face > 0 ? 0 : Math.PI;
      for (const a of this.allies) {
        if (a.down > 0) continue;
        const d = Math.hypot(a.x - h.x, a.y - h.y);
        if (d < best) { best = d; ang = Math.atan2(a.y - h.y, a.x - h.x); }
      }
      return ang;
    }
    const t = this.nearest(h.x, h.y, 1, 320)[0];
    if (t) return Math.atan2(t.y - h.y, t.x - h.x);
    return h.face > 0 ? 0 : Math.PI;
  }

  private combat(dt: number) {
    const h = this.hero;
    const inp = this.input;
    h.slashCd -= dt;
    h.parryCd -= dt;
    h.parryFx -= dt;
    if (this.car?.occ) { inp.slash = false; inp.parry = false; }
    if (h.parryT > 0) {
      h.parryT -= dt;
      this.parryShots();
    }
    if (inp.parry) {
      inp.parry = false;
      if (!this.duel && shieldBroken(this.bag)) this.hint("방패가 부서져서 패링할 수 없어요. I 키로 수리하거나 새로 만들어요");
      else if (h.parryCd <= 0 && h.parryT <= 0) {
        h.parryT = this.parryDur;
        h.parryCd = this.parryCdMax;
        this.parryPaid = false;
        this.fx.ring(h.x, h.y, 20, 120, 0.25, C.cyan, 4);
        this.snd.play("blade", 0.6);
      }
    }
    if (inp.potion) { inp.potion = false; this.drinkPotion(); }
    if (inp.bomb) { inp.bomb = false; this.throwBomb(); }
    if (inp.slash && h.slashCd <= 0 && (h.parryT <= 0 || this.bag.maker)) this.slash();
    for (let i = this.arcs.length - 1; i >= 0; i--) if ((this.arcs[i].t += dt) >= this.arcs[i].max) this.arcs.splice(i, 1);
  }

  private slash() {
    if (this.duel) { this.duelSlash(); return; }
    const h = this.hero;
    const a = this.aimAngle();
    const sw = this.sword;
    h.slashCd = sw.cd * this.cdMul * (1 - 0.06 * (this.perks.slash || 0));
    if (Math.abs(Math.cos(a)) > 0.25) h.face = Math.cos(a) > 0 ? 1 : -1;
    if (h.dashT <= 0) { h.vx += Math.cos(a) * 240; h.vy += Math.sin(a) * 240; }
    this.arcs.push({ a, t: 0, max: 0.22, rgb: sw.rgb, half: sw.half, R: sw.range });
    if (this.mp) this.viz.push({ k: "arc", v: [Math.round(a * 100) / 100, sw.half, sw.range, sw.rgb] });
    this.snd.play("blade", 0.55);
    const dmg = sw.dmg;
    let hit = 0;
    let first: Enemy | null = null;
    let steal = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy);
      if (d > sw.range + e.r) continue;
      let da = Math.atan2(dy, dx) - a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > sw.half + Math.atan2(e.r, Math.max(d, 1))) continue;
      const k = (560 * sw.knock) / (d || 1);
      this.hurtEnemy(e, dmg, { kx: dx * k, ky: dy * k });
      this.fx.burst(e.x, e.y, sw.rgb, 6, 300, 0.3, 3, true);
      this.swordEffect(e, sw);
      if (sw.steal) steal += sw.steal;
      if (!first) first = e;
      hit++;
    }
    for (const s of this.shots) {
      if (!s.hostile) continue;
      const dx = s.x - h.x, dy = s.y - h.y;
      if (Math.hypot(dx, dy) > sw.range + 20) continue;
      let da = Math.atan2(dy, dx) - a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > sw.half) continue;
      s.life = 0;
      this.fx.burst(s.x, s.y, s.rgb, 6, 200, 0.3, 3, true);
    }
    if (first && sw.chain) {
      let n = 0;
      for (const o of this.nearest(first.x, first.y, sw.chain + 1, 190)) {
        if (o === first || o.dead || n >= sw.chain) continue;
        n++;
        this.fx.bolt(first.x, first.y - 10, o.x, o.y - 10, sw.rgb, 0.25, 3);
        this.hurtEnemy(o, sw.dmg * 0.8);
      }
    }
    if (steal > 0) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.min(steal, 1.5));
    if (hit) this.wearSword(sw);
    if (hit) {
      this.hitstop = Math.max(this.hitstop, 0.035);
      this.fx.shake(0.12);
      this.rumble(0.25, 70);
    }
  }

  private wearSword(sw: Sword) {
    if (!sw.dur) return;
    const b = this.bag;
    const h = this.hero;
    const f = this.fx;
    const left = Math.max(0, (b.sdur[sw.id] ?? sw.dur) - 1);
    b.sdur[sw.id] = left;
    if (left > 0) {
      if (left === Math.ceil(sw.dur * 0.1)) {
        f.text(h.x, h.y - 110, `${sw.name} ${left}/${sw.dur}`, "#ffd27a", 22);
        this.say(`${sw.name}이 많이 닳았어요! I 키에서 쇠조각으로 고칠 수 있어요`, C.orange);
      }
      return;
    }
    f.burst(h.x + h.face * 50, h.y + 4, sw.rgb, 30, 520, 0.7, 5);
    f.burst(h.x + h.face * 50, h.y + 4, C.white, 10, 380, 0.4, 3, true);
    f.ring(h.x, h.y, 10, 150, 0.45, C.red, 6);
    f.text(h.x, h.y - 110, `${sw.name}이 부러졌어요!`, "#ff8aa0", 28);
    this.snd.play("break");
    this.say(`${sw.name}이 부러져서 나무검으로 바꿨어요. I 키에서 고칠 수 있어요`, C.red);
    this.rumble(0.8, 260);
    this.sword = SWORDS[0];
    h.slashCd = Math.max(h.slashCd, 0.3);
  }

  private swordEffect(e: Enemy, sw: Sword) {
    if (e.dead) return;
    const st: Parameters<World["status"]>[1] = {};
    if (sw.burn) { st.burn = sw.burn.dur; st.burnD = sw.burn.dps; }
    if (sw.poison) { st.poi = sw.poison.dur; st.poiD = sw.poison.dps; }
    if (sw.slow) st.slow = sw.slow;
    this.status(e, st);
  }

  private tickDots(dt: number) {
    for (const e of this.enemies) {
      if (e.dead || (e.burn <= 0 && e.poi <= 0)) continue;
      e.burn -= dt;
      e.poi -= dt;
      e.dotT += dt;
      if (Math.random() < dt * 14) {
        if (e.burn > 0) this.fx.emit(e.x + rand(-e.r, e.r) * 0.6, e.y - rand(0, e.r), rand(-10, 10), rand(-70, -30), 0.5, 3.2, C.fire, 1, 0);
        if (e.poi > 0) this.fx.emit(e.x + rand(-e.r, e.r) * 0.6, e.y - rand(0, e.r), rand(-8, 8), rand(-40, -15), 0.6, 2.6, C.green, 1, 0);
      }
      if (e.dotT < 0.5) continue;
      e.dotT = 0;
      const burn = e.burn > 0 ? e.burnD * 0.5 : 0;
      const poi = e.poi > 0 ? e.poiD * 0.5 : 0;
      const amt = burn + poi;
      if (amt <= 0) continue;
      e.hp -= amt;
      e.flash = Math.max(e.flash, 0.05);
      if (this.fx.texts.length < 30) this.fx.text(e.x + rand(-8, 8), e.y - e.r - 6, String(Math.round(amt * 10) / 10), burn ? "#ff9a4a" : "#8ef0a0", 15);
      if (e.hp <= 0) this.kill(e);
    }
  }

  private parryShots() {
    const h = this.hero;
    let ok = false;
    for (const s of this.shots) {
      if (!s.hostile || Math.hypot(s.x - h.x, s.y - h.y) > 115) continue;
      const a = this.aimAngle();
      const sp = Math.max(520, Math.hypot(s.vx, s.vy)) * 1.15;
      s.vx = Math.cos(a) * sp;
      s.vy = Math.sin(a) * sp;
      s.hostile = false;
      s.dmg = s.dmg * 1.5 + 4;
      s.pierce = 3;
      s.hits = [];
      s.life = 1.6;
      s.rgb = C.cyan;
      s.homing = 2;
      s.r = Math.max(s.r, 10);
      ok = true;
    }
    if (ok) this.parrySuccess();
  }

  private parrySuccess() {
    const h = this.hero;
    const f = this.fx;
    h.inv = Math.max(h.inv, 0.7);
    h.parryCd = Math.min(h.parryCd, 0.35);
    h.dashCd = Math.max(0, h.dashCd - 0.7);
    if (h.parryFx > 0) return;
    h.parryFx = 0.2;
    this.wearShield();
    this.hitstop = Math.max(this.hitstop, 0.09);
    this.rumble(0.6, 150);
    f.shake(0.35);
    f.flash(C.white, 0.22);
    f.ring(h.x, h.y, 10, 240, 0.4, C.white, 7);
    f.ring(h.x, h.y, 10, 170, 0.5, C.cyan, 5);
    f.burst(h.x, h.y, C.white, 26, 520, 0.5, 4, true);
    f.text(h.x, h.y - 84, "패링!", "#bff4ff", 34);
    this.snd.play("zap");
    if (this.duel) return;
    const mk = this.bag.maker;
    const dmg = (4 + h.lvl * 0.3) * (mk ? 8 : 1);
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy);
      if (d > (mk ? 330 : 210) + e.r) continue;
      const k = 520 / (d || 1);
      this.hurtEnemy(e, dmg, { kx: dx * k, ky: dy * k });
    }
    for (let i = 0; i < 2; i++) this.dropGem(h.x + rand(-40, 40), h.y + rand(-30, 30), 2, false, true);
  }

  private wearShield() {
    if (this.duel || this.parryPaid) return;
    this.parryPaid = true;
    const b = this.bag;
    if (b.maker) return;
    const sh = shieldById(b.shield);
    const h = this.hero;
    const f = this.fx;
    b.dur = Math.max(0, b.dur - 1);
    if (b.dur <= 0) {
      h.parryT = Math.min(h.parryT, 0.05);
      f.burst(h.x + h.face * 40, h.y + 6, sh.rgb, 30, 520, 0.7, 5);
      f.burst(h.x + h.face * 40, h.y + 6, C.white, 10, 380, 0.4, 3, true);
      f.ring(h.x, h.y, 10, 150, 0.45, C.red, 6);
      f.text(h.x, h.y - 110, "방패가 부서졌어요!", "#ff8aa0", 28);
      this.snd.play("break");
      this.say("방패가 부서졌어요! I 키로 수리하거나 새로 만들어요", C.red);
      this.rumble(0.8, 260);
    } else if (b.dur <= 2) {
      f.text(h.x, h.y - 110, `방패 ${b.dur}/${sh.max}`, "#ffd27a", 22);
    }
  }

  drinkPotion() {
    const h = this.hero;
    const b = this.bag;
    if (this.potionCd > 0 || this.state !== "play") return;
    if (b.potion <= 0) { this.hint("회복약이 없어요. I 키에서 약초 2개로 만들어요"); return; }
    if (h.hp >= h.maxHp - 0.5) { this.hint("체력이 이미 가득해요", C.cyan); return; }
    b.potion--;
    this.potionCd = 0.7;
    const heal = Math.round(h.maxHp * POTION_HEAL);
    h.hp = Math.min(h.maxHp, h.hp + heal);
    this.fx.burst(h.x, h.y, C.green, 26, 300, 0.7, 4);
    this.fx.ring(h.x, h.y + 20, 10, 130, 0.5, C.green, 5);
    this.fx.text(h.x, h.y - 80, `+${heal}`, "#7dffb0", 30);
    this.snd.play("heal");
  }

  throwBomb() {
    const h = this.hero;
    const b = this.bag;
    if (this.bombCd > 0 || this.state !== "play") return;
    if (b.bomb <= 0) { this.hint("달빛 폭탄이 없어요. I 키에서 쇠조각 2개와 달빛 가루 1개로 만들어요"); return; }
    let tx: number, ty: number;
    if (this.input.aim) {
      const dx = this.input.ax - h.x, dy = this.input.ay - h.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(d, 440) / d;
      tx = h.x + dx * k; ty = h.y + dy * k;
    } else {
      const t = this.nearest(h.x, h.y, 1, 520)[0];
      tx = t ? t.x : h.x + h.face * 260;
      ty = t ? t.y : h.y;
    }
    b.bomb--;
    this.bombCd = 0.6;
    this.bombs.push({ x0: h.x, y0: h.y, x1: tx, y1: ty, t: 0, dur: 0.55 });
    this.snd.play("blade", 0.5);
  }

  private detonate(x: number, y: number) {
    const f = this.fx;
    const R = 220;
    const dmg = (70 + 3 * this.hero.lvl) * (1 + 0.2 * (this.floor - 1));
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d >= R + e.r) continue;
      this.status(e, { slow: 3.5 });
      const k = 420 / (d || 1);
      this.hurtEnemy(e, dmg, { kx: (e.x - x) * k, ky: (e.y - y) * k });
    }
    for (const s of this.shots) if (s.hostile && Math.hypot(s.x - x, s.y - y) < R) s.life = 0;
    f.ring(x, y, 10, R * 1.2, 0.5, C.violet, 9);
    f.ring(x, y, 6, R * 0.8, 0.4, C.white, 5);
    f.burst(x, y, C.violet, 46, 460, 0.8, 6);
    f.burst(x, y, C.white, 22, 560, 0.5, 3, true);
    f.shake(0.4);
    f.flash(C.violet, 0.2);
    this.decals.push({ x, y, r: R * 0.6, life: 4, max: 4, rgb: C.violet });
    this.snd.play("boom");
  }

  private updateBombs(dt: number) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t += dt;
      const p = bombPos(b);
      this.fx.emit(p.x, p.y, rand(-20, 20), rand(-20, 20), 0.35, 4, Math.random() < 0.5 ? C.violet : C.white, 1, 0);
      if (b.t >= b.dur) { this.bombs.splice(i, 1); this.detonate(b.x1, b.y1); }
    }
  }

  addZone(z: Omit<Zone, "tick">) {
    if (this.zones.length >= 26) this.zones.shift();
    this.zones.push({ ...z, tick: 0.2 });
  }

  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      if (z.life <= 0) { this.zones.splice(i, 1); continue; }
      const fire = z.kind === "fire";
      if (Math.random() < dt * 9) this.fx.emit(z.x + rand(-z.r, z.r) * 0.8, z.y + rand(-z.r, z.r) * 0.5, rand(-8, 8), fire ? rand(-70, -30) : rand(-20, 20), 0.5, 3.4, fire ? C.fire : C.cyan, 1, 0);
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = fire ? 0.5 : 0.35;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - z.x, (e.y - z.y) / 0.75) < z.r + e.r * 0.6) {
          this.hurtEnemy(e, z.dmg);
          if (!fire) this.status(e, { slow: 0.6 }, false);
        }
      }
    }
  }

  addMat(id: MatId, n: number, x = this.hero.x, y = this.hero.y - 40) {
    const add = n + (this.finale("wisdom") && Math.random() < 0.3 ? 1 : 0);
    const cur = this.bag.mats[id];
    const got = Math.min(MAT_MAX - cur, add);
    if (got <= 0) { this.fx.text(x, y - 30, `${MATS[id].name} 가득`, "#b9b0ff", 18); return; }
    this.bag.mats[id] = cur + got;
    this.fx.text(x, y - 30, `${MATS[id].name} +${got}`, `rgb(${MATS[id].rgb})`, 22);
    this.snd.play("gem", 1.3);
    this.tip("craft", "I 키로 가방을 열고 작업대에 재료를 올리면 방패·회복약·폭탄을 만들어요");
  }

  private spawnNode() {
    const h = this.hero;
    const w = [30, 30, 25, 15 + Math.min(10, this.floor * 1.5)];
    const ids: MatId[] = ["herb", "scrap", "cloth", "dust"];
    let r = rand(0, w[0] + w[1] + w[2] + w[3]);
    let k = 0;
    for (; k < 3; k++) { if ((r -= w[k]) <= 0) break; }
    const id = ids[k];
    const a = rand(0, TAU), d = rand(240, 620);
    const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * 0.72;
    this.nodes.push({ x, y, id, t: 0, prog: 0 });
    this.fx.ring(x, y, 4, 60, 0.5, MATS[id].rgb, 3);
    this.tip("node", "반짝이는 재료가 생겼어요! 가까이 가서 E 키를 꾹 눌러 모아요");
  }

  private collectNode(i: number) {
    const n = this.nodes.splice(i, 1)[0];
    const m = MATS[n.id];
    const amt = n.id === "dust" ? 1 : n.id === "scrap" ? 1 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
    this.fx.burst(n.x, n.y - 8, m.rgb, 20, 300, 0.6, 4);
    this.fx.ring(n.x, n.y, 6, 90, 0.4, m.rgb, 4);
    this.addMat(n.id, amt, n.x, n.y - 20);
    this.nearNode = -1;
  }

  private spawnVendor() {
    const kinds: VendorKind[] = [];
    if (this.canWitch) kinds.push("witch");
    if (this.canSmith) kinds.push("smith");
    if (!kinds.length) { this.vendorT = 120; return; }
    const others = kinds.filter((k) => k !== this.lastVendor);
    const pool = others.length ? others : kinds;
    const kind = !this.lastVendor && kinds.includes("smith") ? "smith" : pool[Math.floor(Math.random() * pool.length)];
    const h = this.hero;
    const a = rand(0, TAU), d = rand(300, 400);
    const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * 0.75;
    this.vendor = { kind, x, y, t: 85, max: 85, offers: [] };
    this.lastVendor = kind;
    this.fx.ring(x, y, 10, 200, 0.7, C.gold, 7);
    this.fx.burst(x, y - 30, C.gold, 30, 380, 0.8, 4);
    this.say(`${VENDOR_NAME[kind]}이 찾아왔어요! 가까이 가서 E 키를 눌러요`, C.gold);
    this.snd.play("bell");
  }

  private updateVendor(dt: number) {
    const v = this.vendor;
    if (!v) {
      this.vendorT -= dt;
      if (this.vendorT <= 0 && !this.cine && this.time < WIN_TIME - 75) this.spawnVendor();
      return;
    }
    if (!this.hold) v.t -= dt;
    if (Math.random() < dt * 6) this.fx.emit(v.x + rand(-30, 30), v.y - rand(20, 120), rand(-8, 8), rand(-30, -12), 1, 3, C.gold, 1, 0);
    if (v.t > 0) return;
    this.fx.burst(v.x, v.y - 40, C.gold, 24, 300, 0.7, 4);
    this.say(`${VENDOR_NAME[v.kind]}이 다음 가게로 떠났어요`, C.cyan);
    this.vendor = null;
    this.vendorT = rand(150, 210);
  }

  private updateDrops(dt: number) {
    const h = this.hero;
    const mr = this.magnetR * 0.6;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      const dx = h.x - d.x, dy = h.y - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < mr || d.vs > 0) {
        d.vs = Math.min(900, d.vs + 1500 * dt);
        d.x += (dx / dist) * d.vs * dt;
        d.y += (dy / dist) * d.vs * dt;
      }
      if (dist < 30) {
        this.addMat(d.id, 1, d.x, d.y);
        this.drops.splice(i, 1);
      } else if (d.t > 40) this.drops.splice(i, 1);
    }
  }

  private updateField(dt: number) {
    const h = this.hero;
    const b = this.bag;
    this.potionCd = Math.max(0, this.potionCd - dt);
    this.bombCd = Math.max(0, this.bombCd - dt);

    this.shroomT -= dt;
    if (this.shroomT <= 0) {
      if (this.shrooms.length < 3) {
        const a = rand(0, TAU), d = rand(280, 520);
        const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * 0.8;
        this.shrooms.push({ x, y, t: rand(0, 6) });
        this.fx.ring(x, y, 6, 90, 0.6, "255,140,230", 4);
      }
      this.shroomT = rand(20, 30);
    }
    this.nodeT -= dt;
    if (this.nodeT <= 0) {
      if (this.nodes.length < 4) this.spawnNode();
      this.nodeT = rand(9, 14);
    }

    this.near = -1;
    let best = 74;
    for (let i = this.shrooms.length - 1; i >= 0; i--) {
      const s = this.shrooms[i];
      s.t += dt;
      const d = Math.hypot(s.x - h.x, s.y - h.y);
      if (d > 1700) { this.shrooms.splice(i, 1); continue; }
      if (d < best) { best = d; this.near = i; }
      if (Math.random() < dt * 4) this.fx.emit(s.x + rand(-18, 18), s.y - rand(10, 40), rand(-8, 8), rand(-36, -14), 0.9, 2.6, "255,150,235", 1, 0);
    }
    this.nearNode = -1;
    let nb = 82;
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      n.t += dt;
      const d = Math.hypot(n.x - h.x, n.y - h.y);
      if (d > 1700 || n.t > 80) { this.nodes.splice(i, 1); continue; }
      if (d < nb) { nb = d; this.nearNode = i; }
      if (Math.random() < dt * 3) this.fx.emit(n.x + rand(-14, 14), n.y - rand(4, 30), rand(-6, 6), rand(-30, -12), 0.8, 2.4, MATS[n.id].rgb, 1, 0);
    }
    this.updateVendor(dt);

    const v = this.vendor;
    const vd = v ? Math.hypot(v.x - h.x, v.y - h.y) : Infinity;
    this.target = vd < 140 ? "vendor" : this.near >= 0 ? "shroom" : this.nearNode >= 0 ? "node" : "";
    const car = this.car;
    if (car && !car.wreck && (car.occ || (this.target === "" && nearCar(car, h)))) this.target = "car";
    const press = this.input.gather;
    this.input.gather = false;
    if (press) {
      if (this.target === "vendor") this.wantMarket = true;
      else if (this.target === "shroom") this.gather(this.near);
      else if (this.target === "car") toggleCar(this);
    }
    if (this.target === "node" && this.input.gatherHold) {
      const n = this.nodes[this.nearNode];
      n.prog += dt / MATS[n.id].hold;
      if (Math.random() < dt * 40) {
        const a = rand(0, TAU);
        this.fx.emit(n.x + Math.cos(a) * 46, n.y - 10 + Math.sin(a) * 30, -Math.cos(a) * 80, -Math.sin(a) * 50, 0.4, 3, MATS[n.id].rgb, 1, 0);
      }
      if (n.prog >= 1) this.collectNode(this.nearNode);
    } else for (const n of this.nodes) if (n.prog > 0) n.prog = Math.max(0, n.prog - dt * 1.6);

    if (this.finale("regen")) {
      this.shieldT -= dt;
      if (this.shieldT <= 0) {
        this.shieldT = 30;
        const max = shieldById(b.shield).max;
        if (b.dur < max) {
          b.dur++;
          this.fx.text(h.x, h.y - 110, `방패 +1  (${b.dur}/${max})`, "#bfa8ff", 22);
          this.fx.ring(h.x, h.y, 10, 120, 0.5, C.violet, 5);
        }
      }
    }
  }

  // 독버섯에서 튀어나오는 몬스터 떼예요. 손님이 캐면 방장 PC가 대신 만들어 줘요.
  spawnPack(cx: number, cy: number) {
    const tb = spawnTable(this.time);
    let sum = 0;
    for (const [, w] of tb) sum += w;
    const n = 8;
    for (let k = 0; k < n; k++) {
      let q = rand(0, sum);
      let type = tb[0][0];
      for (const [t, w] of tb) { if ((q -= w) <= 0) { type = t; break; } }
      const a = (k / n) * TAU;
      const x = cx + Math.cos(a) * 230, y = cy + Math.sin(a) * 170;
      this.spawnEnemy(type, x, y);
      this.fx.burst(x, y, ENEMIES[type].rgb, 5, 180, 0.5, 4);
    }
  }

  private gather(i: number) {
    const s = this.shrooms.splice(i, 1)[0];
    const h = this.hero;
    const f = this.fx;
    const pink = "255,150,235";
    f.burst(s.x, s.y - 10, pink, 22, 320, 0.7, 4);
    f.ring(s.x, s.y, 8, 110, 0.5, pink, 5);
    this.near = -1;
    const r = Math.random();
    if (r < 0.36) {
      const n = 4 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) this.dropGem(s.x + rand(-30, 30), s.y + rand(-30, 10), 3, false, true);
      f.text(s.x, s.y - 50, "캐시 발견!", "#ffe27a", 26);
      this.snd.play("heal");
    } else if (r < 0.65) {
      const gain = Math.round(h.xpNext * rand(0.3, 0.45));
      h.xp += gain;
      f.text(s.x, s.y - 50, `경험치 +${gain}`, "#7ae8ff", 26);
      f.burst(s.x, s.y - 10, C.cyan, 20, 300, 0.6, 4);
      this.snd.play("level");
    } else if (r < 0.84) {
      this.pending++;
      f.flash(C.gold, 0.35);
      f.burst(s.x, s.y - 10, C.gold, 40, 460, 0.9, 5);
      this.say("행운! 스킬 카드를 하나 얻었어요", C.gold);
      this.snd.play("level");
    } else {
      if (this.mp === "guest") this.reqs.push([Math.round(h.x), Math.round(h.y)]);
      else this.spawnPack(h.x, h.y);
      f.flash(C.pink, 0.3);
      f.shake(0.3);
      this.say("독버섯이었어요! 몬스터가 튀어나와요", C.pink);
      this.snd.play("warn");
    }
  }

  private updateCine(dt: number) {
    const c = this.cine!;
    c.t += dt;
    this.cam.x += (c.x - this.cam.x) * Math.min(1, dt * 3.2);
    this.cam.y += (c.y - this.cam.y) * Math.min(1, dt * 3.2);
    if (!c.slam && c.t > 0.7) {
      c.slam = true;
      this.fx.shake(0.9);
      this.fx.flash(C.white, 0.5);
      for (let i = 0; i < 3; i++) this.fx.ring(c.x, c.y, 20, 260 + i * 140, 0.7 + i * 0.15, i % 2 ? C.white : C.red, 8);
      this.snd.play("boom");
      this.rumble(0.8, 420);
    }
    this.fx.update(dt);
    if (c.t >= c.dur) this.cine = null;
  }

  private updateShots(dt: number) {
    const h = this.hero;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.homing > 0) {
        const t = this.nearest(s.x, s.y, 1, 260)[0];
        if (t) {
          const sp = Math.hypot(s.vx, s.vy);
          const cur = Math.atan2(s.vy, s.vx);
          let d = Math.atan2(t.y - s.y, t.x - s.x) - cur;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          const na = cur + clamp(d, -s.homing * dt, s.homing * dt);
          s.vx = Math.cos(na) * sp;
          s.vy = Math.sin(na) * sp;
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (!s.hostile || Math.random() < 0.3) this.fx.emit(s.x, s.y, 0, 0, s.hostile ? 0.25 : 0.28, s.r * 0.5, s.rgb, 0, 0);
      let dead = s.life <= 0;
      if (s.hostile) {
        if (Math.hypot(s.x - h.x, s.y - h.y) < s.r + 12) { this.hurtHero(s.dmg); dead = true; }
      } else {
        for (const e of this.enemies) {
          if (e.dead || s.hits.includes(e)) continue;
          if (Math.abs(e.x - s.x) > e.r + 20 || Math.abs(e.y - s.y) > e.r + 20) continue;
          if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + s.r) {
            s.hits.push(e);
            this.hurtEnemy(e, s.dmg, { kx: s.vx * 0.3, ky: s.vy * 0.3 });
            this.fx.burst(s.x, s.y, s.rgb, 7, 260, 0.3, 3, true);
            this.fx.ring(s.x, s.y, 4, 26, 0.2, s.rgb, 2);
            if (--s.pierce <= 0) { dead = true; break; }
          }
        }
      }
      if (dead) {
        if (!s.hostile) this.fx.burst(s.x, s.y, s.rgb, 4, 120, 0.3, 3);
        this.shots[i] = this.shots[this.shots.length - 1];
        this.shots.pop();
      }
    }
  }

  private explode(x: number, y: number, r: number, dmg: number) {
    const f = this.fx;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < r + e.r) {
        const k = 360 / (d || 1);
        this.hurtEnemy(e, dmg, { kx: (e.x - x) * k, ky: (e.y - y) * k });
      }
    }
    f.ring(x, y, 10, r * 1.15, 0.45, C.fire, 8);
    f.ring(x, y, 6, r * 0.8, 0.35, C.gold, 5);
    f.burst(x, y, C.fire, 40, 420, 0.8, 6);
    f.burst(x, y, C.gold, 24, 520, 0.6, 3, true);
    f.shake(0.35);
    f.flash(C.fire, 0.16);
    this.decals.push({ x, y, r: r * 0.7, life: 6, max: 6, rgb: C.fire });
    if ((this.hero.weapons.meteor || 0) >= 10) this.addZone({ x, y, r: r * 0.75, life: 4.5, max: 4.5, kind: "fire", dmg: 7 + this.hero.lvl * 0.4 });
    this.snd.play("boom");
  }

  private updateStrikes(dt: number) {
    const h = this.hero;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t += dt;
      if (s.kind === "meteor" && s.t > 0.2 && s.t < s.delay) {
        const p = (s.t - 0.2) / (s.delay - 0.2);
        const x = s.x + 420 * (1 - p);
        const y = s.y - 760 * (1 - p);
        this.fx.emit(x, y, rand(-30, 30), rand(-30, 30), 0.5, 7, Math.random() < 0.5 ? C.fire : C.gold, 2, 0);
        this.fx.emit(x, y, rand(-60, 60), rand(-60, 60), 0.3, 4, C.white, 3, 0);
      }
      if (s.t >= s.delay && !s.hit) {
        s.hit = true;
        if (s.kind === "meteor") this.explode(s.x, s.y, s.r, s.dmg);
        else {
          const f = this.fx;
          if (Math.hypot(h.x - s.x, h.y + 30 - s.y) < s.r) this.hurtHero(s.dmg);
          const rgb = s.rgb || C.green;
          f.ring(s.x, s.y, 10, s.r * 1.3, 0.5, rgb, 9);
          f.ring(s.x, s.y, 10, s.r * 0.9, 0.4, C.white, 5);
          f.burst(s.x, s.y, rgb, 40, 500, 0.7, 6);
          f.shake(0.6);
          this.snd.play("boom");
          const n = s.spawn ?? 4;
          for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rand(0, 1); if (this.enemies.length < 420) this.spawnEnemy("slime", s.x + Math.cos(a) * 120, s.y + Math.sin(a) * 90); }
        }
      }
      if (s.t >= s.delay + 0.05) { this.strikes[i] = this.strikes[this.strikes.length - 1]; this.strikes.pop(); }
    }
  }

  private updateWaves(dt: number) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.r += w.speed * dt;
      w.x += (this.hero.x - w.x) * Math.min(1, dt * 5);
      w.y += (this.hero.y - w.y) * Math.min(1, dt * 5);
      for (const e of this.enemies) {
        if (e.dead || w.hits.includes(e)) continue;
        const d = Math.hypot(e.x - w.x, e.y - w.y);
        if (Math.abs(d - w.r) < e.r + 26) {
          w.hits.push(e);
          this.status(e, { slow: 2.4, frozen: w.fin && !e.boss ? 2.4 : 0 });
          if (w.fin && !e.boss) this.fx.burst(e.x, e.y, C.white, 8, 220, 0.5, 3, true);
          const k = 380 / (d || 1);
          this.hurtEnemy(e, w.dmg, { kx: (e.x - w.x) * k, ky: (e.y - w.y) * k });
          this.fx.burst(e.x, e.y, C.ice, 6, 200, 0.5, 3);
        }
      }
      const a = rand(0, TAU);
      this.fx.emit(w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r, rand(-20, 20), rand(-20, 20), 0.6, 3, C.ice, 1, 0);
      if (w.r >= w.max) { this.waves[i] = this.waves[this.waves.length - 1]; this.waves.pop(); }
    }
  }

  private updateGems(dt: number) {
    const h = this.hero;
    this.gemT -= dt;
    if (this.gemT <= 0) this.gemCombo = 0;
    const mr = this.magnetR;
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      g.t += dt;
      const dx = h.x - g.x, dy = h.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (!g.magnet && d < (g.heart ? 60 : mr)) g.magnet = true;
      if (g.magnet) {
        g.vs = Math.min(1100, g.vs + 1800 * dt);
        g.x += (dx / d) * g.vs * dt;
        g.y += (dy / d) * g.vs * dt;
      }
      if (d < 26) {
        if (g.coin) {
          this.addCash(g.v);
          this.gemCombo++;
          this.gemT = 0.45;
          this.snd.play("gem", 1.5 + Math.min(0.6, this.gemCombo * 0.04));
          this.fx.burst(g.x, g.y, C.gold, 4, 160, 0.35, 3);
        } else if (g.heart) {
          h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.25);
          this.fx.text(h.x, h.y - 70, "+회복", "#7dffb0", 22);
          this.fx.burst(h.x, h.y, C.red, 14, 260, 0.6, 4);
          this.snd.play("heal");
        } else {
          h.xp += g.v * this.xpMul;
          this.gemCombo++;
          this.gemT = 0.45;
          this.snd.play("gem", 1 + Math.min(0.9, this.gemCombo * 0.05));
          this.fx.burst(g.x, g.y, g.rgb, 4, 160, 0.35, 3);
        }
        this.gems[i] = this.gems[this.gems.length - 1];
        this.gems.pop();
      }
    }
    this.levelUp();
  }

  private levelUp(fx = true) {
    const h = this.hero;
    while (h.xp >= h.xpNext) {
      h.xp -= h.xpNext;
      h.lvl++;
      h.xpNext = xpFor(h.lvl);
      this.pending++;
      if (fx) this.levelFx();
    }
  }

  syncPerks(p: Record<string, number>) {
    const dh = 12 * ((p.hp || 0) - (this.perks.hp || 0));
    this.perks = { ...p };
    if (!dh) return;
    const h = this.hero;
    h.maxHp = Math.max(20, h.maxHp + dh);
    h.hp = Math.min(h.maxHp, Math.max(1, h.hp + (dh > 0 ? dh : 0)));
  }

  private contact() {
    const h = this.hero;
    if (h.inv > 0 || this.car?.occ) return;
    for (const e of this.enemies) {
      if (e.dead || e.frozen > 0 || e.fly) continue;
      if (Math.hypot(e.x - h.x, e.y - h.y) < e.r * 0.78 + 13) {
        this.hurtHero(e.dmg);
        break;
      }
    }
  }

  // speed 가 2 이상이면 같은 프레임에 전투를 여러 번 돌려요. 안내 글·층 안내·컷신은 원래 속도 그대로예요.
  update(dt: number, speed = 1) {
    const f = this.fx;
    if (this.banner.t > 0) this.banner.t -= dt;
    if (this.floorIntro > 0) this.floorIntro -= dt;
    if (this.duel) { this.stepDuel(dt); return; }
    if (this.state !== "play") {
      this.endT += dt;
      f.update(dt);
      return;
    }
    if (this.cine) {
      this.updateCine(dt);
      return;
    }
    if (this.hitstop > 0) {
      if (this.mp) this.hitstop = 0;
      else {
        this.hitstop -= dt;
        f.update(dt * 0.15);
        return;
      }
    }
    this.hintT = Math.max(0, this.hintT - dt);
    const n = this.floorIntro > 0 ? 1 : Math.max(1, Math.floor(speed));
    for (let i = 0; i < n; i++) {
      this.step(dt);
      if (this.state !== "play" || this.cine || this.hitstop > 0 || this.pending > 0 || this.wantMarket) break;
    }
  }

  private step(dt: number) {
    const f = this.fx;
    const guest = this.mp === "guest";
    const h = this.hero;
    if (this.slowT > 0) this.slowT -= dt;
    this.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if ((this.timers[i].t -= dt) <= 0) { const t = this.timers[i]; this.timers.splice(i, 1); t.fn(); }
    }
    if (this.hold || this.down > 0) {
      const i = this.input;
      i.x = i.y = 0;
      i.dash = i.slash = i.parry = i.potion = i.bomb = i.gather = i.gatherHold = false;
      i.fwd = i.back = i.left = i.right = i.art1 = i.art2 = false;
      h.vx = h.vy = 0;
      h.dashT = 0;
      h.inv = Math.max(h.inv, 0.4);
    }
    const up = this.down <= 0;
    if (up) { this.moveHero(dt); this.combat(dt); } else this.downTick(dt);
    if (this.car) updateCar(this, dt);
    if (!guest) this.tickDots(dt);
    this.updateField(dt);
    if (!guest) {
      while (this.evIdx < EVENTS.length && this.time >= EVENTS[this.evIdx].t) this.runEvent(EVENTS[this.evIdx++]);
      const t = this.time;
      this.acc += dt * (1.7 + (t / 60) * 1.5 + (t > 420 ? ((t - 420) / 60) * 1.4 : 0)) * (1 + 0.5 * (this.coop - 1));
      const cap = Math.min(380, 70 + t * 0.8) * (1 + 0.45 * (this.coop - 1));
      while (this.acc >= 1) { this.acc -= 1; if (this.enemies.length < cap) this.spawnOne(); }
      updateEnemies(this, dt);
    } else this.follow(dt);
    if (this.allies.length) this.tweenAllies(dt);
    if (up) updateWeapons(this, dt);
    this.updateShots(dt);
    this.updateStrikes(dt);
    this.updateWaves(dt);
    this.updateGems(dt);
    this.updateDrops(dt);
    this.updateBombs(dt);
    this.updateZones(dt);
    if (up) this.contact();
    let w = 0;
    for (const e of this.enemies) if (!e.dead) this.enemies[w++] = e;
    this.enemies.length = w;
    for (let i = this.decals.length - 1; i >= 0; i--) if ((this.decals[i].life -= dt) <= 0) this.decals.splice(i, 1);
    for (let i = this.ghosts.length - 1; i >= 0; i--) if ((this.ghosts[i].life -= dt) <= 0) this.ghosts.splice(i, 1);
    const spec = up ? h : this.allies.find((a) => a.down <= 0) || h;
    const car = this.car;
    if (car?.occ && !car.wreck) this.driveCam(car, spec, dt);
    else {
      this.camV.x = this.camV.y = this.zoomV = 0;
      this.lead.x = this.lead.y = 0;
      this.zoom += (1 - this.zoom) * Math.min(1, dt * 4);
      this.cam.x += (spec.x + spec.vx * 0.2 - this.cam.x) * Math.min(1, dt * 7);
      this.cam.y += (spec.y + spec.vy * 0.2 - this.cam.y) * Math.min(1, dt * 7);
    }
    f.update(dt);
    if (!guest && this.time >= WIN_TIME && this.state === "play") this.endFloor();
    if (this.mp === "host" && this.down > 0 && this.state === "play" && this.allies.every((a) => a.down > 0)) this.wipe();
  }

  // 차를 타면 카메라가 용수철처럼 따라가요. 빨리 달릴수록 앞을 더 보고 화면이 넓어져요.
  private driveCam(c: Car, spec: { x: number; y: number }, dt: number) {
    const sp = Math.hypot(c.vx, c.vy);
    const dx = Math.cos(c.ang), dy = Math.sin(c.ang);
    // 앞쪽을 보는 만큼은 천천히 따라가고, 미끄러질 때는 줄여서 차 둘레를 빙글빙글 돌지 않게 해요.
    const k = 1 - 0.65 * c.drift;
    const a = Math.min(1, dt * 2.2);
    const fast = clamp((sp - 840) / 690, 0, 1);
    this.lead.x += (clamp(c.vx * 0.3 + dx * sp * 0.1, -330 - 240 * fast, 330 + 240 * fast) * k - this.lead.x) * a;
    this.lead.y += (clamp(c.vy * 0.3 + dy * sp * 0.1, -190 - 150 * fast, 190 + 150 * fast) * k - this.lead.y) * a;
    const tx = spec.x + this.lead.x;
    const ty = spec.y + this.lead.y;
    const d = this.calm ? 14.8 : 8.6;
    const n = Math.max(1, Math.ceil(dt / 0.025));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.camV.x += ((tx - this.cam.x) * 55 - this.camV.x * d) * h;
      this.camV.y += ((ty - this.cam.y) * 55 - this.camV.y * d) * h;
      this.cam.x += this.camV.x * h;
      this.cam.y += this.camV.y * h;
    }
    const zt = 1 - 0.15 * Math.min(1, sp / 840) - 0.1 * c.boostK - 0.11 * fast - 0.05 * c.heat;
    this.zoomV += ((zt - this.zoom) * 40 - this.zoomV * 8) * dt;
    this.zoom = clamp(this.zoom + this.zoomV * dt, 0.62, 1.1);
  }

  // 카메라를 (x, y) 만큼 밀었다가 되돌아오게 하고, z 만큼 확대했다가 돌아오게 해요.
  kickCam(x: number, y: number, z = 0) {
    if (this.calm) return;
    this.camV.x += x * 13;
    this.camV.y += y * 13;
    this.zoomV += z * 8;
  }

  endFloor() {
    const f = this.fx;
    const h = this.hero;
    if (this.state !== "play") return;
    if (this.mp === "host") this.evs.push({ k: "clear" });
    this.state = this.floor >= MAX_FLOOR ? "won" : "cleared";
    this.endT = 0;
    for (const e of this.enemies) { if (!e.dead) { e.dead = true; f.burst(e.x, e.y, ENEMIES[e.type].rgb, 10, 400, 0.8, 5); } }
    this.shots.length = 0;
    this.strikes.length = 0;
    for (const g of this.gems) {
      if (g.coin) this.addCash(g.v);
      else if (!g.heart) h.xp += g.v * this.xpMul;
    }
    this.gems.length = 0;
    for (const d of this.drops) this.bag.mats[d.id] = Math.min(MAT_MAX, this.bag.mats[d.id] + 1);
    this.drops.length = 0; this.bombs.length = 0; this.zones.length = 0;
    this.vendor = null; this.wantMarket = false;
    this.levelUp(false);
    for (let i = 0; i < 6; i++) f.ring(h.x, h.y, 10, 300 + i * 200, 0.9 + i * 0.2, i % 2 ? C.white : C.gold, 8);
    f.flash(C.white, 0.8);
    f.shake(0.8);
    this.snd.play("win");
  }

  nextFloor() {
    const h = this.hero;
    this.floor = Math.min(MAX_FLOOR, this.floor + 1);
    this.time = 0; this.evIdx = 0; this.acc = 0; this.shroomT = 12; this.bladeAng = 0;
    this.enemies = []; this.shots = []; this.gems = []; this.strikes = []; this.waves = [];
    this.decals = []; this.ghosts = []; this.blades = []; this.timers = [];
    this.shrooms = []; this.arcs = []; this.cine = null; this.near = -1;
    this.clearNet();
    for (const a of this.allies) { a.down = 0; a.seen = false; }
    this.hitstop = 0; this.slowT = 0; this.gemCombo = 0; this.floorCash = 0;
    this.input.slash = false; this.input.parry = false; this.input.gather = false; this.input.gatherHold = false; this.input.potion = false; this.input.bomb = false;
    this.resetField();
    this.vendorT = rand(70, 100); this.lastVendor = "";
    h.hp = h.maxHp; h.inv = 2.5; h.vx = h.vy = 0; h.dashT = 0; h.parryT = 0; h.slashCd = 0;
    this.state = "play";
    this.endT = 0;
    this.floorIntro = FLOOR_INTRO;
    this.banner.t = 0;
    for (const b of this.used) b.length = 0;
    this.used.length = 0;
    this.fx.clear();
  }
}
