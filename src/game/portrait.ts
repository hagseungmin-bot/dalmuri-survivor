// 달무리의 등 그림과 등에 새겨진 마법진이에요. 패시브를 사거나 가방의 '마법·패시브' 칸을 살펴볼 때만 나타나요.
// 그림은 도트 400×668 (색 · 노멀맵 · 마법진 선 모양 세 장)이고 scripts/portrait_assets.py 가 원본에서 만들어요.
// 패시브 화면(아래 구매 연출과 가방 칸)은 figureFlat 이에요: 원본 그림 색을 그대로 두고(몸에 빛·그림자를 계산하지 않아요) 마법진만 빛나며, 빛 번짐·고리·반짝임은 portrait_dot.ts 의 도트 이펙트예요.
// 우주 가방(cosmos.ts)은 figure·haze·ring·motes 예요: CPU 가 도트마다 면 방향(노멀맵)과 불빛 방향을 견줘 밝기를 정하는 입체 그림이에요.
// 마법진은 두 곳 다 시간에 따라 색이 흐르며 빛을 번지게 해요.
// 연출 상태는 Game 안이 아니라 아래 WeakMap 에 둬요(점검 도구가 Game 의 필드 모양까지 견줘서, 필드를 늘리면 모든 화면이 달라진 것으로 보여요).

import albUrl from "../assets/portrait/portrait_alb.png?inline";
import nrmUrl from "../assets/portrait/portrait_nrm.png?inline";
import runeUrl from "../assets/portrait/portrait_rune.png?inline";
import type { Game } from "./index";
import { dotPx, hazeDot, motesDot, ringDot } from "./portrait_dot";
import { PERK_EFFECT, type Perk } from "./shop";
import { icon, outlined, txt } from "./ui";
import { H, TAU, W, clamp, hash2, mk } from "./util";

type G = CanvasRenderingContext2D;

export const PW = 400;
export const PH = 668;
export const RX = 238; // 마법진 한가운데(도트)
export const RY = 349;
// 마법진 둘레로 빛이 번지는 자리(도트). 선은 x 174~302, y 264~433 안에 있어요.
const GX = 130;
const GY = 220;
const GW = 216;
const GH = 256;
const BUY_T = 3.4;
const FADE = 0.6;
const STEP = 1 / 30;

// ───────────────────────── 그림 준비 ─────────────────────────

interface Art {
  n: number;
  at: Uint32Array;
  xs: Uint16Array;
  ys: Uint16Array;
  nx: Float32Array;
  ny: Float32Array;
  nz: Float32Array;
  ar: Float32Array;
  ag: Float32Array;
  ab: Float32Array;
  body: Uint8Array;
  line: Uint8Array;
  near: Float32Array;
  far: Float32Array;
  phase: Uint8Array;
  lit: HTMLCanvasElement;
  lg: G;
  img: ImageData;
  px: Uint32Array;
  orig: Uint32Array;
  flat: HTMLCanvasElement;
  flatG: G;
  flatImg: ImageData;
  flatPx: Uint32Array;
}

let art: Art | null = null;
let pending: Promise<void> | null = null;
let litAt = -9;
let flatAt = -9;

const pic = (src: string) =>
  new Promise<ImageData>((ok, no) => {
    const im = new Image();
    im.onload = () => {
      const { c, g } = mk(im.naturalWidth, im.naturalHeight);
      g.drawImage(im, 0, 0);
      ok(g.getImageData(0, 0, c.width, c.height));
    };
    im.onerror = no;
    im.src = src;
  });

// 그림 세 장을 읽어 빛 계산 재료를 만들어요. 게임이 "불러오는 중" 을 끝내기 전에 이게 끝나서, 야시장·가방이 처음 열릴 때부터 연출이 항상 나와요(점검 도구도 같은 모습을 봐요). 못 읽으면 연출만 빠져요.
export function preloadPortrait() {
  pending ??= Promise.all([pic(albUrl), pic(nrmUrl), pic(runeUrl)])
    .then(([a, n, r]) => { art = build(a, n, r); })
    .catch(() => {});
  return pending;
}

// 가장자리를 같은 값으로 이어 붙이는 상자 흐림을 세 번 겹쳐 부드러운 번짐을 만들어요.
function blur(src: Float32Array, w: number, h: number, r: number) {
  const a = Float32Array.from(src);
  const b = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let s = 0;
      for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        b[o + x] = s * k;
        s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = s * k;
        s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}

