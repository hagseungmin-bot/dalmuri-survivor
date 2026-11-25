import { ENEMIES, type EnemyType } from "./data";
import { mk } from "./util";

type G = CanvasRenderingContext2D;
type Draw = (g: G, f: number) => void;

function grad(g: G, y0: number, y1: number, stops: [number, string][]) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
function ell(g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fill();
}
function eyes(g: G, y: number, dx: number, r: number, pr: number, ox = 0, oy = 1.5) {
  for (const s of [-1, 1]) {
    ell(g, 50 + s * dx, y, r, r * 1.1, "#fff");
    ell(g, 50 + s * dx + ox, y + oy, pr, pr * 1.15, "#1a0c2e");
    ell(g, 50 + s * dx + ox - pr * 0.3, y + oy - pr * 0.4, pr * 0.32, pr * 0.32, "#fff");
  }
}

const slimeBody = (g: G, f: number, w: number, top: number, cols: [string, string, string, string]) => {
  const h = f ? 4 : 0;
  g.beginPath();
  g.moveTo(50 - w, 80);
  g.bezierCurveTo(50 - w - 4, top + 24 - h, 50 - w * 0.55, top - h, 50, top - h);
  g.bezierCurveTo(50 + w * 0.55, top - h, 50 + w + 4, top + 24 - h, 50 + w, 80);
  g.quadraticCurveTo(50, 92 + h * 0.4, 50 - w, 80);
  g.fillStyle = grad(g, top, 90, [[0, cols[0]], [0.4, cols[1]], [1, cols[2]]]);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = cols[3];
  g.stroke();
  ell(g, 50 - w * 0.4, top + 16, w * 0.22, 6, "rgba(255,255,255,.55)", -0.5);
  ell(g, 50 + w * 0.2, top + 10, 3, 2, "rgba(255,255,255,.5)");
};

