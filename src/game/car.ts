import carUrl from "../assets/car.png?inline";
import { ENEMIES } from "./data";
import { C, TAU, clamp, mk, rand } from "./util";
import type { Enemy, World } from "./world";

// 빛의 한 판에만 나오는 자동차예요. 그림은 앞(전조등)이 아래를 보는 100×150 도트 그림 그대로예요.
export const CAR_W = 100;
export const CAR_H = 150;
export const CAR_CY = 72.5;
export const CAR_S = 1.15;
export const CAR_HP = 220;
export const MAX_FWD = 660;
export const EXIT_SPEED = 150;
export const REPLACE_T = 28;
const MAX_REV = 230;
const FOOT = 46;
const HL = 61 * CAR_S;
const HW = 34 * CAR_S;
const sc = (a: [number, number][]) => a.map(([f, s]) => [f * CAR_S, s * CAR_S] as [number, number]);
// 앞쪽 끝을 +로 잰 (앞뒤, 좌우) 자리예요. 바퀴는 앞 두 개가 뒷바퀴예요.
export const WHEELS = sc([[-36, -29], [-36, 29], [36, -29], [36, 29]]);
export const LAMPS = sc([[44.5, -22.5], [44.5, 22.5]]);
export const TAILS = sc([[-49.5, -21], [-49.5, 21]]);

interface CarArt { img: HTMLCanvasElement; sil: HTMLCanvasElement; dark: HTMLCanvasElement }
let art: CarArt | null = null;
let started = false;

// 도트 그림을 2배로 키워 두면 어느 각도로 돌려도 가장자리가 깨끗해요.
export function loadCarArt() {
  if (started) return;
  started = true;
  const im = new Image();
  im.onload = () => {
    const base = mk(CAR_W * 2, CAR_H * 2);
    base.g.imageSmoothingEnabled = false;
    base.g.drawImage(im, 0, 0, base.c.width, base.c.height);
    const tint = (color: string) => {
      const t = mk(base.c.width, base.c.height);
      t.g.drawImage(base.c, 0, 0);
      t.g.globalCompositeOperation = "source-in";
      t.g.fillStyle = color;
      t.g.fillRect(0, 0, t.c.width, t.c.height);
      return t.c;
    };
    art = { img: base.c, sil: tint("#fff"), dark: tint("#000") };
  };
  im.src = carUrl;
}
export const carArt = () => art;

export interface Skid { x0: number; y0: number; x1: number; y1: number; life: number; a: number }
export interface Car {
  x: number; y: number; ang: number; vx: number; vy: number;
  steer: number; occ: boolean; wreck: boolean; wreckT: number;
  hp: number; maxHp: number; lamps: boolean;
  gas: number; brake: number; slide: number; sp: number;
  t: number; flash: number; born: number; prune: number;
  combo: number; comboT: number; kills: number;
  skids: Skid[]; last: ({ x: number; y: number } | null)[];
  hits: Map<number, number>; atk: Map<number, number>;
}

export function newCar(x: number, y: number, ang: number): Car {
  return {
    x, y, ang, vx: 0, vy: 0, steer: 0, occ: false, wreck: false, wreckT: 0, hp: CAR_HP, maxHp: CAR_HP, lamps: true,
    gas: 0, brake: 0, slide: 0, sp: 0, t: 0, flash: 0, born: 1, prune: 2, combo: 0, comboT: 0, kills: 0,
    skids: [], last: [null, null, null, null], hits: new Map(), atk: new Map(),
  };
}

// 한 판을 시작할 때 주인공 바로 앞(오른쪽)에 세워 둬요. 전조등이 주인공을 비춰요.
export function startCar(w: World) {
  const h = w.hero;
  w.car = newCar(h.x + 300, h.y + FOOT - 8, Math.PI + 0.18);
}

// 차 기준 (앞뒤 f, 좌우 s) 자리를 화면 자리로 바꿔요.
export function carPt(c: Car, f: number, s: number) {
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  return { x: c.x + cs * f - sn * s, y: c.y + sn * f + cs * s };
}

