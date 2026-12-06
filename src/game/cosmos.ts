// 빛의 한 판의 가방 '마법·패시브' 칸이에요. 카드도 칸도 없이, 우주에 은빛 엘프와 별들이 떠 있어요.
// 별 하나가 힘 하나예요: 왼쪽은 이번 판에 고른 마법·패시브, 오른쪽은 산 패시브(빛의 한 판에서는 쓰이지 않아요).
// 별을 누르면 카메라가 그 별로 다가가며 레벨마다의 효과를 보여 주고, 빈 곳을 누르거나 Esc 를 누르면 돌아와요.
// 마우스를 움직이면 카메라가 깊이마다 다르게 따라 움직이고, 엘프는 마우스 쪽으로 몸을 기울이며 그쪽에서 빛을 받아요.
// 연출 상태는 Game 필드 대신 아래 WeakMap 에 둬요(점검 도구가 Game 의 필드 모양까지 견줘서요).

import { CARDS, type Card } from "./data";
import { FONT } from "./fx";
import type { Game } from "./index";
import { PH, RX, RY, figure, haze, lookState, motes, portraitReady, rgbOf, ring, ss } from "./portrait";
import { PERKS, PERK_EFFECT, type Perk } from "./shop";
import { icon } from "./ui";
import { H, TAU, W, clamp, hash2, lerp, mk } from "./util";

type G = CanvasRenderingContext2D;

// ───────────────────────── 자리와 모양 ─────────────────────────

const FIG_S = 1.2; // 엘프 크기
const FIG_X = W / 2;
const FIG_FOOT = H + 56; // 그림 맨 아랫줄(다리가 잘린 곳)은 화면 밖에 둬서 잘린 모습이 안 보여요
const ART_CX = 192.5;
const FIG_L = FIG_X - ART_CX * FIG_S;
const FIG_T = FIG_FOOT - PH * FIG_S;
const RUNE_X = FIG_L + RX * FIG_S;
const RUNE_Y = FIG_T + RY * FIG_S;
const ZOOM = 2.5;
const BG_PAD = 90;

// 별이 놓이는 자리: 4줄 × 3칸, 줄마다 반 칸씩 엇갈리고 조금씩 흐트러져요
function lattice(flip: boolean, seed: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const r = Math.floor(i / 3);
    const c = i % 3;
    let x = (r % 2 ? 174 : 112) + c * 124 + (hash2(i, 11, seed) - 0.5) * 18;
    const y = 270 + r * 104 + (hash2(i, 12, seed) - 0.5) * 12;
    if (flip) x = W - x;
    return { r, x, y };
  });
}
// 이번 판에 고른 힘은 가운데 가까운 자리부터 채워요
const RUN_SLOTS = [4, 3, 7, 1, 5, 6, 8, 0, 2, 10, 9, 11].map((i) => {
  const s = lattice(false, 1)[i];
  return [s.x, s.y] as [number, number];
});
// 산 패시브는 위에서 아래로, 왼쪽에서 오른쪽으로
const PERK_SLOTS = lattice(true, 2)
  .sort((a, b) => a.r - b.r || a.x - b.x)
  .slice(0, PERKS.length)
  .map((s) => [s.x, s.y] as [number, number]);

interface Star {
  key: string;
  group: 0 | 1;
  id: string;
  name: string;
  tag: string;
  sub: string;
  rgb: string;
  lv: number;
  max: number;
  fin: boolean;
  own: boolean;
  r: number;
  x: number;
  y: number;
  card?: Card;
  perk?: Perk;
}

function stars(G: Game): Star[] {
  const h = G.world.hero;
  const out: Star[] = [];
  let n = 0;
  for (const id of [...Object.keys(h.weapons), ...Object.keys(h.passives)]) {
    const c = CARDS.find((x) => x.id === id);
    if (!c || n >= RUN_SLOTS.length) continue;
    const lv = h.weapons[id] || h.passives[id] || 0;
    const fin = !!c.finale && lv >= c.max;
    const tag = c.kind === "weapon" ? "마법" : "패시브";
    const [x, y] = RUN_SLOTS[n++];
    out.push({ key: `c:${id}`, group: 0, id, name: fin ? c.finale!.name : c.name, tag, sub: fin ? `${tag} · 종결` : `${tag} · Lv.${lv}`, rgb: fin ? "255,236,150" : c.rgb, lv, max: c.max, fin, own: true, r: c.kind === "weapon" ? 26 : 21, x, y, card: c });
  }
  PERKS.forEach((p, i) => {
    const lv = G.inv.perks[p.id] || 0;
    const [x, y] = PERK_SLOTS[i];
    out.push({ key: `p:${p.id}`, group: 1, id: p.id, name: p.name, tag: "산 패시브", sub: lv ? (lv >= p.max ? "최대 레벨" : `Lv.${lv} / ${p.max}`) : "아직 없어요", rgb: p.rgb, lv, max: p.max, fin: false, own: lv > 0, r: 19, x, y, perk: p });
  });
  return out;
}

// 가까운 별끼리 이어서 별자리 모양을 만들어요(가장 짧게 모두 잇고, 몇 개만 고리로 더해요)
function links(list: Star[]) {
  const out: [Star, Star][] = [];
  for (const grp of [0, 1]) {
    const v = list.filter((s) => s.group === grp);
    if (v.length < 2) continue;
    const used = [v[0]];
    const rest = v.slice(1);
    while (rest.length) {
      let bi = 0;
      let bj = 0;
      let bd = 1e9;
      rest.forEach((a, i) => used.forEach((b, j) => {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < bd) { bd = d; bi = i; bj = j; }
      }));
      out.push([used[bj], rest[bi]]);
      used.push(rest[bi]);
      rest.splice(bi, 1);
    }
    for (let i = 0; i < v.length; i++) {
      for (let j = i + 1; j < v.length; j++) {
        if (Math.hypot(v[i].x - v[j].x, v[i].y - v[j].y) > 138 || hash2(i + grp * 20, j, 9) < 0.64) continue;
        if (!out.some(([a, b]) => (a === v[i] && b === v[j]) || (a === v[j] && b === v[i]))) out.push([v[i], v[j]]);
      }
    }
  }
  return out;
}

// ───────────────────────── 연출 상태 ─────────────────────────

