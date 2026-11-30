// 진짜 2D 조명이에요. 매 프레임 GPU 에서 이렇게 계산해요.
// 1) 불투명한 것(몬스터·나무·기둥·주인공)을 그린 그림에서 '거리장'(가까운 물체까지의 거리)을 만들어요(JFA).
// 2) 빛마다 화면의 한 점에서 빛까지 광선을 쏴서, 거리장을 따라가며 가려지는 정도(부드러운 그림자)를 계산해요.
// 3) 바닥 무늬와 물체의 둥근 면에서 법선을 만들어 빛의 방향에 따라 밝기·반짝임이 달라지게 해요.
// 4) 원래 그림에 곱해서 한 장으로 합쳐요.
import { H, W } from "./util";

export interface Light {
  x: number; y: number;
  z: number;
  r: number;
  c: [number, number, number];
  size: number;
  ign: number;
  shadow: boolean;
  haze: number;
  // 한 방향으로만 비추는 빛(전조등)이에요: 방향 x·y, 절반 각도의 cos, 가장자리 부드러움
  cone?: [number, number, number, number];
}

export const PAD = 128;

export function layout(quality: number) {
  const s = [0.36, 0.5, 0.62][Math.max(0, Math.min(2, quality))];
  return { s, lw: Math.round((W + PAD * 2) * s), lh: Math.round((H + PAD * 2) * s) };
}

const VS = `#version 300 es
in vec2 aC;
uniform vec4 uRect;
uniform vec2 uSize;
void main() {
  vec2 p = uRect.xy + aC * uRect.zw;
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
`;

const FS_INIT = HEAD + `
uniform sampler2D uOcc;
void main() {
  vec2 p = floor(gl_FragCoord.xy);
  bool inside = texelFetch(uOcc, ivec2(p), 0).r > 0.5;
  vec2 far = vec2(-9999.0);
  o = vec4(inside ? p : far, inside ? far : p);
}`;

const FS_STEP = HEAD + `
uniform sampler2D uTex;
uniform float uStep;
uniform vec2 uSize;
void main() {
  vec2 p = floor(gl_FragCoord.xy);
  vec4 best = texelFetch(uTex, ivec2(p), 0);
  float d0 = best.x < -1000.0 ? 1e9 : distance(p, best.xy);
  float d1 = best.z < -1000.0 ? 1e9 : distance(p, best.zw);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      vec2 q = p + vec2(float(i), float(j)) * uStep;
      if (q.x < 0.0 || q.y < 0.0 || q.x >= uSize.x || q.y >= uSize.y) continue;
      vec4 s = texelFetch(uTex, ivec2(q), 0);
      if (s.x > -1000.0) { float d = distance(p, s.xy); if (d < d0) { d0 = d; best.xy = s.xy; } }
      if (s.z > -1000.0) { float d = distance(p, s.zw); if (d < d1) { d1 = d; best.zw = s.zw; } }
    }
  }
  o = best;
}`;

const FS_SDF = HEAD + `
uniform sampler2D uTex;
void main() {
  vec2 p = floor(gl_FragCoord.xy);
  vec4 s = texelFetch(uTex, ivec2(p), 0);
  float din = s.x < -1000.0 ? 99.0 : distance(p, s.xy);
  float dout = s.z < -1000.0 ? 99.0 : distance(p, s.zw);
  float sd = din > 0.0 ? din - 0.5 : -(dout - 0.5);
  o = vec4(clamp(sd, -40.0, 60.0), 0.0, 0.0, 1.0);
}`;