function build(alb: ImageData, nrm: ImageData, rune: ImageData): Art {
  const A = alb.data;
  const N = nrm.data;
  const R = rune.data;
  let n = 0;
  for (let i = 0; i < PW * PH; i++) if (A[i * 4 + 3] > 127) n++;
  const at = new Uint32Array(n);
  const xs = new Uint16Array(n);
  const ys = new Uint16Array(n);
  const nx = new Float32Array(n);
  const ny = new Float32Array(n);
  const nz = new Float32Array(n);
  const ar = new Float32Array(n);
  const ag = new Float32Array(n);
  const ab = new Float32Array(n);
  let k = 0;
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const i = y * PW + x;
      const o = i * 4;
      if (A[o + 3] <= 127) continue;
      at[k] = i;
      xs[k] = x;
      ys[k] = y;
      const a = N[o] / 127.5 - 1;
      const b = N[o + 1] / 127.5 - 1;
      const c = N[o + 2] / 127.5 - 1;
      const l = Math.hypot(a, b, c) || 1;
      nx[k] = a / l;
      ny[k] = b / l;
      nz[k] = c / l;
      ar[k] = (A[o] / 255) ** 2;
      ag[k] = (A[o + 1] / 255) ** 2;
      ab[k] = (A[o + 2] / 255) ** 2;
      k++;
    }
  }
  const body = new Uint8Array(GW * GH);
  const line = new Uint8Array(GW * GH);
  const phase = new Uint8Array(GW * GH);
  const m = new Float32Array(GW * GH);
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      const j = y * GW + x;
      const o = ((GY + y) * PW + GX + x) * 4;
      body[j] = A[o + 3] > 127 ? 1 : 0;
      line[j] = R[o + 3] > 127 ? 1 : 0;
      m[j] = line[j];
      phase[j] = Math.floor((((Math.atan2(GY + y - RY, GX + x - RX) / TAU) % 1) + 1) % 1 * 256) & 255;
    }
  }
  const near = blur(m, GW, GH, 2);
  const far = blur(m, GW, GH, 9);
  for (let j = 0; j < near.length; j++) {
    near[j] = Math.min(1.2, near[j] * 4.2);
    far[j] = Math.min(1.2, far[j] * 5.5);
  }
  const { c: lit, g: lg } = mk(PW, PH);
  const img = new ImageData(PW, PH);
  // 패시브 화면용: 원본 색 그대로(반투명 가장자리는 빛 계산 그림과 같게 버려요). 마법진 둘레만 매번 이걸로 되돌린 뒤 빛을 얹어요.
  const orig = new Uint32Array(PW * PH);
  for (let i = 0; i < PW * PH; i++) {
    const o = i * 4;
    if (A[o + 3] > 127) orig[i] = 0xff000000 | (A[o + 2] << 16) | (A[o + 1] << 8) | A[o];
  }
  const { c: flat, g: flatG } = mk(PW, PH);
  const flatImg = new ImageData(PW, PH);
  const flatPx = new Uint32Array(flatImg.data.buffer);
  flatPx.set(orig);
  flatG.putImageData(flatImg, 0, 0);
  return { n, at, xs, ys, nx, ny, nz, ar, ag, ab, body, line, near, far, phase, lit, lg, img, px: new Uint32Array(img.data.buffer), orig, flat, flatG, flatImg, flatPx };
}

