// 대전 그리기예요: 경기장·베기 예고·기절 표시.
// 이 파일의 함수는 `this: Renderer` 를 받아 Renderer 의 메서드로 붙어요(render.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { C, H, TAU, W, drawGlow } from "./util";
import { ARENA, DUEL_WINDUP, ZONE_START, zoneScale, type World } from "./world";
import type { Renderer } from "./render";

// 서로 대전 경기장: 바깥은 어둡게, 테두리는 빛나게, 좁아지는 구역 밖은 붉게 칠해요.
export function drawArena(this: Renderer, g: CanvasRenderingContext2D, w: World, t: number, camX: number, camY: number) {
  const d = w.duel!;
  const fight = d.ph === "fight";
  const zs = fight ? zoneScale(d.ft) : 1;
  const { cx, cy, a, b } = ARENA;
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  g.fillStyle = "rgba(4,1,16,.93)";
  g.beginPath();
  g.rect(camX - W, camY - H, W * 2, H * 2);
  g.moveTo(cx + a, cy);
  g.ellipse(cx, cy, a, b, 0, 0, TAU);
  g.fill("evenodd");
  if (zs < 0.999) {
    g.fillStyle = `rgba(255,40,80,${0.15 + 0.08 * pulse})`;
    g.beginPath();
    g.moveTo(cx + a, cy);
    g.ellipse(cx, cy, a, b, 0, 0, TAU);
    g.moveTo(cx + a * zs, cy);
    g.ellipse(cx, cy, a * zs, b * zs, 0, 0, TAU);
    g.fill("evenodd");
    g.strokeStyle = `rgba(255,120,150,${0.75 + 0.25 * pulse})`;
    g.lineWidth = 4;
    g.setLineDash([18, 10]);
    g.beginPath();
    g.ellipse(cx, cy, a * zs, b * zs, 0, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
  const warn = fight && zs >= 0.999 && d.ft > ZONE_START - 5;
  g.globalCompositeOperation = "lighter";
  g.strokeStyle = warn ? `rgba(255,80,110,${0.3 + 0.3 * pulse})` : `rgba(${C.violet},.35)`;
  g.lineWidth = 16;
  g.beginPath();
  g.ellipse(cx, cy, a + 4, b + 4, 0, 0, TAU);
  g.stroke();
  g.strokeStyle = warn ? `rgba(255,120,140,${0.7 + 0.3 * pulse})` : `rgba(${C.cyan},.85)`;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(cx, cy, a, b, 0, 0, TAU);
  g.stroke();
  g.globalCompositeOperation = "source-over";
}

// 다른 사람이 칼을 휘두르는 순간, 맞는 자리가 붉게 미리 보여요.
export function drawDuelStrikes(this: Renderer, g: CanvasRenderingContext2D, w: World) {
  for (const s of w.dstrikes) {
    const p = Math.min(1, Math.max(0, s.t / Math.max(0.01, s.max || DUEL_WINDUP)));
    g.fillStyle = `rgba(255,70,100,${0.1 + 0.26 * p})`;
    g.beginPath();
    g.moveTo(s.x, s.y + 10);
    g.arc(s.x, s.y + 10, s.R, s.a - s.half, s.a + s.half);
    g.closePath();
    g.fill();
    g.strokeStyle = `rgba(255,150,165,${0.4 + 0.5 * p})`;
    g.lineWidth = 2.5;
    g.stroke();
  }
}

// 패링당해서 굳은 모습이에요.
export function drawStun(this: Renderer, g: CanvasRenderingContext2D, x: number, y: number, t: number) {
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.gold, x, y + 10, 90, 0.35);
  g.globalCompositeOperation = "source-over";
  g.strokeStyle = "rgba(255,226,122,.9)";
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = t * 7 + (i * TAU) / 3;
    g.beginPath();
    g.arc(x + Math.cos(a) * 30, y - 58 + Math.sin(a) * 9, 6, 0, TAU);
    g.stroke();
  }
}
