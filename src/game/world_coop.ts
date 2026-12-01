// 멀티플레이 판 준비와 협동 규칙이에요: 방 사람들 세팅·쓰러짐과 일어남·동료 따라가기.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { C, rand } from "./util";
import { REVIVE_TIME } from "./world_rules";
import type { World } from "./world";

// 멀티플레이 판을 준비해요(reset 다음에 불러요). players 는 방에 모인 사람들이에요.
export function setupMulti(this: World, role: "host" | "guest", me: number, players: { slot: number; name: string }[]) {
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

export function endMulti(this: World) {
  this.mp = "";
  this.duel = null;
  this.meSlot = 0;
  this.meName = "";
  this.coop = 1;
  this.allies = [];
  this.clearNet();
}

export function clearNet(this: World) {
  this.down = 0;
  this.hold = false;
  this.evs = []; this.hits = []; this.viz = []; this.stat = []; this.reqs = []; this.allyArcs = [];
  this.dstrikes = []; this.dev = [];
  this.mirror.clear();
  this.rec = null;
}

// 몬스터가 쫓아갈 수 있는 사람들(서 있는 사람만)이에요.
export function heroes(this: World): { x: number; y: number; vx: number; vy: number }[] {
  const h = this.hero;
  if (!this.allies.length) return [h];
  const out: { x: number; y: number; vx: number; vy: number }[] = this.down > 0 ? [] : [h];
  for (const a of this.allies) if (a.down <= 0) out.push(a);
  return out.length ? out : [h];
}

export function focus(this: World) {
  const hs = this.heroes();
  return hs.length === 1 ? hs[0] : hs[Math.floor(Math.random() * hs.length)];
}

export function goDown(this: World) {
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

export function downTick(this: World, dt: number) {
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
export function wipe(this: World) {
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

export function tweenAllies(this: World, dt: number) {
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
export function follow(this: World, dt: number) {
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
