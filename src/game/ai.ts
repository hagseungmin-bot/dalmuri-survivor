import { flyStep } from "./fling";
import { C, TAU, rand } from "./util";
import type { World } from "./world";

const cell = (cx: number, cy: number) => ((cx * 92837111) ^ (cy * 689287499)) & 4095;

export function updateEnemies(w: World, dt: number) {
  const hs = w.heroes();
  for (const b of w.used) b.length = 0;
  w.used.length = 0;
  for (const e of w.enemies) {
    if (e.dead) continue;
    const b = w.grid[cell(Math.floor(e.x / 64), Math.floor(e.y / 64))];
    if (b.length === 0) w.used.push(b);
    b.push(e);
  }

  for (const e of w.enemies) {
    if (e.dead) continue;
    e.t += dt;
    e.flash -= dt;
    e.slow -= dt;
    e.bladeCd -= dt;
    if (e.fly) {
      flyStep(w, e, dt);
      continue;
    }
    if (e.frozen > 0) {
      e.frozen -= dt;
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      const kf = Math.min(1, dt * 5);
      e.kx -= e.kx * kf;
      e.ky -= e.ky * kf;
      continue;
    }
    let h = hs[0];
    if (hs.length > 1) {
      let best = Infinity;
      for (const o of hs) {
        const q = (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y);
        if (q < best) { best = q; h = o; }
      }
    }
    const dx = h.x - e.x;
    const dy = h.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    const sp = e.speed * (e.slow > 0 ? 0.45 : 1);
    let vx = nx * sp;
    let vy = ny * sp;

    switch (e.type) {
      case "bat": {
        const s = Math.sin(e.t * 6 + e.phase) * 70;
        vx += -ny * s;
        vy += nx * s;
        break;
      }
      case "mage": {
        if (d < 250) { vx = -nx * sp; vy = -ny * sp; }
        else if (d < 340) { vx = -ny * sp * 0.8; vy = nx * sp * 0.8; }
        e.cd -= dt;
        if (e.cd <= 0 && d < 700) {
          e.cd = 2.6;
          w.orb(e.x, e.y, Math.atan2(dy, dx), 200, e.dmg, C.pink);
        }
        break;
      }
      case "king": {
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = 4.2;
          w.strike({ x: h.x, y: h.y + 30, t: 0, delay: 1, r: 150, dmg: e.dmg * 1.05, kind: "slam", hit: false });
        }
        break;
      }
      case "queen": {
        if (d < 280) { vx = -nx * sp; vy = -ny * sp; }
        else if (d < 400) { vx = -ny * sp * 0.8; vy = nx * sp * 0.8; }
        e.ai -= dt;
        if (e.ai <= 0) {
          e.ai2 = (e.ai2 + 1) % 3;
          e.ai = [3.2, 2.7, 2.4][e.ai2];
          e.cd = 0.15;
        }
        e.cd -= dt;
        if (e.cd <= 0) {
          if (e.ai2 === 0) {
            e.cd = 0.8;
            const aim = Math.atan2(dy, dx);
            for (let i = -2; i <= 2; i++) w.orb(e.x, e.y, aim + i * 0.22, 240, e.dmg * 0.55, C.pink, 9);
            w.fx.ring(e.x, e.y, 16, 90, 0.3, C.pink, 4);
          } else if (e.ai2 === 1) {
            e.cd = 0.95;
            const n = 20;
            const off = rand(0, TAU);
            for (let i = 0; i < n; i++) w.orb(e.x, e.y, off + (i / n) * TAU, 170, e.dmg * 0.5, C.pink, 8);
            w.fx.ring(e.x, e.y, 20, 120, 0.4, C.pink, 5);
          } else {
            e.cd = 1.7;
            const lead = 0.5;
            w.strike({ x: h.x + h.vx * lead, y: h.y + 30 + h.vy * lead, t: 0, delay: 1.1, r: 118, dmg: e.dmg * 1.1, kind: "slam", hit: false, rgb: C.pink, spawn: 2 });
            w.strike({ x: h.x, y: h.y + 30, t: 0, delay: 1.35, r: 118, dmg: e.dmg * 1.1, kind: "slam", hit: false, rgb: C.pink, spawn: 2 });
          }
        }
        break;
      }
    }

    e.x += (vx + e.kx) * dt;
    e.y += (vy + e.ky) * dt;
    const kd = Math.min(1, dt * 5);
    e.kx -= e.kx * kd;
    e.ky -= e.ky * kd;
    if (Math.abs(vx) > 5) e.face = vx > 0 ? 1 : -1;

    if (!e.boss && e.type !== "ghost") {
      const cx = Math.floor(e.x / 64);
      const cy = Math.floor(e.y / 64);
      for (let ox = -1; ox <= 1; ox++)
        for (let oy = -1; oy <= 1; oy++) {
          for (const o of w.grid[cell(cx + ox, cy + oy)]) {
            if (o === e || o.dead || o.boss) continue;
            const ddx = e.x - o.x;
            const ddy = e.y - o.y;
            const m = e.r + o.r;
            const dd = ddx * ddx + ddy * ddy;
            if (dd < m * m * 0.8 && dd > 0.01) {
              const dl = Math.sqrt(dd);
              const push = (m * 0.9 - dl) * 6 * dt;
              e.x += (ddx / dl) * push;
              e.y += (ddy / dl) * push;
            }
          }
        }
    }

    if (d > 1500 && !e.boss) {
      const a = rand(0, TAU);
      e.x = h.x + Math.cos(a) * 720;
      e.y = h.y + Math.sin(a) * 440;
    }
  }
}
