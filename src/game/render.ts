import { buildEnemySprites, type EnemySprite } from "./art_enemy";
import { makeBg, makeCircle, makeDecor, makeFog, makeGem, makeHeart, makeVignette, type DecorKind, type Hero } from "./art";
import { drawNpc } from "./art_npc";
import { BOOST_RGB, CAR_CY, CAR_H, CAR_S, CAR_W, LAMPS, TAILS, carArt, carPt } from "./car";
import { drawBeamWedge } from "./carfx";
import { MATS, VENDOR_NAME, matIcon } from "./craft";
import { ENEMIES } from "./data";
import { flyHeight } from "./fling";
import { outlined } from "./ui";
import { ALLY_RGB, C, H, HERO_H, TAU, W, drawGlow, glow, hash2, mk, orb, rand } from "./util";
import { ARENA, DUEL_WINDUP, ZONE_START, bombPos, zoneScale, type Enemy, type World } from "./world";

const CHUNK = 560;
const KINDS: DecorKind[] = ["crystal", "mushroom", "stone", "pillar"];
const mod = (a: number, n: number) => ((a % n) + n) % n;

interface Other { y: number; kind: DecorKind; x: number }

// 전조등 빛줄기 그림이에요(빛 효과를 못 쓰는 화면에서 써요). 폭이 다른 부채꼴을 겹쳐 가장자리를 부드럽게 해요.
const BEAM_L = 360;
const BEAM_H = 380;
function makeBeam() {
  const m = mk(BEAM_L, BEAM_H);
  const g = m.g;
  for (let i = 0; i < 7; i++) {
    const half = 0.12 + i * 0.05;
    const gr = g.createLinearGradient(0, 0, BEAM_L, 0);
    gr.addColorStop(0, "rgba(255,246,214,.2)");
    gr.addColorStop(0.55, "rgba(255,240,200,.07)");
    gr.addColorStop(1, "rgba(255,236,190,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, BEAM_H / 2);
    g.lineTo(BEAM_L, BEAM_H / 2 - Math.tan(half) * BEAM_L);
    g.lineTo(BEAM_L, BEAM_H / 2 + Math.tan(half) * BEAM_L);
    g.closePath();
    g.fill();
  }
  return m.c;
}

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

  // 서로 대전 경기장: 바깥은 어둡게, 테두리는 빛나게, 좁아지는 구역 밖은 붉게 칠해요.
  drawArena(g: CanvasRenderingContext2D, w: World, t: number, camX: number, camY: number) {
    const d = w.duel!;
    const fight = d.ph === "fight";
    const zs = fight ? zoneScale(d.ft) : 1;
    const { cx, cy, a, b } = ARENA;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    g.fillStyle = "rgba(4,1,16,.93)";
    g.beginPath();
    g.rect(camX - W, camY - H, W * 2, H * 2);
    g.moveTo(cx + a, cy);
    g.ellipse(cx, cy, a, b, 0, 0, TAU);
    g.fill("evenodd");
    if (zs < 0.999) {
      g.fillStyle = `rgba(255,40,80,${0.15 + 0.08 * pulse})`;
      g.beginPath();
      g.moveTo(cx + a, cy);
      g.ellipse(cx, cy, a, b, 0, 0, TAU);
      g.moveTo(cx + a * zs, cy);
      g.ellipse(cx, cy, a * zs, b * zs, 0, 0, TAU);
      g.fill("evenodd");
      g.strokeStyle = `rgba(255,120,150,${0.75 + 0.25 * pulse})`;
      g.lineWidth = 4;
      g.setLineDash([18, 10]);
      g.beginPath();
      g.ellipse(cx, cy, a * zs, b * zs, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
    }
    const warn = fight && zs >= 0.999 && d.ft > ZONE_START - 5;
    g.globalCompositeOperation = "lighter";
    g.strokeStyle = warn ? `rgba(255,80,110,${0.3 + 0.3 * pulse})` : `rgba(${C.violet},.35)`;
    g.lineWidth = 16;
    g.beginPath();
    g.ellipse(cx, cy, a + 4, b + 4, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = warn ? `rgba(255,120,140,${0.7 + 0.3 * pulse})` : `rgba(${C.cyan},.85)`;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(cx, cy, a, b, 0, 0, TAU);
    g.stroke();
    g.globalCompositeOperation = "source-over";
  }

  // 다른 사람이 칼을 휘두르는 순간, 맞는 자리가 붉게 미리 보여요.
  drawDuelStrikes(g: CanvasRenderingContext2D, w: World) {
    for (const s of w.dstrikes) {
      const p = Math.min(1, Math.max(0, s.t / Math.max(0.01, s.max || DUEL_WINDUP)));
      g.fillStyle = `rgba(255,70,100,${0.1 + 0.26 * p})`;
      g.beginPath();
      g.moveTo(s.x, s.y + 10);
      g.arc(s.x, s.y + 10, s.R, s.a - s.half, s.a + s.half);
      g.closePath();
      g.fill();
      g.strokeStyle = `rgba(255,150,165,${0.4 + 0.5 * p})`;
      g.lineWidth = 2.5;
      g.stroke();
    }
  }

  // 패링당해서 굳은 모습이에요.
  drawStun(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.gold, x, y + 10, 90, 0.35);
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = "rgba(255,226,122,.9)";
    g.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = t * 7 + (i * TAU) / 3;
      g.beginPath();
      g.arc(x + Math.cos(a) * 30, y - 58 + Math.sin(a) * 9, 6, 0, TAU);
      g.stroke();
    }
  }

  // 타이어 자국이에요. 오래될수록 흐려져요.
  drawSkids(g: CanvasRenderingContext2D, w: World, x0: number, x1: number, y0: number, y1: number) {
    const c = w.car;
    if (!c || !c.skids.length) return;
    g.lineCap = "round";
    g.lineWidth = 6.5;
    const ink = [0.26, 0.46, 0.66];
    for (let b = 0; b < 3; b++) {
      g.beginPath();
      let any = false;
      for (const s of c.skids) {
        const f = Math.min(1, s.life / 5) * s.a;
        if ((f > 0.66 ? 2 : f > 0.33 ? 1 : 0) !== b) continue;
        if ((s.x0 < x0 && s.x1 < x0) || (s.x0 > x1 && s.x1 > x1) || (s.y0 < y0 && s.y1 < y0) || (s.y0 > y1 && s.y1 > y1)) continue;
        g.moveTo(s.x0, s.y0);
        g.lineTo(s.x1, s.y1);
        any = true;
      }
      if (!any) continue;
      g.strokeStyle = `rgba(4,2,12,${ink[b]})`;
      g.stroke();
    }
    g.lineCap = "butt";
  }

  drawCarShadow(g: CanvasRenderingContext2D, w: World) {
    const c = w.car;
    if (!c || c.born < 0.2) return;
    const up = c.airH;
    g.save();
    g.translate(c.x + 6 + up * 0.25, c.y + 10 + up * 0.3);
    g.rotate(c.ang);
    if (up > 1) g.scale(1 - up / 1200, 1 - up / 1200);
    g.fillStyle = `rgba(2,0,12,${0.38 * c.born * (1 - Math.min(0.55, up / 420))})`;
    g.beginPath();
    g.roundRect(-70 * CAR_S, -37 * CAR_S, 140 * CAR_S, 74 * CAR_S, 26);
    g.fill();
    g.restore();
  }

  drawCar(g: CanvasRenderingContext2D, w: World, x0: number, x1: number, y0: number, y1: number) {
    const c = w.car;
    const a = carArt();
    if (!c || !a) return;
    if (c.x < x0 - 120 || c.x > x1 + 120 || c.y < y0 - 120 || c.y > y1 + 120) return;
    const up = c.airH;
    const k = CAR_S * (1 + (1 - c.born) * 0.5) * (1 + up / 700);
    const dw = CAR_W * k, dh = CAR_H * k, oy = -CAR_CY * k;
    g.save();
    const j = c.jit;
    g.translate(c.x + (j > 0.01 ? (Math.random() - 0.5) * j * 3 : 0), c.y - up * 0.55 + (j > 0.01 ? (Math.random() - 0.5) * j * 3 : 0));
    g.rotate(c.ang - Math.PI / 2 + (j > 0.01 ? (Math.random() - 0.5) * j * 0.012 : 0));
    if (c.art === "jump" && c.heat > 0.02) g.scale(1 + 0.06 * c.heat, 1 - 0.05 * c.heat);
    g.globalAlpha = c.born;
    g.drawImage(a.img, -dw / 2, oy, dw, dh);
    if (this.lit) {
      // 하얀 차에 빛이 겹치면 하얗게 날아가니, 빛 계산 쪽에서는 조금 어둡게 깔아 둬요.
      g.globalAlpha = 0.5 * c.born;
      g.drawImage(a.dark, -dw / 2, oy, dw, dh);
      g.globalAlpha = c.born;
    }
    if (c.wreck) {
      g.globalAlpha = 0.74;
      g.drawImage(a.dark, -dw / 2, oy, dw, dh);
    } else {
      const soot = Math.max(0, 0.62 - c.hp / c.maxHp) * 0.7;
      if (soot > 0.01) {
        g.globalAlpha = soot;
        g.drawImage(a.dark, -dw / 2, oy, dw, dh);
      }
      if (c.flash > 0) {
        g.globalAlpha = Math.min(1, c.flash) * 0.75;
        g.drawImage(a.sil, -dw / 2, oy, dw, dh);
      }
      if (c.art && c.heat > 0.04) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = Math.min(0.5, 0.06 + 0.4 * c.heat) * (0.75 + 0.25 * Math.sin(c.t * 34));
        g.drawImage(c.artLv ? a.heat[c.artLv - 1] : a.sil, -dw / 2, oy, dw, dh);
        g.globalCompositeOperation = "source-over";
      }
      if (c.beamK > 0.04) {
        g.globalCompositeOperation = "lighter";
        drawGlow(g, "255,244,205", 0, 58 * k, 36 + 60 * c.beamK, 0.25 + 0.45 * c.beamK);
        g.globalCompositeOperation = "source-over";
      }
    }
    g.restore();
  }

  private puffImg: HTMLCanvasElement | null = null;

  // 바퀴에서 올라오는 연기예요. 퍼지면서 옅어져요.
  drawCarSmoke(g: CanvasRenderingContext2D, w: World) {
    const c = w.car;
    if (!c || !c.puffs.length) return;
    if (!this.puffImg) {
      const m = mk(64, 64);
      const gr = m.g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, "rgba(214,208,240,.9)");
      gr.addColorStop(0.55, "rgba(190,184,226,.45)");
      gr.addColorStop(1, "rgba(170,164,210,0)");
      m.g.fillStyle = gr;
      m.g.fillRect(0, 0, 64, 64);
      this.puffImg = m.c;
    }
    for (const p of c.puffs) {
      const u = p.life / p.max;
      const r = p.r * (1 + 3 * (1 - u));
      g.globalAlpha = 0.5 * Math.min(1, p.k + 0.25) * Math.pow(u, 1.3);
      g.drawImage(this.puffImg, p.x - r, p.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  // 빨리 달리면 브레이크등이 빛줄기로 길게 남고, 부스트 중에는 색 띠가 남아요.
  drawCarTrail(g: CanvasRenderingContext2D, w: World) {
    const c = w.car;
    if (!c || c.trail.length < 2) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (let i = 1; i < c.trail.length; i++) {
      const a = c.trail[i - 1], b = c.trail[i];
      const u = b.life / 0.5;
      const boosted = b.k > 1;
      const rgb = boosted ? BOOST_RGB[Math.min(2, Math.max(0, Math.round(b.k) - 2))] : C.red;
      if (boosted) {
        g.globalAlpha = 0.16 * u;
        g.fillStyle = `rgb(${rgb})`;
        g.beginPath();
        g.moveTo(a.x0, a.y0);
        g.lineTo(b.x0, b.y0);
        g.lineTo(b.x1, b.y1);
        g.lineTo(a.x1, a.y1);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = `rgb(${rgb})`;
      g.globalAlpha = Math.min(1, u * (boosted ? 0.9 : 0.3 + 0.55 * b.k));
      g.lineWidth = (boosted ? 6 : 3.5) * (0.3 + 0.7 * u);
      g.beginPath();
      g.moveTo(a.x0, a.y0);
      g.lineTo(b.x0, b.y0);
      g.moveTo(a.x1, a.y1);
      g.lineTo(b.x1, b.y1);
      g.stroke();
    }
    g.restore();
  }

  // 전조등 빛줄기와 브레이크등이에요. 진짜 빛 계산을 못 쓰는 화면에서만 그려요.
  drawCarLight(g: CanvasRenderingContext2D, w: World) {
    const c = w.car;
    if (!c || c.wreck || !c.lamps || c.born < 0.5) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const [f, s] of LAMPS) {
      const p = carPt(c, f, s);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(c.ang);
      g.globalAlpha = 0.4;
      g.drawImage(this.beam, 0, -BEAM_H * 0.9 / 2, BEAM_L * 1.5, BEAM_H * 0.9);
      g.restore();
      drawGlow(g, "255,244,205", p.x, p.y, 36, 0.5);
    }
    for (const [f, s] of TAILS) {
      const p = carPt(c, f, s);
      drawGlow(g, C.red, p.x, p.y, 46 + 46 * c.brake, 0.45 + 0.5 * c.brake);
    }
    g.restore();
  }

  drawZones(g: CanvasRenderingContext2D, w: World, t: number) {
    for (const z of w.zones) {
      const fire = z.kind === "fire";
      const rgb = fire ? C.fire : C.cyan;
      const k = Math.min(1, z.life / 0.7) * Math.min(1, (z.max - z.life) / 0.25 + 0.25);
      const fl = 0.78 + 0.22 * Math.sin(t * (fire ? 13 : 24) + z.x * 0.05);
      g.save();
      g.translate(z.x, z.y);
      g.scale(1, 0.75);
      g.globalCompositeOperation = "lighter";
      drawGlow(g, rgb, 0, 0, z.r * 1.2, 0.4 * k * fl);
      drawGlow(g, fire ? C.gold : C.white, 0, 0, z.r * 0.55, 0.22 * k * fl);
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = `rgba(${rgb},${0.6 * k})`;
      g.lineWidth = 2.5;
      if (!fire) g.setLineDash([10, 8]);
      g.beginPath();
      g.arc(0, 0, z.r, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }
  }

  drawField(g: CanvasRenderingContext2D, w: World, t: number, x0: number, x1: number, y0: number, y1: number) {
    const inView = (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1;
    for (let i = 0; i < w.nodes.length; i++) {
      const n = w.nodes[i];
      if (!inView(n.x, n.y)) continue;
      const m = MATS[n.id];
      const near = i === w.nearNode;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, m.rgb, n.x, n.y - 14, near ? 84 : 60, 0.5 + 0.2 * Math.sin(n.t * 3 + i) + (near ? 0.2 : 0));
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = `rgba(${m.rgb},${near ? 0.95 : 0.5})`;
      g.lineWidth = near ? 3 : 2;
      g.beginPath();
      g.ellipse(n.x, n.y + 12, 32, 11, 0, 0, TAU);
      g.stroke();
      matIcon(g, n.id, n.x, n.y - 12, near ? 54 : 48, Math.sin(n.t * 2.4 + i) * 3);
      if (n.prog > 0) {
        g.lineCap = "round";
        g.lineWidth = 7;
        g.strokeStyle = "rgba(0,0,0,.55)";
        g.beginPath();
        g.arc(n.x, n.y - 14, 40, 0, TAU);
        g.stroke();
        g.strokeStyle = `rgb(${m.rgb})`;
        g.beginPath();
        g.arc(n.x, n.y - 14, 40, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, n.prog));
        g.stroke();
        g.lineCap = "butt";
      }
    }

    for (const d of w.drops) {
      if (!inView(d.x, d.y)) continue;
      if (d.t > 32 && Math.floor(d.t * 6) % 2) continue;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, MATS[d.id].rgb, d.x, d.y, 30, 0.6);
      g.globalCompositeOperation = "source-over";
      matIcon(g, d.id, d.x, d.y, 26, Math.sin(d.t * 5) * 2.5);
    }

    const v = w.vendor;
    if (v && inView(v.x, v.y)) {
      const near = w.target === "vendor";
      const rgb = v.kind === "witch" ? C.violet : C.fire;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.gold, v.x, v.y - 70, 190, 0.3 + 0.08 * Math.sin(t * 2.2));
      drawGlow(g, rgb, v.x, v.y - 30, 120, 0.2);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "rgba(2,0,12,.4)";
      g.beginPath();
      g.ellipse(v.x, v.y + 8, 62, 14, 0, 0, TAU);
      g.fill();
      drawNpc(g, v.kind, v.x, v.y + 2, 150, t);
      g.fillStyle = "#2c1750";
      g.beginPath();
      g.roundRect(v.x - 58, v.y - 22, 116, 32, 7);
      g.fill();
      g.fillStyle = v.kind === "witch" ? "#7a4fd0" : "#c8602a";
      g.beginPath();
      g.roundRect(v.x - 58, v.y - 22, 116, 9, [7, 7, 0, 0]);
      g.fill();
      g.strokeStyle = `rgba(${C.gold},.65)`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(v.x - 58, v.y - 22, 116, 32, 7);
      g.stroke();
      for (let k = 0; k < 3; k++) {
        g.globalCompositeOperation = "lighter";
        drawGlow(g, k === 1 ? C.gold : rgb, v.x - 32 + k * 32, v.y - 30, 16, 0.55 + 0.25 * Math.sin(t * 3 + k));
        g.globalCompositeOperation = "source-over";
      }
      const bob = Math.sin(t * 2.4) * 4;
      outlined(g, `${VENDOR_NAME[v.kind]}의 야시장`, v.x, v.y - 178 + bob, 22, "#ffe27a");
      if (v.t < 20) {
        g.fillStyle = "rgba(0,0,0,.6)";
        g.fillRect(v.x - 40, v.y - 160, 80, 6);
        g.fillStyle = v.t < 8 ? "#ff8aa0" : "#ffd24a";
        g.fillRect(v.x - 40, v.y - 160, 80 * Math.max(0, v.t / 20), 6);
      }
      if (near) {
        g.strokeStyle = `rgba(${C.gold},${0.5 + 0.3 * Math.sin(t * 6)})`;
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(v.x, v.y + 8, 78, 20, 0, 0, TAU);
        g.stroke();
      }
    }

    for (const b of w.bombs) {
      const p = bombPos(b);
      const k = Math.min(1, b.t / b.dur);
      g.strokeStyle = `rgba(${C.violet},${0.3 + 0.5 * k})`;
      g.lineWidth = 3;
      g.setLineDash([14, 10]);
      g.beginPath();
      g.arc(b.x1, b.y1, 220, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = `rgba(140,100,255,${0.06 + 0.1 * k})`;
      g.fill();
      g.fillStyle = "rgba(2,0,12,.4)";
      const gx = b.x0 + (b.x1 - b.x0) * k, gy = b.y0 + (b.y1 - b.y0) * k;
      g.beginPath();
      g.ellipse(gx, gy + 6, 12, 5, 0, 0, TAU);
      g.fill();
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.violet, p.x, p.y, 44, 0.85);
      drawGlow(g, C.white, p.x, p.y, 16, 1);
      g.globalCompositeOperation = "source-over";
    }
  }

  drawPlayer(g: CanvasRenderingContext2D, w: World, t: number) {
    const h = w.hero;
    if (w.state === "dead" && w.endT > 0.1) return;
    if (w.car?.occ) return;
    const mine = w.mp ? ALLY_RGB[w.meSlot % ALLY_RGB.length] : "";
    if (mine) {
      g.globalCompositeOperation = "lighter";
      drawGlow(g, mine, h.x, h.y + 46, 80, w.down > 0 ? 0.15 : 0.3);
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = `rgba(${mine},${w.down > 0 ? 0.4 : 0.85})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(h.x, h.y + 50, 34, 11, 0, 0, TAU);
      g.stroke();
      if (w.down > 0) {
        this.drawHeroSprite(g, h.x, h.y + 62, h.face, 0.5, h.face * 1.25, 1, 0.9);
        outlined(g, w.duel ? "탈락" : `${Math.ceil(w.down)}초`, h.x, h.y - 4, 24, `rgb(${mine})`, "center");
        return;
      }
    }
    const moving = Math.hypot(h.vx, h.vy) > 30;
    const bob = Math.sin(h.anim) * (moving ? 3 : 2.2);
    const sy = 1 + Math.sin(h.anim) * (moving ? 0.018 : 0.012) + (h.dashT > 0 ? 0.04 : 0);
    const sx = 1 - (sy - 1) * 0.8 + (h.dashT > 0 ? 0.08 : 0);
    const blink = h.inv > 0 && h.dashT <= 0 ? (Math.floor(t * 18) % 2 ? 0.35 : 0.9) : 1;
    this.drawHeroSprite(g, h.x, h.y + 50 + bob, h.face, blink, (h.vx / 235) * 0.06, sx, sy);
    if (mine) outlined(g, w.meName, h.x, h.y + 50 - HERO_H - 24, 18, `rgb(${mine})`, "center");
    if (w.duel) {
      const top = h.y + 50 - HERO_H - 12;
      const hp = Math.max(0, Math.min(1, h.hp / Math.max(1, h.maxHp)));
      g.fillStyle = "rgba(0,0,0,.65)";
      g.fillRect(h.x - 30, top, 60, 7);
      g.fillStyle = hp < 0.3 ? "#ff5a6a" : "#7affc8";
      g.fillRect(h.x - 29, top + 1, 58 * hp, 5);
      if (w.duel.stun > 0) this.drawStun(g, h.x, h.y, t);
    }
    if (h.parryT > 0) {
      const mk = w.bag.maker;
      const k = Math.min(1, h.parryT / w.parryDur);
      const R = mk ? 130 : 70;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, mk ? C.gold : C.white, h.x, h.y + 10, mk ? 210 : 120, 0.5 * k + 0.2);
      g.strokeStyle = `rgba(${mk ? C.gold : C.cyan},${0.5 + 0.5 * k})`;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(h.x, h.y + 10, R + (1 - k) * 28, 0, TAU);
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${k})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(h.x, h.y + 10, R - 10 + (1 - k) * 28, 0, TAU);
      g.stroke();
      g.globalCompositeOperation = "source-over";
    }
    if (h.dashT > 0 || w.hitstop > 0) {
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.cyan, h.x, h.y, 70, 0.25);
      g.globalCompositeOperation = "source-over";
    }
  }

  // 같이 싸우는 사람들이에요. 발밑 색 고리와 이름표로 알아봐요.
  drawAllies(g: CanvasRenderingContext2D, w: World, t: number) {
    for (const a of w.allies) {
      if (!a.seen) continue;
      const rgb = ALLY_RGB[a.ci % ALLY_RGB.length];
      const moving = Math.hypot(a.vx, a.vy) > 30;
      const bob = Math.sin(a.anim) * (moving ? 3 : 2.2);
      const down = a.down > 0;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, rgb, a.x, a.y + 46, 80, down ? 0.15 : 0.3);
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = `rgba(${rgb},${down ? 0.4 : 0.85})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(a.x, a.y + 50, 34, 11, 0, 0, TAU);
      g.stroke();
      if (down) {
        this.drawHeroSprite(g, a.x, a.y + 62, a.face, 0.5, a.face * 1.25, 1, 0.9);
        outlined(g, w.duel ? "탈락" : `${Math.ceil(a.down)}초`, a.x, a.y - 4, 24, `rgb(${rgb})`, "center");
      } else {
        const blink = a.inv && !a.dash ? (Math.floor(t * 18) % 2 ? 0.4 : 0.9) : 1;
        this.drawHeroSprite(g, a.x, a.y + 50 + bob, a.face, blink, (a.vx / 235) * 0.06, 1, 1);
      }
      if (a.parry === 2) this.drawStun(g, a.x, a.y, t);
      if (a.parry === 1) {
        const R = a.maker ? 130 : 70;
        g.globalCompositeOperation = "lighter";
        drawGlow(g, a.maker ? C.gold : C.white, a.x, a.y + 10, a.maker ? 210 : 120, 0.55);
        g.strokeStyle = `rgba(${a.maker ? C.gold : C.cyan},0.9)`;
        g.lineWidth = 5;
        g.beginPath();
        g.arc(a.x, a.y + 10, R, 0, TAU);
        g.stroke();
        g.globalCompositeOperation = "source-over";
      }
      if (a.dash) {
        g.globalCompositeOperation = "lighter";
        drawGlow(g, C.cyan, a.x, a.y, 70, 0.25);
        g.globalCompositeOperation = "source-over";
      }
      const top = a.y + 50 - HERO_H - 12;
      outlined(g, a.name, a.x, top - 12, 18, `rgb(${rgb})`, "center");
      if (!down) {
        const hp = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
        g.fillStyle = "rgba(0,0,0,.65)";
        g.fillRect(a.x - 30, top, 60, 7);
        g.fillStyle = hp < 0.3 ? "#ff5a6a" : "#ff7aa8";
        g.fillRect(a.x - 29, top + 1, 58 * hp, 5);
      }
    }
  }

  // 차에 치여 날아가는 몬스터는 그림자는 땅에 남기고, 몸은 위로 떠서 빙글빙글 돌아요.
  drawEnemy(g: CanvasRenderingContext2D, e: Enemy) {
    const fl = e.fly;
    if (!fl) { this.drawEnemyBody(g, e); return; }
    const lift = flyHeight(fl);
    const cy0 = e.y - ENEMIES[e.type].size * 0.04;
    g.fillStyle = "rgba(0,0,0,.32)";
    g.beginPath();
    g.ellipse(e.x, e.y + 8, e.r * (1.1 - 0.4 * Math.min(1, lift / 130)), e.r * 0.5, 0, 0, TAU);
    g.fill();
    g.save();
    g.translate(e.x, cy0 - lift);
    g.rotate(fl.spin * fl.t);
    g.translate(-e.x, -cy0);
    this.drawEnemyBody(g, e);
    g.restore();
  }

  private drawEnemyBody(g: CanvasRenderingContext2D, e: Enemy) {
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
    if (e.flash > 0) {
      g.globalAlpha = Math.min(1, e.flash / 0.07);
      g.drawImage(spr.flash[side][fi], dx, dy, dw, dh);
    }
    g.globalAlpha = 1;
    if (e.frozen > 0) {
      const fa = Math.min(1, e.frozen / 0.4);
      g.globalAlpha = 0.5 * fa;
      g.fillStyle = "rgb(170,232,255)";
      g.beginPath();
      g.roundRect(dx - 3, dy + dh * 0.06, dw + 6, dh * 0.94, 9);
      g.fill();
      g.globalAlpha = 0.85 * fa;
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2.5;
      g.stroke();
      g.beginPath();
      g.moveTo(dx + dw * 0.18, dy + dh * 0.22);
      g.lineTo(dx + dw * 0.36, dy + dh * 0.1);
      g.moveTo(dx + dw * 0.7, dy + dh * 0.78);
      g.lineTo(dx + dw * 0.82, dy + dh * 0.6);
      g.stroke();
      g.globalAlpha = 1;
    }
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
