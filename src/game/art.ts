import heroUrl from "../assets/heroine.png?inline";
import downUrl from "../assets/heroine_down.png?inline";
import { H, HERO_H, TAU, W, drawGlow, mk, rand } from "./util";

type G = CanvasRenderingContext2D;

export interface Hero {
  tex: HTMLCanvasElement;
  big: HTMLCanvasElement;
  face: HTMLCanvasElement;
  down: HTMLCanvasElement;
  aspect: number;
}

function scaleTo(src: HTMLCanvasElement, th: number) {
  let cur = src;
  while (cur.height / 2 >= th) {
    const n = mk(Math.round(cur.width / 2), Math.round(cur.height / 2));
    n.g.imageSmoothingQuality = "high";
    n.g.drawImage(cur, 0, 0, n.c.width, n.c.height);
    cur = n.c;
  }
  const out = mk(Math.round((src.width / src.height) * th), th);
  out.g.imageSmoothingQuality = "high";
  out.g.drawImage(cur, 0, 0, out.c.width, out.c.height);
  return out.c;
}

function loadDown(): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const B = 5;
      const { c, g } = mk(img.naturalWidth, img.naturalHeight);
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const nw = Math.floor(c.width / B);
      const nh = Math.floor(c.height / B);
      const at = (bx: number, by: number) => (((by * B + 2) * c.width + bx * B + 2) * 4);
      let x0 = nw, y0 = nh, x1 = 0, y1 = 0;
      for (let by = 0; by < nh; by++)
        for (let bx = 0; bx < nw; bx++)
          if (d[at(bx, by) + 3] > 8) {
            if (bx < x0) x0 = bx;
            if (bx > x1) x1 = bx;
            if (by < y0) y0 = by;
            if (by > y1) y1 = by;
          }
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const out = mk(w, h);
      const o = out.g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = at(x0 + x, y0 + y);
          const j = (y * w + x) * 4;
          o.data[j] = d[i]; o.data[j + 1] = d[i + 1]; o.data[j + 2] = d[i + 2]; o.data[j + 3] = d[i + 3];
        }
      out.g.putImageData(o, 0, 0);
      resolve(out.c);
    };
    img.onerror = reject;
    img.src = downUrl;
  });
}

export function loadHero(): Promise<Hero> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { c, g } = mk(img.naturalWidth, img.naturalHeight);
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++)
          if (d[(y * c.width + x) * 4 + 3] > 8) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      const crop = mk(bw, bh);
      crop.g.drawImage(c, x0, y0, bw, bh, 0, 0, bw, bh);
      const face = mk(192, 192);
      face.g.imageSmoothingQuality = "high";
      const fs = Math.round(bh * 0.18);
      face.g.drawImage(crop.c, Math.round(bw * 0.08), 0, fs, fs, 0, 0, 192, 192);
      loadDown().then((down) => resolve({ tex: scaleTo(crop.c, HERO_H * 2), big: scaleTo(crop.c, 1100), face: face.c, down, aspect: bw / bh }), reject);
    };
    img.onerror = reject;
    img.src = heroUrl;
  });
}

const wrap = (T: number, fn: (dx: number, dy: number) => void) => {
  for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) fn(dx, dy);
};