const FS_NORM = HEAD + `
uniform sampler2D uSdf;
uniform sampler2D uAlb;
uniform vec4 uMap;
uniform vec2 uSize;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 e = 1.0 / uSize;
  float sd = texture(uSdf, uv).r;
  float sx = texture(uSdf, uv + vec2(e.x, 0.0)).r - texture(uSdf, uv - vec2(e.x, 0.0)).r;
  float sy = texture(uSdf, uv + vec2(0.0, e.y)).r - texture(uSdf, uv - vec2(0.0, e.y)).r;
  vec2 g = vec2(sx, sy) * 0.5;
  float gm = length(g);
  vec2 dir = gm > 0.001 ? g / gm : vec2(0.0);
  vec2 su = (uv - uMap.zw) / uMap.xy;
  vec2 h = vec2(1.1) / (uSize * uMap.xy);
  float bx = lum(texture(uAlb, su + vec2(h.x, 0.0)).rgb) - lum(texture(uAlb, su - vec2(h.x, 0.0)).rgb);
  float by = lum(texture(uAlb, su + vec2(0.0, h.y)).rgb) - lum(texture(uAlb, su - vec2(0.0, h.y)).rgb);
  vec3 ng = normalize(vec3(-bx * 1.8, -by * 1.8, 1.0));
  float depth = clamp(-sd / 9.0, 0.0, 1.0);
  float inside = smoothstep(0.5, -1.5, sd);
  vec3 nb = normalize(vec3(dir * (1.0 - depth * 0.9), 0.45 + depth * 1.1) + vec3(-bx, -by, 0.0) * 0.8);
  vec3 n = normalize(mix(ng, nb, inside));
  o = vec4(n * 0.5 + 0.5, inside);
}`;

const FS_LIGHT = HEAD + `
uniform sampler2D uSdf;
uniform sampler2D uNorm;
uniform vec2 uSize;
uniform vec4 uL;
uniform vec4 uC;
uniform vec4 uO;
uniform vec4 uD;
uniform int uSteps;
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 dv = uL.xy - p;
  float dist = length(dv);
  float R = uL.w;
  if (dist >= R) discard;
  float spot = 1.0;
  if (uD.z > -1.5) {
    vec2 fd = dist > 0.5 ? -dv / dist : uD.xy;
    spot = smoothstep(uD.z, uD.z + uD.w, dot(fd, uD.xy));
    if (spot <= 0.0) discard;
  }
  vec2 uv = p / uSize;
  float x = dist / R;
  float att = 1.0 - x * x;
  att *= att;
  vec4 nt = texture(uNorm, uv);
  vec3 N = normalize(nt.xyz * 2.0 - 1.0);
  vec3 Lv = vec3(dv, uL.z);
  vec3 Ld = Lv / length(Lv);
  float ndl = clamp(max(dot(N, Ld), 0.0) / max(Ld.z, 0.25), 0.0, 2.0);
  float vis = 1.0;
  if (uO.w > 0.5 && dist > uO.x) {
    vec2 dir = dv / dist;
    float tEnd = dist - uO.x;
    float t = 1.0;
    bool own = texture(uSdf, uv).r < 0.0;
    for (int i = 0; i < 48; i++) {
      if (i >= uSteps || t >= tEnd) break;
      float s = texture(uSdf, (p + dir * t) / uSize).r;
      if (own) {
        if (s < 0.0) { t += max(-s, 1.0); continue; }
        own = false;
      }
      vis = min(vis, smoothstep(-1.0, 1.0, s * dist / (t * uC.w + 0.001)));
      if (vis < 0.004) break;
      t += max(abs(s) * 0.85, 1.0);
    }
  }
  float lumi = (ndl + uO.y * att) * att * spot;
  float spec = 0.0;
  if (nt.a > 0.02) {
    vec3 hv = normalize(Ld + vec3(0.0, 0.0, 1.0));
    spec = pow(max(dot(N, hv), 0.0), 24.0) * att * vis * nt.a * spot;
  }
  o = vec4(uC.rgb * lumi * vis, spec * dot(uC.rgb, vec3(0.3333)));
}`;

