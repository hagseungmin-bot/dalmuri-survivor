// 몬스터가 맞고 죽는 부분이에요: 몬스터 만들기·피해·상태 이상·처치·보상·접촉.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { ENEMIES, type EnemyType } from "./data";
import { MAT_IDS } from "./craft";
import { C, TAU, clamp, rand } from "./util";
import { floorDmgMul, floorHpMul, type Enemy } from "./world_rules";
import type { World } from "./world";

export function spawnEnemy(this: World, type: EnemyType, x: number, y: number, hpMul = 1) {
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

export function hurtEnemy(this: World, e: Enemy, base: number, o: { kx?: number; ky?: number } = {}) {
  if (e.dead) return;
  const crit = Math.random() < this.critP;
  const dmg = base * this.dmgMul * (crit ? 2 : 1);
  this.land(e, dmg, o.kx || 0, o.ky || 0, crit);
}

// 한 번 맞은 모습을 보여 줘요. 손님은 방장에게 알리기만 하고, 쓰러지는 건 방장이 정해요.
export function land(this: World, e: Enemy, dmg: number, kx: number, ky: number, crit: boolean) {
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
export function status(this: World, e: Enemy, s: { burn?: number; burnD?: number; poi?: number; poiD?: number; slow?: number; frozen?: number }, report = true) {
  if (s.burn !== undefined) { e.burn = s.burn; e.burnD = s.burnD ?? 0; }
  if (s.poi !== undefined) { e.poi = s.poi; e.poiD = s.poiD ?? 0; }
  if (s.slow) e.slow = Math.max(e.slow, s.slow);
  if (s.frozen) e.frozen = s.frozen;
  if (report && this.mp === "guest") this.stat.push([e.id, s.burn ?? -1, s.burnD ?? 0, s.poi ?? -1, s.poiD ?? 0, s.slow ?? 0, s.frozen ?? 0]);
}

export function kill(this: World, e: Enemy) {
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
export function killFx(this: World, e: Pick<Enemy, "type" | "x" | "y" | "r" | "boss">) {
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
export function reward(this: World, x: number, y: number, g: number[][], m: number[][]) {
  const h = this.hero;
  if (this.down > 0 || Math.hypot(h.x - x, h.y - y) > 1500) return;
  h.kills++;
  for (const d of g) this.addGem(d[0], d[1], d[2], !!d[3], !!d[4]);
  for (const d of m) this.putMat(d[0], d[1], MAT_IDS[d[2]]);
}

export function shatter(this: World, e: Enemy) {
  const f = this.fx;
  e.frozen = 0;
  f.burst(e.x, e.y, C.ice, 18, 420, 0.6, 4);
  f.ring(e.x, e.y, 6, 90, 0.35, C.ice, 5);
  if (this.shots.length > 300) return;
  const n = 8;
  const off = rand(0, TAU);
  for (let i = 0; i < n; i++) this.shoot(e.x, e.y, off + (i / n) * TAU, 16 + this.hero.lvl * 0.5, 2, { rgb: C.ice, homing: 0, speed: 520, r: 8, life: 0.7 });
}

export function tickDots(this: World, dt: number) {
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

export function contact(this: World) {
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
