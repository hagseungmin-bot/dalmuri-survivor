import { C, TAU, drawGlow, mk } from "./util";

type G = CanvasRenderingContext2D;

export const NPC_W = 300;
export const NPC_H = 420;
const K = 1.5;

function grad(g: G, y0: number, y1: number, stops: [number, string][]) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
function ell(g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fill();
}
function star(g: G, x: number, y: number, r: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const rr = i % 2 ? r * 0.36 : r;
    (i ? g.lineTo : g.moveTo).call(g, x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}
function limb(g: G, pts: number[], w: number, fill: string, edge: string) {
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [lw, c] of [[w + 6, edge], [w, fill]] as const) {
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.stroke();
  }
}

function witch(g: G) {
  ell(g, 150, 408, 96, 12, "rgba(0,0,0,.38)");
  g.beginPath();
  g.moveTo(102, 118);
  g.bezierCurveTo(66, 180, 66, 262, 92, 318);
  g.lineTo(208, 318);
  g.bezierCurveTo(234, 262, 234, 180, 198, 118);
  g.closePath();
  g.fillStyle = grad(g, 118, 318, [[0, "#3b1c7e"], [1, "#150a36"]]);
  g.fill();

  g.beginPath();
  g.moveTo(114, 212);
  g.bezierCurveTo(96, 280, 60, 342, 46, 404);
  g.quadraticCurveTo(150, 430, 254, 404);
  g.bezierCurveTo(240, 342, 204, 280, 186, 212);
  g.closePath();
  g.fillStyle = grad(g, 212, 410, [[0, "#6a3fc6"], [0.45, "#3a1a86"], [1, "#170a3c"]]);
  g.fill();
  g.strokeStyle = "#10062a";
  g.lineWidth = 3.2;
  g.stroke();
  g.strokeStyle = "#f2c24a";
  g.lineWidth = 4.5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(50, 397);
  g.quadraticCurveTo(150, 423, 250, 397);
  g.stroke();
  for (const [x, y, r] of [[104, 296, 5], [196, 326, 6], [146, 358, 5], [212, 270, 4], [88, 346, 4], [160, 292, 3.4]] as const) star(g, x, y, r, "#ffd75a");

  g.beginPath();
  g.moveTo(116, 214);
  g.bezierCurveTo(92, 238, 74, 270, 62, 304);
  g.lineTo(104, 314);
  g.bezierCurveTo(110, 280, 128, 254, 140, 236);
  g.closePath();
  g.fillStyle = grad(g, 214, 314, [[0, "#7a4ad8"], [1, "#3a1c86"]]);
  g.fill();
  g.strokeStyle = "#10062a";
  g.lineWidth = 3;
  g.stroke();
  g.beginPath();
  g.moveTo(184, 214);
  g.bezierCurveTo(210, 226, 230, 246, 240, 270);
  g.lineTo(214, 290);
  g.bezierCurveTo(204, 266, 192, 250, 170, 240);
  g.closePath();
  g.fillStyle = grad(g, 214, 290, [[0, "#7a4ad8"], [1, "#3a1c86"]]);
  g.fill();
  g.stroke();

  ell(g, 80, 312, 11, 10, "#f6d3bd");
  g.fillStyle = "rgba(120,230,255,.28)";
  g.beginPath();
  g.arc(76, 284, 24, 0, TAU);
  g.fill();
  ell(g, 76, 284, 10, 10, "#c8f6ff");
  ell(g, 73, 281, 3.4, 3.4, "#fff");

  ell(g, 226, 284, 11, 10, "#f6d3bd");
  g.fillStyle = "#a06a3a";
  g.fillRect(220, 226, 14, 12);
  g.fillStyle = "#e8e0ff";
  g.fillRect(219, 236, 16, 14);
  ell(g, 227, 262, 19, 19, grad(g, 244, 282, [[0, "#ff9ae0"], [1, "#a02a9a"]]));
  g.strokeStyle = "#e8d8ff";
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(227, 262, 19, 0, TAU);
  g.stroke();
  ell(g, 220, 255, 4, 6, "rgba(255,255,255,.7)", -0.5);
  ell(g, 232, 270, 2.4, 2.4, "rgba(255,255,255,.55)");

  g.fillStyle = "#f2d0b8";
  g.fillRect(138, 184, 24, 34);
  ell(g, 150, 146, 47, 45, grad(g, 100, 190, [[0, "#ffe9d8"], [1, "#f0c2a4"]]));

  g.beginPath();
  g.moveTo(100, 140);
  g.bezierCurveTo(100, 110, 128, 100, 152, 100);
  g.bezierCurveTo(176, 100, 200, 110, 200, 140);
  g.bezierCurveTo(196, 126, 186, 124, 176, 130);
  g.bezierCurveTo(168, 120, 158, 122, 150, 130);
  g.bezierCurveTo(140, 122, 130, 122, 124, 130);
  g.bezierCurveTo(114, 124, 104, 126, 100, 140);
  g.closePath();
  g.fillStyle = grad(g, 100, 142, [[0, "#3a1c80"], [1, "#24104e"]]);
  g.fill();
  g.strokeStyle = "#c8b0ff";
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(128, 108);
  g.quadraticCurveTo(122, 124, 134, 134);
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(150 + s * 48, 130);
    g.bezierCurveTo(150 + s * 60, 170, 150 + s * 56, 212, 150 + s * 40, 232);
    g.bezierCurveTo(150 + s * 36, 200, 150 + s * 38, 170, 150 + s * 40, 150);
    g.closePath();
    g.fillStyle = "#2a1260";
    g.fill();
  }

  for (const s of [-1, 1]) {
    const ex = 150 + s * 19;
    ell(g, ex, 150, 10.5, 12, "#fff");
    ell(g, ex + s * 0.6, 152, 7.6, 9.6, grad(g, 142, 162, [[0, "#9a6cff"], [1, "#4a22b8"]]));
    ell(g, ex + s * 0.6, 153, 3.6, 5.2, "#140632");
    ell(g, ex - 2.4, 147, 2.8, 2.8, "#fff");
    ell(g, ex + 2.6, 156, 1.4, 1.4, "rgba(255,255,255,.8)");
    g.strokeStyle = "#1c0a3e";
    g.lineWidth = 3.2;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(ex - 11, 146);
    g.quadraticCurveTo(ex, 136, ex + 11, 146);
    g.stroke();
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(ex + s * 11, 146);
    g.lineTo(ex + s * 16, 141);
    g.stroke();
    ell(g, 150 + s * 31, 168, 8, 4.6, "rgba(255,110,150,.5)");
  }
  g.strokeStyle = "#a0405a";
  g.lineWidth = 2.6;
  g.beginPath();
  g.arc(150, 170, 6.5, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();

  g.beginPath();
  g.ellipse(150, 106, 102, 27, 0, 0, TAU);
  g.fillStyle = grad(g, 80, 132, [[0, "#4a28a0"], [1, "#1a0a42"]]);
  g.fill();
  g.strokeStyle = "#0e0524";
  g.lineWidth = 3;
  g.stroke();
  g.beginPath();
  g.moveTo(94, 104);
  g.bezierCurveTo(100, 62, 146, 36, 178, -6);
  g.bezierCurveTo(176, 30, 208, 64, 206, 104);
  g.quadraticCurveTo(150, 124, 94, 104);
  g.closePath();
  g.fillStyle = grad(g, -6, 120, [[0, "#6a3cc8"], [0.55, "#34187c"], [1, "#1c0c48"]]);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(96, 96);
  g.quadraticCurveTo(150, 116, 204, 96);
  g.lineTo(206, 108);
  g.quadraticCurveTo(150, 128, 94, 108);
  g.closePath();
  g.fillStyle = "#f2c24a";
  g.fill();
  g.strokeStyle = "#8a5a10";
  g.lineWidth = 2;
  g.stroke();
  ell(g, 150, 106, 13, 13, "#ffd75a");
  ell(g, 155, 104, 10.5, 10.5, "#3a1c80");
  star(g, 150, 58, 6, "#ffd75a");
  star(g, 126, 84, 4, "#ffe9a0");
  star(g, 178, 50, 3.4, "#ffe9a0");
  ell(g, 150, 214, 5.5, 5.5, "#ffd75a");
}