interface Dust { x: number; y: number; vx: number; vy: number; age: number; life: number; sz: number; hue: number }
interface Cos {
  seen: number;
  last: number;
  nx: number;
  ny: number;
  px: number;
  py: number;
  sel: string;
  keep: string;
  k: number;
  pk: number;
  hover: string;
  hv: Record<string, number>;
  beam: number;
  beamKey: string;
  pulse: number;
  dust: Dust[];
  dustN: number;
}

const states = new WeakMap<Game, Cos>();
function cosOf(G: Game) {
  let s = states.get(G);
  if (!s) {
    s = { seen: -9, last: 0, nx: 0, ny: 0, px: -1, py: -1, sel: "", keep: "", k: 0, pk: 0, hover: "", hv: {}, beam: 0, beamKey: "", pulse: -9, dust: [], dustN: 0 };
    states.set(G, s);
  }
  return s;
}

export const cosmosOn = (G: Game) => G.litRun && G.invTab === 2 && portraitReady();

export function cosmosBack(G: Game) {
  if (!cosmosOn(G)) return false;
  const S = cosOf(G);
  if (!S.sel) return false;
  S.sel = "";
  G.snd.play("click");
  return true;
}

export function cosmosClick(G: Game) {
  const S = cosOf(G);
  if (!G.clicked) return;
  if (S.sel) {
    G.clicked = false;
    S.sel = "";
    G.snd.play("click");
  } else if (S.hover) {
    G.clicked = false;
    S.sel = S.keep = S.hover;
    S.pulse = G.t;
    G.snd.play("click");
  }
}

// ───────────────────────── 작은 도구 ─────────────────────────

const lighten = (rgb: string, k: number) => rgb.split(",").map((v) => Math.round(Number(v) + (255 - Number(v)) * k)).join(",");
const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

function word(g: G, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 800, a = 1) {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = Math.max(3, size * 0.24);
  g.strokeStyle = "rgba(4,2,22,.82)";
  g.strokeText(s, x, y);
  g.fillStyle = color;
  g.fillText(s, x, y);
  g.restore();
}

function wrapKo(g: G, s: string, maxW: number, size: number, weight: number) {
  g.font = `${weight} ${size}px ${FONT}`;
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && g.measureText(next).width > maxW) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

const halos = new Map<string, HTMLCanvasElement>();
function halo(rgb: string) {
  let c = halos.get(rgb);
  if (!c) {
    const m = mk(96, 96);
    const gr = m.g.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, `rgba(${rgb},.62)`);
    gr.addColorStop(0.28, `rgba(${rgb},.3)`);
    gr.addColorStop(0.62, `rgba(${rgb},.08)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    m.g.fillStyle = gr;
    m.g.fillRect(0, 0, 96, 96);
    c = m.c;
    halos.set(rgb, c);
  }
  return c;
}

function puff(g: G, rgb: string, x: number, y: number, r: number, a: number) {
  if (a <= 0.004) return;
  const keep = g.globalAlpha;
  g.globalAlpha = keep * a;
  g.drawImage(halo(rgb), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = keep;
}

// 가늘게 퍼지는 십자 반짝임
function flare(g: G, x: number, y: number, r: number, rgb: string, a: number, rot = 0) {
  if (a <= 0.01) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalCompositeOperation = "lighter";
  for (let k = 0; k < 2; k++) {
    const gr = g.createLinearGradient(-r, 0, r, 0);
    gr.addColorStop(0, `rgba(${rgb},0)`);
    gr.addColorStop(0.5, `rgba(255,255,255,${a})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(-r, -r * 0.05, r * 2, r * 0.1);
    g.rotate(Math.PI / 2);
  }
  g.restore();
}

// 레벨 칸 수만큼 나뉜 고리예요. 켜진 칸은 별 색으로 빛나요.
function segRing(g: G, x: number, y: number, rad: number, max: number, lv: number, rgb: string, spin: number, a: number) {
  const step = TAU / max;
  const gap = max > 1 ? Math.min(0.2, step * 0.3) : 0;
  const arcs = (from: number, to: number) => {
    g.beginPath();
    for (let k = from; k < to; k++) {
      const a0 = spin - Math.PI / 2 + k * step + gap / 2;
      g.moveTo(x + Math.cos(a0) * rad, y + Math.sin(a0) * rad);
      g.arc(x, y, rad, a0, a0 + step - gap);
    }
  };
  g.lineCap = "round";
  if (lv < max) {
    arcs(lv, max);
    g.strokeStyle = "rgba(200,190,255,.2)";
    g.lineWidth = 1.6;
    g.stroke();
  }
  if (lv > 0) {
    arcs(0, lv);
    g.strokeStyle = `rgba(${rgb},.95)`;
    g.lineWidth = 2.8;
    g.stroke();
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha *= 0.24 * a;
    g.lineWidth = 7;
    g.stroke();
    g.restore();
  }
}

// ───────────────────────── 배경 ─────────────────────────

let bgCache: HTMLCanvasElement | null = null;
const STAR_RGB = ["210,225,255", "255,236,205", "216,200,255", "190,225,255", "255,255,255"];