// ───────────────────────── 색 ─────────────────────────

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = ((((h % 360) + 360) % 360) / 60);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((k % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = k < 1 ? [c, x, 0] : k < 2 ? [x, c, 0] : k < 3 ? [0, c, x] : k < 4 ? [0, x, c] : k < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

// 색 둘레 256칸: 마법진의 각 자리가 이 가운데 한 칸을 골라 입어요.
const HR = new Float32Array(256);
const HG = new Float32Array(256);
const HB = new Float32Array(256);
for (let i = 0; i < 256; i++) [HR[i], HG[i], HB[i]] = hsl((i / 256) * 360, 1, 0.56);

// 마법진을 한 바퀴 도는 동안 색이 오르내려요(색 둘레로 0~72칸, 약 100도). 처음과 끝이 이어져서 이음매가 안 보이고, 돌려 주면 색이 마법진을 따라 흘러요.
const WAVE = new Uint8Array(256);
for (let i = 0; i < 256; i++) WAVE[i] = Math.round(72 * (0.5 + 0.5 * Math.sin((i / 256) * TAU)));

// 밝기 → 화면 값. 감마와 넘치는 빛을 부드럽게 눌러 줘요.
const TONE = new Uint8Array(1024);
const TONE_K = 1023 / 3.2;
for (let i = 0; i < 1024; i++) TONE[i] = Math.round(255 * Math.sqrt(1 - Math.exp(-(i / TONE_K) * 1.1)));

export function hueOf(rgb: string) {
  const [r, g, b] = rgb.split(",").map(Number);
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (d < 12) return 215;
  const k = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (((k * 60) % 360) + 360) % 360;
}

export const rgbOf = (hue: number, l = 0.6): [number, number, number] => hsl(hue, 1, l).map((v) => Math.round(v * 255)) as [number, number, number];
export const ss = (v: number) => { const x = clamp(v, 0, 1); return x * x * (3 - 2 * x); };

// ───────────────────────── 빛 계산 ─────────────────────────

export interface Look {
  hue: number;
  glow: number;
  flash: number;
  spin: number;
  key?: [number, number, number];
}

const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const KEY = unit(-0.5, 0.62, 0.6);
const HALF = unit(KEY[0], KEY[1], KEY[2] + 1);

function relight(a: Art, L: Look) {
  const base = ((Math.round((L.hue / 360) * 256) % 256) + 256) % 256;
  const mid = (base + 32) & 255;
  const alt = (base + 96) & 255;
  const [ox, oy, oz] = unit(Math.cos(L.spin) * 0.8, Math.sin(L.spin) * 0.55 + 0.15, 0.5);
  const rg = 0.25 + 1.0 * L.glow + 1.0 * L.flash;
  const rr = HR[mid] * rg;
  const rgg = HG[mid] * rg;
  const rb = HB[mid] * rg;
  const or = HR[alt] * 0.5;
  const og = HG[alt] * 0.5;
  const ob = HB[alt] * 0.5;
  const [kx, ky, kz] = L.key ?? KEY;
  const [hx, hy, hz] = L.key ? unit(L.key[0], L.key[1], L.key[2] + 1) : HALF;
  const RZ = 46;
  const RZ2 = RZ * RZ;
  const fall = 1 / 4900;
  const { n, at, xs, ys, nx, ny, nz, ar, ag, ab, px } = a;
  for (let i = 0; i < n; i++) {
    const x = nx[i];
    const y = ny[i];
    const z = nz[i];
    let d = x * kx + y * ky + z * kz;
    if (d < 0) d = 0;
    let e = x * ox + y * oy + z * oz;
    if (e < 0) e = 0;
    const dx = RX - xs[i];
    const dy = ys[i] - RY;
    const d2 = dx * dx + dy * dy;
    let q = ((x * dx + y * dy + z * RZ) / Math.sqrt(d2 + RZ2)) / (1 + d2 * fall);
    if (q < 0) q = 0;
    let s = x * hx + y * hy + z * hz;
    if (s < 0) s = 0;
    s *= s;
    s *= s;
    s *= s;
    s *= s;
    s *= 0.34;
    const lr = 0.17 + 0.66 * d + or * e + rr * q;
    const lg = 0.14 + 0.63 * d + og * e + rgg * q;
    const lb = 0.27 + 0.83 * d + ob * e + rb * q;
    let cr = (ar[i] * lr + s * 1.0) * TONE_K;
    let cg = (ag[i] * lg + s * 0.93) * TONE_K;
    let cb = (ab[i] * lb + s * 0.8) * TONE_K;
    if (cr > 1023) cr = 1023;
    if (cg > 1023) cg = 1023;
    if (cb > 1023) cb = 1023;
    px[at[i]] = 0xff000000 | (TONE[cb | 0] << 16) | (TONE[cg | 0] << 8) | TONE[cr | 0];
  }
  runeGlow(a, px, L);
}

// 마법진: 선은 밝게(가운데는 하얗게), 둘레는 번져 나가요. 자리마다 색이 달라 색이 마법진을 따라 흘러요.
// flat(패시브 화면)은 몸이 원본 색 그대로 밝아서 빛을 더하면 하얗게 날아가 선이 안 보여요. 그래서 몸 위에서는 더하지 않고 색을 섞어요:
// 선은 하얀 기가 도는 마법진 색으로 덮고, 둘레는 진한 마법진 색으로 절반까지만 물들여서 선이 또렷하게 남아요.
function runeGlow(a: Art, px: Uint32Array, L: Look, flat = false) {
  const base = ((Math.round((L.hue / 360) * 256) % 256) + 256) % 256;
  const gn = 0.55 * L.glow + 0.45 * L.flash;
  const gf = 0.34 * L.glow + 0.7 * L.flash;
  const gl = 1.0 * L.glow + 1.1 * L.flash;
  const hot = 0.32 * Math.min(1.5, L.glow + L.flash);
  const lw = 0.55 * Math.min(1.5, L.glow + L.flash);
  const { body, line, near, far, phase } = a;
  const sp = Math.round((L.spin / TAU) * 256) & 255;
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      const j = y * GW + x;
      const i = (GY + y) * PW + GX + x;
      const ln = line[j];
      const em = near[j] * gn + far[j] * gf + ln * gl;
      if (em < 0.012) {
        if (!body[j]) px[i] = 0;
        continue;
      }
      const ci = (base + WAVE[(phase[j] + sp) & 255]) & 255;
      const r = HR[ci];
      const g = HG[ci];
      const b = HB[ci];
      if (body[j] && flat) {
        const cur = px[i];
        const cr = (cur & 255) / 255;
        const cg = ((cur >>> 8) & 255) / 255;
        const cb = ((cur >>> 16) & 255) / 255;
        const wh = ln * lw;
        const tr = r + (1 - r) * wh;
        const tg = g + (1 - g) * wh;
        const tb = b + (1 - b) * wh;
        const k = ln ? Math.min(1, em) : Math.min(0.5, em * 0.45);
        px[i] = 0xff000000 | (((cb + (tb - cb) * k) * 255) << 16) | (((cg + (tg - cg) * k) * 255) << 8) | ((cr + (tr - cr) * k) * 255);
      } else if (body[j]) {
        const cur = px[i];
        const w = ln * hot;
        const rr2 = Math.min(255, (cur & 255) + (r * em + w) * 255);
        const gg2 = Math.min(255, ((cur >>> 8) & 255) + (g * em + w) * 255);
        const bb2 = Math.min(255, ((cur >>> 16) & 255) + (b * em + w) * 255);
        px[i] = 0xff000000 | ((bb2 | 0) << 16) | ((gg2 | 0) << 8) | (rr2 | 0);
      } else {
        const al = Math.min(0.96, em * 0.8) * 250;
        px[i] = ((al | 0) << 24) | (((b * 255) | 0) << 16) | (((g * 255) | 0) << 8) | ((r * 255) | 0);
      }
    }
  }
}