const FS_COMP = HEAD + `
uniform sampler2D uAlb;
uniform sampler2D uLight;
uniform sampler2D uSdf;
uniform sampler2D uNorm;
uniform vec2 uSize;
uniform vec4 uMap;
uniform vec3 uAmb;
uniform int uView;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 alb = texture(uAlb, uv).rgb;
  vec2 lu = uv * uMap.xy + uMap.zw;
  vec4 lt = texture(uLight, lu);
  vec4 nt = texture(uNorm, lu);
  vec3 amb = uAmb + nt.a * vec3(0.05, 0.06, 0.1);
  float sdv = texture(uSdf, lu).r;
  float ao = sdv > 0.0 ? mix(0.55, 1.0, smoothstep(0.5, 9.0, sdv)) : 1.0;
  vec3 gi = textureLod(uLight, lu, 3.2).rgb;
  vec3 c = alb * alb * (amb * ao + lt.rgb + gi * 0.2 * ao) + lt.a * vec3(1.0, 0.93, 0.8) * 0.8;
  vec3 outc = sqrt(1.0 - exp(-c * 1.1));
  if (uView == 1) {
    outc = sqrt(1.0 - exp(-(amb + lt.rgb) * 0.3));
  } else if (uView == 2) {
    float sd = texture(uSdf, lu).r;
    float ring = 0.5 + 0.5 * cos(sd * 0.9);
    outc = sd < 0.0 ? vec3(1.0, 0.35, 0.25) * (0.55 + 0.45 * ring) : vec3(0.15, 0.5, 1.0) * (0.25 + 0.75 * ring) * exp(-sd * 0.035);
  } else if (uView == 3) {
    outc = nt.rgb;
  }
  o = vec4(outc, 1.0);
}`;

interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
const UNIFORMS = ["uRect", "uSize", "uOcc", "uTex", "uStep", "uSdf", "uAlb", "uMap", "uNorm", "uL", "uC", "uO", "uD", "uSteps", "uLight", "uAmb", "uView"];

export class LightGL {
  readonly canvas = document.createElement("canvas");
  lost = false;
  lw = 0; lh = 0; s = 0.5;
  private gl!: WebGL2RenderingContext;
  private progs: Record<string, Prog> = {};
  private tex: Record<string, WebGLTexture> = {};
  private fbo: Record<string, WebGLFramebuffer> = {};
  private cw = 0; private ch = 0;

  static create(): LightGL | null {
    try {
      const l = new LightGL();
      return l.lost ? null : l;
    } catch (e) {
      console.warn("LIT init", e);
      return null;
    }
  }

