// 땅 위의 것들 그리기예요: 불꽃·번개 구역과 재료·버섯·채집 포인트·상인·폭탄·구슬 같은 것들.
// 이 파일의 함수는 `this: Renderer` 를 받아 Renderer 의 메서드로 붙어요(render.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { drawNpc } from "./art_npc";
import { MATS, VENDOR_NAME, matIcon } from "./craft";
import { outlined } from "./ui";
import { C, TAU, drawGlow } from "./util";
import { bombPos, type World } from "./world";
import type { Renderer } from "./render";

export function drawZones(this: Renderer, g: CanvasRenderingContext2D, w: World, t: number) {
  for (const z of w.zones) {
    const fire = z.kind === "fire";
    const rgb = fire ? C.fire : C.cyan;
    const k = Math.min(1, z.life / 0.7) * Math.min(1, (z.max - z.life) / 0.25 + 0.25);
    const fl = 0.78 + 0.22 * Math.sin(t * (fire ? 13 : 24) + z.x * 0.05);
    g.save();
    g.translate(z.x, z.y);
    g.scale(1, 0.75);
    g.globalCompositeOperation = "lighter";
    drawGlow(g, rgb, 0, 0, z.r * 1.2, 0.4 * k * fl);
    drawGlow(g, fire ? C.gold : C.white, 0, 0, z.r * 0.55, 0.22 * k * fl);
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = `rgba(${rgb},${0.6 * k})`;
    g.lineWidth = 2.5;
    if (!fire) g.setLineDash([10, 8]);
    g.beginPath();
    g.arc(0, 0, z.r, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }
}

export function drawField(this: Renderer, g: CanvasRenderingContext2D, w: World, t: number, x0: number, x1: number, y0: number, y1: number) {
  const inView = (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1;
  for (let i = 0; i < w.nodes.length; i++) {
    const n = w.nodes[i];
    if (!inView(n.x, n.y)) continue;
    const m = MATS[n.id];
    const near = i === w.nearNode;
    g.globalCompositeOperation = "lighter";
    drawGlow(g, m.rgb, n.x, n.y - 14, near ? 84 : 60, 0.5 + 0.2 * Math.sin(n.t * 3 + i) + (near ? 0.2 : 0));
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = `rgba(${m.rgb},${near ? 0.95 : 0.5})`;
    g.lineWidth = near ? 3 : 2;
    g.beginPath();
    g.ellipse(n.x, n.y + 12, 32, 11, 0, 0, TAU);
    g.stroke();
    matIcon(g, n.id, n.x, n.y - 12, near ? 54 : 48, Math.sin(n.t * 2.4 + i) * 3);
    if (n.prog > 0) {
      g.lineCap = "round";
      g.lineWidth = 7;
      g.strokeStyle = "rgba(0,0,0,.55)";
      g.beginPath();
      g.arc(n.x, n.y - 14, 40, 0, TAU);
      g.stroke();
      g.strokeStyle = `rgb(${m.rgb})`;
      g.beginPath();
      g.arc(n.x, n.y - 14, 40, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, n.prog));
      g.stroke();
      g.lineCap = "butt";
    }
  }

  for (const d of w.drops) {
    if (!inView(d.x, d.y)) continue;
    if (d.t > 32 && Math.floor(d.t * 6) % 2) continue;
    g.globalCompositeOperation = "lighter";
    drawGlow(g, MATS[d.id].rgb, d.x, d.y, 30, 0.6);
    g.globalCompositeOperation = "source-over";
    matIcon(g, d.id, d.x, d.y, 26, Math.sin(d.t * 5) * 2.5);
  }

  const v = w.vendor;
  if (v && inView(v.x, v.y)) {
    const near = w.target === "vendor";
    const rgb = v.kind === "witch" ? C.violet : C.fire;
    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.gold, v.x, v.y - 70, 190, 0.3 + 0.08 * Math.sin(t * 2.2));
    drawGlow(g, rgb, v.x, v.y - 30, 120, 0.2);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "rgba(2,0,12,.4)";
    g.beginPath();
    g.ellipse(v.x, v.y + 8, 62, 14, 0, 0, TAU);
    g.fill();
    drawNpc(g, v.kind, v.x, v.y + 2, 150, t);
    g.fillStyle = "#2c1750";
    g.beginPath();
    g.roundRect(v.x - 58, v.y - 22, 116, 32, 7);
    g.fill();
    g.fillStyle = v.kind === "witch" ? "#7a4fd0" : "#c8602a";
    g.beginPath();
    g.roundRect(v.x - 58, v.y - 22, 116, 9, [7, 7, 0, 0]);
    g.fill();
    g.strokeStyle = `rgba(${C.gold},.65)`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(v.x - 58, v.y - 22, 116, 32, 7);
    g.stroke();
    for (let k = 0; k < 3; k++) {
      g.globalCompositeOperation = "lighter";
      drawGlow(g, k === 1 ? C.gold : rgb, v.x - 32 + k * 32, v.y - 30, 16, 0.55 + 0.25 * Math.sin(t * 3 + k));
      g.globalCompositeOperation = "source-over";
    }
    const bob = Math.sin(t * 2.4) * 4;
    outlined(g, `${VENDOR_NAME[v.kind]}의 야시장`, v.x, v.y - 178 + bob, 22, "#ffe27a");
    if (v.t < 20) {
      g.fillStyle = "rgba(0,0,0,.6)";
      g.fillRect(v.x - 40, v.y - 160, 80, 6);
      g.fillStyle = v.t < 8 ? "#ff8aa0" : "#ffd24a";
      g.fillRect(v.x - 40, v.y - 160, 80 * Math.max(0, v.t / 20), 6);
    }
    if (near) {
      g.strokeStyle = `rgba(${C.gold},${0.5 + 0.3 * Math.sin(t * 6)})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(v.x, v.y + 8, 78, 20, 0, 0, TAU);
      g.stroke();
    }
  }

  for (const b of w.bombs) {
    const p = bombPos(b);
    const k = Math.min(1, b.t / b.dur);
    g.strokeStyle = `rgba(${C.violet},${0.3 + 0.5 * k})`;
    g.lineWidth = 3;
    g.setLineDash([14, 10]);
    g.beginPath();
    g.arc(b.x1, b.y1, 220, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = `rgba(140,100,255,${0.06 + 0.1 * k})`;
    g.fill();
    g.fillStyle = "rgba(2,0,12,.4)";
    const gx = b.x0 + (b.x1 - b.x0) * k, gy = b.y0 + (b.y1 - b.y0) * k;
    g.beginPath();
    g.ellipse(gx, gy + 6, 12, 5, 0, 0, TAU);
    g.fill();
    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.violet, p.x, p.y, 44, 0.85);
    drawGlow(g, C.white, p.x, p.y, 16, 1);
    g.globalCompositeOperation = "source-over";
  }
}
