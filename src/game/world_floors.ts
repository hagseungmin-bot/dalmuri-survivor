// 한 판의 진행이에요: 몬스터 등장·층 이벤트(보스)·보스 컷신·층 끝과 다음 층·하던 판 저장/복원.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { ENEMIES, spawnTable, type EnemyType } from "./data";
import { MATS, MAT_MAX, cleanBag, type MatId } from "./craft";
import { swordById } from "./shop";
import { C, TAU, clamp, rand } from "./util";
import { BOSS_INTRO, EVENTS, FLOOR_INTRO, MAX_FLOOR, RUN_VERSION, isPt, known, num, type RunSave } from "./world_rules";
import type { World } from "./world";

export function spawnOne(this: World) {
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

export function runEvent(this: World, ev: (typeof EVENTS)[number]) {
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

export function serialize(this: World): RunSave {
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

export function restore(this: World, s: RunSave) {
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

// 독버섯에서 튀어나오는 몬스터 떼예요. 손님이 캐면 방장 PC가 대신 만들어 줘요.
export function spawnPack(this: World, cx: number, cy: number) {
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

export function updateCine(this: World, dt: number) {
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

export function endFloor(this: World) {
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

export function nextFloor(this: World) {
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
