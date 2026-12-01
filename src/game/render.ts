// Renderer 는 한 프레임을 그려요. draw 가 그리는 순서를 정하고, 하나하나 그리는 일은 주제별 render_*.ts 로 나뉘어 있어요.
// 여기에는 칸(필드)·생성자·draw·배경·마무리 효과만 있어요.
// 어디에 무엇이 있는지는 docs/코드-지도.md 를 봐요.

import { buildEnemySprites, type EnemySprite } from "./art_enemy";
import { makeBg, makeCircle, makeDecor, makeFog, makeGem, makeHeart, makeVignette, type Hero } from "./art";
import { drawBeamWedge } from "./carfx";
import { ENEMIES } from "./data";
import { C, H, TAU, W, drawGlow, glow, hash2, mixin, mk, orb, rand } from "./util";
import type { Enemy, World } from "./world";
import { CHUNK, KINDS, makeBeam, mod, type Other } from "./render_base";
import * as car from "./render_car";
import * as duel from "./render_duel";
import * as field from "./render_field";
import * as actors from "./render_actors";

export * from "./render_base";

export class Renderer {
  bg = makeBg();
  circle = makeCircle();
  fog = makeFog();
  vignette = makeVignette();
  decor = makeDecor();
  heart = makeHeart();
  sprites: Record<string, EnemySprite> = buildEnemySprites();
  gems = new Map<string, HTMLCanvasElement>();
  motes = Array.from({ length: 56 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.4, 1.6), p: rand(0, TAU), c: Math.random() < 0.7 ? C.violet : C.cyan }));
  hero: Hero;
  bloomA = mk(8, 8);
  bloomB = mk(8, 8);
  canFilter = false;
  quality = 2;
  vis: Enemy[] = [];
  others: Other[] = [];
  beam = makeBeam();
  // 진짜 빛 계산(빛의 한 판)을 쓰는 중이면 true: 자동차 불빛은 거기서 만들어서 여기서는 그리지 않아요.
  lit = false;

  constructor(hero: Hero) {
    this.hero = hero;
    const g = this.bloomA.g;
    g.filter = "blur(1px)";
    this.canFilter = g.filter === "blur(1px)";
  }

  gem(rgb: string) {
    let c = this.gems.get(rgb);
    if (!c) this.gems.set(rgb, (c = makeGem(rgb)));
    return c;
  }

  drawBackground(g: CanvasRenderingContext2D, cx: number, cy: number, z = 1) {
    if (z > 0.999) {
      const ox = -Math.floor(mod(cx - W / 2, 512));
      const oy = -Math.floor(mod(cy - H / 2, 512));
      for (let x = ox; x < W; x += 512) for (let y = oy; y < H; y += 512) g.drawImage(this.bg, x, y);
      return;
    }
    const s = 512 * z;
    const ox = -mod(cx - W / (2 * z), 512) * z;
    const oy = -mod(cy - H / (2 * z), 512) * z;
    for (let i = 0; ox + i * s < W; i++) {
      const xa = Math.round(ox + i * s), xb = Math.round(ox + (i + 1) * s);
      for (let j = 0; oy + j * s < H; j++) {
        const ya = Math.round(oy + j * s), yb = Math.round(oy + (j + 1) * s);
        g.drawImage(this.bg, xa, ya, xb - xa + 1, yb - ya + 1);
      }
    }
  }

  draw(g: CanvasRenderingContext2D, w: World, shake: { x: number; y: number }, t: number) {
    const h = w.hero;
    const q = this.quality;
    const camX = w.cam.x + shake.x;
    const camY = w.cam.y + shake.y;
    const z = w.zoom;
    this.drawBackground(g, camX, camY, z);
    g.save();
    g.translate(W / 2, H / 2);
    g.scale(z, z);
    g.translate(-camX, -camY);
    const hw = W / 2 / z, hh = H / 2 / z;
    const x0 = camX - hw - 160, x1 = camX + hw + 160, y0 = camY - hh - 200, y1 = camY + hh + 200;
    if (w.duel) this.drawArena(g, w, t, camX, camY);

    const vis = this.vis;
    vis.length = 0;
    for (const e of w.enemies) if (!e.dead && e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1) vis.push(e);
    vis.sort((a, b) => a.y - b.y);

    const drv = !!w.car?.occ;
    g.globalCompositeOperation = "lighter";
    if (!drv) drawGlow(g, C.violet, h.x, h.y + 30, 320, 0.2);
    for (const d of w.decals) drawGlow(g, d.rgb, d.x, d.y, d.r * 1.1, (d.life / d.max) * 0.28);
    g.globalCompositeOperation = "source-over";
    for (const d of w.decals) {
      g.fillStyle = `rgba(6,0,16,${0.45 * (d.life / d.max)})`;
      g.beginPath();
      g.ellipse(d.x, d.y, d.r * 0.8, d.r * 0.55, 0, 0, TAU);
      g.fill();
    }

    this.drawZones(g, w, t);
    this.drawSkids(g, w, x0, x1, y0, y1);

    for (const s of w.strikes) {
      if (s.t < 0) continue;
      const p = Math.min(1, s.t / s.delay);
      const rgb = s.rgb || (s.kind === "meteor" ? C.fire : C.green);
      g.globalAlpha = 0.18 + 0.12 * Math.sin(t * 20);
      g.fillStyle = `rgb(${rgb})`;
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, TAU);
      g.fill();
      g.globalAlpha = 0.9;
      g.strokeStyle = `rgb(${rgb})`;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, TAU);
      g.stroke();
      g.globalAlpha = 0.5;
      g.beginPath();
      g.arc(s.x, s.y, s.r * p, 0, TAU);
      g.stroke();
      g.globalAlpha = 1;
      if (s.kind === "meteor" && s.t > 0.2) {
        const k = (s.t - 0.2) / (s.delay - 0.2);
        const mx = s.x + 420 * (1 - k), my = s.y - 760 * (1 - k);
        g.globalCompositeOperation = "lighter";
        drawGlow(g, C.fire, mx, my, 70, 0.9);
        drawGlow(g, C.white, mx, my, 26, 1);
        g.globalCompositeOperation = "source-over";
      }
    }

    if (q > 0) {
      g.globalCompositeOperation = "lighter";
      for (const gm of w.gems) {
        if (gm.x < x0 || gm.x > x1 || gm.y < y0 || gm.y > y1) continue;
        drawGlow(g, gm.rgb, gm.x, gm.y, gm.heart ? 34 : 24, 0.55 + 0.2 * Math.sin(gm.t * 5));
      }
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;
    for (const gm of w.gems) {
      if (gm.x < x0 || gm.x > x1 || gm.y < y0 || gm.y > y1) continue;
      const bob = Math.sin(gm.t * 4) * 3;
      if (gm.coin) {
        const rx = Math.max(2.5, Math.abs(Math.cos(gm.t * 3.2)) * 8.5);
        g.fillStyle = "#c98a0a";
        g.beginPath();
        g.ellipse(gm.x, gm.y + bob, rx + 1.5, 10, 0, 0, TAU);
        g.fill();
        g.fillStyle = "#ffd84a";
        g.beginPath();
        g.ellipse(gm.x, gm.y + bob, rx, 8.5, 0, 0, TAU);
        g.fill();
        g.fillStyle = "rgba(255,255,255,.6)";
        g.beginPath();
        g.ellipse(gm.x - rx * 0.25, gm.y + bob - 3, rx * 0.35, 2.5, 0, 0, TAU);
        g.fill();
        continue;
      }
      const sz = gm.heart ? 26 : gm.v >= 20 ? 26 : gm.v >= 5 ? 22 : 17;
      g.drawImage(gm.heart ? this.heart : this.gem(gm.rgb), gm.x - sz / 2, gm.y - sz / 2 + bob, sz, sz);
    }

    for (const sh of w.shrooms) {
      if (sh.x < x0 || sh.x > x1 || sh.y < y0 || sh.y > y1) continue;
      const sp = this.decor.mushroom;
      const k = 1.3 + 0.05 * Math.sin(sh.t * 3);
      g.globalCompositeOperation = "lighter";
      drawGlow(g, "255,150,235", sh.x, sh.y - 20, 80 + 8 * Math.sin(sh.t * 3), 0.5 + 0.2 * Math.sin(sh.t * 3));
      g.globalCompositeOperation = "source-over";
      g.drawImage(sp, sh.x - (sp.width * k) / 2, sh.y - sp.height * k + 10, sp.width * k, sp.height * k);
    }

    this.drawField(g, w, t, x0, x1, y0, y1);

    g.fillStyle = "rgba(2,0,12,.35)";
    g.beginPath();
    for (const e of vis) {
      const rx = e.r * 0.95;
      g.moveTo(e.x + rx, e.y + e.r * 0.85);
      g.ellipse(e.x, e.y + e.r * 0.85, rx, e.r * 0.34, 0, 0, TAU);
    }
    if (!drv) {
      g.moveTo(h.x + 24, h.y + 52);
      g.ellipse(h.x, h.y + 52, 24, 8, 0, 0, TAU);
    }
    g.fill();
    this.drawCarShadow(g, w);

    g.globalCompositeOperation = "lighter";
    const glowAll = q >= 2 ? vis.length < 170 : q === 1 ? vis.length < 90 : false;
    for (const e of vis) {
      if (e.slow > 0 && q > 0) drawGlow(g, C.ice, e.x, e.y, e.r * 1.6, 0.35);
      if (!(glowAll || e.boss || (e.big && q > 0))) continue;
      const d = ENEMIES[e.type];
      drawGlow(g, d.rgb, e.x, e.y, d.size * (e.boss ? 0.9 : 0.62), e.boss ? 0.4 : 0.26);
    }
    const ca = t * 0.5;
    if (!drv) {
      g.save();
      g.translate(h.x, h.y + 50);
      g.scale(1, 0.4);
      g.rotate(ca);
      g.globalAlpha = 0.85;
      g.drawImage(this.circle, -88, -88, 176, 176);
      g.rotate(-ca * 2.2);
      g.globalAlpha = 0.5;
      g.drawImage(this.circle, -58, -58, 116, 116);
      g.restore();
      drawGlow(g, C.violet, h.x, h.y + 20, 100, 0.3);
    }
    for (const gh of w.ghosts) this.drawHeroSprite(g, gh.x, gh.y + 50, gh.face, (gh.life / 0.32) * 0.5);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";

    const others = this.others;
    others.length = 0;
    if (!w.duel) for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++)
      for (let cy = Math.floor(y0 / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++) {
        const n = (hash2(cx, cy, 1) < 0.6 ? 1 : 0) + (hash2(cx, cy, 2) < 0.22 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const px = cx * CHUNK + hash2(cx, cy, 10 + k) * CHUNK;
          const py = cy * CHUNK + hash2(cx, cy, 20 + k) * CHUNK;
          if (Math.hypot(px, py) < 150) continue;
          others.push({ y: py, kind: KINDS[Math.floor(hash2(cx, cy, 30 + k) * 4)], x: px });
        }
      }
    others.sort((a, b) => a.y - b.y);
    let oi = 0;
    const drawOther = (o: Other) => {
      const s = this.decor[o.kind];
      g.drawImage(s, o.x - s.width / 2, o.y - s.height + 10);
    };
    // 자동차는 바닥에 납작한 그림이라 몬스터·나무와 같이 y 순서로 세워요.
    let carLeft = !!w.car;
    const carY = w.car ? w.car.y + (w.car.airH > 1 ? 99999 : 0) : 0;
    const putCar = (y: number) => {
      if (!carLeft || carY > y) return;
      carLeft = false;
      this.drawCar(g, w, x0, x1, y0, y1);
    };
    for (const e of vis) {
      while (oi < others.length && others[oi].y <= e.y + e.r * 0.6) { putCar(others[oi].y); drawOther(others[oi++]); }
      putCar(e.y + e.r * 0.6);
      this.drawEnemy(g, e);
    }
    while (oi < others.length) { putCar(others[oi].y); drawOther(others[oi++]); }
    putCar(Infinity);
    this.drawPlayer(g, w, t);
    if (w.allies.length) this.drawAllies(g, w, t);
    if (w.dstrikes.length) this.drawDuelStrikes(g, w);
    this.drawCarSmoke(g, w);
    if (!this.lit) this.drawCarLight(g, w);
    this.drawCarTrail(g, w);
    if (!this.lit && w.car?.beam) drawBeamWedge(g, w.car.beam);

    g.globalCompositeOperation = "lighter";
    this.drawBlades(g, w, t);
    for (const s of w.shots) {
      if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue;
      if (s.hostile) {
        const R = s.r * 3.4;
        g.globalAlpha = 0.95;
        g.drawImage(orb(s.rgb), s.x - R, s.y - R, R * 2, R * 2);
      } else {
        const a = Math.atan2(s.vy, s.vx);
        g.save();
        g.translate(s.x, s.y);
        g.rotate(a);
        g.globalAlpha = 0.9;
        g.drawImage(glow(s.rgb), -s.r * 5, -s.r * 1.5, s.r * 6.5, s.r * 3);
        g.restore();
        drawGlow(g, C.white, s.x, s.y, s.r * 1.1, 1);
      }
    }
    for (const ar of w.arcs) {
      const p = ar.t / ar.max;
      const k = 1 - p;
      const a0 = ar.a - ar.half;
      const a1 = a0 + ar.half * 2 * Math.min(1, p * 2.2 + 0.3);
      const R = ar.R * (0.7 + 0.3 * p);
      g.fillStyle = `rgba(${ar.rgb},${0.2 * k})`;
      g.beginPath();
      g.moveTo(h.x, h.y + 10);
      g.arc(h.x, h.y + 10, R, a0, a1);
      g.closePath();
      g.fill();
      g.lineCap = "round";
      g.strokeStyle = `rgba(${ar.rgb},${0.85 * k})`;
      g.lineWidth = 50 * k + 8;
      g.beginPath();
      g.arc(h.x, h.y + 10, R, a0, a1);
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.95 * k})`;
      g.lineWidth = 12 * k + 3;
      g.beginPath();
      g.arc(h.x, h.y + 10, R, a0, a1);
      g.stroke();
      g.lineCap = "butt";
    }
    for (const ar of w.allyArcs) {
      if (ar.t < 0) continue;
      const p = ar.t / ar.max;
      const k = 1 - p;
      const a0 = ar.a - ar.half;
      const a1 = a0 + ar.half * 2 * Math.min(1, p * 2.2 + 0.3);
      const R = ar.R * (0.7 + 0.3 * p);
      const ax = ar.ally.x, ay = ar.ally.y + 10;
      g.fillStyle = `rgba(${ar.rgb},${0.14 * k})`;
      g.beginPath();
      g.moveTo(ax, ay);
      g.arc(ax, ay, R, a0, a1);
      g.closePath();
      g.fill();
      g.lineCap = "round";
      g.strokeStyle = `rgba(${ar.rgb},${0.6 * k})`;
      g.lineWidth = 34 * k + 6;
      g.beginPath();
      g.arc(ax, ay, R, a0, a1);
      g.stroke();
      g.lineCap = "butt";
    }
    for (const wv of w.waves) {
      const k = 1 - wv.r / wv.max;
      g.strokeStyle = `rgba(${C.ice},${0.2 * k})`;
      g.lineWidth = 34 * k + 6;
      g.beginPath();
      g.arc(wv.x, wv.y, wv.r, 0, TAU);
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.9 * k})`;
      g.lineWidth = 3;
      g.stroke();
    }
    w.fx.drawAdd(g);
    g.globalCompositeOperation = "source-over";
    w.fx.drawText(g);
    g.restore();

    if (q > 0) {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.15;
      const fx = -Math.floor(mod(camX * 0.8 + t * 12, 512));
      const fy = -Math.floor(mod(camY * 0.8 + t * 5, 512));
      for (let x = fx; x < W; x += 512) for (let y = fy; y < H; y += 512) g.drawImage(this.fog, x, y);
      for (const m of this.motes) {
        const x = mod(m.x - camX * 0.7 + Math.sin(t * 0.6 + m.p) * 20, W);
        const y = mod(m.y - camY * 0.7 - t * 14 * m.s, H);
        drawGlow(g, m.c, x, y, 5 + m.s * 5, 0.35 + 0.3 * Math.sin(t * 2 + m.p));
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  puffImg: HTMLCanvasElement | null = null;

  postProcess(g: CanvasRenderingContext2D, canvas: HTMLCanvasElement, w: World, t: number) {
    const cw = canvas.width, ch = canvas.height;
    if (this.quality >= 2 && this.canFilter) {
      const sw = Math.max(2, cw >> 2), sh = Math.max(2, ch >> 2);
      if (this.bloomA.c.width !== sw) {
        this.bloomA.c.width = sw; this.bloomA.c.height = sh;
        this.bloomB.c.width = sw; this.bloomB.c.height = sh;
      }
      const a = this.bloomA.g, b = this.bloomB.g;
      a.filter = "none";
      a.globalCompositeOperation = "copy";
      a.drawImage(canvas, 0, 0, sw, sh);
      b.filter = "blur(5px) contrast(1.6) brightness(0.95)";
      b.globalCompositeOperation = "copy";
      b.drawImage(this.bloomA.c, 0, 0);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.6;
      g.drawImage(this.bloomB.c, 0, 0, cw, ch);
      g.restore();
    }
    g.globalAlpha = 1;
    g.drawImage(this.vignette, 0, 0, W, H);
    const h = w.hero;
    const low = 1 - h.hp / h.maxHp;
    if (low > 0.6 && w.state === "play") {
      g.globalAlpha = (low - 0.6) * 0.9 * (0.6 + 0.4 * Math.sin(t * 6));
      g.drawImage(this.vignette, 0, 0, W, H);
      g.fillStyle = "rgba(255,0,40,.18)";
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (w.fx.flashA > 0.01) {
      g.fillStyle = `rgba(${w.fx.flashRgb},${Math.min(0.5, w.fx.flashA)})`;
      g.fillRect(0, 0, W, H);
    }
  }
}

// Renderer 의 메서드는 주제별 파일에 나뉘어 있어요(docs/코드-지도.md). 새 파일을 만들면 위의 import * as 줄과 아래 세 줄(type·interface·mixin)에 같이 적어요.
type CarPart = typeof car;
type DuelPart = typeof duel;
type FieldPart = typeof field;
type ActorsPart = typeof actors;
export interface Renderer extends CarPart, DuelPart, FieldPart, ActorsPart {}
mixin(Renderer, car, duel, field, actors);
