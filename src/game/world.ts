// World 는 한 판의 모든 상태(주인공·몬스터·탄·재료·멀티 정보…)를 가진 덩어리예요.
// 여기에는 칸(필드)·생성자·공용 도우미만 있고, 메서드는 주제별 world_*.ts 로 나뉘어 있어요.
// 어디에 무엇이 있는지는 docs/코드-지도.md 를 봐요.

import type { Sound } from "./audio";
import { updateEnemies } from "./ai";
import { updateCar, type Car } from "./car";
import type { Card } from "./data";
import type { Fx } from "./fx";
import { newBag, type Bag, type VendorKind } from "./craft";
import { SWORDS, type Sword } from "./shop";
import { C, clamp, mixin, rand } from "./util";
import { updateWeapons } from "./weapons";
import { EVENTS, FLOOR_INTRO, MAKER_PARRY_CD, MAKER_PARRY_TIME, PARRY_CD, PARRY_TIME, WIN_TIME, xpFor, type Ally, type Arc, type Bomb, type Cine, type Decal, type Duel, type DuelStrike, type Enemy, type Ev, type Gem, type Ghost, type HeroState, type HitRep, type MatDrop, type MatNode, type Shot, type Shroom, type Strike, type Vendor, type Wave, type Zone } from "./world_rules";
import * as floors from "./world_floors";
import * as foes from "./world_foes";
import * as cards from "./world_cards";
import * as hero from "./world_hero";
import * as gather from "./world_gather";
import * as shots from "./world_shots";
import * as coop from "./world_coop";
import * as sync from "./world_sync";
import * as duel from "./world_duel";

export * from "./world_rules";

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
  input = { x: 0, y: 0, fwd: false, back: false, left: false, right: false, art1: false, art2: false, dash: false, slash: false, parry: false, gather: false, gatherHold: false, potion: false, bomb: false, taps: 0, aim: false, ax: 0, ay: 0 };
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

  resetField() {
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

  // 방장이 외치는 안내예요. 손님 화면에도 같이 떠요.
  shout(text: string, rgb = C.gold, warn = false) {
    this.say(text, rgb);
    if (this.mp === "host") this.evs.push({ k: "say", s: text, c: rgb, w: warn ? 1 : 0 });
  }

  get hpCoop() { return 1 + 0.4 * (this.coop - 1); }

  get rerollCost() { return 10 + 5 * this.hero.rerolls; }

  get parryDur() { return (this.bag.maker ? MAKER_PARRY_TIME : PARRY_TIME) + 0.04 * (this.perks.parry || 0); }
  get parryCdMax() { return this.bag.maker ? MAKER_PARRY_CD : PARRY_CD; }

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

  step(dt: number) {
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
  driveCam(c: Car, spec: { x: number; y: number }, dt: number) {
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
}

// World 의 메서드는 주제별 파일에 나뉘어 있어요(docs/코드-지도.md). 새 파일을 만들면 아래 두 곳에 같이 적어요.
type FloorsPart = typeof floors;
type FoesPart = typeof foes;
type CardsPart = typeof cards;
type HeroPart = typeof hero;
type GatherPart = typeof gather;
type ShotsPart = typeof shots;
type CoopPart = typeof coop;
type SyncPart = typeof sync;
type DuelPart = typeof duel;
export interface World extends FloorsPart, FoesPart, CardsPart, HeroPart, GatherPart, ShotsPart, CoopPart, SyncPart, DuelPart {}
mixin(World, floors, foes, cards, hero, gather, shots, coop, sync, duel);