function smith(g: G) {
  ell(g, 150, 408, 104, 13, "rgba(0,0,0,.4)");
  g.beginPath();
  g.roundRect(80, 190, 140, 170, 34);
  g.fillStyle = grad(g, 190, 360, [[0, "#d04a36"], [1, "#8a2a20"]]);
  g.fill();
  g.strokeStyle = "#3a1410";
  g.lineWidth = 3.4;
  g.stroke();
  g.beginPath();
  g.moveTo(112, 206);
  g.lineTo(188, 206);
  g.lineTo(204, 358);
  g.lineTo(96, 358);
  g.closePath();
  g.fillStyle = grad(g, 206, 358, [[0, "#a06a3c"], [1, "#5c3820"]]);
  g.fill();
  g.strokeStyle = "#2c1a0e";
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = "#7a4a28";
  g.lineWidth = 6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(116, 206);
  g.lineTo(124, 188);
  g.moveTo(184, 206);
  g.lineTo(176, 188);
  g.stroke();
  g.fillStyle = "#6a4024";
  g.beginPath();
  g.roundRect(126, 286, 48, 38, 6);
  g.fill();
  g.strokeStyle = "#e0b070";
  g.lineWidth = 1.6;
  g.setLineDash([4, 3]);
  g.stroke();
  g.setLineDash([]);

  limb(g, [90, 218, 54, 270, 86, 318], 32, "#e2a276", "#8a4a2a");
  limb(g, [90, 218, 72, 246], 40, "#c43a2c", "#5a1a14");
  ell(g, 88, 320, 17, 15, "#e2a276");
  limb(g, [210, 218, 248, 256, 242, 212], 32, "#e2a276", "#8a4a2a");
  limb(g, [210, 218, 228, 240], 40, "#c43a2c", "#5a1a14");
  ell(g, 242, 206, 17, 16, "#e2a276");
  g.strokeStyle = "#7a4a28";
  g.lineWidth = 11;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(244, 232);
  g.lineTo(244, 112);
  g.stroke();
  g.strokeStyle = "#b0764a";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(241, 226);
  g.lineTo(241, 118);
  g.stroke();
  g.save();
  g.translate(244, 104);
  g.rotate(-0.12);
  g.beginPath();
  g.roundRect(-34, -17, 68, 34, 7);
  g.fillStyle = grad(g, -17, 17, [[0, "#c8cede"], [0.5, "#8890a8"], [1, "#4a5068"]]);
  g.fill();
  g.strokeStyle = "#20243a";
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = "rgba(255,255,255,.55)";
  g.fillRect(-28, -12, 56, 4);
  g.restore();

  g.fillStyle = "#d08a5e";
  g.fillRect(132, 180, 36, 36);
  ell(g, 104, 150, 8, 12, "#d8986a");
  ell(g, 196, 150, 8, 12, "#d8986a");
  ell(g, 150, 148, 50, 47, grad(g, 100, 196, [[0, "#f0b88a"], [1, "#d98e60"]]));
  g.strokeStyle = "#8a4a2a";
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(150, 148, 50, 47, 0, 0, TAU);
  g.stroke();

  g.beginPath();
  g.moveTo(102, 150);
  g.bezierCurveTo(100, 196, 124, 232, 150, 232);
  g.bezierCurveTo(176, 232, 200, 196, 198, 150);
  g.bezierCurveTo(190, 168, 176, 172, 164, 168);
  g.quadraticCurveTo(150, 176, 136, 168);
  g.bezierCurveTo(124, 172, 110, 168, 102, 150);
  g.closePath();
  g.fillStyle = grad(g, 150, 232, [[0, "#b25a2a"], [1, "#6e3016"]]);
  g.fill();
  g.strokeStyle = "#3e1a0a";
  g.lineWidth = 2.6;
  g.stroke();
  g.strokeStyle = "rgba(255,190,120,.45)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(128, 190);
  g.quadraticCurveTo(136, 214, 150, 220);
  g.moveTo(172, 190);
  g.quadraticCurveTo(164, 214, 150, 220);
  g.stroke();
  g.beginPath();
  g.moveTo(132, 183);
  g.quadraticCurveTo(150, 200, 168, 183);
  g.quadraticCurveTo(150, 190, 132, 183);
  g.fillStyle = "#2a0e06";
  g.fill();
  g.fillStyle = "#fff6e8";
  g.fillRect(141, 185, 18, 3);
  ell(g, 150, 162, 11, 9, "#e09a6c");
  g.strokeStyle = "#8a4a2a";
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(150, 162, 11, 0.1 * Math.PI, 0.9 * Math.PI);
  g.stroke();

  for (const s of [-1, 1]) {
    ell(g, 150 + s * 19, 146, 6.4, 6.4, "#fff");
    ell(g, 150 + s * 19, 147, 4, 4, "#3a1c0a");
    ell(g, 150 + s * 19 - 1, 145, 1.4, 1.4, "#fff");
    g.strokeStyle = "#5a2810";
    g.lineWidth = 6;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(150 + s * 31, 130);
    g.lineTo(150 + s * 9, 135);
    g.stroke();
    ell(g, 150 + s * 32, 160, 8, 4.4, "rgba(255,110,90,.35)");
  }

  g.beginPath();
  g.moveTo(98, 124);
  g.quadraticCurveTo(150, 112, 202, 124);
  g.lineTo(204, 140);
  g.quadraticCurveTo(150, 128, 96, 140);
  g.closePath();
  g.fillStyle = "#f2eadb";
  g.fill();
  g.strokeStyle = "#a89c84";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "#e4d8c2";
  g.beginPath();
  g.moveTo(198, 130);
  g.lineTo(222, 134);
  g.lineTo(212, 152);
  g.lineTo(204, 140);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(198, 134);
  g.lineTo(214, 172);
  g.lineTo(224, 150);
  g.closePath();
  g.fill();
  g.strokeStyle = "#5a2810";
  g.lineWidth = 5;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(150 + s * 36, 112);
    g.lineTo(150 + s * 44, 98);
    g.stroke();
  }

  g.beginPath();
  g.moveTo(66, 352);
  g.lineTo(234, 352);
  g.lineTo(216, 370);
  g.lineTo(190, 374);
  g.lineTo(190, 388);
  g.lineTo(220, 402);
  g.lineTo(80, 402);
  g.lineTo(110, 388);
  g.lineTo(110, 374);
  g.lineTo(84, 370);
  g.closePath();
  g.fillStyle = grad(g, 352, 402, [[0, "#aab0c6"], [0.2, "#6a7088"], [1, "#2c3046"]]);
  g.fill();
  g.strokeStyle = "#14172a";
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = "rgba(255,255,255,.45)";
  g.fillRect(74, 354, 150, 3);
  g.save();
  g.translate(150, 345);
  g.rotate(-0.07);
  g.fillStyle = "rgba(255,150,40,.4)";
  g.beginPath();
  g.roundRect(-82, -9, 164, 18, 9);
  g.fill();
  g.beginPath();
  g.moveTo(-76, -5);
  g.lineTo(60, -5);
  g.lineTo(80, 0);
  g.lineTo(60, 5);
  g.lineTo(-76, 5);
  g.closePath();
  g.fillStyle = grad(g, -5, 5, [[0, "#fff0b0"], [0.5, "#ffa83a"], [1, "#e8501a"]]);
  g.fill();
  g.restore();
}