  private constructor() {
    const gl = this.canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "high-performance" });
    if (!gl) { this.lost = true; return; }
    this.gl = gl;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) { this.lost = true; return; }
    this.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const srcs: Record<string, string> = { init: FS_INIT, step: FS_STEP, sdf: FS_SDF, norm: FS_NORM, light: FS_LIGHT, comp: FS_COMP };
    for (const k of Object.keys(srcs)) {
      const p = this.link(srcs[k]);
      if (!p) { this.lost = true; return; }
      const u: Record<string, WebGLUniformLocation | null> = {};
      for (const n of UNIFORMS) u[n] = gl.getUniformLocation(p, n);
      this.progs[k] = { p, u };
    }
  }

  private link(fs: string) {
    const gl = this.gl;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("LIT shader", gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "aC");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error("LIT link", gl.getProgramInfoLog(p)); return null; }
    return p;
  }

  private target(name: string, w: number, h: number, float: boolean, linear: boolean, fbo = true, mip = false) {
    const gl = this.gl;
    if (this.tex[name]) gl.deleteTexture(this.tex[name]);
    if (this.fbo[name]) gl.deleteFramebuffer(this.fbo[name]);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex[name] = t;
    if (!fbo) return;
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.lost = true;
    this.fbo[name] = fb;
  }

  private ensure(cw: number, ch: number, lw: number, lh: number, s: number) {
    if (cw !== this.cw || ch !== this.ch) {
      this.cw = cw; this.ch = ch;
      this.canvas.width = cw; this.canvas.height = ch;
      this.target("alb", cw, ch, false, true, false);
    }
    if (lw !== this.lw || lh !== this.lh) {
      this.lw = lw; this.lh = lh; this.s = s;
      this.target("occ", lw, lh, false, false, false);
      this.target("a", lw, lh, true, false);
      this.target("b", lw, lh, true, false);
      this.target("sdf", lw, lh, true, true);
      this.target("norm", lw, lh, false, true);
      this.target("light", lw, lh, true, true, true, true);
    }
  }

  private upload(name: string, src: HTMLCanvasElement) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex[name]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }

  private bind(fb: string | null, w: number, h: number) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? this.fbo[fb] : null);
    gl.viewport(0, 0, w, h);
  }

  private use(name: string, w: number, h: number, tx: [string, string][] = [], rect?: number[]) {
    const gl = this.gl;
    const pr = this.progs[name];
    gl.useProgram(pr.p);
    tx.forEach(([u, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[t]);
      gl.uniform1i(pr.u[u], i);
    });
    const r = rect ?? [w / 2, h / 2, w / 2, h / 2];
    gl.uniform4f(pr.u.uRect, r[0], r[1], r[2], r[3]);
    gl.uniform2f(pr.u.uSize, w, h);
    return pr;
  }

  render(alb: HTMLCanvasElement, occ: HTMLCanvasElement, lights: Light[], amb: [number, number, number], view: number, steps: number, quality: number) {
    const gl = this.gl;
    const L = layout(quality);
    this.ensure(alb.width, alb.height, L.lw, L.lh, L.s);
    if (this.lost) return;
    const { lw, lh, s } = this;
    gl.disable(gl.BLEND);
    this.upload("alb", alb);
    this.upload("occ", occ);
    const quad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    this.bind("a", lw, lh);
    this.use("init", lw, lh, [["uOcc", "occ"]]);
    quad();
    let cur = "a", other = "b";
    for (const st of [32, 16, 8, 4, 2, 1]) {
      this.bind(other, lw, lh);
      const pr = this.use("step", lw, lh, [["uTex", cur]]);
      gl.uniform1f(pr.u.uStep, st);
      quad();
      [cur, other] = [other, cur];
    }
    this.bind("sdf", lw, lh);
    this.use("sdf", lw, lh, [["uTex", cur]]);
    quad();

    const mx = (W * s) / lw, my = (H * s) / lh, ox = (PAD * s) / lw, oy = (PAD * s) / lh;
    this.bind("norm", lw, lh);
    const pn = this.use("norm", lw, lh, [["uSdf", "sdf"], ["uAlb", "alb"]]);
    gl.uniform4f(pn.u.uMap, mx, my, ox, oy);
    quad();

    this.bind("light", lw, lh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const pl = this.use("light", lw, lh, [["uSdf", "sdf"], ["uNorm", "norm"]]);
    gl.uniform1i(pl.u.uSteps, steps);
    for (const l of lights) {
      const x = (l.x + PAD) * s, y = lh - (l.y + PAD) * s, R = l.r * s;
      gl.uniform4f(pl.u.uRect, x, y, R, R);
      gl.uniform4f(pl.u.uL, x, y, l.z * s, R);
      gl.uniform4f(pl.u.uC, l.c[0], l.c[1], l.c[2], Math.max(0.5, l.size * s));
      gl.uniform4f(pl.u.uO, l.ign * s, l.haze, 0, l.shadow ? 1 : 0);
      if (l.cone) gl.uniform4f(pl.u.uD, l.cone[0], -l.cone[1], l.cone[2], l.cone[3]);
      else gl.uniform4f(pl.u.uD, 0, 0, -2, 0);
      quad();
    }
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.light);
    gl.generateMipmap(gl.TEXTURE_2D);

    this.bind(null, this.cw, this.ch);
    const pc = this.use("comp", this.cw, this.ch, [["uAlb", "alb"], ["uLight", "light"], ["uSdf", "sdf"], ["uNorm", "norm"]]);
    gl.uniform4f(pc.u.uMap, mx, my, ox, oy);
    gl.uniform3f(pc.u.uAmb, amb[0], amb[1], amb[2]);
    gl.uniform1i(pc.u.uView, view);
    quad();
  }
}
