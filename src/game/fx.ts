import { TAU, glow, rand } from "./util";

interface P {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number;
  rgb: string; drag: number; gy: number; line: boolean; shrink: boolean;
}
interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; rgb: string; w: number }
interface Bolt { pts: number[]; life: number; max: number; rgb: string; w: number }
interface Txt { x: number; y: number; life: number; max: number; size: number; color: string; str: string }

const N = 1500;
export const FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';

export class Fx {
  parts: P[] = Array.from({ length: N }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, rgb: "255,255,255", drag: 0, gy: 0, line: false, shrink: true }));
  pi = 0;
  rings: Ring[] = [];
  bolts: Bolt[] = [];
  texts: Txt[] = [];
  trauma = 0;
  flashA = 0;
  flashRgb = "255,255,255";
  density = 1;

  clear() {
    for (const p of this.parts) p.life = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.texts.length = 0;
    this.trauma = 0;
    this.flashA = 0;
  }

  emit(x: number, y: number, vx: number, vy: number, life: number, size: number, rgb: string, drag = 0, gy = 0, line = false, shrink = true) {
    const p = this.parts[this.pi++ % N];
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.size = size;
    p.rgb = rgb; p.drag = drag; p.gy = gy; p.line = line; p.shrink = shrink;
  }

  burst(x: number, y: number, rgb: string, n: number, speed: number, life: number, size: number, line = false, drag = 2.2) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = speed * rand(0.2, 1);
      this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, life * rand(0.6, 1.2), size * rand(0.6, 1.2), rgb, drag, 0, line);
    }
  }

  ring(x: number, y: number, r0: number, r1: number, life: number, rgb: string, w = 4) {
    this.rings.push({ x, y, r0, r1, life, max: life, rgb, w });
  }

  bolt(x1: number, y1: number, x2: number, y2: number, rgb: string, life = 0.25, w = 3) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(3, Math.floor(d / 22));
    const nx = -(y2 - y1) / d;
    const ny = (x2 - x1) / d;
    const pts = [x1, y1];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const o = rand(-1, 1) * 22 * Math.sin(t * Math.PI);
      pts.push(x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o);
    }
    pts.push(x2, y2);
    this.bolts.push({ pts, life, max: life, rgb, w });
  }

  text(x: number, y: number, str: string, color: string, size = 20) {
    if (this.texts.length > 90) this.texts.shift();
    this.texts.push({ x: x + rand(-8, 8), y, life: 0.8, max: 0.8, size, color, str });
  }

  shake(a: number) {
    this.trauma = Math.min(1, this.trauma + a);
  }

  flash(rgb: string, a: number) {
    this.flashRgb = rgb;
    this.flashA = Math.max(this.flashA, a);
  }

  shakeOffset() {
    const s = this.trauma * this.trauma * 20;
    return { x: rand(-s, s), y: rand(-s, s) };
  }

  update(dt: number) {
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vy *= k;
      p.vy += p.gy * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) if ((this.rings[i].life -= dt) <= 0) this.rings.splice(i, 1);
    for (let i = this.bolts.length - 1; i >= 0; i--) if ((this.bolts[i].life -= dt) <= 0) this.bolts.splice(i, 1);
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 46 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.flashA = Math.max(0, this.flashA - dt * 2.2);
  }

  drawAdd(g: CanvasRenderingContext2D) {
    g.lineCap = "round";
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      const a = p.life / p.max;
      if (p.line) {
        g.globalAlpha = Math.min(1, a * 1.4);
        g.strokeStyle = `rgb(${p.rgb})`;
        g.lineWidth = p.size * (p.shrink ? a : 1) * 0.6 + 0.6;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        g.stroke();
      } else {
        const r = p.size * (p.shrink ? 0.35 + 0.65 * a : 1) * 2.4;
        g.globalAlpha = Math.min(1, a * 1.5);
        g.drawImage(glow(p.rgb), p.x - r, p.y - r, r * 2, r * 2);
      }
    }
    for (const r of this.rings) {
      const t = 1 - r.life / r.max;
      const e = 1 - (1 - t) * (1 - t) * (1 - t);
      g.globalAlpha = (1 - t) * 0.9;
      g.strokeStyle = `rgb(${r.rgb})`;
      g.lineWidth = r.w * (1 - t * 0.7) + 1;
      g.beginPath();
      g.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU);
      g.stroke();
    }
    for (const b of this.bolts) {
      const a = b.life / b.max;
      g.beginPath();
      g.moveTo(b.pts[0], b.pts[1]);
      for (let i = 2; i < b.pts.length; i += 2) g.lineTo(b.pts[i], b.pts[i + 1]);
      g.globalAlpha = a * 0.35;
      g.strokeStyle = `rgb(${b.rgb})`;
      g.lineWidth = b.w * 5;
      g.stroke();
      g.globalAlpha = a;
      g.strokeStyle = "#fff";
      g.lineWidth = b.w;
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  drawText(g: CanvasRenderingContext2D) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    for (const t of this.texts) {
      const a = t.life / t.max;
      const pop = 1 + Math.max(0, a - 0.85) * 5;
      g.globalAlpha = Math.min(1, a * 2);
      g.font = `900 ${t.size * pop}px ${FONT}`;
      g.lineWidth = 4;
      g.strokeStyle = "rgba(10,5,30,.9)";
      g.strokeText(t.str, t.x, t.y);
      g.fillStyle = t.color;
      g.fillText(t.str, t.x, t.y);
    }
    g.globalAlpha = 1;
  }
}