export interface NpcArt { witch: HTMLCanvasElement; smith: HTMLCanvasElement }

let cache: NpcArt | null = null;

export function npcArt(): NpcArt {
  if (cache) return cache;
  const make = (fn: (g: G) => void) => {
    const { c, g } = mk(NPC_W * K, NPC_H * K);
    g.scale(K, K);
    fn(g);
    return c;
  };
  cache = { witch: make(witch), smith: make(smith) };
  return cache;
}

export function drawNpc(g: G, kind: "witch" | "smith", cx: number, feetY: number, h: number, t: number) {
  const c = npcArt()[kind];
  const k = h / NPC_H;
  const sq = 1 + Math.sin(t * 2.1) * 0.012;
  g.save();
  g.translate(cx, feetY);
  g.scale(k, k * sq);
  g.drawImage(c, -NPC_W / 2, -NPC_H, NPC_W, NPC_H);
  g.restore();
}

export function drawSpirit(g: G, x: number, y: number, t: number, s = 1, alpha = 1) {
  g.save();
  g.translate(x, y + Math.sin(t * 3.2) * 6 * s);
  g.scale(s, s);
  g.globalAlpha = alpha;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.gold, 0, 0, 120, 0.55);
  drawGlow(g, C.white, 0, 0, 52, 0.7);
  const flap = Math.sin(t * 16);
  for (const sd of [-1, 1]) {
    for (const [len, ang, w] of [[58, -0.55, 17], [44, 0.35, 13]] as const) {
      g.save();
      g.scale(sd, 1);
      g.rotate(ang + flap * 0.22 * (len > 50 ? 1 : 0.7));
      g.beginPath();
      g.moveTo(4, -2);
      g.quadraticCurveTo(len * 0.6, -w * 1.9, len, -w * 0.4);
      g.quadraticCurveTo(len * 0.62, w * 0.7, 4, 3);
      g.closePath();
      g.fillStyle = "rgba(190,240,255,.5)";
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.7)";
      g.lineWidth = 1.4;
      g.stroke();
      g.restore();
    }
  }
  g.globalCompositeOperation = "source-over";
  g.beginPath();
  g.arc(0, 0, 17, 0, TAU);
  g.fillStyle = grad(g, -17, 17, [[0, "#ffffff"], [0.55, "#fff2b8"], [1, "#ffd25a"]]);
  g.fill();
  g.fillStyle = "#6a4a10";
  g.beginPath();
  g.arc(-6, -1, 2.3, 0, TAU);
  g.arc(6, -1, 2.3, 0, TAU);
  g.fill();
  g.strokeStyle = "#6a4a10";
  g.lineWidth = 1.8;
  g.lineCap = "round";
  g.beginPath();
  g.arc(0, 4, 4.4, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  g.restore();
}