const ART: Record<EnemyType, Draw> = {
  slime: (g, f) => {
    slimeBody(g, f, 38, 26, ["#c4ffd9", "#35d487", "#157a58", "#0a4a38"]);
    eyes(g, 58, 12, 8.5, 4.2);
    g.strokeStyle = "#0a4a38";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(50, 70, 5, 0.2, Math.PI - 0.2);
    g.stroke();
  },
  bat: (g, f) => {
    const up = f ? 62 : 26;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(50 + s * 8, 54);
      g.quadraticCurveTo(50 + s * 30, up - 12, 50 + s * 46, up);
      g.quadraticCurveTo(50 + s * 38, up + 12, 50 + s * 34, up + 6);
      g.quadraticCurveTo(50 + s * 28, up + 22, 50 + s * 22, up + 14);
      g.quadraticCurveTo(50 + s * 16, up + 26, 50 + s * 8, 66);
      g.fillStyle = grad(g, 20, 70, [[0, "#9b4bd0"], [1, "#4a1d78"]]);
      g.fill();
      g.strokeStyle = "#220c3d";
      g.lineWidth = 2.5;
      g.stroke();
    }
    ell(g, 50, 56, 13, 16, grad(g, 40, 72, [[0, "#6a3a9a"], [1, "#2c1450"]]));
    for (const s of [-1, 1]) {
      g.fillStyle = "#3b1d63";
      g.beginPath();
      g.moveTo(50 + s * 5, 44);
      g.lineTo(50 + s * 11, 30);
      g.lineTo(50 + s * 13, 46);
      g.fill();
      ell(g, 50 + s * 5, 52, 3.4, 3.4, "#ff7a9a");
      ell(g, 50 + s * 5, 52, 1.4, 1.4, "#fff");
    }
    g.fillStyle = "#fff";
    g.fillRect(47, 63, 2, 4);
    g.fillRect(52, 63, 2, 4);
  },
  ghost: (g, f) => {
    const w = f ? 3 : -3;
    g.beginPath();
    g.moveTo(20, 60);
    g.arc(50, 52, 30, Math.PI, 0);
    g.lineTo(80, 88 + w);
    for (let i = 0; i < 3; i++) g.quadraticCurveTo(73 - i * 20, 98 - w, 66 - i * 20 + (i === 2 ? -6 : 0), 88 + w);
    g.lineTo(20, 88 - w);
    g.closePath();
    g.fillStyle = grad(g, 20, 90, [[0, "rgba(255,255,255,.96)"], [1, "rgba(150,215,255,.72)"]]);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = "rgba(90,170,230,.9)";
    g.stroke();
    ell(g, 40, 52, 5, 8, "#10223a");
    ell(g, 60, 52, 5, 8, "#10223a");
    ell(g, 50, 68, 4, 6 + w * 0.3, "#10223a");
    ell(g, 38, 50, 1.6, 2, "#8fe8ff");
    ell(g, 58, 50, 1.6, 2, "#8fe8ff");
  },
  skull: (g, f) => {
    for (const [x, h, c] of [[36, 28, "#ff6a1f"], [50, 40, "#ff9a2e"], [64, 28, "#ff6a1f"]] as const) {
      const k = f ? 5 : 0;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - 9, 42);
      g.quadraticCurveTo(x - 6, 28, x, 42 - h - k);
      g.quadraticCurveTo(x + 6, 28, x + 9, 42);
      g.fill();
    }
    ell(g, 50, 56, 25, 24, grad(g, 32, 80, [[0, "#fff6e8"], [1, "#cdbfae"]]));
    g.fillStyle = "#d9ccba";
    g.beginPath();
    g.roundRect(37, 70, 26, 14, 4);
    g.fill();
    g.strokeStyle = "#7a6a58";
    g.lineWidth = 1.6;
    for (let x = 42; x < 62; x += 5) {
      g.beginPath();
      g.moveTo(x, 73);
      g.lineTo(x, 83);
      g.stroke();
    }
    ell(g, 40, 56, 7.5, 8.5, "#1a0a08");
    ell(g, 60, 56, 7.5, 8.5, "#1a0a08");
    ell(g, 40, 57, 3.2, 3.2, "#ffb347");
    ell(g, 60, 57, 3.2, 3.2, "#ffb347");
    g.fillStyle = "#3a2218";
    g.beginPath();
    g.moveTo(50, 63);
    g.lineTo(46, 70);
    g.lineTo(54, 70);
    g.fill();
  },
  mage: (g, f) => {
    g.beginPath();
    g.moveTo(50, 12);
    g.bezierCurveTo(30, 18, 26, 40, 20, 62);
    g.lineTo(10, 92);
    g.quadraticCurveTo(30, 86, 50, 94);
    g.quadraticCurveTo(70, 86, 90, 92);
    g.lineTo(80, 62);
    g.bezierCurveTo(74, 40, 70, 18, 50, 12);
    g.fillStyle = grad(g, 12, 94, [[0, "#6a3cc0"], [0.5, "#3a1d78"], [1, "#150a32"]]);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = "#c9a8ff";
    g.stroke();
    ell(g, 50, 40, 14, 17, "#07030f");
    for (const s of [-1, 1]) {
      ell(g, 50 + s * 6, 41, 3.6, 3, "#ff6bd0");
      ell(g, 50 + s * 6, 41, 1.5, 1.2, "#fff");
    }
    const oy = f ? -4 : 0;
    ell(g, 80, 62 + oy, 11, 11, "rgba(255,110,208,.35)");
    ell(g, 80, 62 + oy, 6, 6, "#ff7ad8");
    ell(g, 78, 60 + oy, 2.4, 2.4, "#fff");
  },
  golem: (g, f) => {
    const a = f ? 4 : 0;
    for (const s of [-1, 1]) {
      ell(g, 50 + s * 36, 56 + a * s, 15, 17, grad(g, 40, 76, [[0, "#7a6866"], [1, "#3a2d30"]]));
      g.strokeStyle = "#ff7a2a";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(50 + s * 32, 48 + a * s);
      g.lineTo(50 + s * 38, 58 + a * s);
      g.lineTo(50 + s * 33, 66 + a * s);
      g.stroke();
      g.fillStyle = "#2a2024";
      g.fillRect(50 + s * 20 - 8, 80, 16, 14);
    }
    g.beginPath();
    g.roundRect(24, 32, 52, 52, 12);
    g.fillStyle = grad(g, 32, 84, [[0, "#8a7674"], [1, "#43353a"]]);
    g.fill();
    g.strokeStyle = "#241a1e";
    g.lineWidth = 3;
    g.stroke();
    g.beginPath();
    g.roundRect(35, 12, 30, 26, 8);
    g.fillStyle = grad(g, 12, 38, [[0, "#9a8684"], [1, "#54444a"]]);
    g.fill();
    g.stroke();
    g.fillStyle = "#ffb04a";
    g.shadowColor = "#ff6a1a";
    g.shadowBlur = 8;
    g.fillRect(40, 22, 20, 5);
    g.strokeStyle = "#ff7a2a";
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(34, 44);
    g.lineTo(44, 52);
    g.lineTo(40, 62);
    g.lineTo(52, 70);
    g.moveTo(66, 42);
    g.lineTo(58, 54);
    g.lineTo(64, 66);
    g.stroke();
    g.shadowBlur = 0;
  },
  king: (g, f) => {
    slimeBody(g, f, 44, 28, ["#bfffd8", "#2fcf7f", "#0e6a4c", "#073a2c"]);
    g.fillStyle = "#ffd75a";
    g.strokeStyle = "#8a5a10";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(30, 34);
    g.lineTo(32, 14);
    g.lineTo(42, 26);
    g.lineTo(50, 8);
    g.lineTo(58, 26);
    g.lineTo(68, 14);
    g.lineTo(70, 34);
    g.closePath();
    g.fill();
    g.stroke();
    ell(g, 50, 24, 3, 3, "#ff4a6a");
    ell(g, 36, 28, 2.2, 2.2, "#4aa8ff");
    ell(g, 64, 28, 2.2, 2.2, "#4aa8ff");
    eyes(g, 56, 14, 9, 4.6);
    g.strokeStyle = "#073a2c";
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(30, 46);
    g.lineTo(44, 52);
    g.moveTo(70, 46);
    g.lineTo(56, 52);
    g.stroke();
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(40, 70);
    g.lineTo(60, 70);
    g.lineTo(56, 78);
    g.lineTo(50, 72);
    g.lineTo(44, 78);
    g.fill();
  },
  queen: (g, f) => {
    slimeBody(g, f, 44, 30, ["#ffe0f2", "#ff86c8", "#b8308a", "#5e0f48"]);
    for (let i = 0; i < 7; i++) ell(g, 34 + i * 5.3, 73 + 5 * Math.sin((i / 6) * Math.PI), 2.6, 2.6, "#fff6fb");
    g.fillStyle = "#ffe27a";
    g.strokeStyle = "#9a6a12";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(31, 38);
    g.lineTo(33, 22);
    g.lineTo(41, 30);
    g.lineTo(50, 12);
    g.lineTo(59, 30);
    g.lineTo(67, 22);
    g.lineTo(69, 38);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#ff3f86";
    g.beginPath();
    g.moveTo(50, 34);
    g.bezierCurveTo(41, 28, 45, 20, 50, 25);
    g.bezierCurveTo(55, 20, 59, 28, 50, 34);
    g.fill();
    ell(g, 36, 30, 2.2, 2.2, "#7ad8ff");
    ell(g, 64, 30, 2.2, 2.2, "#7ad8ff");
    eyes(g, 56, 13, 8.6, 4.6);
    g.strokeStyle = "#3a0a2c";
    g.lineWidth = 2.6;
    for (const s of [-1, 1]) {
      for (const [a, b] of [[8, -2], [11, -7], [13, -12]]) {
        g.beginPath();
        g.moveTo(50 + s * (13 + a * 0.6), 52 + b * 0.2);
        g.lineTo(50 + s * (13 + a + 4), 48 + b);
        g.stroke();
      }
      ell(g, 50 + s * 26, 66, 6, 3.4, "rgba(255,70,130,.5)");
    }
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(50, 66, 6.5, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
  },
};

export interface EnemySprite {
  frames: HTMLCanvasElement[][];
  flash: HTMLCanvasElement[][];
}

function mirror(c: HTMLCanvasElement) {
  const { c: out, g } = mk(c.width, c.height);
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(c, 0, 0);
  return out;
}

export function buildEnemySprites(): Record<EnemyType, EnemySprite> {
  const out = {} as Record<EnemyType, EnemySprite>;
  for (const t of Object.keys(ART) as EnemyType[]) {
    const S = ENEMIES[t].size * 2;
    const frames: HTMLCanvasElement[] = [];
    const flash: HTMLCanvasElement[] = [];
    for (let f = 0; f < 2; f++) {
      const { c, g } = mk(S, S);
      g.scale(S / 100, S / 100);
      ART[t](g, f);
      frames.push(c);
      const { c: fc, g: fg } = mk(S, S);
      fg.drawImage(c, 0, 0);
      fg.globalCompositeOperation = "source-atop";
      fg.fillStyle = "rgba(255,255,255,.88)";
      fg.fillRect(0, 0, S, S);
      flash.push(fc);
    }
    out[t] = { frames: [frames, frames.map(mirror)], flash: [flash, flash.map(mirror)] };
  }
  return out;
}
