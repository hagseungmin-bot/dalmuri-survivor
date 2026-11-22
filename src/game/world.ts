import { Sound } from "./audio";
import { updateEnemies } from "./ai";
import { CARDS, ENEMIES, spawnTable, type Card, type EnemyType } from "./data";
import { Fx } from "./fx";
import { C, TAU, clamp, rand } from "./util";
import { updateWeapons } from "./weapons";

export interface Enemy {
  type: EnemyType; x: number; y: number; r: number; hp: number; maxHp: number; speed: number; dmg: number; xp: number;
  flash: number; slow: number; t: number; face: number; cd: number; bladeCd: number;
  boss: boolean; dead: boolean; kx: number; ky: number; phase: number; ai: number; ai2: number; big: boolean;
}
export interface Shot {
  x: number; y: number; vx: number; vy: number; dmg: number; pierce: number; life: number; r: number;
  hostile: boolean; rgb: string; hits: Enemy[]; homing: number;
}
export interface Gem { x: number; y: number; v: number; rgb: string; magnet: boolean; vs: number; t: number; heart: boolean }
export interface Strike { x: number; y: number; t: number; delay: number; r: number; dmg: number; kind: "meteor" | "slam"; hit: boolean }
export interface Wave { x: number; y: number; r: number; max: number; speed: number; dmg: number; hits: Enemy[] }
export interface Decal { x: number; y: number; r: number; life: number; max: number; rgb: string }
export interface Ghost { x: number; y: number; face: number; life: number }
export interface HeroState {
  x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; face: number; inv: number;
  dashT: number; dashCd: number; dashDx: number; dashDy: number; ghostT: number;
  lvl: number; xp: number; xpNext: number; kills: number; anim: number;
  weapons: Record<string, number>; passives: Record<string, number>; cd: Record<string, number>;
}

export const HEAL_CARD: Card = { id: "heal", kind: "passive", name: "회복 간식", max: 1, rgb: C.red, desc: ["체력을 40% 회복해요"] };
export const WIN_TIME = 600;
const xpFor = (l: number) => Math.floor(5 + l * 6 + l * l * 0.45);

const EVENTS: { t: number; kind: "ring" | "boss"; type?: EnemyType; n?: number; both?: boolean }[] = [
  { t: 40, kind: "ring", type: "bat", n: 18 },
  { t: 95, kind: "ring", type: "slime", n: 30 },
  { t: 150, kind: "ring", type: "bat", n: 34 },
  { t: 180, kind: "boss", type: "king" },
  { t: 240, kind: "ring", type: "skull", n: 24 },
  { t: 300, kind: "ring", type: "ghost", n: 26 },
  { t: 360, kind: "boss", type: "eye" },
  { t: 420, kind: "ring", type: "mage", n: 14 },
  { t: 480, kind: "ring", type: "bat", n: 60 },
  { t: 540, kind: "boss", both: true },
];

export class World {
  fx: Fx;
  snd: Sound;
  hero!: HeroState;
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  gems: Gem[] = [];
  strikes: Strike[] = [];
  waves: Wave[] = [];
  decals: Decal[] = [];
  ghosts: Ghost[] = [];
  blades: { x: number; y: number; a: number }[] = [];
  timers: { t: number; fn: () => void }[] = [];
  bladeAng = 0;
  input = { x: 0, y: 0, dash: false };
  cam = { x: 0, y: 0 };
  time = 0;
  state: "play" | "dead" | "won" = "play";
  endT = 0;
  pending = 0;
  choices: Card[] = [];
  hitstop = 0;
  slowT = 0;
  banner = { text: "", t: 0, rgb: C.gold };
  acc = 0;
  evIdx = 0;
  gemCombo = 0;
  gemT = 0;
  grid: Enemy[][] = Array.from({ length: 4096 }, () => []);
  used: Enemy[][] = [];

  constructor(fx: Fx, snd: Sound) {
    this.fx = fx;
    this.snd = snd;
    this.reset();
  }

  reset(startAt = 0) {
    this.hero = {
      x: 0, y: 0, vx: 0, vy: 0, hp: 100, maxHp: 100, face: 1, inv: 0, dashT: 0, dashCd: 0, dashDx: 1, dashDy: 0, ghostT: 0,
      lvl: 1, xp: 0, xpNext: xpFor(1), kills: 0, anim: 0, weapons: { bolt: 1 }, passives: {}, cd: {},
    };
    this.enemies = []; this.shots = []; this.gems = []; this.strikes = []; this.waves = [];
    this.decals = []; this.ghosts = []; this.blades = []; this.timers = [];
    this.time = startAt; this.state = "play"; this.endT = 0; this.pending = 0; this.choices = [];
    this.hitstop = 0; this.slowT = 0; this.acc = 0; this.bladeAng = 0; this.gemCombo = 0;
    this.evIdx = EVENTS.filter((e) => e.t < startAt).length;
    this.cam = { x: 0, y: 0 };
    this.banner.t = 0;
    this.fx.clear();
  }