export function figure(g: G, t: number, x: number, y: number, s: number, alpha: number, L: Look) {
  const a = art!;
  if (t - litAt >= STEP || t < litAt) {
    relight(a, L);
    a.lg.putImageData(a.img, 0, 0);
    litAt = t;
  }
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.globalAlpha = alpha;
  g.drawImage(a.lit, x, y, PW * s, PH * s);
  g.restore();
}

// 패시브 화면의 그림: 원본 그림 색 그대로 두고 마법진만 빛나요. 몸에는 빛·그림자를 계산하지 않아서 입체로 부풀어 보이지 않아요.
function figureFlat(g: G, t: number, x: number, y: number, s: number, alpha: number, L: Look) {
  const a = art!;
  if (t - flatAt >= STEP || t < flatAt) {
    const { orig, flatPx } = a;
    for (let r = GY; r < GY + GH; r++) flatPx.set(orig.subarray(r * PW + GX, r * PW + GX + GW), r * PW + GX);
    runeGlow(a, flatPx, L, true);
    a.flatG.putImageData(a.flatImg, 0, 0, GX, GY, GW, GH);
    flatAt = t;
  }
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.globalAlpha = alpha;
  g.drawImage(a.flat, x, y, PW * s, PH * s);
  g.restore();
}

// ───────────────────────── 빛 번짐·고리·반짝임 ─────────────────────────

