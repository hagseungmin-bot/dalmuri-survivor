// 패시브 화면(마법 상인에게서 패시브를 살 때, 가방의 '마법·패시브' 칸)의 도트 이펙트예요: 빛 번짐·고리·반짝임.
// 그림 자체는 portrait.ts 의 원본 그림(figureFlat)이고, 이 파일은 그 둘레의 빛만 도트 격자에 단계 띠로 그려요. 우주 가방은 이 파일을 안 써요.

import { H, TAU, W, clamp, hash2, mk } from "./util";

type G = CanvasRenderingContext2D;

// 이펙트 도트 하나는 원본 그림(400×668) DOT×DOT 칸 크기예요.
export const DOT = 4;

// 화면에서 도트 하나의 크기(픽셀). 정수라야 도트가 고르게 보여서, 그림을 s 배로 놓을 때 s 는 DOT 에 곱해 정수가 되는 값(1, 0.75 …)을 써요.
export const dotPx = (s: number) => Math.max(1, Math.round(DOT * s));

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = ((((h % 360) + 360) % 360) / 60);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((k % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = k < 1 ? [c, x, 0] : k < 2 ? [x, c, 0] : k < 3 ? [0, c, x] : k < 4 ? [0, x, c] : k < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

// 0~1 로 넘겨 받은 색을 화면 픽셀 값(불투명)으로 만들어요.
const px32 = (r: number, g: number, b: number) =>
  (0xff000000 | (((Math.min(1, b) * 255) | 0) << 16) | (((Math.min(1, g) * 255) | 0) << 8) | ((Math.min(1, r) * 255) | 0)) >>> 0;

// ───────────────────────── 빛 번짐·고리·반짝임 (도트 격자) ─────────────────────────
// 화면을 한 변 d 픽셀의 네모로 나눈 격자(왼쪽 위가 시작)에 더해 그리는 빛이에요. 칸마다 색 하나라서 가장자리가 계단처럼 또렷해요.

interface Grid { c: HTMLCanvasElement; g: G; img: ImageData; px: Uint32Array; w: number; h: number }
const grids = new Map<number, Grid>();
const OFF = 0xff000000;

function gridOf(d: number): Grid {
  let gr = grids.get(d);
  if (!gr) {
    const w = Math.ceil(W / d) + 1;
    const h = Math.ceil(H / d) + 1;
    const { c, g } = mk(w, h);
    const img = new ImageData(w, h);
    gr = { c, g, img, px: new Uint32Array(img.data.buffer), w, h };
    grids.set(d, gr);
  }
  return gr;
}

type Box = [number, number, number, number];

// 칸 범위(i0~i1, j0~j1)를 화면 안으로 줄여 비우고 돌려줘요. 화면 밖이면 null.
function clear(gr: Grid, i0: number, j0: number, i1: number, j1: number): Box | null {
  const a = Math.max(0, i0);
  const b = Math.max(0, j0);
  const c = Math.min(gr.w, i1);
  const e = Math.min(gr.h, j1);
  if (c <= a || e <= b) return null;
  for (let j = b; j < e; j++) gr.px.fill(OFF, j * gr.w + a, j * gr.w + c);
  return [a, b, c, e];
}

function paint(g: G, gr: Grid, d: number, [i0, j0, i1, j1]: Box) {
  gr.g.putImageData(gr.img, 0, 0, i0, j0, i1 - i0, j1 - j0);
  g.save();
  g.imageSmoothingEnabled = false;
  g.globalCompositeOperation = "lighter";
  g.drawImage(gr.c, i0, j0, i1 - i0, j1 - j0, i0 * d, j0 * d, (i1 - i0) * d, (j1 - j0) * d);
  g.restore();
}

// 가운데에서 바깥으로 갈수록 한 단계씩 어두워지는 타원 띠(가운데 · 4 · 3 · 2 · 바깥). 띠 경계는 타원 거리(가장자리 1)예요.
const HZ_AT = [0.22, 0.4, 0.58, 0.78];
const HZ_I = [0.95, 0.64, 0.42, 0.26, 0.14];

export function hazeDot(g: G, hue: number, cx: number, cy: number, rx: number, ry: number, a: number, d: number) {
  if (a <= 0.004) return;
  const gr = gridOf(d);
  const box = clear(gr, Math.floor((cx - rx) / d), Math.floor((cy - ry) / d), Math.ceil((cx + rx) / d), Math.ceil((cy + ry) / d));
  if (!box) return;
  const [r, gg, b] = hsl(hue, 1, 0.6);
  const col = HZ_I.map((v) => px32(r * v * a, gg * v * a, b * v * a));
  const [i0, j0, i1, j1] = box;
  for (let j = j0; j < j1; j++) {
    const dy = ((j + 0.5) * d - cy) / ry;
    for (let i = i0; i < i1; i++) {
      const dx = ((i + 0.5) * d - cx) / rx;
      const e = Math.sqrt(dx * dx + dy * dy);
      if (e >= 1) continue;
      gr.px[j * gr.w + i] = col[e < HZ_AT[0] ? 0 : e < HZ_AT[1] ? 1 : e < HZ_AT[2] ? 2 : e < HZ_AT[3] ? 3 : 4];
    }
  }
  paint(g, gr, d, box);
}

// 마법진이 놓인 면처럼 기울어진 타원 고리가 퍼져 나가요. p 는 0(막 생김)에서 1(사라짐)까지예요. 세기는 네 단계로 줄어요.
export function ringDot(g: G, hue: number, cx: number, cy: number, s: number, p: number, power: number, d: number) {
  if (p <= 0 || p >= 1) return;
  const e = 1 - (1 - p) * (1 - p);
  const r = (34 + 230 * e) * s;
  const lvl = Math.ceil(clamp(e === 0 ? 0 : (1 - p) * (1 - p) * power, 0, 1) * 4) / 4;
  if (lvl <= 0) return;
  const gr = gridOf(d);
  const box = clear(gr, Math.floor((cx - r) / d) - 1, Math.floor((cy - r) / d) - 1, Math.ceil((cx + r) / d) + 1, Math.ceil((cy + r) / d) + 1);
  if (!box) return;
  const [rr, gg, b] = hsl(hue + 30, 1, 0.66);
  const col = px32(rr * lvl, gg * lvl, b * lvl);
  const wide = p < 0.55;
  const cs = Math.cos(0.32);
  const sn = Math.sin(0.32);
  const rx = r * 0.62;
  const n = Math.ceil((TAU * r) / (d * 0.6));
  const [i0, j0, i1, j1] = box;
  const put = (i: number, j: number) => {
    if (i >= i0 && i < i1 && j >= j0 && j < j1) gr.px[j * gr.w + i] = col;
  };
  for (let k = 0; k < n; k++) {
    const th = (k / n) * TAU;
    const ux = rx * Math.cos(th);
    const uy = r * Math.sin(th);
    const i = Math.floor((cx + ux * cs - uy * sn) / d);
    const j = Math.floor((cy + ux * sn + uy * cs) / d);
    put(i, j);
    if (wide) {
      put(i + 1, j);
      put(i, j + 1);
    }
  }
  paint(g, gr, d, box);
}

// 떠오르는 빛 알갱이: 한두 도트짜리 네모이고, 밝기가 단계로 깜빡여요.
export function motesDot(g: G, t: number, hue: number, x: number, y: number, w: number, h: number, n: number, a: number, d: number) {
  if (a <= 0.01) return;
  const gr = gridOf(d);
  const box = clear(gr, Math.floor((x - 16) / d), Math.floor(y / d) - 1, Math.ceil((x + w + 16) / d) + 1, Math.ceil((y + h) / d) + 1);
  if (!box) return;
  const [i0, j0, i1, j1] = box;
  const put = (i: number, j: number, c: number) => {
    if (i >= i0 && i < i1 && j >= j0 && j < j1 && c > gr.px[j * gr.w + i]) gr.px[j * gr.w + i] = c;
  };
  for (let k = 0; k < n; k++) {
    const u = (t * (0.07 + hash2(k, 1) * 0.12) + hash2(k, 2)) % 1;
    const px = x + w * (0.08 + hash2(k, 3) * 0.84) + Math.sin(t * (0.7 + hash2(k, 4)) + k * 1.7) * 12;
    const py = y + h * (1 - u);
    const al = Math.sin(u * Math.PI) * a * (0.35 + hash2(k, 5) * 0.65);
    const lv = al > 0.5 ? 1 : al > 0.22 ? 0.62 : al > 0.08 ? 0.34 : 0;
    if (lv === 0) continue;
    const [r, gg, b] = hsl(hue + hash2(k, 6) * 110, 1, 0.68);
    const i = Math.floor(px / d);
    const j = Math.floor(py / d);
    put(i, j, px32(r * lv, gg * lv, b * lv));
    if (hash2(k, 7) > 0.55) {
      const f = px32(r * lv * 0.4, gg * lv * 0.4, b * lv * 0.4);
      put(i - 1, j, f);
      put(i + 1, j, f);
      put(i, j - 1, f);
      put(i, j + 1, f);
    }
  }
  paint(g, gr, d, box);
}
