import { ENEMIES } from "./data";
import { C, clamp, rand } from "./util";
import type { Enemy, World } from "./world";

// 차에 치인 작은 몬스터는 바로 쓰러지지 않고 멀리 날아가요.
// 날아가는 동안 다른 몬스터를 볼링처럼 치고, 내려앉을 때 쓰러져요.
export interface Fly { t: number; dur: number; vx: number; vy: number; v0: number; peak: number; spin: number; gen: number; hit: number[] }

export function launchEnemy(e: Enemy, dx: number, dy: number, v0: number, dur: number, peak: number, gen: number) {
  const m = Math.hypot(dx, dy) || 1;
  e.fly = { t: 0, dur, vx: (dx / m) * v0, vy: (dy / m) * v0, v0, peak, spin: (Math.random() < 0.5 ? -1 : 1) * rand(9, 16), gen, hit: [e.id] };
  e.kx = 0;
  e.ky = 0;
  e.frozen = 0;
  e.face = dx >= 0 ? 1 : -1;
}

export function flyHeight(f: Fly) {
  const u = clamp(f.t / f.dur, 0, 1);
  return 4 * f.peak * u * (1 - u);
}

export function flyStep(w: World, e: Enemy, dt: number) {
  const f = e.fly!;
  f.t += dt;
  const d = Math.exp(-0.5 * dt);
  f.vx *= d;
  f.vy *= d;
  e.x += f.vx * dt;
  e.y += f.vy * dt;
  const sp = Math.hypot(f.vx, f.vy);
  if (Math.random() < dt * 40) {
    w.fx.emit(e.x, e.y - flyHeight(f), -f.vx * 0.1 + rand(-40, 40), -f.vy * 0.1 + rand(-40, 40), rand(0.15, 0.3), rand(3, 5), ENEMIES[e.type].rgb, 2, 0, true);
  }
  if (sp > 240) bowl(w, e, f, sp);
  if (e.fly && f.t >= f.dur) land(w, e);
}

function bowl(w: World, e: Enemy, f: Fly, sp: number) {
  for (const o of w.enemies) {
    if (o === e || o.dead || o.fly) continue;
    const reach = (e.r + o.r) * 0.9;
    const dx = o.x - e.x, dy = o.y - e.y;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const d = Math.hypot(dx, dy);
    if (d > reach || f.hit.includes(o.id)) continue;
    if (f.hit.length < 40) f.hit.push(o.id);
    strike(w, e, f, o, dx / (d || 1), dy / (d || 1), sp);
    if (!e.fly) return;
  }
}

function strike(w: World, e: Enemy, f: Fly, o: Enemy, nx: number, ny: number, sp: number) {
  const k = clamp(sp / f.v0, 0.35, 1.3);
  const m = Math.hypot(f.vx, f.vy) || 1;
  const dirx = (f.vx / m) * 0.7 + nx * 0.6;
  const diry = (f.vy / m) * 0.7 + ny * 0.6;
  const x = (e.x + o.x) / 2, y = (e.y + o.y) / 2;
  const fx = w.fx;
  fx.burst(x, y, C.white, 5, 330, 0.25, 3, true);
  fx.burst(x, y, ENEMIES[o.type].rgb, 5, 240, 0.3, 4);
  w.snd.play("strike", 0.9 + 0.3 * k);
  const c = w.car;
  if (c) {
    c.pin = c.pinT > 0 ? c.pin + 1 : 1;
    c.pinT = 1.4;
    if (c.pin === 4 || (c.pin > 4 && c.pin % 6 === 0)) {
      fx.text(x, y - 70, `스트라이크! x${c.pin}`, "#ffe27a", 24 + Math.min(14, c.pin));
      fx.shake(0.12);
      w.rumble(0.4, 120);
    }
  }
  if (o.boss) {
    w.hurtEnemy(o, o.maxHp * 0.01);
    f.vx *= -0.3;
    f.vy *= -0.3;
    f.t = Math.max(f.t, f.dur * 0.7);
    return;
  }
  if (o.big) {
    w.hurtEnemy(o, o.maxHp * 0.2 * k);
    if (!o.dead) {
      o.kx = (dirx / (Math.hypot(dirx, diry) || 1)) * 380;
      o.ky = (diry / (Math.hypot(dirx, diry) || 1)) * 380;
    }
    f.vx *= 0.35;
    f.vy *= 0.35;
    return;
  }
  if (f.gen < 3) {
    launchEnemy(o, dirx, diry, Math.max(460, sp * 0.95), Math.max(0.45, f.dur * 0.8), f.peak * 0.8, f.gen + 1);
    o.fly!.hit = f.hit.slice();
    o.fly!.hit.push(o.id);
  } else {
    w.hurtEnemy(o, o.maxHp * 4);
  }
  f.vx *= 0.82;
  f.vy *= 0.82;
}

function land(w: World, e: Enemy) {
  const d = ENEMIES[e.type];
  e.fly = undefined;
  const fx = w.fx;
  w.decals.push({ x: e.x, y: e.y, r: e.r * 1.9, life: 8, max: 8, rgb: d.rgb });
  fx.burst(e.x, e.y, d.rgb, 12, 380, 0.5, 5);
  fx.burst(e.x, e.y, C.white, 4, 260, 0.25, 3, true);
  fx.ring(e.x, e.y, 6, 72, 0.3, d.rgb, 4);
  fx.shake(0.04);
  w.snd.play("splat");
  w.kill(e);
  const c = w.car;
  if (c && e.dead) {
    c.kills++;
    c.combo = c.comboT > 0 ? c.combo + 1 : 1;
    c.comboT = 2.4;
    if (c.combo >= 2 && (c.combo < 6 || c.combo % 3 === 0)) fx.text(c.x, c.y - 120, `로드킬 x${c.combo}`, "#ffe27a", 26 + Math.min(14, c.combo * 1.5));
  }
}