export function haze(g: G, hue: number, cx: number, cy: number, rx: number, ry: number, a: number) {
  if (a <= 0.004) return;
  const [r, gg, b] = rgbOf(hue);
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(${r},${gg},${b},${a})`);
  gr.addColorStop(0.4, `rgba(${r},${gg},${b},${a * 0.38})`);
  gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = gr;
  g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
}

// 마법진이 놓인 면처럼 기울어진 타원 고리가 퍼져 나가요. p 는 0(막 생김)에서 1(사라짐)까지예요.
export function ring(g: G, hue: number, cx: number, cy: number, s: number, p: number, power: number) {
  if (p <= 0 || p >= 1) return;
  const e = 1 - (1 - p) * (1 - p);
  const r = (34 + 230 * e) * s;
  const [rr, gg, b] = rgbOf(hue + 30, 0.66);
  g.save();
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = (1 - p) * (1 - p) * power;
  g.strokeStyle = `rgb(${rr},${gg},${b})`;
  g.lineWidth = Math.max(1.5, 3.2 * s * (1 - p));
  g.beginPath();
  g.ellipse(cx, cy, r * 0.62, r, 0.32, 0, TAU);
  g.stroke();
  g.restore();
}

export function motes(g: G, t: number, hue: number, x: number, y: number, w: number, h: number, n: number, a: number) {
  if (a <= 0.01) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const u = (t * (0.07 + hash2(i, 1) * 0.12) + hash2(i, 2)) % 1;
    const px = x + w * (0.08 + hash2(i, 3) * 0.84) + Math.sin(t * (0.7 + hash2(i, 4)) + i * 1.7) * 12;
    const py = y + h * (1 - u);
    const al = Math.sin(u * Math.PI) * a * (0.35 + hash2(i, 5) * 0.65);
    const [r, gg, b] = rgbOf(hue + hash2(i, 6) * 110, 0.68);
    const sz = 1 + hash2(i, 7) * 2.2;
    g.fillStyle = `rgba(${r},${gg},${b},${al * 0.22})`;
    g.beginPath();
    g.arc(px, py, sz * 3.2, 0, TAU);
    g.fill();
    g.fillStyle = `rgba(${r},${gg},${b},${al})`;
    g.beginPath();
    g.arc(px, py, sz, 0, TAU);
    g.fill();
  }
  g.restore();
}

// ───────────────────────── 연출 상태 ─────────────────────────

interface BuyRite { t0: number; out: number; hue: number; rgb: string; perk: Perk; lv: number }
interface Rite {
  buy: BuyRite | null;
  seen: number;
  born: number;
  last: number;
  pull: number;
  pullHue: number;
  focus: string;
  pulseAt: number;
}

const rites = new WeakMap<Game, Rite>();
function riteOf(G: Game) {
  let r = rites.get(G);
  if (!r) {
    r = { buy: null, seen: -9, born: 0, last: 0, pull: 0, pullHue: 0, focus: "", pulseAt: -9 };
    rites.set(G, r);
  }
  return r;
}

// ───────────────────────── 패시브를 살 때 ─────────────────────────

export function startBuyRite(G: Game, perk: Perk, lv: number) {
  if (!art) return;
  riteOf(G).buy = { t0: G.t, out: G.t + BUY_T - FADE, hue: hueOf(perk.rgb), rgb: perk.rgb, perk, lv };
  G.snd.play("runeBuy");
}

export function endBuyRite(G: Game) {
  const r = rites.get(G);
  if (r) r.buy = null;
}

// 연출이 떠 있는 동안 클릭과 Enter·Space·패드 A 는 카드를 사지 않고 연출이 받아요(안 보이는 카드를 잘못 사지 않게요).
// 처음 잠깐은 실수로 닫히지 않게 삼키고, 그 뒤 한 번 누르면 바로 사라지기 시작해요(끝에서 사라질 때와 같은 페이드).
// 연출이 떠 있었으면 true 예요.
export function riteDismiss(G: Game) {
  const b = rites.get(G)?.buy;
  if (!b) return false;
  if (G.t >= b.out + FADE) { endBuyRite(G); return false; }
  if (G.t - b.t0 > 0.45 && G.t < b.out) b.out = G.t;
  return true;
}

// 사라지는 동안(0.6초)은 화면 아래 카드가 보이니까 클릭은 카드가 받아요.
export function riteInput(G: Game) {
  const b = rites.get(G)?.buy;
  if (!b) return;
  if (G.t >= b.out + FADE) { endBuyRite(G); return; }
  if (G.clicked && G.t < b.out) {
    G.clicked = false;
    riteDismiss(G);
  }
}

export function drawBuyRite(G: Game, g: G, t: number) {
  const b = rites.get(G)?.buy;
  if (!b || !art) return;
  const age = t - b.t0;
  if (t >= b.out + FADE) { endBuyRite(G); return; }
  const out = 1 - ss((t - b.out) / FADE);
  const fg = 1 - ss((t - b.out) / 0.28);
  const rise = ss((age - 0.12) / 0.7);
  const ign = ss((age - 0.55) / 0.6);
  const wake = ss((age - 0.2) / 0.35) * 0.3;
  const flash = age > 0.55 ? Math.exp(-(age - 0.55) * 4.5) : 0;
  const glow = wake * (1 - ign) + ign * (0.86 + 0.12 * Math.sin(age * 5.2));
  const hue = b.hue + Math.max(0, age - 0.55) * 62;

  g.save();
  g.fillStyle = `rgba(4,2,20,${0.94 * ss(age / 0.3) * out})`;
  g.fillRect(0, 0, W, H);

  const s = 1;
  const d = dotPx(s);
  const fx = 190;
  const fy = 52 + (1 - rise) * 46;
  const cx = fx + RX * s;
  const cy = fy + RY * s;
  const act = rise * fg;
  const rg = (0.34 * glow + 0.5 * flash) * act;
  hazeDot(g, hue + 40, fx + 200, fy + 360, 330, 420, 0.2 * glow * act, d);
  hazeDot(g, hue + 45, cx, cy, 230, 250, rg, d);
  figureFlat(g, t, fx, fy, s, act, { hue, glow, flash, spin: t * 0.55 });
  // 마법진 둘레 빛은 주로 그림 뒤에서 번지고 등 위에는 조금만 얹어요(원본 색이 밝아서 다 얹으면 하얗게 날아가요).
  hazeDot(g, hue + 45, cx, cy, 230, 250, rg * 0.4, d);
  for (let k = 0; k < 3; k++) ringDot(g, hue + k * 40, cx, cy, s, (age - 0.55 - k * 0.42) / 1.5, 0.85 * act, d);
  motesDot(g, t, hue, fx + 30, fy + 60, 340, 600, 34, ign * fg, d);
  if (flash > 0.02) {
    g.globalCompositeOperation = "lighter";
    g.fillStyle = `rgba(255,255,255,${0.2 * flash * out})`;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
  }

  // 무엇을 샀는지: 오른쪽에 메달과 이름, 레벨, 효과가 올라와요.
  const tin = ss((age - 0.95) / 0.5) * fg;
  if (tin > 0.01) {
    const tx = 700;
    g.save();
    g.globalAlpha = tin;
    g.translate((1 - tin) * 40, 0);
    txt(g, "마법진이 깨어났어요", tx, 168, 20, "#b9b0ff", "left", 800);
    const my = 262;
    haze(g, b.hue, tx + 52, my, 110, 110, 0.5);
    g.beginPath();
    g.arc(tx + 52, my, 48, 0, TAU);
    g.fillStyle = "rgba(14,8,40,.86)";
    g.fill();
    g.strokeStyle = `rgb(${b.rgb})`;
    g.lineWidth = 3;
    g.stroke();
    icon(g, b.perk.id, tx + 52, my, 64, b.rgb);
    outlined(g, b.perk.name, tx + 124, my - 12, 56, "#fff", "left");
    txt(g, `Lv.${b.lv - 1}  →  Lv.${b.lv}`, tx + 128, my + 32, 24, `rgb(${b.rgb})`, "left", 900);
    for (let k = 0; k < b.perk.max; k++) {
      g.beginPath();
      g.arc(tx + 10 + k * 22, 352, 7, 0, TAU);
      g.fillStyle = k < b.lv ? `rgb(${b.rgb})` : "rgba(255,255,255,.2)";
      g.fill();
    }
    txt(g, b.perk.desc, tx, 400, 20, "#d8d2ff", "left", 700);
    txt(g, `합계  ${PERK_EFFECT[b.perk.id](b.lv)}`, tx, 442, 30, "#9fe8ff", "left", 900);
    g.restore();
  }
  const hint = ss((age - 1.5) / 0.4) * fg;
  if (hint > 0.01) txt(g, "클릭하거나 Enter 를 누르면 닫혀요", W - 60, H - 40, 15, `rgba(185,176,255,${0.8 * hint})`, "right", 700);
  g.restore();
}

// ───────────────────────── 가방에서 살펴볼 때 ─────────────────────────

export interface Focus { id: string; name: string; rgb: string }

export const portraitReady = () => !!art;

// 마법진의 색·번쩍임이 어떻게 변하는지 계산해요(가방의 두 화면이 같이 써요). 마우스가 가리킨 패시브 쪽으로 색이 쏠리고, 칸이 열릴 때와 가리킬 때 소리가 나요.
export function lookState(G: Game, t: number, focus: Focus | null) {
  const r = riteOf(G);
  if (t - r.seen > 0.3) {
    r.born = t;
    r.pull = 0;
    r.focus = "";
    G.snd.play("runeLook");
  }
  const dt = clamp(t - r.last, 0, 0.1);
  r.last = t;
  r.seen = t;
  if (focus) {
    if (r.focus !== focus.id) {
      r.focus = focus.id;
      r.pullHue = hueOf(focus.rgb);
      r.pulseAt = t;
      G.snd.play("runeTick", 0.85 + hash2(focus.id.length, focus.id.charCodeAt(0)) * 0.35);
    }
    r.pull += (1 - r.pull) * (1 - Math.exp(-dt * 7));
  } else {
    r.focus = "";
    r.pull -= r.pull * (1 - Math.exp(-dt * 3));
  }
  const age = t - r.born;
  const cyc = (t * 38) % 360;
  const dh = ((((r.pullHue - cyc) % 360) + 540) % 360) - 180;
  const hue = cyc + dh * r.pull;
  const flash = (age > 0.5 ? Math.exp(-(age - 0.5) * 4) * 0.9 : 0) + Math.exp(-(t - r.pulseAt) * 6) * 0.5;
  const glow = ss((age - 0.3) / 0.8) * (0.84 + 0.1 * Math.sin(t * 2.3) + 0.06 * Math.sin(t * 7.1)) + r.pull * 0.2;
  const show = ss(age / 0.7);
  return { age, hue, flash, glow, show };
}

// 가방의 '마법·패시브' 칸 왼쪽 무대예요. 칸을 펼칠 때 마법진이 깨어나고, 마우스가 가리킨 패시브 쪽으로 마법진의 색이 쏠려요.
export function lookStage(G: Game, g: G, t: number, x: number, y: number, w: number, h: number, focus: Focus | null) {
  if (!art) return;
  const { age, hue, flash, glow, show } = lookState(G, t, focus);

  const s = 0.75;
  const d = dotPx(s);
  const fx = x + w / 2 - 192.5 * s;
  const fy = y + h + 6 - 668 * s;
  const cx = fx + RX * s;
  const cy = fy + RY * s;
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, 14);
  g.clip();
  const rg = (0.3 * glow + 0.4 * flash) * show;
  hazeDot(g, hue + 40, x + w / 2, y + h * 0.52, w * 0.78, h * 0.62, 0.2 * glow * show, d);
  hazeDot(g, hue + 45, cx, cy, 150, 165, rg, d);
  figureFlat(g, t, fx, fy, s, show, { hue, glow, flash, spin: t * 0.55 });
  hazeDot(g, hue + 45, cx, cy, 150, 165, rg * 0.4, d);
  const cyc2 = (age - 0.5) % 2.6;
  if (age > 0.5) ringDot(g, hue, cx, cy, s, cyc2 / 2.2, 0.55 * show, d);
  if (age > 0.5 && age < 1.6) ringDot(g, hue + 40, cx, cy, s, (age - 0.5) / 1.1, 0.8, d);
  motesDot(g, t, hue, x + 14, y + 40, w - 28, h - 80, 22, show * glow, d);
  const fog = g.createLinearGradient(0, y + h - 120, 0, y + h);
  fog.addColorStop(0, "rgba(8,5,26,0)");
  fog.addColorStop(1, "rgba(8,5,26,.96)");
  g.fillStyle = fog;
  g.fillRect(x, y + h - 120, w, 120);
  g.restore();

  const [hr, hg, hb] = rgbOf(hue + 30, 0.66);
  g.beginPath();
  g.roundRect(x + 1, y + 1, w - 2, h - 2, 13);
  g.strokeStyle = `rgba(${hr},${hg},${hb},${0.28 * show})`;
  g.lineWidth = 1.5;
  g.stroke();
  txt(g, "달빛 마법진", x + 26, y + 34, 20, "#b9b0ff", "left", 800);
  const said = focus ? `「${focus.name}」에 마법진이 반응해요` : "패시브에 마우스를 올려 보세요";
  txt(g, said, x + w / 2, y + h - 26, 14, focus ? `rgb(${hr},${hg},${hb})` : "#9a92d8", "center", 700);
}
