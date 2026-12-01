// 멀티플레이 동기화예요: 내 모습 보내기·동료 받기·방장이 손님에게 장면 보내기·받은 장면 적용.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { ENEMIES, type EnemyType } from "./data";
import type { Msg } from "./net";
import { C, TAU, rand } from "./util";
import { ETYPES, type Enemy, type Ev, type HitRep } from "./world_rules";
import type { World } from "./world";

// 내 모습을 숫자 몇 개로 줄여요.
export function me(this: World): number[] {
  const h = this.hero;
  return [
    Math.round(h.x), Math.round(h.y), Math.round(h.vx), Math.round(h.vy), h.face, Math.round(h.hp), Math.round(h.maxHp), h.lvl, h.kills,
    Math.ceil(this.down), h.parryT > 0 ? 1 : this.duel && this.duel.stun > 0 ? 2 : 0, h.inv > 0 && h.dashT <= 0 ? 1 : 0, h.dashT > 0 ? 1 : 0, this.bag.maker ? 1 : 0,
  ];
}

export function setAlly(this: World, slot: number, v: number[]) {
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
export function snapFor(this: World, slot: number, known: Set<number>): Msg {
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
export function applySnap(this: World, m: Msg) {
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
export function applyEv(this: World, ev: Ev) {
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
export function addViz(this: World, slot: number, list: Ev[], relay = false) {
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
export function applyHits(this: World, list: HitRep[], stats: number[][]) {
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
