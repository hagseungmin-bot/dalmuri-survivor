// 탄·낙뢰·파동이에요: 만들기와 매 프레임 움직임·폭발.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { C, TAU, clamp, rand } from "./util";
import type { Strike } from "./world_rules";
import type { World } from "./world";

export function shoot(this: World, x: number, y: number, a: number, dmg: number, pierce: number, o: { rgb?: string; homing?: number; speed?: number; r?: number; life?: number } = {}) {
  const sp = o.speed ?? 640;
  this.shots.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, pierce, life: o.life ?? 1.3, r: o.r ?? 9, hostile: false, rgb: o.rgb ?? C.violet, hits: [], homing: o.homing ?? 3 });
}

export function orb(this: World, x: number, y: number, a: number, speed: number, dmg: number, rgb = C.pink, r = 8) {
  if (this.shots.length > 360) return;
  const vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
  this.shots.push({ x, y, vx, vy, dmg, pierce: 1, life: 7, r, hostile: true, rgb, hits: [], homing: 0 });
  if (this.mp === "host") this.evs.push({ k: "hs", v: [Math.round(x), Math.round(y), Math.round(vx), Math.round(vy), Math.round(dmg * 10) / 10, r, rgb] });
}

// 보스의 내리치기예요. 방장이 만들면 손님 PC에도 같은 자리에 생겨요(손님 쪽에서는 몬스터를 따로 만들지 않아요).
export function strike(this: World, s: Strike) {
  this.strikes.push(s);
  if (this.mp === "host") this.evs.push({ k: "st", v: [Math.round(s.x), Math.round(s.y), s.delay, s.r, Math.round(s.dmg * 10) / 10, s.rgb || "", s.spawn ?? 4] });
}

export function updateShots(this: World, dt: number) {
  const h = this.hero;
  for (let i = this.shots.length - 1; i >= 0; i--) {
    const s = this.shots[i];
    s.life -= dt;
    if (s.homing > 0) {
      const t = this.nearest(s.x, s.y, 1, 260)[0];
      if (t) {
        const sp = Math.hypot(s.vx, s.vy);
        const cur = Math.atan2(s.vy, s.vx);
        let d = Math.atan2(t.y - s.y, t.x - s.x) - cur;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const na = cur + clamp(d, -s.homing * dt, s.homing * dt);
        s.vx = Math.cos(na) * sp;
        s.vy = Math.sin(na) * sp;
      }
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (!s.hostile || Math.random() < 0.3) this.fx.emit(s.x, s.y, 0, 0, s.hostile ? 0.25 : 0.28, s.r * 0.5, s.rgb, 0, 0);
    let dead = s.life <= 0;
    if (s.hostile) {
      if (Math.hypot(s.x - h.x, s.y - h.y) < s.r + 12) { this.hurtHero(s.dmg); dead = true; }
    } else {
      for (const e of this.enemies) {
        if (e.dead || s.hits.includes(e)) continue;
        if (Math.abs(e.x - s.x) > e.r + 20 || Math.abs(e.y - s.y) > e.r + 20) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + s.r) {
          s.hits.push(e);
          this.hurtEnemy(e, s.dmg, { kx: s.vx * 0.3, ky: s.vy * 0.3 });
          this.fx.burst(s.x, s.y, s.rgb, 7, 260, 0.3, 3, true);
          this.fx.ring(s.x, s.y, 4, 26, 0.2, s.rgb, 2);
          if (--s.pierce <= 0) { dead = true; break; }
        }
      }
    }
    if (dead) {
      if (!s.hostile) this.fx.burst(s.x, s.y, s.rgb, 4, 120, 0.3, 3);
      this.shots[i] = this.shots[this.shots.length - 1];
      this.shots.pop();
    }
  }
}