// 몸통(직사각형)까지의 거리예요. 몸통 안이면 0이에요.
export function carGap(c: Car, px: number, py: number) {
  const dx = px - c.x, dy = py - c.y;
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  const lf = dx * cs + dy * sn, ls = -dx * sn + dy * cs;
  return Math.hypot(Math.max(Math.abs(lf) - HL, 0), Math.max(Math.abs(ls) - HW, 0));
}

// 주인공의 발밑이 차 가까이에 있나요?
export function nearCar(c: Car, h: { x: number; y: number }) {
  return carGap(c, h.x, h.y + FOOT) < 62;
}

export function toggleCar(w: World) {
  const c = w.car;
  if (!c || c.wreck) return;
  const h = w.hero;
  if (c.occ) {
    if (Math.hypot(c.vx, c.vy) > EXIT_SPEED) { w.hint("달리는 중에는 내릴 수 없어요. 속도를 줄여 주세요", C.pink); return; }
    const rx = -Math.sin(c.ang), ry = Math.cos(c.ang);
    const side = HW + 40;
    const crowd = (s: number) => {
      let n = 0;
      for (const e of w.enemies) if (!e.dead && Math.hypot(e.x - (c.x + rx * s), e.y - (c.y + ry * s)) < 80) n++;
      return n;
    };
    const s = crowd(side) <= crowd(-side) ? side : -side;
    c.occ = false;
    h.x = c.x + rx * s; h.y = c.y + ry * s - FOOT;
    h.vx = h.vy = 0;
    h.face = rx * s >= 0 ? 1 : -1;
    h.inv = Math.max(h.inv, 0.6);
    w.snd.play("door");
  } else {
    if (!nearCar(c, h)) return;
    c.occ = true;
    h.x = c.x; h.y = c.y; h.vx = c.vx; h.vy = c.vy;
    h.dashT = 0;
    for (const n of w.nodes) n.prog = 0;
    w.snd.play("door");
    w.snd.play("ignite");
  }
  w.fx.ring(c.x, c.y, 24, 150, 0.35, C.white, 4);
}

export function updateCar(w: World, dt: number) {
  const c = w.car;
  if (!c) return;
  c.t += dt;
  c.born = Math.min(1, c.born + dt * 2.2);
  c.flash = Math.max(0, c.flash - dt * 4);
  if ((c.comboT -= dt) <= 0) c.combo = 0;
  let gone = 0;
  for (const s of c.skids) if ((s.life -= dt) <= 0) gone++;
  if (gone) c.skids.splice(0, gone);
  if (c.wreck) { wreckTick(w, c, dt); return; }
  drive(w, c, dt);
  if (c.occ) crash(w, c);
  wear(w, c, dt);
  if ((c.prune -= dt) <= 0) {
    c.prune = 2;
    for (const m of [c.hits, c.atk]) if (m.size > 200) for (const [k, v] of m) if (v < c.t) m.delete(k);
  }
}

