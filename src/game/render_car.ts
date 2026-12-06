// 자동차 그리기예요: 바퀴 자국·그림자·차체·연기·자국·전조등.
// 이 파일의 함수는 `this: Renderer` 를 받아 Renderer 의 메서드로 붙어요(render.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { AIR_RISE, BOOST_RGB, CAR_CY, CAR_H, CAR_S, CAR_W, LAMPS, TAILS, airScale, carArt, carLampPt } from "./car";
import { C, drawGlow, mk } from "./util";
import type { World } from "./world";
import { BEAM_H, BEAM_L } from "./render_base";
import type { Renderer } from "./render";

// 타이어 자국이에요. 오래될수록 흐려져요.
export function drawSkids(this: Renderer, g: CanvasRenderingContext2D, w: World, x0: number, x1: number, y0: number, y1: number) {
  const c = w.car;
  if (!c || !c.skids.length) return;
  g.lineCap = "round";
  g.lineWidth = 6.5;
  const ink = [0.26, 0.46, 0.66];
  for (let b = 0; b < 3; b++) {
    g.beginPath();
    let any = false;
    for (const s of c.skids) {
      const f = Math.min(1, s.life / 5) * s.a;
      if ((f > 0.66 ? 2 : f > 0.33 ? 1 : 0) !== b) continue;
      if ((s.x0 < x0 && s.x1 < x0) || (s.x0 > x1 && s.x1 > x1) || (s.y0 < y0 && s.y1 < y0) || (s.y0 > y1 && s.y1 > y1)) continue;
      g.moveTo(s.x0, s.y0);
      g.lineTo(s.x1, s.y1);
      any = true;
    }
    if (!any) continue;
    g.strokeStyle = `rgba(4,2,12,${ink[b]})`;
    g.stroke();
  }
  g.lineCap = "butt";
}

export function drawCarShadow(this: Renderer, g: CanvasRenderingContext2D, w: World) {
  const c = w.car;
  if (!c || c.born < 0.2) return;
  const up = c.airH;
  g.save();
  g.translate(c.x + 6 + up * 0.25, c.y + 10 + up * 0.3);
  g.rotate(c.ang);
  if (up > 1) g.scale(1 - up / 1200, 1 - up / 1200);
  g.fillStyle = `rgba(2,0,12,${0.38 * c.born * (1 - Math.min(0.55, up / 420))})`;
  g.beginPath();
  g.roundRect(-70 * CAR_S, -37 * CAR_S, 140 * CAR_S, 74 * CAR_S, 26);
  g.fill();
  g.restore();
}

export function drawCar(this: Renderer, g: CanvasRenderingContext2D, w: World, x0: number, x1: number, y0: number, y1: number) {
  const c = w.car;
  const a = carArt();
  if (!c || !a) return;
  if (c.x < x0 - 120 || c.x > x1 + 120 || c.y < y0 - 120 || c.y > y1 + 120) return;
  const up = c.airH;
  const k = CAR_S * (1 + (1 - c.born) * 0.5) * airScale(c);
  const dw = CAR_W * k, dh = CAR_H * k, oy = -CAR_CY * k;
  g.save();
  const j = c.jit;
  g.translate(c.x + (j > 0.01 ? (Math.random() - 0.5) * j * 3 : 0), c.y - up * AIR_RISE + (j > 0.01 ? (Math.random() - 0.5) * j * 3 : 0));
  g.rotate(c.ang - Math.PI / 2 + (j > 0.01 ? (Math.random() - 0.5) * j * 0.012 : 0));
  if (c.art === "jump" && c.heat > 0.02) g.scale(1 + 0.06 * c.heat, 1 - 0.05 * c.heat);
  g.globalAlpha = c.born;
  g.drawImage(a.img, -dw / 2, oy, dw, dh);
  if (this.lit) {
    // 하얀 차에 빛이 겹치면 하얗게 날아가니, 빛 계산 쪽에서는 조금 어둡게 깔아 둬요.
    g.globalAlpha = 0.5 * c.born;
    g.drawImage(a.dark, -dw / 2, oy, dw, dh);
    g.globalAlpha = c.born;
  }
  if (c.wreck) {
    g.globalAlpha = 0.74;
    g.drawImage(a.dark, -dw / 2, oy, dw, dh);
  } else {
    const soot = Math.max(0, 0.62 - c.hp / c.maxHp) * 0.7;
    if (soot > 0.01) {
      g.globalAlpha = soot;
      g.drawImage(a.dark, -dw / 2, oy, dw, dh);
    }
    if (c.flash > 0) {
      g.globalAlpha = Math.min(1, c.flash) * 0.75;
      g.drawImage(a.sil, -dw / 2, oy, dw, dh);
    }
    if (c.art && c.heat > 0.04) {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = Math.min(0.5, 0.06 + 0.4 * c.heat) * (0.75 + 0.25 * Math.sin(c.t * 34));
      g.drawImage(c.artLv ? a.heat[c.artLv - 1] : a.sil, -dw / 2, oy, dw, dh);
      g.globalCompositeOperation = "source-over";
    }
    if (c.beamK > 0.04) {
      g.globalCompositeOperation = "lighter";
      drawGlow(g, "255,244,205", 0, 58 * k, 36 + 60 * c.beamK, 0.25 + 0.45 * c.beamK);
      g.globalCompositeOperation = "source-over";
    }
  }
  g.restore();
}