export function makeBg(): HTMLCanvasElement {
  const T = 512;
  const { c, g } = mk(T, T);
  g.fillStyle = "#120d2c";
  g.fillRect(0, 0, T, T);
  for (let i = 0; i < 3200; i++) {
    g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,10,.12)";
    g.fillRect(rand(0, T), rand(0, T), rand(1, 3), rand(1, 3));
  }
  for (let x = 0; x < T; x += 128)
    for (let y = 0; y < T; y += 128) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "120,90,255" : "40,20,90"},${rand(0.02, 0.07)})`;
      g.fillRect(x + 4, y + 4, 120, 120);
    }
  g.lineWidth = 4;
  g.strokeStyle = "#07051a";
  g.beginPath();
  for (let i = 0; i < T; i += 128) {
    g.moveTo(i, 0); g.lineTo(i, T);
    g.moveTo(0, i); g.lineTo(T, i);
  }
  g.stroke();
  g.lineWidth = 1.2;
  g.strokeStyle = "rgba(150,120,255,.22)";
  g.beginPath();
  for (let i = 0; i < T; i += 128) {
    g.moveTo(i + 3, 0); g.lineTo(i + 3, T);
    g.moveTo(0, i + 3); g.lineTo(T, i + 3);
  }
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const x = rand(0, T), y = rand(0, T);
    const pts = [[0, 0]];
    for (let k = 0; k < 5; k++) pts.push([pts[k][0] + rand(-18, 18), pts[k][1] + rand(8, 24)]);
    wrap(T, (dx, dy) => {
      g.strokeStyle = "rgba(4,2,16,.8)";
      g.lineWidth = 1.6;
      g.beginPath();
      pts.forEach(([px, py], k) => (k ? g.lineTo(x + px + dx, y + py + dy) : g.moveTo(x + px + dx, y + py + dy)));
      g.stroke();
    });
  }
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 44; i++) {
    const x = rand(0, T), y = rand(0, T), r = rand(3, 9);
    const col = Math.random() < 0.6 ? "90,70,230" : "40,200,210";
    wrap(T, (dx, dy) => drawGlow(g, col, x + dx, y + dy, r, rand(0.12, 0.3)));
  }
  g.strokeStyle = "rgba(160,130,255,.14)";
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const x = rand(60, T - 60), y = rand(60, T - 60);
    g.beginPath();
    g.arc(x, y, 26, 0, TAU);
    g.moveTo(x - 26, y); g.lineTo(x + 26, y);
    g.moveTo(x, y - 26); g.lineTo(x, y + 26);
    g.stroke();
  }
  g.globalAlpha = 1;
  return c;
}

export function makeCircle(): HTMLCanvasElement {
  const { c, g } = mk(256, 256);
  g.translate(128, 128);
  g.strokeStyle = "rgba(215,200,255,.95)";
  g.lineCap = "round";
  for (const [r, w] of [[122, 2.4], [112, 1.2], [80, 2], [72, 1]]) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
  }
  g.lineWidth = 1.4;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    g.beginPath();
    g.moveTo(Math.cos(a) * 113, Math.sin(a) * 113);
    g.lineTo(Math.cos(a) * 121, Math.sin(a) * 121);
    g.stroke();
  }
  for (const off of [0, Math.PI / 3]) {
    g.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = off + (i / 3) * TAU - Math.PI / 2;
      i ? g.lineTo(Math.cos(a) * 80, Math.sin(a) * 80) : g.moveTo(Math.cos(a) * 80, Math.sin(a) * 80);
    }
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.save();
    g.translate(Math.cos(a) * 96, Math.sin(a) * 96);
    g.rotate(a + Math.PI / 2);
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-5, 6); g.lineTo(0, -6); g.lineTo(5, 6); g.moveTo(-3, 1); g.lineTo(3, 1);
    g.stroke();
    g.restore();
  }
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 122);
  gr.addColorStop(0, "rgba(190,170,255,.22)");
  gr.addColorStop(1, "rgba(190,170,255,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, 122, 0, TAU);
  g.fill();
  return c;
}

export function makeFog(): HTMLCanvasElement {
  const T = 512;
  const { c, g } = mk(T, T);
  for (let i = 0; i < 9; i++) {
    const x = rand(0, T), y = rand(0, T), r = rand(110, 210);
    wrap(T, (dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, "rgba(150,130,255,.5)");
      gr.addColorStop(1, "rgba(150,130,255,0)");
      g.fillStyle = gr;
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    });
  }
  return c;
}

export function makeVignette(): HTMLCanvasElement {
  const { c, g } = mk(W, H);
  const gr = g.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 820);
  gr.addColorStop(0, "rgba(2,0,14,0)");
  gr.addColorStop(1, "rgba(2,0,14,.82)");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  return c;
}

export type DecorKind = "crystal" | "mushroom" | "stone" | "pillar";

function base(g: G, rgb: string, x: number, y: number, rx: number) {
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(x, y);
  g.scale(1, 0.35);
  drawGlow(g, rgb, 0, 0, rx, 0.55);
  g.restore();
}

export function makeDecor(): Record<DecorKind, HTMLCanvasElement> {
  const out = {} as Record<DecorKind, HTMLCanvasElement>;
  {
    const { c, g } = mk(120, 150);
    base(g, "120,200,255", 60, 132, 62);
    for (const [x, h, w, a] of [[60, 104, 15, 0], [38, 70, 11, -0.3], [82, 60, 11, 0.35]]) {
      g.save();
      g.translate(x, 132);
      g.rotate(a);
      const gr = g.createLinearGradient(-w, 0, w, -h);
      gr.addColorStop(0, "#3a6cd8");
      gr.addColorStop(0.5, "#8fe0ff");
      gr.addColorStop(1, "#e8fbff");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-w, 0); g.lineTo(-w * 0.8, -h * 0.8); g.lineTo(0, -h); g.lineTo(w * 0.8, -h * 0.8); g.lineTo(w, 0);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.7)";
      g.lineWidth = 1.5;
      g.stroke();
      g.restore();
    }
    out.crystal = c;
  }
  {
    const { c, g } = mk(110, 90);
    base(g, "90,255,200", 55, 76, 54);
    for (const [x, y, r, col] of [[55, 70, 24, "#3de6b4"], [26, 74, 15, "#ff7ad8"], [84, 74, 14, "#7ad0ff"]] as const) {
      g.fillStyle = "#e8e0d0";
      g.fillRect(x - r * 0.18, y - r * 0.5, r * 0.36, r * 0.6);
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y - r * 0.5, r, r * 0.7, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.8)";
      for (const [dx, dy] of [[-0.4, -0.15], [0.2, -0.3], [0.5, -0.1]]) g.fillRect(x + dx * r, y - r * 0.5 + dy * r, 3, 3);
    }
    out.mushroom = c;
  }
  {
    const { c, g } = mk(100, 110);
    base(g, "160,120,255", 50, 96, 48);
    g.beginPath();
    g.moveTo(12, 96); g.lineTo(18, 40); g.lineTo(40, 14); g.lineTo(70, 20); g.lineTo(86, 50); g.lineTo(90, 96);
    g.closePath();
    const gr = g.createLinearGradient(0, 14, 0, 96);
    gr.addColorStop(0, "#5a4f86");
    gr.addColorStop(1, "#201a3a");
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = "#0c0820";
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = "#c9a8ff";
    g.shadowColor = "#a07cff";
    g.shadowBlur = 10;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(50, 36); g.lineTo(50, 78); g.moveTo(36, 50); g.lineTo(64, 50); g.moveTo(40, 66); g.lineTo(60, 66);
    g.stroke();
    out.stone = c;
  }
  {
    const { c, g } = mk(80, 160);
    base(g, "140,110,255", 40, 146, 40);
    g.beginPath();
    g.moveTo(14, 146); g.lineTo(14, 40); g.lineTo(24, 30); g.lineTo(34, 40); g.lineTo(46, 22); g.lineTo(66, 36); g.lineTo(66, 146);
    g.closePath();
    const gr = g.createLinearGradient(14, 0, 66, 0);
    gr.addColorStop(0, "#3a3360");
    gr.addColorStop(0.5, "#6a6296");
    gr.addColorStop(1, "#2a2448");
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = "#0c0820";
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = "rgba(10,6,30,.6)";
    g.lineWidth = 1.5;
    for (let y = 60; y < 140; y += 22) {
      g.beginPath();
      g.moveTo(14, y); g.lineTo(66, y);
      g.stroke();
    }
    g.fillStyle = "rgba(80,230,190,.5)";
    g.fillRect(14, 120, 16, 26);
    out.pillar = c;
  }
  return out;
}

export function makeGem(rgb: string): HTMLCanvasElement {
  const { c, g } = mk(40, 40);
  g.beginPath();
  g.moveTo(20, 3); g.lineTo(33, 18); g.lineTo(20, 37); g.lineTo(7, 18);
  g.closePath();
  const gr = g.createLinearGradient(8, 3, 32, 37);
  gr.addColorStop(0, "#fff");
  gr.addColorStop(0.35, `rgb(${rgb})`);
  gr.addColorStop(1, `rgba(${rgb},.55)`);
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.9)";
  g.lineWidth = 1.6;
  g.stroke();
  g.beginPath();
  g.moveTo(7, 18); g.lineTo(33, 18); g.moveTo(20, 3); g.lineTo(20, 37);
  g.strokeStyle = "rgba(255,255,255,.4)";
  g.lineWidth = 1;
  g.stroke();
  return c;
}

export function makeHeart(): HTMLCanvasElement {
  const { c, g } = mk(48, 48);
  g.beginPath();
  g.moveTo(24, 42);
  g.bezierCurveTo(2, 28, 4, 8, 17, 8);
  g.bezierCurveTo(21, 8, 24, 11, 24, 14);
  g.bezierCurveTo(24, 11, 27, 8, 31, 8);
  g.bezierCurveTo(44, 8, 46, 28, 24, 42);
  const gr = g.createLinearGradient(0, 8, 0, 42);
  gr.addColorStop(0, "#ff9ab8");
  gr.addColorStop(1, "#e0245e");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "rgba(255,255,255,.7)";
  g.beginPath();
  g.ellipse(15, 17, 4, 2.4, -0.6, 0, TAU);
  g.fill();
  return c;
}