function drive(w: World, c: Car, dt: number) {
  const h = w.hero;
  const inp = w.input;
  let up = 0, steerIn = 0, hb = false;
  if (c.occ) {
    up = clamp(-inp.y, -1, 1);
    steerIn = clamp(inp.x, -1, 1);
    hb = inp.dash;
  }
  c.steer += (steerIn - c.steer) * Math.min(1, dt * 8);
  let cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  let vf = c.vx * cs + c.vy * sn;
  const sf = clamp(Math.abs(vf) / MAX_FWD, 0, 1);
  const bite = clamp(Math.abs(vf) / 150, 0, 1);
  c.ang += c.steer * (hb ? 3.6 : 2.7) * (1 - 0.42 * sf) * bite * (vf >= 0 ? 1 : -1) * dt;
  c.ang = Math.atan2(Math.sin(c.ang), Math.cos(c.ang));
  cs = Math.cos(c.ang); sn = Math.sin(c.ang);
  vf = c.vx * cs + c.vy * sn;
  let vr = -c.vx * sn + c.vy * cs;
  const slip = Math.abs(vr);
  let brk = 0;
  if (up > 0.05) {
    if (vf < -25) brk = up;
    else vf += up * 640 * (1 - Math.pow(clamp(vf / MAX_FWD, 0, 1), 1.6)) * dt;
  } else if (up < -0.05) {
    if (vf > 25) brk = -up;
    else vf += up * 330 * (1 - clamp(-vf / MAX_REV, 0, 1)) * dt;
  }
  if (brk > 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1300 * brk * dt);
  if (hb) vf *= Math.exp(-0.75 * dt);
  const roll = !c.occ ? 600 : Math.abs(up) < 0.05 ? 55 + Math.abs(vf) * 0.4 : Math.abs(vf) * 0.05;
  vf -= Math.sign(vf) * Math.min(Math.abs(vf), roll * dt);
  vr *= Math.exp(-(!c.occ ? 7 : hb ? 1.1 : 8 - 4.5 * Math.abs(c.steer) * sf) * dt);
  c.vx = cs * vf - sn * vr;
  c.vy = sn * vf + cs * vr;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.sp = Math.hypot(c.vx, c.vy) / MAX_FWD;
  const k = Math.min(1, dt * 7);
  c.gas += ((c.occ && up > 0.05 ? up : 0) - c.gas) * k;
  c.brake += ((c.occ && (brk > 0 || hb || up < -0.05) ? 1 : 0) - c.brake) * Math.min(1, dt * 14);
  const skid = c.occ && ((slip > 95 && Math.abs(vf) > 90) || (brk > 0.4 && Math.abs(vf) > 240) || (hb && Math.abs(vf) > 130));
  const want = skid ? clamp(0.35 + slip / 300 + (brk > 0.4 ? 0.3 : 0), 0, 1) : 0;
  c.slide += (want - c.slide) * Math.min(1, dt * 10);
  if (skid) marks(w, c, cs, sn, hb || brk > 0.4);
  else c.last.fill(null);
  if (c.occ) {
    h.x = c.x; h.y = c.y; h.vx = c.vx; h.vy = c.vy;
    if (Math.abs(vf) > 30) h.face = cs >= 0 ? 1 : -1;
  }
}

// 다치면 보닛에서 연기가 나고, 많이 다치면 불꽃이 나요. 빨리 달리면 뒷바퀴에서 먼지가 일어요.
function wear(w: World, c: Car, dt: number) {
  const f = w.fx;
  const k = c.hp / c.maxHp;
  if (k < 0.5 && Math.random() < dt * (1 - k) * 46) {
    const p = carPt(c, 38 * CAR_S, rand(-16, 16));
    f.emit(p.x, p.y, rand(-20, 20) + c.vx * 0.2, rand(-70, -34) + c.vy * 0.2, rand(0.7, 1.3), rand(6, 12), k < 0.25 ? C.orange : "130,130,165", 1.2, 0);
    if (k < 0.25 && Math.random() < 0.5) f.emit(p.x, p.y, rand(-24, 24), rand(-90, -50), rand(0.3, 0.6), rand(4, 8), C.fire, 1, 0);
  }
  if (c.occ && c.sp > 0.2 && Math.random() < dt * 34 * c.sp) {
    const [wf, ws] = WHEELS[Math.random() < 0.5 ? 0 : 1];
    const p = carPt(c, wf, ws);
    f.emit(p.x, p.y, rand(-30, 30) - c.vx * 0.12, rand(-30, 30) - c.vy * 0.12, rand(0.3, 0.6), rand(4, 8), "120,105,190", 2, 0);
  }
}

