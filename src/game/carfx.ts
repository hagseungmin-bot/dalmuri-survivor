import type { Car } from "./car";

export const BEAM_LEN = [760, 1020, 1350];
export const BEAM_HALF = [0.2, 0.26, 0.32];

// 하이빔을 쏜 순간 번쩍이는 빛줄기예요. 그리는 칸은 세상 좌표를 쓰고 있어야 해요.
export function drawBeamWedge(g: CanvasRenderingContext2D, b: NonNullable<Car["beam"]>) {
  const u = Math.min(1, b.t / 0.5);
  const a = Math.pow(1 - u, 1.4);
  if (a <= 0.01) return;
  const L = BEAM_LEN[b.lv - 1], tn = Math.tan(BEAM_HALF[b.lv - 1]);
  const open = 0.55 + 0.45 * Math.min(1, u * 5);
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(b.x, b.y);
  g.rotate(b.ang);
  const gr = g.createLinearGradient(40, 0, L, 0);
  gr.addColorStop(0, `rgba(255,250,225,${0.95 * a})`);
  gr.addColorStop(0.55, `rgba(255,228,150,${0.42 * a})`);
  gr.addColorStop(1, "rgba(255,200,120,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(40, -10);
  g.lineTo(L, -tn * L * open);
  g.lineTo(L, tn * L * open);
  g.lineTo(40, 10);
  g.closePath();
  g.fill();
  const g2 = g.createLinearGradient(40, 0, L * 0.9, 0);
  g2.addColorStop(0, `rgba(255,255,255,${a})`);
  g2.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = g2;
  g.beginPath();
  g.moveTo(40, -16);
  g.lineTo(L * 0.9, -tn * L * 0.18 * open);
  g.lineTo(L * 0.9, tn * L * 0.18 * open);
  g.lineTo(40, 16);
  g.closePath();
  g.fill();
  g.restore();
}
