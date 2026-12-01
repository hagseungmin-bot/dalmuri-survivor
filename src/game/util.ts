export const W = 1280;
export const H = 720;
export const TAU = Math.PI * 2;
export const HERO_H = 144;
// 같이 하는 사람마다 정해진 색이에요(방 자리 번호 순서).
export const ALLY_RGB = ["110,225,255", "255,205,90", "255,130,200", "150,240,160"];

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
export const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function hash2(x: number, y: number, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function mk(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

// colors are "r,g,b" strings so they can be dropped into rgba()
export const C = {
  gold: "255,205,90",
  cyan: "110,225,255",
  violet: "170,130,255",
  pink: "255,110,190",
  red: "255,80,90",
  green: "110,255,170",
  orange: "255,150,60",
  white: "255,255,255",
  ice: "175,230,255",
  fire: "255,120,40",
};

const glows = new Map<string, HTMLCanvasElement>();
export function glow(rgb: string): HTMLCanvasElement {
  let c = glows.get(rgb);
  if (c) return c;
  const { c: cv, g } = mk(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(255,255,255,1)`);
  gr.addColorStop(0.12, `rgba(${rgb},0.95)`);
  gr.addColorStop(0.4, `rgba(${rgb},0.32)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glows.set(rgb, cv);
  return cv;
}

const orbs = new Map<string, HTMLCanvasElement>();
export function orb(rgb: string): HTMLCanvasElement {
  let c = orbs.get(rgb);
  if (c) return c;
  const { c: cv, g } = mk(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.2, "rgba(255,255,255,.95)");
  gr.addColorStop(0.32, `rgba(${rgb},.9)`);
  gr.addColorStop(0.6, `rgba(${rgb},.3)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  orbs.set(rgb, cv);
  return cv;
}

export function drawGlow(g: CanvasRenderingContext2D, rgb: string, x: number, y: number, r: number, a = 1) {
  const prev = g.globalAlpha;
  g.globalAlpha = a;
  g.drawImage(glow(rgb), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = prev;
}

export const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};

// 큰 클래스를 여러 파일에 나눠 쓰는 도구예요. 파일마다 `this` 를 받는 함수만 모아 두고, 클래스의 메서드로 붙여요.
// 클래스 메서드처럼 for-in 에는 안 보이고, 이름이 겹치면 바로 알려 줘요.
export function mixin(cls: { prototype: object }, ...parts: object[]) {
  for (const part of parts) {
    for (const [name, fn] of Object.entries(part)) {
      if (typeof fn !== "function") throw new Error(`메서드가 아니에요: ${name}`);
      if (Object.prototype.hasOwnProperty.call(cls.prototype, name)) throw new Error(`겹치는 메서드: ${name}`);
      Object.defineProperty(cls.prototype, name, { value: fn, writable: true, configurable: true, enumerable: false });
    }
  }
}