export function explode(this: World, x: number, y: number, r: number, dmg: number) {
  const f = this.fx;
  for (const e of this.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < r + e.r) {
      const k = 360 / (d || 1);
      this.hurtEnemy(e, dmg, { kx: (e.x - x) * k, ky: (e.y - y) * k });
    }
  }
  f.ring(x, y, 10, r * 1.15, 0.45, C.fire, 8);
  f.ring(x, y, 6, r * 0.8, 0.35, C.gold, 5);
  f.burst(x, y, C.fire, 40, 420, 0.8, 6);
  f.burst(x, y, C.gold, 24, 520, 0.6, 3, true);
  f.shake(0.35);
  f.flash(C.fire, 0.16);
  this.decals.push({ x, y, r: r * 0.7, life: 6, max: 6, rgb: C.fire });
  if ((this.hero.weapons.meteor || 0) >= 10) this.addZone({ x, y, r: r * 0.75, life: 4.5, max: 4.5, kind: "fire", dmg: 7 + this.hero.lvl * 0.4 });
  this.snd.play("boom");
}

export function updateStrikes(this: World, dt: number) {
  const h = this.hero;
  for (let i = this.strikes.length - 1; i >= 0; i--) {
    const s = this.strikes[i];
    s.t += dt;
    if (s.kind === "meteor" && s.t > 0.2 && s.t < s.delay) {
      const p = (s.t - 0.2) / (s.delay - 0.2);
      const x = s.x + 420 * (1 - p);
      const y = s.y - 760 * (1 - p);
      this.fx.emit(x, y, rand(-30, 30), rand(-30, 30), 0.5, 7, Math.random() < 0.5 ? C.fire : C.gold, 2, 0);
      this.fx.emit(x, y, rand(-60, 60), rand(-60, 60), 0.3, 4, C.white, 3, 0);
    }
    if (s.t >= s.delay && !s.hit) {
      s.hit = true;
      if (s.kind === "meteor") this.explode(s.x, s.y, s.r, s.dmg);
      else {
        const f = this.fx;
        if (Math.hypot(h.x - s.x, h.y + 30 - s.y) < s.r) this.hurtHero(s.dmg);
        const rgb = s.rgb || C.green;
        f.ring(s.x, s.y, 10, s.r * 1.3, 0.5, rgb, 9);
        f.ring(s.x, s.y, 10, s.r * 0.9, 0.4, C.white, 5);
        f.burst(s.x, s.y, rgb, 40, 500, 0.7, 6);
        f.shake(0.6);
        this.snd.play("boom");
        const n = s.spawn ?? 4;
        for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rand(0, 1); if (this.enemies.length < 420) this.spawnEnemy("slime", s.x + Math.cos(a) * 120, s.y + Math.sin(a) * 90); }
      }
    }
    if (s.t >= s.delay + 0.05) { this.strikes[i] = this.strikes[this.strikes.length - 1]; this.strikes.pop(); }
  }
}

export function updateWaves(this: World, dt: number) {
  for (let i = this.waves.length - 1; i >= 0; i--) {
    const w = this.waves[i];
    w.r += w.speed * dt;
    w.x += (this.hero.x - w.x) * Math.min(1, dt * 5);
    w.y += (this.hero.y - w.y) * Math.min(1, dt * 5);
    for (const e of this.enemies) {
      if (e.dead || w.hits.includes(e)) continue;
      const d = Math.hypot(e.x - w.x, e.y - w.y);
      if (Math.abs(d - w.r) < e.r + 26) {
        w.hits.push(e);
        this.status(e, { slow: 2.4, frozen: w.fin && !e.boss ? 2.4 : 0 });
        if (w.fin && !e.boss) this.fx.burst(e.x, e.y, C.white, 8, 220, 0.5, 3, true);
        const k = 380 / (d || 1);
        this.hurtEnemy(e, w.dmg, { kx: (e.x - w.x) * k, ky: (e.y - w.y) * k });
        this.fx.burst(e.x, e.y, C.ice, 6, 200, 0.5, 3);
      }
    }
    const a = rand(0, TAU);
    this.fx.emit(w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r, rand(-20, 20), rand(-20, 20), 0.6, 3, C.ice, 1, 0);
    if (w.r >= w.max) { this.waves[i] = this.waves[this.waves.length - 1]; this.waves.pop(); }
  }
}
