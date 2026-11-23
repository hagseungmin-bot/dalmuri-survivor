import { buildEnemySprites, type EnemySprite } from "./art_enemy";
import { makeBg, makeCircle, makeDecor, makeFog, makeGem, makeHeart, makeVignette, type DecorKind, type Hero } from "./art";
import { ENEMIES } from "./data";
import { C, H, HERO_H, TAU, W, drawGlow, glow, hash2, mk, orb, rand } from "./util";
import { SLASH_HALF, SLASH_R, type Enemy, type World } from "./world";

const CHUNK = 560;
const KINDS: DecorKind[] = ["crystal", "mushroom", "stone", "pillar"];
const mod = (a: number, n: number) => ((a % n) + n) % n;

interface Other { y: number; kind: DecorKind; x: number }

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

  drawBackground(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const ox = -Math.floor(mod(cx - W / 2, 512));
    const oy = -Math.floor(mod(cy - H / 2, 512));
    for (let x = ox; x < W; x += 512) for (let y = oy; y < H; y += 512) g.drawImage(this.bg, x, y);
  }

  drawHeroSprite(g: CanvasRenderingContext2D, x: number, feetY: number, face: number, alpha: number, tilt = 0, sx = 1, sy = 1, tex = this.hero.tex) {
    const hh = HERO_H * sy;
    const hw = HERO_H * this.hero.aspect * sx;
    g.save();
    g.translate(x, feetY);
    if (tilt) g.rotate(tilt);
    g.scale(face, 1);
    g.globalAlpha = alpha;
    g.drawImage(tex, -hw / 2, -hh, hw, hh);
    g.restore();
  }

  draw(g: CanvasRenderingContext2D, w: World, shake: { x: number; y: number }, t: number) {
    const h = w.hero;
    const q = this.quality;
    const camX = w.cam.x + shake.x;
    const camY = w.cam.y + shake.y;
    this.drawBackground(g, camX, camY);
    g.save();
    g.translate(W / 2 - camX, H / 2 - camY);
    const x0 = camX - W / 2 - 160, x1 = camX + W / 2 + 160, y0 = camY - H / 2 - 200, y1 = camY + H / 2 + 200;

    const vis = this.vis;
    vis.length = 0;
    for (const e of w.enemies) if (!e.dead && e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1) vis.push(e);
    vis.sort((a, b) => a.y - b.y);

    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.violet, h.x, h.y + 30, 320, 0.2);
    for (const d of w.decals) drawGlow(g, d.rgb, d.x, d.y, d.r * 1.1, (d.life / d.max) * 0.28);
    g.globalCompositeOperation = "source-over";
    for (const d of w.decals) {
      g.fillStyle = `rgba(6,0,16,${0.45 * (d.life / d.max)})`;
      g.beginPath();
      g.ellipse(d.x, d.y, d.r * 0.8, d.r * 0.55, 0, 0, TAU);
      g.fill();
    }

    for (const s of w.strikes) {
      if (s.t < 0) continue;
      const p = Math.min(1, s.t / s.delay);
      const rgb = s.kind === "meteor" ? C.fire : C.green;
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

    g.fillStyle = "rgba(2,0,12,.35)";
    g.beginPath();
    for (const e of vis) {
      const rx = e.r * 0.95;
      g.moveTo(e.x + rx, e.y + e.r * 0.85);
      g.ellipse(e.x, e.y + e.r * 0.85, rx, e.r * 0.34, 0, 0, TAU);
    }
    g.moveTo(h.x + 24, h.y + 52);
    g.ellipse(h.x, h.y + 52, 24, 8, 0, 0, TAU);
    g.fill();

    g.globalCompositeOperation = "lighter";
    const glowAll = q >= 2 ? vis.length < 170 : q === 1 ? vis.length < 90 : false;
    for (const e of vis) {
      if (e.slow > 0 && q > 0) drawGlow(g, C.ice, e.x, e.y, e.r * 1.6, 0.35);
      if (!(glowAll || e.boss || (e.big && q > 0))) continue;
      const d = ENEMIES[e.type];
      drawGlow(g, d.rgb, e.x, e.y, d.size * (e.boss ? 0.9 : 0.62), e.boss ? 0.4 : 0.26);
    }
    const ca = t * 0.5;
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
    for (const gh of w.ghosts) this.drawHeroSprite(g, gh.x, gh.y + 50, gh.face, (gh.life / 0.32) * 0.5);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";

    const others = this.others;
    others.length = 0;
    for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++)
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
    for (const e of vis) {
      while (oi < others.length && others[oi].y <= e.y + e.r * 0.6) drawOther(others[oi++]);
      this.drawEnemy(g, e, h);
    }
    while (oi < others.length) drawOther(others[oi++]);
    this.drawPlayer(g, w, t);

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
      const a0 = ar.a - SLASH_HALF;
      const a1 = a0 + SLASH_HALF * 2 * Math.min(1, p * 2.2 + 0.3);
      const R = SLASH_R * (0.7 + 0.3 * p);
      g.fillStyle = `rgba(${C.cyan},${0.2 * k})`;
      g.beginPath();
      g.moveTo(h.x, h.y + 10);
      g.arc(h.x, h.y + 10, R, a0, a1);
      g.closePath();
      g.fill();
      g.lineCap = "round";
      g.strokeStyle = `rgba(${C.cyan},${0.85 * k})`;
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

  drawPlayer(g: CanvasRenderingContext2D, w: World, t: number) {
    const h = w.hero;
    if (w.state === "dead" && w.endT > 0.1) return;
    const moving = Math.hypot(h.vx, h.vy) > 30;
    const bob = Math.sin(h.anim) * (moving ? 3 : 2.2);
    const sy = 1 + Math.sin(h.anim) * (moving ? 0.018 : 0.012) + (h.dashT > 0 ? 0.04 : 0);
    const sx = 1 - (sy - 1) * 0.8 + (h.dashT > 0 ? 0.08 : 0);
    const blink = h.inv > 0 && h.dashT <= 0 ? (Math.floor(t * 18) % 2 ? 0.35 : 0.9) : 1;
    this.drawHeroSprite(g, h.x, h.y + 50 + bob, h.face, blink, (h.vx / 235) * 0.06, sx, sy);
    if (h.parryT > 0) {
      const k = h.parryT / 0.28;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.white, h.x, h.y + 10, 120, 0.5 * k + 0.2);
      g.strokeStyle = `rgba(${C.cyan},${0.5 + 0.5 * k})`;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(h.x, h.y + 10, 70 + (1 - k) * 28, 0, TAU);
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${k})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(h.x, h.y + 10, 60 + (1 - k) * 28, 0, TAU);
      g.stroke();
      g.globalCompositeOperation = "source-over";
    }
    if (h.dashT > 0 || w.hitstop > 0) {
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.cyan, h.x, h.y, 70, 0.25);
      g.globalCompositeOperation = "source-over";
    }
  }

  drawEnemy(g: CanvasRenderingContext2D, e: Enemy, h: { x: number; y: number }) {
    const d = ENEMIES[e.type];
    const spr = this.sprites[e.type];
    const fi = Math.floor(e.t * (e.type === "bat" ? 9 : 4)) % 2;
    const side = e.face > 0 ? 0 : 1;
    const bob = Math.sin(e.t * 8 + e.phase) * 0.05;
    const sz = d.size;
    const cy = e.y + (e.type === "ghost" ? Math.sin(e.t * 3 + e.phase) * 5 - 6 : e.type === "bat" ? -6 : 0);
    const dw = sz * (1 - bob);
    const dh = sz * (1 + bob);
    const dx = e.x - dw / 2;
    const dy = cy - sz * 0.54 * (1 + bob);
    if (e.type === "ghost") g.globalAlpha = 0.78 + 0.15 * Math.sin(e.t * 4);
    g.drawImage(spr.frames[side][fi], dx, dy, dw, dh);
    if (e.type === "eye") {
      const ex = h.x - e.x, ey = h.y - e.y, dl = Math.hypot(ex, ey) || 1;
      const px = e.x + (ex / dl) * 0.14 * sz;
      const py = dy + dh * 0.5 + (ey / dl) * 0.09 * sz;
      g.fillStyle = "#e0185a";
      g.beginPath();
      g.arc(px, py, sz * 0.105, 0, TAU);
      g.fill();
      g.fillStyle = "#14000a";
      g.beginPath();
      g.ellipse(px, py, sz * 0.04, sz * 0.095, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(px - sz * 0.03, py - sz * 0.04, sz * 0.02, 0, TAU);
      g.fill();
    }
    if (e.flash > 0) {
      g.globalAlpha = Math.min(1, e.flash / 0.07);
      g.drawImage(spr.flash[side][fi], dx, dy, dw, dh);
    }
    g.globalAlpha = 1;
    if (e.boss || (e.big && e.hp < e.maxHp)) {
      const bw = e.r * 1.6;
      g.fillStyle = "rgba(0,0,0,.6)";
      g.fillRect(e.x - bw / 2 - 1, e.y - e.r - 20, bw + 2, 7);
      g.fillStyle = `rgb(${d.rgb})`;
      g.fillRect(e.x - bw / 2, e.y - e.r - 19, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
  }

  drawBlades(g: CanvasRenderingContext2D, w: World, t: number) {
    for (const b of w.blades) {
      drawGlow(g, C.cyan, b.x, b.y, 44, 0.7);
      for (let k = 1; k <= 5; k++) {
        const a = b.a - k * 0.11;
        const R = Math.hypot(b.x - w.hero.x, (b.y - w.hero.y) / 0.85);
        drawGlow(g, C.cyan, w.hero.x + Math.cos(a) * R, w.hero.y + Math.sin(a) * R * 0.85, 22 - k * 3, 0.5 - k * 0.07);
      }
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.a + Math.PI / 2 + t * 4);
      g.globalAlpha = 1;
      g.fillStyle = "#e8fbff";
      g.beginPath();
      g.moveTo(0, -24); g.lineTo(8, 0); g.lineTo(0, 24); g.lineTo(-8, 0);
      g.closePath();
      g.fill();
      g.fillStyle = `rgb(${C.cyan})`;
      g.beginPath();
      g.moveTo(0, -24); g.lineTo(8, 0); g.lineTo(0, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
  }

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