// 바퀴에서 올라오는 연기예요. 퍼지면서 옅어져요.
export function drawCarSmoke(this: Renderer, g: CanvasRenderingContext2D, w: World) {
  const c = w.car;
  if (!c || !c.puffs.length) return;
  if (!this.puffImg) {
    const m = mk(64, 64);
    const gr = m.g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, "rgba(214,208,240,.9)");
    gr.addColorStop(0.55, "rgba(190,184,226,.45)");
    gr.addColorStop(1, "rgba(170,164,210,0)");
    m.g.fillStyle = gr;
    m.g.fillRect(0, 0, 64, 64);
    this.puffImg = m.c;
  }
  for (const p of c.puffs) {
    const u = p.life / p.max;
    const r = p.r * (1 + 3 * (1 - u));
    g.globalAlpha = 0.5 * Math.min(1, p.k + 0.25) * Math.pow(u, 1.3);
    g.drawImage(this.puffImg, p.x - r, p.y - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
}

// 빨리 달리면 브레이크등이 빛줄기로 길게 남고, 부스트 중에는 색 띠가 남아요.
export function drawCarTrail(this: Renderer, g: CanvasRenderingContext2D, w: World) {
  const c = w.car;
  if (!c || c.trail.length < 2) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  for (let i = 1; i < c.trail.length; i++) {
    const a = c.trail[i - 1], b = c.trail[i];
    const u = b.life / 0.5;
    const boosted = b.k > 1;
    const rgb = boosted ? BOOST_RGB[Math.min(2, Math.max(0, Math.round(b.k) - 2))] : C.red;
    if (boosted) {
      g.globalAlpha = 0.16 * u;
      g.fillStyle = `rgb(${rgb})`;
      g.beginPath();
      g.moveTo(a.x0, a.y0);
      g.lineTo(b.x0, b.y0);
      g.lineTo(b.x1, b.y1);
      g.lineTo(a.x1, a.y1);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = `rgb(${rgb})`;
    g.globalAlpha = Math.min(1, u * (boosted ? 0.9 : 0.3 + 0.55 * b.k));
    g.lineWidth = (boosted ? 6 : 3.5) * (0.3 + 0.7 * u);
    g.beginPath();
    g.moveTo(a.x0, a.y0);
    g.lineTo(b.x0, b.y0);
    g.moveTo(a.x1, a.y1);
    g.lineTo(b.x1, b.y1);
    g.stroke();
  }
  g.restore();
}

// 전조등 빛줄기와 브레이크등이에요. 진짜 빛 계산을 못 쓰는 화면에서만 그려요.
export function drawCarLight(this: Renderer, g: CanvasRenderingContext2D, w: World) {
  const c = w.car;
  if (!c || c.wreck || !c.lamps || c.born < 0.5) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const [f, s] of LAMPS) {
    const p = carLampPt(c, f, s);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(c.ang);
    g.globalAlpha = 0.4;
    g.drawImage(this.beam, 0, -BEAM_H * 0.9 / 2, BEAM_L * 1.5, BEAM_H * 0.9);
    g.restore();
    drawGlow(g, "255,244,205", p.x, p.y, 36, 0.5);
  }
  for (const [f, s] of TAILS) {
    const p = carLampPt(c, f, s);
    drawGlow(g, C.red, p.x, p.y, 46 + 46 * c.brake, 0.45 + 0.5 * c.brake);
  }
  g.restore();
}