function marks(w: World, c: Car, cs: number, sn: number, all: boolean) {
  const a = 0.4 + 0.5 * c.slide;
  for (let i = 0; i < (all ? 4 : 2); i++) {
    const [f, s] = WHEELS[i];
    const px = c.x + cs * f - sn * s, py = c.y + sn * f + cs * s;
    const p = c.last[i];
    if (p) {
      if (Math.hypot(px - p.x, py - p.y) < 5) continue;
      c.skids.push({ x0: p.x, y0: p.y, x1: px, y1: py, life: 18, a });
    }
    c.last[i] = { x: px, y: py };
    if (Math.random() < 0.5) w.fx.emit(px, py, rand(-26, 26) - c.vx * 0.06, rand(-26, 26) - c.vy * 0.06, rand(0.35, 0.7), rand(5, 8), "170,170,205", 2.2, 0);
  }
  if (c.skids.length > 560) c.skids.splice(0, c.skids.length - 520);
}

// 달리다 몬스터와 부딪히는 일이에요. 빠르게 부딪히면 로드킬(밀쳐내고 큰 피해), 느리면 몬스터가 차를 때려요.
function crash(w: World, c: Car) {
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  for (const e of w.enemies) {
    if (e.dead || c.wreck) continue;
    const dx = e.x - c.x, dy = e.y + e.r * 0.7 - c.y;
    if (dx > 170 || dx < -170 || dy > 170 || dy < -170) continue;
    const lf = dx * cs + dy * sn, ls = -dx * sn + dy * cs;
    const nf = lf - clamp(lf, -HL, HL), ns = ls - clamp(ls, -HW, HW);
    const d = Math.hypot(nf, ns);
    const reach = e.r * 0.85;
    if (d >= reach) continue;
    let nx: number, ny: number;
    if (d < 0.5) {
      const m = Math.hypot(dx, dy) || 1;
      nx = dx / m; ny = dy / m;
    } else {
      nx = (cs * nf - sn * ns) / d; ny = (sn * nf + cs * ns) / d;
    }
    const pen = reach - d;
    const closing = c.vx * nx + c.vy * ny;
    if (closing > 70 && (c.hits.get(e.id) ?? 0) <= c.t) {
      roadkill(w, c, e, nx, ny, pen, closing);
      continue;
    }
    if (e.boss) { c.x -= nx * pen; c.y -= ny * pen; } else { e.x += nx * pen; e.y += ny * pen; }
    if (closing <= 70 && (c.atk.get(e.id) ?? 0) <= c.t) {
      c.atk.set(e.id, c.t + 0.9);
      hurtCar(w, e.dmg * 0.55);
    }
  }
}

function roadkill(w: World, c: Car, e: Enemy, nx: number, ny: number, pen: number, closing: number) {
  c.hits.set(e.id, c.t + 0.4);
  const sfc = clamp(closing / MAX_FWD, 0.12, 1);
  const heavy = e.boss || e.big;
  const part = e.boss ? 0.07 : e.big ? 0.5 : 1;
  const f = w.fx;
  const rgb = ENEMIES[e.type].rgb;
  w.hurtEnemy(e, e.maxHp * (0.3 + sfc * 0.95) * part);
  f.burst(e.x, e.y, C.white, 6, 380, 0.3, 3, true);
  f.shake(0.1 + 0.2 * sfc);
  w.rumble(0.25 + 0.5 * sfc, 100);
  w.snd.play("thump", 0.8 + 0.5 * sfc);
  if (e.dead) {
    c.kills++;
    c.combo = c.comboT > 0 ? c.combo + 1 : 1;
    c.comboT = 2.4;
    w.decals.push({ x: e.x, y: e.y, r: e.r * 1.7, life: 7, max: 7, rgb });
    f.burst(e.x, e.y, rgb, 10, 420, 0.5, 5);
    if (c.combo >= 2 && (c.combo < 6 || c.combo % 3 === 0)) f.text(c.x, c.y - 120, `로드킬 x${c.combo}`, "#ffe27a", 26 + Math.min(14, c.combo * 1.5));
  } else {
    const m = Math.hypot(c.vx, c.vy) || 1;
    const kx = (c.vx / m) * 0.65 + nx * 0.6, ky = (c.vy / m) * 0.65 + ny * 0.6;
    const km = Math.hypot(kx, ky) || 1;
    const kb = (420 + 800 * sfc) * (e.boss ? 0.1 : e.big ? 0.5 : 1);
    e.kx = (kx / km) * kb;
    e.ky = (ky / km) * kb;
    e.slow = Math.max(e.slow, 0.7);
  }
  const drag = e.boss ? 0.3 : e.big ? 0.14 : 0.02;
  c.vx *= 1 - drag;
  c.vy *= 1 - drag;
  if (heavy && !e.dead) { c.x -= nx * pen * 0.7; c.y -= ny * pen * 0.7; }
  if (heavy) hurtCar(w, (e.boss ? 16 : 6) * sfc, true);
}

