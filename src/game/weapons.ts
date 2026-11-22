import { C, TAU, rand } from "./util";
import type { Enemy, World } from "./world";

const lv = (w: World, id: string) => w.hero.weapons[id] || 0;
const tick = (w: World, id: string, dt: number) => (w.hero.cd[id] = (w.hero.cd[id] ?? 0) - dt) <= 0;

export function updateWeapons(w: World, dt: number) {
  const h = w.hero;
  const cdm = w.cdMul;
  let L = lv(w, "bolt");
  if (L && tick(w, "bolt", dt)) {
    const n = 1 + (L >= 2 ? 1 : 0) + (L >= 5 ? 1 : 0);
    const targets = w.nearest(h.x, h.y, n, 720);
    if (!targets.length) h.cd.bolt = 0.1;
    else {
      h.cd.bolt = (L >= 6 ? 0.5 : 0.72) * cdm;
      const dmg = 12 * (L >= 3 ? 1.3 : 1);
      for (let i = 0; i < n; i++) {
        const t = targets[i % targets.length];
        let a = Math.atan2(t.y - h.y, t.x - h.x);
        if (targets.length < n) a += (i - (n - 1) / 2) * 0.22;
        w.shoot(h.x + Math.cos(a) * 20, h.y - 6 + Math.sin(a) * 20, a, dmg, L >= 4 ? 2 : 1);
      }
      w.snd.play("shot", rand(0.9, 1.15));
    }
  }

  L = lv(w, "blades");
  w.blades.length = 0;
  if (L) {
    const n = [2, 3, 3, 4, 4, 6][L - 1];
    const R = [95, 95, 125, 125, 125, 135][L - 1];
    const spd = L >= 5 ? 4.4 : 3.3;
    const dmg = L >= 3 ? 14 : 10;
    w.bladeAng += dt * spd;
    for (let i = 0; i < n; i++) {
      const a = w.bladeAng + (i / n) * TAU;
      const x = h.x + Math.cos(a) * R;
      const y = h.y + Math.sin(a) * R * 0.85;
      w.blades.push({ x, y, a });
      w.fx.emit(x, y, 0, 0, 0.3, 4, C.cyan, 0, 0);
      for (const e of w.enemies) {
        if (e.bladeCd > 0 || e.dead) continue;
        if (Math.hypot(e.x - x, e.y - y) < e.r + 22) {
          e.bladeCd = 0.32;
          const k = 240 / (Math.hypot(e.x - h.x, e.y - h.y) || 1);
          w.hurtEnemy(e, dmg, { kx: (e.x - h.x) * k, ky: (e.y - h.y) * k });
          w.fx.burst(x, y, C.cyan, 5, 220, 0.3, 3, true);
          w.snd.play("blade", rand(0.8, 1.4));
        }
      }
    }
  }

  L = lv(w, "lightning");
  if (L && tick(w, "lightning", dt)) {
    const pool = w.nearest(h.x, h.y, 8, 620);
    if (!pool.length) h.cd.lightning = 0.15;
    else {
      h.cd.lightning = (L >= 5 ? 1.15 : 1.55) * cdm;
      const strikes = L >= 6 ? 2 : 1;
      const chains = 3 + (L >= 2 ? 1 : 0) + (L >= 4 ? 2 : 0);
      for (let s = 0; s < strikes; s++) {
        let cur: Enemy | undefined = pool[Math.floor(rand(0, pool.length))];
        const used: Enemy[] = [];
        let px = cur.x + rand(-60, 60);
        let py = cur.y - 520;
        for (let c = 0; c < chains && cur; c++) {
          used.push(cur);
          w.fx.bolt(px, py, cur.x, cur.y, C.gold, 0.3, 3);
          w.hurtEnemy(cur, 20 * (L >= 3 ? 1.3 : 1));
          w.fx.burst(cur.x, cur.y, C.gold, 8, 300, 0.35, 3, true);
          w.fx.ring(cur.x, cur.y, 6, 46, 0.3, C.gold, 3);
          px = cur.x;
          py = cur.y;
          const from: Enemy = cur;
          cur = w.enemies.find((o) => !o.dead && !used.includes(o) && Math.hypot(o.x - from.x, o.y - from.y) < 240);
        }
      }
      w.fx.shake(0.12);
      w.fx.flash(C.gold, 0.1);
      w.snd.play("zap");
    }
  }

  L = lv(w, "meteor");
  if (L && tick(w, "meteor", dt)) {
    const n = [1, 2, 2, 3, 3, 5][L - 1];
    h.cd.meteor = 3.4 * cdm;
    const pool = w.nearest(h.x, h.y, 10, 650);
    const r = (L >= 3 ? 130 : 105) * (L >= 6 ? 1.1 : 1);
    for (let i = 0; i < n; i++) {
      const t = pool.length ? pool[Math.floor(rand(0, pool.length))] : null;
      const x = t ? t.x + rand(-30, 30) : h.x + rand(-300, 300);
      const y = t ? t.y + rand(-30, 30) : h.y + rand(-200, 200);
      w.strikes.push({ x, y, t: -i * 0.18, delay: 0.75, r, dmg: 60 * (L >= 5 ? 1.4 : 1), kind: "meteor", hit: false });
    }
  }

  L = lv(w, "nova");
  if (L && tick(w, "nova", dt)) {
    h.cd.nova = (L >= 4 ? 3.4 : 4.6) * cdm;
    const max = 200 * (L >= 2 ? 1.2 : 1) * (L >= 5 ? 1.25 : 1);
    const dmg = (L >= 3 ? 24 : 16) * (L >= 4 ? 1.1 : 1);
    const fire = () => {
      w.waves.push({ x: h.x, y: h.y, r: 10, max, speed: 760, dmg, hits: [] });
      w.fx.ring(h.x, h.y, 10, max, 0.55, C.ice, 6);
      w.fx.burst(h.x, h.y, C.ice, 30, 380, 0.7, 4, false, 1.6);
      w.snd.play("nova");
    };
    fire();
    if (L >= 6) w.after(0.35, fire);
  }
}
