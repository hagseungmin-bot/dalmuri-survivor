// 부딪힘과 망가짐이에요: 몬스터·벽에 부딪히기·로드킬·차가 다치고 터지는 일.

import { ENEMIES } from "./data";
import { launchEnemy } from "./fling";
import { C, TAU, clamp, rand } from "./util";
import type { Enemy, World } from "./world";
import { FOOT, HL, HW, MAX_FWD, REPLACE_T, newCar, type Car } from "./car_base";

// 달리다 몬스터와 부딪히는 일이에요. 빠르게 부딪히면 로드킬(밀쳐내고 큰 피해), 느리면 몬스터가 차를 때려요.
export function crash(w: World, c: Car) {
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  for (const e of w.enemies) {
    if (e.dead || c.wreck || e.fly) continue;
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
  const m0 = Math.hypot(c.vx, c.vy) || 1;
  w.kickCam((c.vx / m0) * 70 * sfc, (c.vy / m0) * 70 * sfc, 0.01 * sfc);
  if (!heavy) {
    const s1 = Math.min(1, sfc);
    launchEnemy(e, (c.vx / m0) * 0.8 + nx * 0.5, (c.vy / m0) * 0.8 + ny * 0.5, 640 + 760 * s1, 0.62 + 0.4 * s1, 60 + 60 * s1, 0);
    f.burst(e.x, e.y, C.white, 6, 380, 0.3, 3, true);
    f.burst(e.x, e.y, rgb, 6, 260, 0.35, 4);
    f.shake(0.1 + 0.2 * sfc);
    w.rumble(0.25 + 0.5 * sfc, 100);
    w.snd.play("thump", 0.8 + 0.5 * sfc);
    w.snd.play("launch");
    c.vx *= 0.98;
    c.vy *= 0.98;
    return;
  }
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
  if (!force && (h.inv > 0 || c.air > 0)) return;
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
  c.vx = c.vy = c.gas = c.brake = c.slide = c.sp = c.vf = c.vr = c.beta = 0;
  c.charge = c.drift = c.boost = c.boostK = c.ign = c.jit = 0;
  c.drifting = false;
  c.art = ""; c.artT = 0; c.artLv = 0; c.rocket = 0; c.spinW = 0; c.air = 0; c.airH = 0; c.lock = c.heat = c.beamK = 0; c.beam = null;
  c.rush = c.tapK = 0; c.rushFull = false;
  c.last.fill(null);
  h.x = c.x + rx * 110; h.y = c.y + ry * 110 - FOOT;
  h.vx = h.vy = 0;
  h.inv = Math.max(h.inv, 2.4);
  for (const e of w.enemies) {
    if (e.dead) continue;
    const dx = e.x - c.x, dy = e.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d > 320) continue;
    if (!e.boss && !e.big) {
      launchEnemy(e, dx || 1, dy, 520 + 900 * (1 - d / 320), 0.7 + 0.25 * (1 - d / 320), 80, 1);
      continue;
    }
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

export function wreckTick(w: World, c: Car, dt: number) {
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
  w.say("새 자동차가 도착했어요! 가까이 가서 F", C.cyan);
}