export function hurtCar(w: World, dmg: number, force = false) {
  const c = w.car;
  if (!c || c.wreck || !c.occ) return;
  const h = w.hero;
  if (!force && h.inv > 0) return;
  c.hp -= dmg;
  c.flash = 1;
  if (!force) h.inv = 0.4;
  const f = w.fx;
  f.burst(c.x, c.y, C.gold, 8, 360, 0.35, 3, true);
  f.shake(0.35);
  f.text(c.x, c.y - 90, `-${Math.round(dmg)}`, "#ffb066", 24);
  w.rumble(Math.min(1, 0.35 + dmg / 50), 200);
  w.snd.play("clank");
  if (c.hp <= 0) explode(w, c);
}

function explode(w: World, c: Car) {
  const h = w.hero;
  const f = w.fx;
  const rx = -Math.sin(c.ang), ry = Math.cos(c.ang);
  c.hp = 0; c.wreck = true; c.wreckT = 0; c.occ = false;
  c.vx = c.vy = c.gas = c.brake = c.slide = c.sp = 0;
  c.last.fill(null);
  h.x = c.x + rx * 110; h.y = c.y + ry * 110 - FOOT;
  h.vx = h.vy = 0;
  h.inv = Math.max(h.inv, 2.4);
  for (const e of w.enemies) {
    if (e.dead) continue;
    const dx = e.x - c.x, dy = e.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d > 320) continue;
    w.hurtEnemy(e, e.maxHp * (e.boss ? 0.05 : e.big ? 0.4 : 0.9));
    if (e.dead) continue;
    const k = 900 * (1 - d / 440) * (e.boss ? 0.1 : e.big ? 0.5 : 1);
    e.kx = (dx / (d || 1)) * k;
    e.ky = (dy / (d || 1)) * k;
  }
  f.burst(c.x, c.y, C.fire, 80, 760, 1, 7);
  f.burst(c.x, c.y, C.white, 30, 520, 0.4, 4, true);
  for (let i = 0; i < 4; i++) f.ring(c.x, c.y, 10, 200 + i * 110, 0.5 + i * 0.12, i % 2 ? C.white : C.fire, 7);
  f.flash(C.white, 0.6);
  f.shake(0.9);
  w.rumble(1, 450);
  w.snd.play("boom");
  w.say("자동차가 부서졌어요! 곧 새 차가 도착해요", C.fire);
}

function wreckTick(w: World, c: Car, dt: number) {
  c.wreckT += dt;
  if (c.wreckT < 9 && Math.random() < dt * 26) {
    const a = rand(0, TAU), r = rand(0, 42);
    w.fx.emit(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, rand(-14, 14), rand(-90, -40), rand(0.5, 0.9), rand(5, 9), Math.random() < 0.6 ? C.fire : C.orange, 1, 0);
  }
  if (c.wreckT < REPLACE_T) return;
  const h = w.hero;
  const a = rand(0, TAU);
  const n = newCar(h.x + Math.cos(a) * 340, h.y + Math.sin(a) * 260, a + Math.PI + rand(-0.25, 0.25));
  n.born = 0;
  w.car = n;
  w.fx.ring(n.x, n.y, 20, 260, 0.6, C.cyan, 6);
  w.fx.burst(n.x, n.y, C.cyan, 30, 420, 0.6, 4);
  w.snd.play("door");
  w.say("새 자동차가 도착했어요! 가까이 가서 E", C.cyan);
}