function bgArt() {
  if (bgCache) return bgCache;
  const w = W + BG_PAD * 2;
  const h = H + BG_PAD * 2;
  const { c, g } = mk(w, h);
  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, "#03020f");
  base.addColorStop(0.5, "#07041f");
  base.addColorStop(1, "#0b0732");
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  const cloud = (x: number, y: number, r: number, rgb: string, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.45, `rgba(${rgb},${a * 0.45})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const BIG: [number, number, number, string, number][] = [
    [0.16, 0.3, 430, "88,60,230", 0.2],
    [0.84, 0.22, 380, "40,150,230", 0.13],
    [0.5, 0.62, 540, "120,50,200", 0.15],
    [0.1, 0.82, 360, "230,70,170", 0.09],
    [0.9, 0.8, 430, "70,70,240", 0.19],
    [0.64, 0.08, 300, "150,90,255", 0.09],
  ];
  for (const [x, y, r, rgb, a] of BIG) cloud(x * w, y * h, r, rgb, a);
  const TINT = ["120,80,255", "60,150,240", "200,80,200", "90,110,255"];
  for (let i = 0; i < 46; i++) cloud(hash2(i, 1, 21) * w, hash2(i, 2, 21) * h, 60 + hash2(i, 3, 21) * 120, TINT[i % 4], 0.025 + hash2(i, 4, 21) * 0.035);
  // 은하수: 기울어진 띠를 따라 별가루가 모여 있어요
  const x0 = -80;
  const y0 = h * 0.8;
  const x1 = w + 80;
  const y1 = h * 0.1;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const nxp = -(y1 - y0) / len;
  const nyp = (x1 - x0) / len;
  for (let i = 0; i < 26; i++) {
    const u = (i + 0.5) / 26;
    cloud(lerp(x0, x1, u) + nxp * (hash2(i, 5, 22) - 0.5) * 60, lerp(y0, y1, u) + nyp * (hash2(i, 5, 22) - 0.5) * 60, 150 + hash2(i, 6, 22) * 70, "190,170,255", 0.03);
  }
  for (let i = 0; i < 2600; i++) {
    const u = hash2(i, 1, 23);
    const v = (hash2(i, 2, 23) + hash2(i, 3, 23) + hash2(i, 4, 23) - 1.5) * 2;
    const x = lerp(x0, x1, u) + nxp * v * 118;
    const y = lerp(y0, y1, u) + nyp * v * 118;
    g.fillStyle = `rgba(${STAR_RGB[i % 5]},${(0.08 + hash2(i, 5, 23) * 0.45) * (1 - Math.min(1, Math.abs(v)) * 0.7)})`;
    g.fillRect(x, y, 1, 1);
  }
  for (let i = 0; i < 240; i++) {
    g.fillStyle = `rgba(${STAR_RGB[i % 5]},${0.25 + hash2(i, 2, 24) * 0.6})`;
    const s = hash2(i, 3, 24) > 0.9 ? 2 : 1;
    g.fillRect(hash2(i, 1, 24) * w, hash2(i, 2, 24) * h, s, s);
  }
  // 어두운 하늘의 띠무늬를 풀어 주는 아주 고운 알갱이
  const grain = mk(96, 96);
  const img = grain.g.createImageData(96, 96);
  for (let i = 0; i < 96 * 96; i++) {
    const v = hash2(i, 7, 25);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = v * 14;
  }
  grain.g.putImageData(img, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 0.5;
  g.fillStyle = g.createPattern(grain.c, "repeat")!;
  g.fillRect(0, 0, w, h);
  bgCache = c;
  return c;
}

function twinkles(g: G, t: number, n: number, seed: number, a: number, big: boolean) {
  for (let i = 0; i < n; i++) {
    const x = -100 + hash2(i, 1, seed) * (W + 200);
    const y = -80 + hash2(i, 2, seed) * (H + 160);
    const tw = 0.55 + 0.45 * Math.sin(t * (0.5 + hash2(i, 3, seed) * 1.6) + hash2(i, 4, seed) * TAU);
    const rgb = STAR_RGB[i % 5];
    if (!big) {
      const sz = 0.7 + hash2(i, 5, seed) * 1.0;
      g.fillStyle = `rgba(${rgb},${(0.25 + 0.5 * hash2(i, 6, seed)) * tw * a})`;
      g.fillRect(x, y, sz, sz);
    } else {
      const r = 3 + hash2(i, 5, seed) * 5;
      g.globalAlpha = tw * a * (0.5 + 0.5 * hash2(i, 6, seed));
      g.drawImage(halo(rgb), x - r * 2, y - r * 2, r * 4, r * 4);
      g.fillStyle = "#fff";
      g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      if (hash2(i, 7, seed) > 0.55) flare(g, x, y, r * 3.2, rgb, 0.7 * tw, hash2(i, 8, seed) * 0.5);
      g.globalAlpha = 1;
    }
  }
}

function shooting(g: G, t: number, a: number) {
  const P = 6.4;
  const n = Math.floor(t / P);
  const p = ((t % P) / P) / 0.15;
  if (p >= 1) return;
  const x = 160 + hash2(n, 1, 31) * 900 + p * 230;
  const y = 50 + hash2(n, 2, 31) * 190 + p * 120;
  const L = 150;
  const ux = 0.887;
  const uy = 0.462;
  const gr = g.createLinearGradient(x, y, x - ux * L, y - uy * L);
  const f = Math.sin(p * Math.PI) * a;
  gr.addColorStop(0, `rgba(255,255,255,${0.9 * f})`);
  gr.addColorStop(1, "rgba(160,170,255,0)");
  g.strokeStyle = gr;
  g.lineWidth = 1.6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x - ux * L, y - uy * L);
  g.stroke();
}

// 다가가거나 돌아오는 동안 먼 별빛이 별 쪽에서 바깥으로 길게 번져요
function warp(g: G, cx: number, cy: number, spd: number) {
  const a = Math.min(0.6, spd * 0.24);
  if (a <= 0.012) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  g.lineWidth = 1.4;
  for (let i = 0; i < 64; i++) {
    const th = hash2(i, 1, 41) * TAU;
    const r = 50 + Math.pow(hash2(i, 2, 41), 1.4) * 780;
    const len = Math.min(190, spd * (r * 0.1 + 14) * (0.5 + hash2(i, 3, 41)));
    const c = Math.cos(th);
    const s = Math.sin(th);
    g.strokeStyle = `rgba(${STAR_RGB[i % 5]},${a * (0.3 + 0.7 * hash2(i, 4, 41))})`;
    g.beginPath();
    g.moveTo(cx + c * r, cy + s * r);
    g.lineTo(cx + c * (r + len), cy + s * (r + len));
    g.stroke();
  }
  g.restore();
}

// 엘프 둘레를 도는 고리: 뒤쪽 반은 엘프 뒤에, 앞쪽 반은 엘프 앞에 그려서 공간감을 줘요
const ORBITS = [
  { rx: 250, ry: 70, tilt: -0.26, dash: [1.5, 9], flow: 14, v: 0.42 },
  { rx: 390, ry: 108, tilt: 0.16, dash: [2, 12], flow: -10, v: -0.3 },
  { rx: 540, ry: 154, tilt: -0.09, dash: [1, 16], flow: 8, v: 0.2 },
];

function orbits(g: G, t: number, back: boolean, hue: number, a: number) {
  if (a <= 0.01) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(FIG_X + 14, RUNE_Y + 44);
  ORBITS.forEach((o, i) => {
    const [r, gg, b] = rgbOf(hue + 20 + i * 38, 0.7);
    g.save();
    g.rotate(o.tilt);
    g.beginPath();
    if (back) g.ellipse(0, 0, o.rx, o.ry, 0, Math.PI, TAU);
    else g.ellipse(0, 0, o.rx, o.ry, 0, 0, Math.PI);
    g.setLineDash(o.dash);
    g.lineDashOffset = -t * o.flow;
    g.strokeStyle = `rgba(${r},${gg},${b},${(back ? 0.2 : 0.32) * a})`;
    g.lineWidth = 1.4;
    g.stroke();
    g.setLineDash([]);
    const th = t * o.v + i * 2.1;
    const sy = Math.sin(th);
    if (sy < 0 === back) {
      const px = Math.cos(th) * o.rx;
      const py = sy * o.ry;
      g.fillStyle = `rgba(${r},${gg},${b},${0.25 * a})`;
      g.beginPath();
      g.arc(px, py, 7, 0, TAU);
      g.fill();
      g.fillStyle = `rgba(255,255,255,${0.9 * a})`;
      g.beginPath();
      g.arc(px, py, 2.2, 0, TAU);
      g.fill();
    }
    g.restore();
  });
  g.restore();
}

// ───────────────────────── 별 ─────────────────────────

function drawStar(g: G, s: Star, x: number, y: number, t: number, i: number, hv: number, appear: number, fade: number, e: number, isSel: boolean) {
  const a = fade * appear;
  if (a <= 0.01) return;
  const R = s.r * (1 + 0.1 * hv) * (0.7 + 0.3 * appear);
  const pulse = 0.85 + 0.15 * Math.sin(t * 1.9 + i * 1.3);
  const ringR = R + 9;
  g.save();
  g.globalAlpha = a;
  g.globalCompositeOperation = "lighter";
  if (s.own) {
    puff(g, s.rgb, x, y, R * (3.1 + 0.5 * hv), (0.5 + 0.35 * hv) * pulse);
    if (s.fin) flare(g, x, y, R * 3.4, s.rgb, 0.7 * pulse, t * 0.25);
  } else if (hv > 0.01) puff(g, s.rgb, x, y, R * 2.4, 0.22 * hv);
  g.globalCompositeOperation = "source-over";
  if (s.own) {
    const gr = g.createRadialGradient(x - R * 0.32, y - R * 0.38, R * 0.06, x, y, R);
    gr.addColorStop(0, "rgba(255,255,255,.62)");
    gr.addColorStop(0.3, `rgba(${lighten(s.rgb, 0.25)},.5)`);
    gr.addColorStop(1, `rgba(${s.rgb},.14)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fill();
    g.strokeStyle = `rgba(${lighten(s.rgb, 0.3)},.62)`;
    g.lineWidth = 1.2;
    g.stroke();
  } else {
    g.strokeStyle = `rgba(190,180,255,${0.24 + 0.3 * hv})`;
    g.lineWidth = 1.2;
    g.setLineDash([3, 5]);
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
  g.save();
  g.globalAlpha = a * (s.own ? 1 : 0.4 + 0.3 * hv);
  icon(g, s.id, x, y, R * 1.3, s.own ? lighten(s.rgb, 0.55) : "175,165,225");
  g.restore();
  segRing(g, x, y, ringR, s.max, s.lv, s.rgb, s.fin ? t * 0.3 : 0, a);
  if (isSel && e > 0.01) {
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = a * e;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      g.arc(x, y, ringR + 16 + k * 14, 0, TAU);
      g.setLineDash(k ? [2, 9] : [14, 10]);
      g.lineDashOffset = (k ? 1 : -1) * t * 18;
      g.strokeStyle = `rgba(${lighten(s.rgb, 0.3)},${k ? 0.5 : 0.36})`;
      g.lineWidth = 1.4;
      g.stroke();
    }
    g.setLineDash([]);
    for (let k = 0; k < 6; k++) {
      const th = t * 0.8 + (k / 6) * TAU;
      const rr = ringR + 30;
      g.fillStyle = `rgba(${lighten(s.rgb, 0.5)},.9)`;
      g.beginPath();
      g.arc(x + Math.cos(th) * rr, y + Math.sin(th) * rr, 1.8, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  g.restore();
}

function starLabel(g: G, s: Star, x: number, y: number, hv: number, appear: number, fade: number) {
  const a = fade * appear;
  if (a <= 0.01) return;
  const R = s.r * (1 + 0.1 * hv);
  const top = y + R + 9;
  const size = s.group === 0 ? 15 : 14;
  g.save();
  g.globalAlpha = a;
  word(g, s.name, x, top + 17, size, s.own ? (s.fin ? "#ffe9a0" : "#fff") : "rgba(176,166,222,.6)", "center", 800);
  word(g, hv > 0.4 && s.own ? "눌러서 자세히" : hv > 0.4 ? "눌러서 보기" : s.sub, x, top + 36, 12, s.own ? `rgba(${lighten(s.rgb, 0.2)},${0.62 + 0.3 * hv})` : `rgba(150,140,200,${0.5 + 0.3 * hv})`, "center", 700);
  g.restore();
}

// ───────────────────────── 자세히 보기 ─────────────────────────

interface Row { tag: string; head?: string; text: string; st: 0 | 1 | 2; now?: boolean; fin?: boolean }

function rowsOf(s: Star): Row[] {
  const out: Row[] = [];
  if (s.card) {
    const c = s.card;
    if (c.desc.length > 1) {
      for (let k = 1; k <= c.max; k++) {
        const last = k === c.max && !!c.finale;
        out.push({ tag: last ? "종결" : `Lv.${k}`, head: last ? c.finale!.name : undefined, text: last ? c.finale!.desc : c.desc[Math.min(k - 1, c.desc.length - 1)], st: k <= s.lv ? 1 : k === s.lv + 1 ? 2 : 0, now: k === s.lv, fin: last });
      }
    } else {
      out.push({ tag: "매 레벨", text: c.desc[0], st: s.lv > 0 ? 1 : 2 });
      if (c.finale) out.push({ tag: `Lv.${c.max}`, head: c.finale.name, text: c.finale.desc, st: s.lv >= c.max ? 1 : 0, fin: true });
    }
  } else if (s.perk) {
    const p = s.perk;
    if (p.max === 1) out.push({ tag: "효과", text: PERK_EFFECT[p.id](1), st: s.lv >= 1 ? 1 : 2 });
    else for (let k = 1; k <= p.max; k++) out.push({ tag: `Lv.${k}`, text: PERK_EFFECT[p.id](k), st: k <= s.lv ? 1 : k === s.lv + 1 ? 2 : 0, now: k === s.lv });
  }
  return out;
}

const BW = 640;
const TOP_MIN = 164;
const BOT_PAD = 46;

// 자세히 보기 글이에요. 줄이 많으면 간격을 먼저 줄이고, 그래도 넘치면 조금 작게 해서 화면 안에 담아요.
function detail(g: G, s: Star, side: number, k: number, fy: number) {
  const da = ss((k - 0.4) / 0.6);
  if (da <= 0.01) return;
  const base = side === 0 ? 590 : 104;
  const x0 = base + (1 - da) * 30 * (side === 0 ? 1 : -1);
  const rgb = s.rgb;
  const bright = lighten(rgb, 0.45);
  const rows = rowsOf(s);
  const lines = rows.map((r) => wrapKo(g, r.text, BW - 92, 17, 600));
  const foot = s.perk ? 46 : 8;
  const sizeAt = (c: number) => 176 - 34 * c + rows.reduce((h, r, i) => h + 14 - 7 * c + (r.head ? 25 - 3 * c : 0) + lines[i].length * (24 - 3 * c), 0) + foot;
  const avail = H - BOT_PAD - TOP_MIN;
  const loose = sizeAt(0);
  const tight = sizeAt(1);
  const c = loose <= avail ? 0 : clamp((loose - avail) / (loose - tight), 0, 1);
  const total = lerp(loose, tight, c);
  const fit = total > avail ? avail / total : 1;
  const hdr = 176 - 34 * c;
  const hs = hdr / 176;
  const gap = 14 - 7 * c;
  const lh = 24 - 3 * c;
  const hh = 25 - 3 * c;
  const top = clamp(fy - (total * fit) / 2, TOP_MIN, H - BOT_PAD - total * fit);
  const ra = (i: number) => da * ss((k - 0.5 - i * 0.03) / 0.3);

  // 글이 있는 쪽 하늘을 어둡게 해서 뒤의 엘프와 별빛에 글이 묻히지 않게 해요
  g.save();
  const e0 = side === 0 ? base - 190 : base + BW + 190;
  const e1 = side === 0 ? base - 20 : base + BW + 20;
  const cur = g.createLinearGradient(e0, 0, e1, 0);
  cur.addColorStop(0, "rgba(3,2,16,0)");
  cur.addColorStop(1, `rgba(3,2,16,${0.7 * da})`);
  g.fillStyle = cur;
  if (side === 0) g.fillRect(e0, 0, W - e0, H);
  else g.fillRect(0, 0, e0, H);
  g.restore();

  g.save();
  g.translate(x0, top);
  g.scale(fit, fit);
  g.translate(-x0, -top);

  g.save();
  g.globalAlpha = da;
  word(g, s.tag, x0, top + 8, 16, `rgb(${bright})`, "left", 800);
  g.font = `800 16px ${FONT}`;
  const tw = g.measureText(s.tag).width;
  const hair = g.createLinearGradient(x0 + tw + 14, 0, x0 + BW, 0);
  hair.addColorStop(0, `rgba(${bright},.7)`);
  hair.addColorStop(1, `rgba(${bright},0)`);
  g.fillStyle = hair;
  g.fillRect(x0 + tw + 14, top + 8, BW - tw - 14, 1);

  g.save();
  g.shadowColor = `rgba(${rgb},.85)`;
  g.shadowBlur = 22;
  word(g, s.name, x0, top + 58 * hs, 46, "#fff", "left", 900);
  g.restore();

  const ly = top + 108 * hs;
  const lvText = `Lv.${s.lv}`;
  word(g, lvText, x0, ly, 22, `rgb(${bright})`, "left", 900);
  g.font = `900 22px ${FONT}`;
  const lw = g.measureText(lvText).width;
  word(g, `/ ${s.max}`, x0 + lw + 8, ly + 1, 16, "rgba(190,182,240,.78)", "left", 700);
  const px0 = x0 + lw + 78;
  const sp = Math.min(22, 220 / Math.max(1, s.max - 1));
  if (s.max > 1) {
    g.fillStyle = "rgba(255,255,255,.16)";
    g.fillRect(px0, ly, sp * (s.max - 1), 1);
  }
  for (let i = 0; i < s.max; i++) {
    const x = px0 + i * sp;
    if (i < s.lv) {
      g.save();
      g.globalCompositeOperation = "lighter";
      puff(g, rgb, x, ly, 13, 0.9);
      g.restore();
      g.fillStyle = `rgb(${bright})`;
      g.beginPath();
      g.arc(x, ly, 4.2, 0, TAU);
      g.fill();
    } else {
      g.strokeStyle = "rgba(255,255,255,.34)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(x, ly, 3.6, 0, TAU);
      g.stroke();
    }
  }
  g.restore();

  let y = top + hdr - 26;
  const dots: number[] = [];
  rows.forEach((r, i) => {
    const a = ra(i);
    const rowTop = y;
    const hy = r.head ? hh : 0;
    const gold = !!r.fin;
    const col = r.st === 1 ? (gold ? "#ffe9a0" : "#fff") : r.st === 2 ? "rgba(228,222,255,.86)" : "rgba(182,174,228,.66)";
    g.save();
    g.globalAlpha = a;
    dots.push(rowTop + 12);
    if (r.st === 1) {
      g.save();
      g.globalCompositeOperation = "lighter";
      puff(g, gold ? "255,225,120" : rgb, x0 + 5, rowTop + 12, 12, 0.85);
      g.restore();
      g.fillStyle = gold ? "#ffe27a" : `rgb(${bright})`;
      g.beginPath();
      g.arc(x0 + 5, rowTop + 12, 4, 0, TAU);
      g.fill();
    } else {
      g.strokeStyle = r.st === 2 ? `rgba(${bright},.8)` : "rgba(255,255,255,.34)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(x0 + 5, rowTop + 12, 3.6, 0, TAU);
      g.stroke();
    }
    word(g, r.tag, x0 + 22, rowTop + 12, 14, r.st === 1 ? (gold ? "#ffd24a" : `rgb(${bright})`) : "rgba(182,174,228,.78)", "left", 800);
    if (r.head) word(g, r.head, x0 + 88, rowTop + 12, 17, r.st === 1 ? "#ffe9a0" : "rgba(236,216,162,.74)", "left", 900);
    lines[i].forEach((ln, li) => word(g, ln, x0 + 88, rowTop + 12 + hy + li * lh, 17, col, "left", 600));
    if (r.now) word(g, "지금", x0 + BW, rowTop + 12, 13, `rgb(${bright})`, "right", 800);
    else if (r.st === 2) word(g, "다음", x0 + BW, rowTop + 12, 13, "rgba(206,198,252,.72)", "right", 700);
    g.restore();
    y += gap + hy + lines[i].length * lh;
  });
  if (dots.length > 1) {
    const lit = rows.filter((r) => r.st === 1).length;
    g.save();
    g.globalAlpha = da;
    g.fillStyle = "rgba(255,255,255,.14)";
    g.fillRect(x0 + 4.5, dots[0], 1, dots[dots.length - 1] - dots[0]);
    if (lit > 1) {
      g.fillStyle = `rgba(${bright},.6)`;
      g.fillRect(x0 + 4.5, dots[0], 1, dots[lit - 1] - dots[0]);
    }
    g.restore();
  }
  if (s.perk) {
    word(g, "빛의 한 판에서는 쓰이지 않아요", x0, y + 18, 14, "rgba(255,214,150,.9)", "left", 700, da);
    word(g, "산 패시브는 마법 상인의 야시장에서 살 수 있어요", x0, y + 40, 14, "rgba(190,182,236,.8)", "left", 600, da);
  }
  g.restore();
}

// ───────────────────────── 화면 ─────────────────────────

export function drawCosmos(G: Game, g: G, t: number) {
  const S = cosOf(G);
  const list = stars(G);
  if (t - S.seen > 0.3) {
    S.sel = S.keep = S.hover = "";
    S.k = S.pk = 0;
    S.beam = 0;
    S.dust = [];
    S.px = -1;
  }
  const dt = clamp(t - S.last, 0, 0.05);
  S.last = t;
  S.seen = t;

  // 마우스를 부드럽게 따라가요
  const has = G.mx >= 0;
  const tx = has ? clamp((G.mx - W / 2) / (W / 2), -1, 1) : 0;
  const ty = has ? clamp((G.my - H / 2) / (H / 2), -1, 1) : 0;
  const f6 = 1 - Math.exp(-dt * 6);
  S.nx += (tx - S.nx) * f6;
  S.ny += (ty - S.ny) * f6;
  const dx = S.nx + Math.sin(t * 0.35) * 0.16;
  const dy = S.ny + Math.cos(t * 0.27) * 0.12;

  // 눌러서 다가간 별
  const selStar = S.sel ? list.find((s) => s.key === S.sel) : undefined;
  if (S.sel && !selStar) S.sel = "";
  if (S.sel) S.keep = S.sel;
  S.k += ((S.sel ? 1 : 0) - S.k) * (1 - Math.exp(-dt * (S.sel ? 5.5 : 6.5)));
  if (!S.sel && S.k < 0.003) { S.k = 0; S.keep = ""; }
  const spd = dt > 0 ? Math.abs(S.k - S.pk) / dt : 0;
  S.pk = S.k;
  const e = ss(S.k);
  const zs = S.keep ? list.find((s) => s.key === S.keep) : undefined;
  const side = zs && zs.x < W / 2 ? 0 : 1;
  const Fx = side === 0 ? W * 0.29 : W * 0.71;
  const Fy = H * 0.49;
  const z = 1 + (ZOOM - 1) * e;
  const camX = zs ? lerp(W / 2, zs.x, e) : W / 2;
  const camY = zs ? lerp(H / 2, zs.y, e) : H / 2;
  const camSx = lerp(W / 2, Fx, e) - dx * 34 * (1 - 0.7 * e);
  const camSy = lerp(H / 2, Fy, e) - dy * 22 * (1 - 0.7 * e);
  const sX = (x: number) => (x - camX) * z + camSx;
  const sY = (y: number) => (y - camY) * z + camSy;
  const panX = zs ? (zs.x - W / 2) * e : 0;
  const panY = zs ? (zs.y - H / 2) * e : 0;

  // 마우스가 가리키는 별
  let hover: Star | undefined;
  if (has && !S.sel) {
    let best = 1e9;
    for (const s of list) {
      const ddx = G.mx - sX(s.x);
      const ddy = G.my - sY(s.y);
      if (Math.abs(ddx) > 58 * z || ddy < -(s.r + 16) * z || ddy > (s.r + 58) * z) continue;
      const d = Math.hypot(ddx, ddy - s.r * 0.4 * z);
      if (d < best) { best = d; hover = s; }
    }
  }
  S.hover = hover?.key ?? "";
  if (hover) G.cursor = "pointer";
  const f10 = 1 - Math.exp(-dt * 10);
  for (const s of list) {
    const cur = S.hv[s.key] || 0;
    S.hv[s.key] = cur + ((hover?.key === s.key ? 1 : 0) - cur) * f10;
  }
  const focus = selStar ?? hover;
  const L = lookState(G, t, focus ? { id: focus.key, name: focus.name, rgb: focus.rgb } : null);
  if (focus) S.beamKey = focus.key;
  S.beam += ((focus ? 1 : 0) - S.beam) * (1 - Math.exp(-dt * 7));

  // 마우스가 지나간 자리에 별가루가 남아요
  if (has) {
    const mv = S.px >= 0 ? Math.hypot(G.mx - S.px, G.my - S.py) : 0;
    if (mv > 2 && dt > 0) {
      const n = Math.min(3, Math.ceil(mv / 14));
      for (let q = 0; q < n; q++) {
        S.dustN++;
        const h = (k: number) => hash2(S.dustN, k, 5);
        S.dust.push({ x: G.mx + (h(1) - 0.5) * 8, y: G.my + (h(2) - 0.5) * 8, vx: (h(3) - 0.5) * 26, vy: (h(4) - 0.5) * 26 - 8, age: 0, life: 0.7 + h(5) * 0.7, sz: 1.2 + h(6) * 1.8, hue: h(7) * 80 });
      }
      if (S.dust.length > 70) S.dust.splice(0, S.dust.length - 70);
    }
    S.px = G.mx;
    S.py = G.my;
  }
  for (const d of S.dust) {
    d.age += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= 0.97;
    d.vy *= 0.97;
  }
  S.dust = S.dust.filter((d) => d.age < d.life);

  // ── 배경: 깊이마다 다른 속도로 움직여요 ──
  g.save();
  g.fillStyle = "#050318";
  g.fillRect(0, 0, W, H);
  const layer = (depth: number, zoomK: number, panK: number, fn: () => void) => {
    g.save();
    g.translate(W / 2 - dx * depth - panX * panK, H / 2 - dy * depth * 0.66 - panY * panK);
    g.scale(1 + zoomK * e, 1 + zoomK * e);
    g.translate(-W / 2, -H / 2);
    fn();
    g.restore();
  };
  layer(12, 0.12, 0.1, () => g.drawImage(bgArt(), -BG_PAD, -BG_PAD));
  layer(6, 0.05, 0.04, () => twinkles(g, t, 96, 3, 1, false));
  layer(30, 0.42, 0.3, () => {
    g.save();
    g.globalCompositeOperation = "lighter";
    twinkles(g, t, 34, 4, 1, true);
    g.restore();
  });
  g.save();
  g.globalCompositeOperation = "lighter";
  shooting(g, t, 1 - e);
  g.restore();
  warp(g, zs ? sX(zs.x) : W / 2, zs ? sY(zs.y) : H / 2, spd);

  // ── 엘프: 마우스 쪽으로 몸을 기울이고, 마우스가 있는 쪽에서 빛을 받아요 ──
  const figA = L.show * (1 - 0.74 * e);
  const key = unit(-0.1 + 0.95 * S.nx, 0.35 - 0.7 * S.ny, 0.6);
  const shift = zs ? (side === 0 ? -170 : 170) * e : 0;
  const fig = { dx: -dx * 14 + shift, dy: -dy * 7, tilt: dx * 0.012, sc: 1 + 0.004 * Math.sin(t * 1.1) + 0.12 * e };
  g.save();
  g.translate(fig.dx, fig.dy);
  g.translate(FIG_X, FIG_FOOT);
  g.rotate(fig.tilt);
  g.scale(fig.sc, fig.sc);
  g.translate(-FIG_X, -FIG_FOOT);
  orbits(g, t, true, L.hue, (1 - e) * L.show);
  haze(g, L.hue + 40, FIG_X, H * 0.52, 500, 450, 0.2 * L.glow * L.show * (1 - 0.5 * e));
  figure(g, t, FIG_L, FIG_T, FIG_S, figA, { hue: L.hue, glow: L.glow, flash: L.flash, spin: t * 0.55, key });
  haze(g, L.hue + 45, RUNE_X, RUNE_Y, 200, 220, (0.3 * L.glow + 0.4 * L.flash) * L.show * (1 - e));
  const cyc = (L.age - 0.5) % 2.6;
  if (L.age > 0.5) ring(g, L.hue, RUNE_X, RUNE_Y, FIG_S, cyc / 2.2, 0.55 * L.show * (1 - e));
  if (L.age > 0.5 && L.age < 1.6) ring(g, L.hue + 40, RUNE_X, RUNE_Y, FIG_S, (L.age - 0.5) / 1.1, 0.8);
  if (t - S.pulse < 1.2) ring(g, L.hue + 20, RUNE_X, RUNE_Y, FIG_S, (t - S.pulse) / 1.2, 0.9);
  orbits(g, t, false, L.hue, (1 - e) * L.show);
  g.restore();
  motes(g, t, L.hue, 0, 130, W, H - 150, 26, L.show * L.glow * (1 - 0.7 * e));

  // 엘프의 마법진 자리(화면 좌표)
  const rcx = (() => {
    const px = RUNE_X - FIG_X;
    const py = RUNE_Y - FIG_FOOT;
    const c = Math.cos(fig.tilt);
    const s = Math.sin(fig.tilt);
    return { x: FIG_X + fig.dx + (px * c - py * s) * fig.sc, y: FIG_FOOT + fig.dy + (px * s + py * c) * fig.sc };
  })();

  // ── 별 세계: 카메라가 별에 다가가면 이 층이 커져요 ──
  g.save();
  g.translate(camSx, camSy);
  g.scale(z, z);
  g.translate(-camX, -camY);
  const capA = (1 - e) * L.show;
  word(g, "이번 판에 고른 힘", 84, 196, 20, "#d6d0ff", "left", 800, capA);
  const wn = list.filter((s) => s.card?.kind === "weapon").length;
  const pn = list.filter((s) => s.card?.kind === "passive").length;
  word(g, `마법 ${wn}  ·  패시브 ${pn}`, 84, 220, 13, "rgba(170,162,222,.8)", "left", 700, capA);
  word(g, "산 패시브", 1196, 196, 20, "#bdeaff", "right", 800, capA);
  word(g, `${PERKS.filter((p) => (G.inv.perks[p.id] || 0) > 0).length} / ${PERKS.length}  ·  빛의 한 판에서는 쓰이지 않아요`, 1196, 220, 13, "rgba(170,162,222,.8)", "right", 700, capA);
  g.save();
  for (const [x, w, rgb] of [[84, 230, "190,175,255"], [966, 230, "130,215,255"]] as [number, number, string][]) {
    const hl = g.createLinearGradient(x, 0, x + w, 0);
    hl.addColorStop(x < W / 2 ? 0 : 1, `rgba(${rgb},.55)`);
    hl.addColorStop(x < W / 2 ? 1 : 0, `rgba(${rgb},0)`);
    g.fillStyle = hl;
    g.globalAlpha = capA;
    g.fillRect(x + (x < W / 2 ? 0 : 230), 232, x < W / 2 ? w : -w, 1);
  }
  g.restore();

  // 아직 비어 있는 자리는 희미한 별가루로 보여 줘요
  const have = list.filter((s) => s.group === 0).length;
  for (let i = have; i < RUN_SLOTS.length; i++) {
    const [x, y] = RUN_SLOTS[i];
    const tw = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 2.3);
    g.fillStyle = `rgba(190,180,255,${(0.1 + 0.16 * tw) * capA})`;
    g.beginPath();
    g.arc(x + Math.cos(t * 0.4 + i) * 2, y + Math.sin(t * 0.5 + i) * 2, 1.7, 0, TAU);
    g.fill();
  }
  if (!have) word(g, "아직 고른 것이 없어요. 레벨업 때 골라요", 250, 400, 15, "rgba(170,162,222,.85)", "center", 700, capA);

  // 별 위치(떠다니기·마우스 쪽으로 살짝 끌리기)
  const at = new Map<string, [number, number]>();
  list.forEach((s, i) => {
    const bx = Math.cos(t * 0.6 + i * 2.3) * 2.4;
    const by = Math.sin(t * 0.9 + i * 1.7) * 3.4;
    let ax = 0;
    let ay = 0;
    if (has && e < 0.05) {
      const ddx = G.mx - sX(s.x);
      const ddy = G.my - sY(s.y);
      const k = Math.max(0, 1 - Math.hypot(ddx, ddy) / 190);
      ax = ddx * 0.05 * k * k;
      ay = ddy * 0.05 * k * k;
    }
    at.set(s.key, [s.x + bx + ax, s.y + by + ay]);
  });

  // 별자리 줄
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  for (const [a, b] of links(list)) {
    const [ax, ay] = at.get(a.key)!;
    const [bx, by] = at.get(b.key)!;
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / d;
    const uy = (by - ay) / d;
    const sa = a.r + 15;
    const sb = b.r + 15;
    const hot = Math.max(S.hv[a.key] || 0, S.hv[b.key] || 0);
    const both = a.own && b.own;
    const near = zs && (a.key === zs.key || b.key === zs.key);
    const al = (near ? 1 - 0.45 * e : 1 - 0.9 * e) * L.show * (both ? 0.34 + 0.4 * hot : 0.1 + 0.16 * hot);
    if (al <= 0.01) continue;
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, `rgba(${lighten(a.rgb, 0.3)},${al})`);
    gr.addColorStop(1, `rgba(${lighten(b.rgb, 0.3)},${al})`);
    g.strokeStyle = gr;
    g.lineWidth = both ? 1.2 : 1;
    if (!both) g.setLineDash([2, 6]);
    g.beginPath();
    g.moveTo(ax + ux * sa, ay + uy * sa);
    g.lineTo(bx - ux * sb, by - uy * sb);
    g.stroke();
    g.setLineDash([]);
  }
  g.restore();

  // 가리킨 별에서 엘프 등의 마법진으로 흐르는 빛
  const bs = S.beamKey ? list.find((s) => s.key === S.beamKey) : undefined;
  if (bs && S.beam > 0.02) {
    const [ax, ay] = at.get(bs.key)!;
    const bx = (rcx.x - camSx) / z + camX;
    const by = (rcx.y - camSy) / z + camY;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2 - Math.hypot(bx - ax, by - ay) * 0.22;
    const ba = S.beam * (1 - 0.6 * e);
    const [hr, hg, hb] = rgbOf(L.hue + 30, 0.7);
    g.save();
    g.globalCompositeOperation = "lighter";
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, `rgba(${lighten(bs.rgb, 0.3)},${0.9 * ba})`);
    gr.addColorStop(1, `rgba(${hr},${hg},${hb},${0.5 * ba})`);
    g.strokeStyle = gr;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(ax, ay);
    g.quadraticCurveTo(mx, my, bx, by);
    g.stroke();
    g.globalAlpha = 0.16 * ba;
    g.lineWidth = 7;
    g.stroke();
    g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      const u = (t * 0.5 + i / 6) % 1;
      const px = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx;
      const py = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by;
      puff(g, lighten(bs.rgb, 0.3), px, py, 9, Math.sin(u * Math.PI) * ba);
      g.fillStyle = `rgba(255,255,255,${0.9 * Math.sin(u * Math.PI) * ba})`;
      g.fillRect(px - 1, py - 1, 2, 2);
    }
    g.restore();
  }

  // 별과 이름
  list.forEach((s, i) => {
    const [x, y] = at.get(s.key)!;
    const isSel = !!zs && s.key === zs.key;
    const appear = ss((L.age - 0.25 - i * 0.045) / 0.5);
    const fade = isSel ? 1 : 1 - 0.93 * e;
    const hv = S.hv[s.key] || 0;
    drawStar(g, s, x, y + (1 - appear) * 14, t, i, hv, appear, fade, e, isSel);
    starLabel(g, s, x, y + (1 - appear) * 14, hv, appear, (1 - e) * (isSel ? 1 : 1));
  });
  g.restore();

  // ── 마우스 빛과 별가루 ──
  if (has) {
    const [hr, hg, hb] = rgbOf(L.hue + 30, 0.7);
    g.save();
    g.globalCompositeOperation = "lighter";
    const cg = g.createRadialGradient(G.mx, G.my, 0, G.mx, G.my, 90);
    cg.addColorStop(0, `rgba(${hr},${hg},${hb},.13)`);
    cg.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
    g.fillStyle = cg;
    g.fillRect(G.mx - 90, G.my - 90, 180, 180);
    for (const d of S.dust) {
      const u = d.age / d.life;
      const [r, gg, b] = rgbOf(Math.round((L.hue + d.hue) / 30) * 30, 0.72);
      puff(g, `${r},${gg},${b}`, d.x, d.y, d.sz * 5, (1 - u) * 0.8);
      g.fillStyle = `rgba(255,255,255,${(1 - u) * 0.8})`;
      g.fillRect(d.x - d.sz * 0.4, d.y - d.sz * 0.4, d.sz * 0.8, d.sz * 0.8);
    }
    g.restore();
  }

  // ── 자세한 설명 ──
  if (zs) detail(g, zs, side, S.k, Fy);

  // 가장자리를 어둡게 해서 가운데로 눈이 가게 해요
  const vg = g.createRadialGradient(W / 2, H * 0.5, H * 0.38, W / 2, H * 0.5, H * 0.98);
  vg.addColorStop(0, "rgba(2,1,12,0)");
  vg.addColorStop(1, "rgba(2,1,12,.6)");
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  g.restore();

  word(g, S.sel ? "빈 곳을 누르거나 Esc 를 누르면 돌아가요" : "별을 눌러 자세히 살펴봐요  ·  Esc 또는 B 로 돌아가요", W / 2, 702, 14, "rgba(190,182,240,.85)", "center", 600, L.show);
}
