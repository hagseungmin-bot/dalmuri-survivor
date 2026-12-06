import { AIR_IGN, AIR_RISE, BOOST_RGB, CAR_CY, CAR_H, CAR_S, CAR_W, LAMPS, TAILS, carArt, carLampPt, type Car } from "./car";
import { drawBeamWedge } from "./carfx";
import { MATS } from "./craft";
import { ENEMIES } from "./data";
import { LightGL, PAD, layout, type Light } from "./lightgl";
import type { Renderer } from "./render";
import { C, H, TAU, W, drawGlow, mk } from "./util";
import { bombPos, type World } from "./world";

type V3 = [number, number, number];
type AddLight = (to: Light[], x: number, y: number, z: number, rad: number, c: V3, k: number, size: number, ign: number, shadow: boolean, haze?: number, cone?: Light["cone"]) => void;
const cache = new Map<string, V3>();
// "255,150,60" 같은 글자를 선형 빛깔로 바꿔요.
function lin(rgb: string): V3 {
  let v = cache.get(rgb);
  if (!v) {
    const p = rgb.split(",").map((n) => Math.pow(Number(n) / 255, 2));
    cache.set(rgb, (v = [p[0] || 0, p[1] || 0, p[2] || 0]));
  }
  return v;
}

const CARRY: Record<string, { rad: number; k: number; rgb: string }> = {
  skull: { rad: 220, k: 1.5, rgb: C.fire },
  mage: { rad: 210, k: 1.4, rgb: C.violet },
  ghost: { rad: 200, k: 1.2, rgb: C.cyan },
  golem: { rad: 300, k: 1.9, rgb: C.fire },
  king: { rad: 360, k: 1.6, rgb: C.green },
  queen: { rad: 350, k: 1.6, rgb: C.pink },
};
const MAX_LIGHTS = [14, 26, 38];
const STEPS = [20, 30, 40];

export class Lighting {
  gl: LightGL | null;
  view = 0;
  lights = 0;
  casters = 0;
  private occ = mk(8, 8);
  private sil = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

  constructor() { this.gl = LightGL.create(); }

  get ok() { return !!this.gl && !this.gl.lost; }

  private silhouette(src: HTMLCanvasElement) {
    let s = this.sil.get(src);
    if (!s) {
      const m = mk(src.width, src.height);
      m.g.drawImage(src, 0, 0);
      m.g.globalCompositeOperation = "source-in";
      m.g.fillStyle = "#fff";
      m.g.fillRect(0, 0, src.width, src.height);
      this.sil.set(src, (s = m.c));
    }
    return s;
  }

  // 빛을 가리는 불투명한 것들을 흰색으로 그려요. 몬스터는 실제 그림 모양 그대로예요.
  private drawOccluders(r: Renderer, w: World, camX: number, camY: number, s: number, lw: number, lh: number) {
    const o = this.occ;
    if (o.c.width !== lw || o.c.height !== lh) { o.c.width = lw; o.c.height = lh; }
    const g = o.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = "#000";
    g.fillRect(0, 0, lw, lh);
    const zm = w.zoom;
    g.setTransform(s * zm, 0, 0, s * zm, (PAD + W / 2) * s - camX * s * zm, (PAD + H / 2) * s - camY * s * zm);
    g.fillStyle = "#fff";
    const mx = (W / 2 + PAD + 120) / zm, my = (H / 2 + PAD + 160) / zm;
    let n = 0;
    for (const e of w.enemies) {
      if (e.dead || e.fly || e.type === "ghost" || Math.abs(e.x - camX) > mx || Math.abs(e.y - camY) > my) continue;
      const sz = ENEMIES[e.type].size;
      const bob = Math.sin(e.t * 8 + e.phase) * 0.05;
      const cy = e.y + (e.type === "bat" ? -6 : 0);
      const dw = sz * (1 - bob), dh = sz * (1 + bob);
      const fr = r.sprites[e.type].frames[e.face > 0 ? 0 : 1][Math.floor(e.t * (e.type === "bat" ? 9 : 4)) % 2];
      g.drawImage(this.silhouette(fr), e.x - dw / 2, cy - sz * 0.54 * (1 + bob), dw, dh);
      n++;
    }
    for (const d of r.others) {
      if (Math.abs(d.x - camX) > mx || Math.abs(d.y - camY) > my) continue;
      const sp = this.silhouette(r.decor[d.kind]);
      g.drawImage(sp, d.x - sp.width / 2, d.y - sp.height + 10);
      n++;
    }
    const h = w.hero;
    const car = w.car;
    if (!(w.state === "dead" && w.endT > 0.1) && !car?.occ) {
      g.beginPath();
      g.ellipse(h.x, h.y + 36, 20, 14, 0, 0, TAU);
      g.ellipse(h.x, h.y + 4, 15, 28, 0, 0, TAU);
      g.fill();
      n++;
    }
    const ca = carArt();
    if (car && ca && car.born > 0.4 && car.airH < 24 && Math.abs(car.x - camX) < mx + 120 && Math.abs(car.y - camY) < my + 120) {
      const k = CAR_S * (1 + (1 - car.born) * 0.5);
      g.save();
      g.translate(car.x, car.y);
      g.rotate(car.ang - Math.PI / 2);
      g.drawImage(ca.sil, (-CAR_W * k) / 2, -CAR_CY * k, CAR_W * k, CAR_H * k);
      g.restore();
      n++;
    }
    this.casters = n;
  }

