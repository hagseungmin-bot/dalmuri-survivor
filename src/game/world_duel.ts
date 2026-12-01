// 서로 대전이에요: 경기장·카운트다운·베기·패링·피해·줄어드는 경기장·한 판 승패.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { SWORDS } from "./shop";
import { ALLY_RGB, C, TAU } from "./util";
import { ARENA, DUEL_BODY, DUEL_COUNT, DUEL_DMG, DUEL_HP, DUEL_SLASH_CD, DUEL_STUN, DUEL_WINDUP, ZONE_DPS, inArena, zoneScale, type Ally, type DuelStrike } from "./world_rules";
import type { World } from "./world";

export function setupDuel(this: World, role: "host" | "guest", me: number, players: { slot: number; name: string }[]) {
  this.setupMulti(role, me, players);
  this.duel = { ph: "count", rd: 0, cnt: DUEL_COUNT, ft: 0, stun: 0, mute: 0, wins: {}, win: -2, order: players.map((p) => p.slot).sort((a, b) => a - b), zoneT: 0, over: false };
  this.floorIntro = 0;
  this.hero.maxHp = this.hero.hp = DUEL_HP;
  this.cam = { x: 0, y: 0 };
  this.dstrikes = [];
  this.dev = [];
}

// 자리는 모인 사람 수에 맞춰 경기장 안쪽 고리에 고르게 정해요.
export function duelSpawn(this: World, slot: number) {
  const d = this.duel!;
  const n = d.order.length;
  const i = Math.max(0, d.order.indexOf(slot));
  const ang = n === 2 ? (i === 0 ? Math.PI : 0) : -Math.PI / 2 + (i * TAU) / n + (n === 4 ? Math.PI / 4 : 0);
  return { x: Math.round(ARENA.cx + ARENA.a * 0.55 * Math.cos(ang)), y: Math.round(ARENA.cy + ARENA.b * 0.55 * Math.sin(ang)) };
}

// 새 판을 시작해요: 모두 제자리에서 체력을 채우고 숫자를 세요.
export function duelRound(this: World, rd: number, wins: Record<number, number>, order?: number[]) {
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

export function duelFight(this: World) {
  const d = this.duel;
  if (!d) return;
  d.ph = "fight"; d.ft = 0; d.cnt = 0;
  this.hero.inv = 0;
  this.fx.ring(this.hero.x, this.hero.y, 10, 260, 0.5, C.gold, 6);
  this.snd.play("warn");
}

export function duelEnd(this: World, win: number, wins: Record<number, number>, over = false) {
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
export function duelAlive(this: World): number[] {
  const out: number[] = [];
  if (this.down <= 0) out.push(this.meSlot);
  for (const a of this.allies) if (a.down <= 0 && a.hp > 0) out.push(a.slot);
  return out;
}

export function duelHp(this: World, slot: number) {
  if (slot === this.meSlot) return this.hero.hp;
  return this.allies.find((a) => a.slot === slot)?.hp ?? 0;
}

export function keepInArena(this: World) {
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

export function stepDuel(this: World, dt: number) {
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

export function duelSlash(this: World) {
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
export function duelArc(this: World, al: Ally, a: number, half: number, R: number, wind: number) {
  const d = this.duel;
  if (!d || d.ph !== "fight" || this.dstrikes.length > 12) return;
  this.dstrikes.push({ x: al.x, y: al.y, a, half, R, t: 0, max: wind, rgb: ALLY_RGB[al.ci % ALLY_RGB.length], from: al.slot });
}

export function duelLand(this: World, s: DuelStrike) {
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

export function duelKO(this: World) {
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
export function duelEvent(this: World, from: number, ev: (string | number)[]) {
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