  get dmgMul() { return 1 + 0.12 * (this.hero.passives.power || 0); }
  get cdMul() { return Math.pow(0.92, this.hero.passives.haste || 0); }
  get speedMul() { return 1 + 0.08 * (this.hero.passives.speed || 0); }
  get magnetR() { return 95 * (1 + 0.35 * (this.hero.passives.magnet || 0)); }
  get xpMul() { return 1 + 0.12 * (this.hero.passives.wisdom || 0); }

  after(t: number, fn: () => void) { this.timers.push({ t, fn }); }

  say(text: string, rgb = C.gold) { this.banner = { text, t: 2.6, rgb }; }

  nearest(x: number, y: number, n: number, range: number) {
    const out: Enemy[] = [];
    const ds: number[] = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.r;
      if (d > range) continue;
      let i = 0;
      while (i < out.length && ds[i] < d) i++;
      if (i < n) {
        out.splice(i, 0, e);
        ds.splice(i, 0, d);
        if (out.length > n) { out.pop(); ds.pop(); }
      }
    }
    return out;
  }

  shoot(x: number, y: number, a: number, dmg: number, pierce: number) {
    this.shots.push({ x, y, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, dmg, pierce, life: 1.3, r: 9, hostile: false, rgb: C.violet, hits: [], homing: 3 });
  }

  orb(x: number, y: number, a: number, speed: number, dmg: number, rgb = C.pink, r = 8) {
    if (this.shots.length > 360) return;
    this.shots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, pierce: 1, life: 7, r, hostile: true, rgb, hits: [], homing: 0 });
  }

  spawnEnemy(type: EnemyType, x: number, y: number, hpMul = 1) {
    const d = ENEMIES[type];
    const t = this.time;
    const boss = type === "king" || type === "eye";
    const scale = boss ? 1 + t / 600 : 1 + t / 130 + Math.pow(t / 330, 2) * 1.5;
    const e: Enemy = {
      type, x, y, r: d.r, hp: d.hp * scale * hpMul, maxHp: d.hp * scale * hpMul, speed: d.speed * (1 + Math.min(0.45, t / 1000)) * rand(0.93, 1.07),
      dmg: d.dmg * (1 + t / 700), xp: d.xp, flash: 0, slow: 0, t: rand(0, 5), face: 1, cd: rand(1, 3), bladeCd: 0,
      boss, dead: false, kx: 0, ky: 0, phase: rand(0, TAU), ai: boss ? 2 : 0, ai2: 0, big: d.r > 30,
    };
    this.enemies.push(e);
    return e;
  }

  private spawnOne() {
    const tb = spawnTable(this.time);
    let sum = 0;
    for (const [, w] of tb) sum += w;
    let r = rand(0, sum);
    let type = tb[0][0];
    for (const [t, w] of tb) { if ((r -= w) <= 0) { type = t; break; } }
    const a = rand(0, TAU);
    this.spawnEnemy(type, this.hero.x + Math.cos(a) * rand(700, 760), this.hero.y + Math.sin(a) * rand(420, 470));
  }

  private runEvent(ev: (typeof EVENTS)[number]) {
    const h = this.hero;
    if (ev.kind === "ring") {
      const n = ev.n!;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const x = h.x + Math.cos(a) * 560;
        const y = h.y + Math.sin(a) * 340;
        this.spawnEnemy(ev.type!, x, y);
        this.fx.burst(x, y, ENEMIES[ev.type!].rgb, 4, 160, 0.5, 4);
      }
      this.say("몬스터 떼가 몰려와요!", C.pink);
      this.fx.flash(C.pink, 0.18);
      this.snd.play("warn");
    } else {
      const types: EnemyType[] = ev.both ? ["king", "eye"] : [ev.type!];
      types.forEach((t, i) => {
        const e = this.spawnEnemy(t, h.x + (i ? 260 : -260), h.y - 430, ev.both ? 0.9 : 1);
        this.fx.ring(e.x, e.y, 20, 260, 0.9, ENEMIES[t].rgb, 8);
      });
      this.say(`경고! ${types.map((t) => ENEMIES[t].name).join(" · ")} 출현`, C.red);
      this.fx.flash(C.red, 0.4);
      this.fx.shake(0.5);
      this.snd.play("warn");
    }
  }

  hurtEnemy(e: Enemy, base: number, o: { kx?: number; ky?: number } = {}) {
    if (e.dead) return;
    const crit = Math.random() < 0.1;
    const dmg = base * this.dmgMul * (crit ? 2 : 1);
    e.hp -= dmg;
    e.flash = 0.09;
    const k = e.boss ? 0.05 : e.big ? 0.4 : 1;
    e.kx = clamp(e.kx + (o.kx || 0) * k, -420, 420);
    e.ky = clamp(e.ky + (o.ky || 0) * k, -420, 420);
    if (crit || e.boss || this.fx.texts.length < 36) this.fx.text(e.x, e.y - e.r - 8, String(Math.round(dmg)), crit ? "#ffd24a" : "#ffffff", crit ? 28 : 18);
    if (crit) this.fx.burst(e.x, e.y, C.gold, 6, 280, 0.3, 3, true);
    this.snd.play("hit");
    if (e.hp <= 0) this.kill(e);
  }

  hurtHero(dmg: number) {
    const h = this.hero;
    if (h.inv > 0 || this.state !== "play") return;
    h.hp -= dmg;
    h.inv = 0.85;
    this.fx.shake(0.55);
    this.fx.flash(C.red, 0.4);
    this.fx.burst(h.x, h.y, C.red, 16, 340, 0.5, 4);
    this.fx.ring(h.x, h.y, 10, 90, 0.35, C.red, 5);
    this.fx.text(h.x, h.y - 70, `-${Math.round(dmg)}`, "#ff6a7a", 26);
    this.snd.play("hurt");
    this.hitstop = 0.07;
    if (h.hp <= 0) {
      h.hp = 0;
      this.state = "dead";
      this.endT = 0;
      this.fx.burst(h.x, h.y, C.pink, 80, 700, 1.4, 6);
      this.fx.burst(h.x, h.y, C.white, 30, 500, 0.8, 4, true);
      for (let i = 0; i < 4; i++) this.fx.ring(h.x, h.y, 10, 200 + i * 120, 0.8 + i * 0.2, i % 2 ? C.violet : C.pink, 6);
      this.fx.shake(1);
      this.snd.play("boom");
      this.snd.play("over");
    }
  }

  dropGem(x: number, y: number, v: number, heart = false) {
    const rgb = heart ? C.red : v >= 20 ? C.pink : v >= 5 ? C.green : C.cyan;
    this.gems.push({ x, y, v, rgb, magnet: false, vs: 0, t: rand(0, 6), heart });
    if (this.gems.length > 420) {
      const g = this.gems.shift()!;
      if (!g.heart) this.hero.xp += g.v * this.xpMul;
    }
  }

  kill(e: Enemy) {
    if (e.dead) return;
    e.dead = true;
    const d = ENEMIES[e.type];
    const f = this.fx;
    f.burst(e.x, e.y, d.rgb, 8 + e.r * 0.5, 300 + e.r * 4, 0.55, 4 + e.r * 0.08);
    f.burst(e.x, e.y, C.white, 4 + e.r * 0.2, 260, 0.3, 3, true);
    f.ring(e.x, e.y, 4, e.r * 2, 0.35, d.rgb, 3);
    this.snd.play("kill", rand(0.8, 1.3));
    this.hero.kills++;
    if (e.boss) {
      for (let i = 0; i < 16; i++) this.dropGem(e.x + rand(-90, 90), e.y + rand(-90, 90), e.xp / 8);
      this.dropGem(e.x, e.y, 0, true);
      for (let i = 0; i < 5; i++) f.ring(e.x, e.y, 10, 150 + i * 130, 0.7 + i * 0.15, i % 2 ? C.white : d.rgb, 8);
      f.burst(e.x, e.y, d.rgb, 120, 800, 1.3, 7);
      f.shake(1);
      f.flash(C.white, 0.7);
      this.hitstop = 0.22;
      this.slowT = 1.2;
      this.snd.play("boom");
      this.say("보스를 쓰러뜨렸어요!", C.gold);
    } else {
      this.dropGem(e.x, e.y, e.xp);
      if (Math.random() < (e.type === "golem" ? 0.25 : 0.005)) this.dropGem(e.x + 10, e.y, 0, true);
      if (e.big) f.shake(0.25);
    }
  }

  private levelFx() {
    const h = this.hero;
    this.fx.burst(h.x, h.y, C.gold, 50, 520, 1, 5);
    this.fx.burst(h.x, h.y, C.white, 20, 400, 0.6, 3, true);
    for (let i = 0; i < 3; i++) this.fx.ring(h.x, h.y + 30, 10, 200 + i * 90, 0.6 + i * 0.15, i % 2 ? C.white : C.gold, 5);
    this.fx.flash(C.gold, 0.3);
    this.fx.text(h.x, h.y - 90, "LEVEL UP!", "#ffe27a", 34);
    this.snd.play("level");
    this.slowT = 0.5;
  }

  rollChoices() {
    const h = this.hero;
    const pool: { c: Card; w: number }[] = [];
    for (const c of CARDS) {
      const have = (c.kind === "weapon" ? h.weapons : h.passives)[c.id] || 0;
      if (have < c.max) pool.push({ c, w: c.kind === "weapon" ? (have ? 1.1 : 1.5) : 0.7 });
    }
    const out: Card[] = [];
    while (out.length < 3 && pool.length) {
      let sum = 0;
      for (const p of pool) sum += p.w;
      let r = rand(0, sum);
      let i = 0;
      for (; i < pool.length - 1; i++) { if ((r -= pool[i].w) <= 0) break; }
      out.push(pool[i].c);
      pool.splice(i, 1);
    }
    while (out.length < 3) out.push(HEAL_CARD);
    this.choices = out;
  }

  choose(i: number) {
    const c = this.choices[i];
    if (!c) return;
    const h = this.hero;
    if (c.id === "heal") h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.4);
    else if (c.kind === "weapon") h.weapons[c.id] = (h.weapons[c.id] || 0) + 1;
    else {
      h.passives[c.id] = (h.passives[c.id] || 0) + 1;
      if (c.id === "hp") { h.maxHp += 25; h.hp = Math.min(h.maxHp, h.hp + 25 + h.maxHp * 0.2); }
    }
    this.snd.play("card");
    this.pending--;
    this.choices = [];
    if (this.pending > 0) this.rollChoices();
  }

  private moveHero(dt: number) {
    const h = this.hero;
    const inp = this.input;
    let ix = inp.x, iy = inp.y;
    const m = Math.hypot(ix, iy);
    if (m > 1) { ix /= m; iy /= m; }
    const sp = 235 * this.speedMul;
    h.dashCd -= dt;
    h.inv -= dt;
    if (inp.dash && h.dashCd <= 0 && h.dashT <= 0) {
      const dx = m > 0.1 ? ix : h.face;
      const dy = m > 0.1 ? iy : 0;
      const n = Math.hypot(dx, dy) || 1;
      h.dashDx = dx / n; h.dashDy = dy / n; h.dashT = 0.2; h.dashCd = 1.4;
      h.inv = Math.max(h.inv, 0.38);
      this.fx.ring(h.x, h.y + 40, 10, 130, 0.4, C.cyan, 5);
      this.fx.burst(h.x, h.y + 20, C.cyan, 20, 300, 0.4, 3, true);
      this.snd.play("dash");
    }
    if (h.dashT > 0) {
      h.dashT -= dt;
      h.vx = h.dashDx * 860;
      h.vy = h.dashDy * 860;
      h.ghostT -= dt;
      if (h.ghostT <= 0) { h.ghostT = 0.028; this.ghosts.push({ x: h.x, y: h.y, face: h.face, life: 0.32 }); }
    } else {
      const k = Math.min(1, dt * 12);
      h.vx += (ix * sp - h.vx) * k;
      h.vy += (iy * sp - h.vy) * k;
    }
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    if (Math.abs(h.vx) > 25) h.face = h.vx > 0 ? 1 : -1;
    h.anim += dt * (Math.hypot(h.vx, h.vy) > 30 ? 9 : 2.2);
    const reg = 0.6 * (h.passives.regen || 0);
    if (reg) h.hp = Math.min(h.maxHp, h.hp + reg * dt);
    if (Math.random() < dt * 22) this.fx.emit(h.x + rand(-16, 16), h.y + rand(30, 56), rand(-12, 12), rand(-40, -10), 0.9, 2.4, Math.random() < 0.5 ? C.violet : C.cyan, 1, 0);
  }

  private updateShots(dt: number) {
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

  private explode(x: number, y: number, r: number, dmg: number) {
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
    this.snd.play("boom");
  }

  private updateStrikes(dt: number) {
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
          f.ring(s.x, s.y, 10, s.r * 1.3, 0.5, C.green, 9);
          f.ring(s.x, s.y, 10, s.r * 0.9, 0.4, C.white, 5);
          f.burst(s.x, s.y, C.green, 40, 500, 0.7, 6);
          f.shake(0.6);
          this.snd.play("boom");
          for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + rand(0, 1); this.spawnEnemy("slime", s.x + Math.cos(a) * 120, s.y + Math.sin(a) * 90); }
        }
      }
      if (s.t >= s.delay + 0.05) { this.strikes[i] = this.strikes[this.strikes.length - 1]; this.strikes.pop(); }
    }
  }

  private updateWaves(dt: number) {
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
          e.slow = 2.4;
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

  private updateGems(dt: number) {
    const h = this.hero;
    this.gemT -= dt;
    if (this.gemT <= 0) this.gemCombo = 0;
    const mr = this.magnetR;
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      g.t += dt;
      const dx = h.x - g.x, dy = h.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (!g.magnet && d < (g.heart ? 60 : mr)) g.magnet = true;
      if (g.magnet) {
        g.vs = Math.min(1100, g.vs + 1800 * dt);
        g.x += (dx / d) * g.vs * dt;
        g.y += (dy / d) * g.vs * dt;
      }
      if (d < 26) {
        if (g.heart) {
          h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.25);
          this.fx.text(h.x, h.y - 70, "+회복", "#7dffb0", 22);
          this.fx.burst(h.x, h.y, C.red, 14, 260, 0.6, 4);
          this.snd.play("heal");
        } else {
          h.xp += g.v * this.xpMul;
          this.gemCombo++;
          this.gemT = 0.45;
          this.snd.play("gem", 1 + Math.min(0.9, this.gemCombo * 0.05));
          this.fx.burst(g.x, g.y, g.rgb, 4, 160, 0.35, 3);
        }
        this.gems[i] = this.gems[this.gems.length - 1];
        this.gems.pop();
      }
    }
    while (h.xp >= h.xpNext) {
      h.xp -= h.xpNext;
      h.lvl++;
      h.xpNext = xpFor(h.lvl);
      this.pending++;
      this.levelFx();
    }
  }

  private contact() {
    const h = this.hero;
    if (h.inv > 0) return;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - h.x, e.y - h.y) < e.r * 0.78 + 13) {
        this.hurtHero(e.dmg);
        break;
      }
    }
  }

  update(dt: number) {
    const f = this.fx;
    if (this.banner.t > 0) this.banner.t -= dt;
    if (this.state !== "play") {
      this.endT += dt;
      f.update(dt);
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      f.update(dt * 0.15);
      return;
    }
    if (this.slowT > 0) this.slowT -= dt;
    this.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if ((this.timers[i].t -= dt) <= 0) { const t = this.timers[i]; this.timers.splice(i, 1); t.fn(); }
    }
    this.moveHero(dt);
    while (this.evIdx < EVENTS.length && this.time >= EVENTS[this.evIdx].t) this.runEvent(EVENTS[this.evIdx++]);
    const t = this.time;
    this.acc += dt * (1.7 + (t / 60) * 1.5 + (t > 420 ? ((t - 420) / 60) * 1.4 : 0));
    const cap = Math.min(380, 70 + t * 0.8);
    while (this.acc >= 1) { this.acc -= 1; if (this.enemies.length < cap) this.spawnOne(); }
    updateEnemies(this, dt);
    updateWeapons(this, dt);
    this.updateShots(dt);
    this.updateStrikes(dt);
    this.updateWaves(dt);
    this.updateGems(dt);
    this.contact();
    let w = 0;
    for (const e of this.enemies) if (!e.dead) this.enemies[w++] = e;
    this.enemies.length = w;
    for (let i = this.decals.length - 1; i >= 0; i--) if ((this.decals[i].life -= dt) <= 0) this.decals.splice(i, 1);
    for (let i = this.ghosts.length - 1; i >= 0; i--) if ((this.ghosts[i].life -= dt) <= 0) this.ghosts.splice(i, 1);
    const h = this.hero;
    this.cam.x += (h.x + h.vx * 0.2 - this.cam.x) * Math.min(1, dt * 7);
    this.cam.y += (h.y + h.vy * 0.2 - this.cam.y) * Math.min(1, dt * 7);
    f.update(dt);
    if (this.time >= WIN_TIME && this.state === "play") {
      this.state = "won";
      this.endT = 0;
      for (const e of this.enemies) { if (!e.dead) { e.dead = true; f.burst(e.x, e.y, ENEMIES[e.type].rgb, 10, 400, 0.8, 5); } }
      for (let i = 0; i < 6; i++) f.ring(h.x, h.y, 10, 300 + i * 200, 0.9 + i * 0.2, i % 2 ? C.white : C.gold, 8);
      f.flash(C.white, 0.8);
      f.shake(0.8);
      this.snd.play("win");
    }
  }
}