  private gather(r: Renderer, w: World, camX: number, camY: number, t: number, quality: number) {
    const zm = w.zoom;
    const out: Light[] = [];
    const small: Light[] = [];
    const add: AddLight = (to, x, y, z, rad, c, k, size, ign, shadow, haze = 0, cone) => {
      const sx = (x - camX) * zm + W / 2, sy = (y - camY) * zm + H / 2, R = rad * zm;
      if (sx < -PAD - R || sx > W + PAD + R || sy < -PAD - R || sy > H + PAD + R) return;
      to.push({ x: sx, y: sy, z: z * zm, r: R, c: [c[0] * k, c[1] * k, c[2] * k], size: size * zm, ign: ign * zm, shadow, haze, cone });
    };
    const h = w.hero;
    const car = w.car;
    const drv = !!car?.occ;
    const fl = 1 + 0.05 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23.7 + 1.3) + 0.03 * Math.sin(t * 41);
    const up = drv && car ? car.airH : 0;
    if (drv) add(out, h.x, h.y - up * AIR_RISE, 110 + up, 360 * (0.97 + 0.03 * fl), [1, 0.7, 0.4], 0.46 * fl, 22, 110 + up * AIR_IGN, true, 0.35);
    else add(out, h.x, h.y + 4, 90, 700 * (0.97 + 0.03 * fl), [1, 0.7, 0.4], 1.15 * fl, 22, 44, true, 0.5);
    if (car && car.born > 0.3) this.carLights(add, out, small, car, t);
    if (h.parryT > 0) add(out, h.x, h.y + 4, 70, 460, lin(w.bag.maker ? C.gold : C.white), 3 * Math.min(1, h.parryT / w.parryDur) + 0.6, 16, 44, true);
    if (h.dashT > 0) add(out, h.x, h.y + 10, 40, 260, lin(C.cyan), 1.8, 10, 40, true);
    for (const s of w.shots) add(out, s.x, s.y, 36, s.hostile ? 150 : 170 + s.r * 8, lin(s.rgb), s.hostile ? 1.8 : 2.3, 5, 14, true);
    for (const b of w.blades) add(out, b.x, b.y, 40, 190, lin(C.cyan), 1.5, 6, 14, true);
    for (const e of w.enemies) {
      const c = CARRY[e.type];
      if (!c || e.dead) continue;
      add(out, e.x, e.y - 4, ENEMIES[e.type].size * 0.5, c.rad, lin(c.rgb), c.k * (1 + 0.1 * Math.sin(e.t * 11 + e.phase)), 8, e.r + 8, true);
    }
    for (const s of w.strikes) {
      if (s.t < 0) continue;
      const rgb = s.rgb || (s.kind === "meteor" ? C.fire : C.green);
      add(out, s.x, s.y, 30, s.r * 2, lin(rgb), 0.9 + 0.4 * Math.sin(t * 20), 14, 10, false);
      if (s.kind === "meteor" && s.t > 0.2) {
        const k = (s.t - 0.2) / (s.delay - 0.2);
        add(out, s.x + 420 * (1 - k), s.y - 760 * (1 - k), 120, 520, lin(C.fire), 3.4, 12, 20, true);
      }
    }
    for (const z of w.zones) {
      const fire = z.kind === "fire";
      const k = Math.min(1, z.life / 0.7) * Math.min(1, (z.max - z.life) / 0.25 + 0.25);
      const f = 0.78 + 0.22 * Math.sin(t * (fire ? 13 : 24) + z.x * 0.05);
      add(out, z.x, z.y, 28, z.r * 2.1, lin(fire ? C.fire : C.cyan), 2 * k * f, 10, 12, true);
    }
    for (const wv of w.waves) add(out, wv.x, wv.y, 50, wv.r * 1.15 + 80, lin(C.ice), 3.2 * (1 - wv.r / wv.max) + 0.2, 20, 30, true);
    for (const ar of w.arcs) {
      const p = ar.t / ar.max;
      add(out, h.x + Math.cos(ar.a) * ar.R * 0.6, h.y + 10 + Math.sin(ar.a) * ar.R * 0.6, 40, 280, lin(ar.rgb), 3 * (1 - p), 14, 20, true);
    }
    for (const b of w.bombs) {
      const p = bombPos(b);
      add(out, p.x, p.y, 40, 230, lin(C.violet), 2.4, 8, 14, true);
    }
    for (const sh of w.shrooms) add(small, sh.x, sh.y - 10, 24, 190, lin(C.pink), 1.4 + 0.3 * Math.sin(sh.t * 3), 10, 0, false);
    for (const n of w.nodes) add(small, n.x, n.y - 12, 26, 130, lin(MATS[n.id].rgb), 1.2, 8, 0, false);
    for (const d of w.drops) add(small, d.x, d.y, 18, 80, lin(MATS[d.id].rgb), 1.1, 6, 0, false);
    for (const gm of w.gems) add(small, gm.x, gm.y, 18, gm.heart ? 110 : gm.coin ? 70 : 90, lin(gm.heart ? C.red : gm.coin ? C.gold : gm.rgb), 1.2, 6, 0, false);
    for (const d of r.others) {
      if (d.kind === "crystal") add(out, d.x, d.y - 38, 52, 250, lin("90,190,255"), 1.5, 14, 30, true, 0.2);
      else if (d.kind === "mushroom") add(small, d.x, d.y - 20, 26, 150, lin(C.pink), 1.1, 8, 0, false);
    }
    const hx = (h.x - camX) * zm + W / 2, hy = (h.y - camY) * zm + H / 2;
    const near = (l: Light) => Math.hypot(l.x - hx, l.y - hy);
    small.sort((a, b) => near(a) - near(b));
    const cap = MAX_LIGHTS[quality];
    out.sort((a, b) => b.r * (b.c[0] + b.c[1] + b.c[2]) - a.r * (a.c[0] + a.c[1] + a.c[2]));
    return out.slice(0, cap).concat(small.slice(0, Math.max(6, cap - Math.min(out.length, cap) + 8)));
  }

  // 자동차의 전조등(그림자까지 생겨요)·브레이크등·불타는 잔해예요.
  private carLights(put: AddLight, out: Light[], small: Light[], car: Car, t: number) {
    if (car.wreck) {
      const fade = Math.max(0.25, 1 - car.wreckT / 16);
      const fk = 0.8 + 0.2 * Math.sin(t * 17) + 0.12 * Math.sin(t * 31 + 1);
      put(out, car.x, car.y - 6, 34, 330, lin(C.fire), 1.8 * fade * fk, 24, 90, true, 0.3);
      return;
    }
    const cs = Math.cos(car.ang), sn = Math.sin(car.ang);
    const a = 0.55 + 0.45 * car.born;
    // 점프로 떠 있으면 빛도 차 그림과 같이 올라가요(자리·높이). 땅에 있는 것들이 그림자로 가리지도 못해요.
    const up = car.airH;
    if (car.lamps) {
      for (const [f, s] of LAMPS) {
        const p = carLampPt(car, f, s);
        put(out, p.x, p.y, 90 + up, 780 * (1 + 0.5 * car.beamK), [1, 0.93, 0.74], 2.1 * a * (1 + 1.2 * car.beamK), 12, 34 + up * AIR_IGN, true, 0.32, [cs, sn, 0.8, 0.17]);
      }
    }
    if (car.heat > 0.05 && car.art && car.art !== "beam") {
      const p = carLampPt(car, 0, 0);
      put(small, p.x, p.y, 30 + up, 240 + 160 * car.heat, lin(BOOST_RGB[Math.max(0, car.artLv - 1)]), 1.7 * car.heat, 18, 0, false);
    }
    if (car.boostK > 0.05) {
      const p = carLampPt(car, -64 * CAR_S, 0);
      put(small, p.x, p.y, 24 + up, 260 + 120 * car.boostK, lin(BOOST_RGB[Math.max(0, car.boostLv - 1)]), 2.2 * car.boostK * a, 14, 0, false);
    }
    for (const [f, s] of TAILS) {
      const p = carLampPt(car, f, s);
      const k = (car.lamps ? 0.5 : 0.2) + 2.2 * car.brake;
      put(small, p.x, p.y, 16 + up, 150 + 120 * car.brake, lin("255,36,28"), k * a, 6, 0, false, 0, [-cs, -sn, 0.05, 0.55]);
    }
  }

  // 전조등·브레이크등이 번지는 빛이에요. 빛 계산이 끝난 그림 위에 더해서 불이 켜진 느낌을 줘요.
  private carGlow(g: CanvasRenderingContext2D, w: World, camX: number, camY: number) {
    const car = w.car;
    if (!car || car.wreck || car.born < 0.3) return;
    const zm = w.zoom;
    const px = (x: number) => (x - camX) * zm + W / 2, py = (y: number) => (y - camY) * zm + H / 2;
    g.save();
    g.globalCompositeOperation = "lighter";
    if (car.lamps) {
      for (const [f, s] of LAMPS) {
        const p = carLampPt(car, f, s);
        drawGlow(g, "255,244,205", px(p.x), py(p.y), 28 * zm, 0.7 * car.born);
      }
    }
    for (const [f, s] of TAILS) {
      const p = carLampPt(car, f, s);
      drawGlow(g, C.red, px(p.x), py(p.y), (20 + 30 * car.brake) * zm, (0.3 + 0.55 * car.brake) * car.born);
    }
    if (car.boostK > 0.05) {
      const p = carLampPt(car, -62 * CAR_S, 0);
      drawGlow(g, BOOST_RGB[Math.max(0, car.boostLv - 1)], px(p.x), py(p.y), (60 + 50 * car.boostK) * zm, 0.8 * car.boostK);
    }
    if (car.beamK > 0.04) {
      const p = carLampPt(car, 60 * CAR_S, 0);
      drawGlow(g, "255,244,205", px(p.x), py(p.y), (50 + 90 * car.beamK) * zm, 0.7 * car.beamK);
    }
    g.restore();
    if (car.beam) {
      g.save();
      g.translate(W / 2, H / 2);
      g.scale(zm, zm);
      g.translate(-camX, -camY);
      drawBeamWedge(g, car.beam);
      g.restore();
    }
  }

  // 한 프레임: 지금까지 그린 화면(canvas)에 빛과 그림자를 입혀서 g 에 다시 그려요.
  apply(g: CanvasRenderingContext2D, canvas: HTMLCanvasElement, r: Renderer, w: World, shake: { x: number; y: number }, t: number, quality: number) {
    const gl = this.gl;
    if (!gl || gl.lost) return false;
    const q = Math.max(0, Math.min(2, quality));
    const L = layout(q);
    const camX = w.cam.x + shake.x, camY = w.cam.y + shake.y;
    this.drawOccluders(r, w, camX, camY, L.s, L.lw, L.lh);
    const lights = this.gather(r, w, camX, camY, t, q);
    const amb: V3 = [0.085, 0.085, 0.17];
    if (w.fx.flashA > 0.01) {
      const f = lin(w.fx.flashRgb), a = Math.min(0.5, w.fx.flashA) * 0.9;
      amb[0] += f[0] * a; amb[1] += f[1] * a; amb[2] += f[2] * a;
    }
    gl.render(canvas, this.occ.c, lights, amb, this.view, STEPS[q], q);
    if (gl.lost) return false;
    this.lights = lights.length;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "copy";
    g.globalAlpha = 1;
    g.drawImage(gl.canvas, 0, 0);
    g.restore();
    this.carGlow(g, w, camX, camY);
    return true;
  }
}
