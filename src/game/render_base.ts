// Renderer 가 쓰는 상수와 작은 도우미예요: 땅 조각 크기·장식 종류·전조등 빛줄기 그림 만들기.

import type { DecorKind } from "./art";
import { mk } from "./util";

export const CHUNK = 560;
export const KINDS: DecorKind[] = ["crystal", "mushroom", "stone", "pillar"];
export const mod = (a: number, n: number) => ((a % n) + n) % n;

export interface Other { y: number; kind: DecorKind; x: number }

// 전조등 빛줄기 그림이에요(빛 효과를 못 쓰는 화면에서 써요). 폭이 다른 부채꼴을 겹쳐 가장자리를 부드럽게 해요.
export const BEAM_L = 360;
export const BEAM_H = 380;
export function makeBeam() {
  const m = mk(BEAM_L, BEAM_H);
  const g = m.g;
  for (let i = 0; i < 7; i++) {
    const half = 0.12 + i * 0.05;
    const gr = g.createLinearGradient(0, 0, BEAM_L, 0);
    gr.addColorStop(0, "rgba(255,246,214,.2)");
    gr.addColorStop(0.55, "rgba(255,240,200,.07)");
    gr.addColorStop(1, "rgba(255,236,190,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, BEAM_H / 2);
    g.lineTo(BEAM_L, BEAM_H / 2 - Math.tan(half) * BEAM_L);
    g.lineTo(BEAM_L, BEAM_H / 2 + Math.tan(half) * BEAM_L);
    g.closePath();
    g.fill();
  }
  return m.c;
}
