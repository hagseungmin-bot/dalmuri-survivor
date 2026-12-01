// 사람과 몬스터 그리기예요: 주인공·같이 하는 사람들·몬스터·주인공의 칼.
// 이 파일의 함수는 `this: Renderer` 를 받아 Renderer 의 메서드로 붙어요(render.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { ENEMIES } from "./data";
import { flyHeight } from "./fling";
import { outlined } from "./ui";
import { ALLY_RGB, C, HERO_H, TAU, drawGlow } from "./util";
import type { Enemy, World } from "./world";
import type { Renderer } from "./render";

export function drawHeroSprite(this: Renderer, g: CanvasRenderingContext2D, x: number, feetY: number, face: number, alpha: number, tilt = 0, sx = 1, sy = 1, tex = this.hero.tex) {
  const hh = HERO_H * sy;
  const hw = HERO_H * this.hero.aspect * sx;
  g.save();
  g.translate(x, feetY);
  if (tilt) g.rotate(tilt);
  g.scale(face, 1);
  g.globalAlpha = alpha;
  g.drawImage(tex, -hw / 2, -hh, hw, hh);
  g.restore();
}

export function drawPlayer(this: Renderer, g: CanvasRenderingContext2D, w: World, t: number) {
  const h = w.hero;
  if (w.state === "dead" && w.endT > 0.1) return;
  if (w.car?.occ) return;
  const mine = w.mp ? ALLY_RGB[w.meSlot % ALLY_RGB.length] : "";
  if (mine) {
    g.globalCompositeOperation = "lighter";
    drawGlow(g, mine, h.x, h.y + 46, 80, w.down > 0 ? 0.15 : 0.3);
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = `rgba(${mine},${w.down > 0 ? 0.4 : 0.85})`;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(h.x, h.y + 50, 34, 11, 0, 0, TAU);
    g.stroke();
    if (w.down > 0) {
      this.drawHeroSprite(g, h.x, h.y + 62, h.face, 0.5, h.face * 1.25, 1, 0.9);
      outlined(g, w.duel ? "탈락" : `${Math.ceil(w.down)}초`, h.x, h.y - 4, 24, `rgb(${mine})`, "center");
      return;
    }
  }
  const moving = Math.hypot(h.vx, h.vy) > 30;
  const bob = Math.sin(h.anim) * (moving ? 3 : 2.2);
  const sy = 1 + Math.sin(h.anim) * (moving ? 0.018 : 0.012) + (h.dashT > 0 ? 0.04 : 0);
  const sx = 1 - (sy - 1) * 0.8 + (h.dashT > 0 ? 0.08 : 0);
  const blink = h.inv > 0 && h.dashT <= 0 ? (Math.floor(t * 18) % 2 ? 0.35 : 0.9) : 1;
  this.drawHeroSprite(g, h.x, h.y + 50 + bob, h.face, blink, (h.vx / 235) * 0.06, sx, sy);
  if (mine) outlined(g, w.meName, h.x, h.y + 50 - HERO_H - 24, 18, `rgb(${mine})`, "center");
  if (w.duel) {
    const top = h.y + 50 - HERO_H - 12;
    const hp = Math.max(0, Math.min(1, h.hp / Math.max(1, h.maxHp)));
    g.fillStyle = "rgba(0,0,0,.65)";
    g.fillRect(h.x - 30, top, 60, 7);
    g.fillStyle = hp < 0.3 ? "#ff5a6a" : "#7affc8";
    g.fillRect(h.x - 29, top + 1, 58 * hp, 5);
    if (w.duel.stun > 0) this.drawStun(g, h.x, h.y, t);
  }
  if (h.parryT > 0) {
    const mk = w.bag.maker;
    const k = Math.min(1, h.parryT / w.parryDur);
    const R = mk ? 130 : 70;
    g.globalCompositeOperation = "lighter";
    drawGlow(g, mk ? C.gold : C.white, h.x, h.y + 10, mk ? 210 : 120, 0.5 * k + 0.2);
    g.strokeStyle = `rgba(${mk ? C.gold : C.cyan},${0.5 + 0.5 * k})`;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(h.x, h.y + 10, R + (1 - k) * 28, 0, TAU);
    g.stroke();
    g.strokeStyle = `rgba(255,255,255,${k})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(h.x, h.y + 10, R - 10 + (1 - k) * 28, 0, TAU);
    g.stroke();
    g.globalCompositeOperation = "source-over";
  }
  if (h.dashT > 0 || w.hitstop > 0) {
    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.cyan, h.x, h.y, 70, 0.25);
    g.globalCompositeOperation = "source-over";
  }
}

// 같이 싸우는 사람들이에요. 발밑 색 고리와 이름표로 알아봐요.
export function drawAllies(this: Renderer, g: CanvasRenderingContext2D, w: World, t: number) {
  for (const a of w.allies) {
    if (!a.seen) continue;
    const rgb = ALLY_RGB[a.ci % ALLY_RGB.length];
    const moving = Math.hypot(a.vx, a.vy) > 30;
    const bob = Math.sin(a.anim) * (moving ? 3 : 2.2);
    const down = a.down > 0;
    g.globalCompositeOperation = "lighter";
    drawGlow(g, rgb, a.x, a.y + 46, 80, down ? 0.15 : 0.3);
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = `rgba(${rgb},${down ? 0.4 : 0.85})`;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(a.x, a.y + 50, 34, 11, 0, 0, TAU);
    g.stroke();
    if (down) {
      this.drawHeroSprite(g, a.x, a.y + 62, a.face, 0.5, a.face * 1.25, 1, 0.9);
      outlined(g, w.duel ? "탈락" : `${Math.ceil(a.down)}초`, a.x, a.y - 4, 24, `rgb(${rgb})`, "center");
    } else {
      const blink = a.inv && !a.dash ? (Math.floor(t * 18) % 2 ? 0.4 : 0.9) : 1;
      this.drawHeroSprite(g, a.x, a.y + 50 + bob, a.face, blink, (a.vx / 235) * 0.06, 1, 1);
    }
    if (a.parry === 2) this.drawStun(g, a.x, a.y, t);
    if (a.parry === 1) {
      const R = a.maker ? 130 : 70;
      g.globalCompositeOperation = "lighter";
      drawGlow(g, a.maker ? C.gold : C.white, a.x, a.y + 10, a.maker ? 210 : 120, 0.55);
      g.strokeStyle = `rgba(${a.maker ? C.gold : C.cyan},0.9)`;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(a.x, a.y + 10, R, 0, TAU);
      g.stroke();
      g.globalCompositeOperation = "source-over";
    }
    if (a.dash) {
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.cyan, a.x, a.y, 70, 0.25);
      g.globalCompositeOperation = "source-over";
    }
    const top = a.y + 50 - HERO_H - 12;
    outlined(g, a.name, a.x, top - 12, 18, `rgb(${rgb})`, "center");
    if (!down) {
      const hp = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
      g.fillStyle = "rgba(0,0,0,.65)";
      g.fillRect(a.x - 30, top, 60, 7);
      g.fillStyle = hp < 0.3 ? "#ff5a6a" : "#ff7aa8";
      g.fillRect(a.x - 29, top + 1, 58 * hp, 5);
    }
  }
}

// 차에 치여 날아가는 몬스터는 그림자는 땅에 남기고, 몸은 위로 떠서 빙글빙글 돌아요.
export function drawEnemy(this: Renderer, g: CanvasRenderingContext2D, e: Enemy) {
  const fl = e.fly;
  if (!fl) { this.drawEnemyBody(g, e); return; }
  const lift = flyHeight(fl);
  const cy0 = e.y - ENEMIES[e.type].size * 0.04;
  g.fillStyle = "rgba(0,0,0,.32)";
  g.beginPath();
  g.ellipse(e.x, e.y + 8, e.r * (1.1 - 0.4 * Math.min(1, lift / 130)), e.r * 0.5, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(e.x, cy0 - lift);
  g.rotate(fl.spin * fl.t);
  g.translate(-e.x, -cy0);
  this.drawEnemyBody(g, e);
  g.restore();
}

export function drawEnemyBody(this: Renderer, g: CanvasRenderingContext2D, e: Enemy) {
  const d = ENEMIES[e.type];
  const spr = this.sprites[e.type];
  const fi = Math.floor(e.t * (e.type === "bat" ? 9 : 4)) % 2;
  const side = e.face > 0 ? 0 : 1;
  const bob = Math.sin(e.t * 8 + e.phase) * 0.05;
  const sz = d.size;
  const cy = e.y + (e.type === "ghost" ? Math.sin(e.t * 3 + e.phase) * 5 - 6 : e.type === "bat" ? -6 : 0);
  const dw = sz * (1 - bob);
  const dh = sz * (1 + bob);
  const dx = e.x - dw / 2;
  const dy = cy - sz * 0.54 * (1 + bob);
  if (e.type === "ghost") g.globalAlpha = 0.78 + 0.15 * Math.sin(e.t * 4);
  g.drawImage(spr.frames[side][fi], dx, dy, dw, dh);
  if (e.flash > 0) {
    g.globalAlpha = Math.min(1, e.flash / 0.07);
    g.drawImage(spr.flash[side][fi], dx, dy, dw, dh);
  }
  g.globalAlpha = 1;
  if (e.frozen > 0) {
    const fa = Math.min(1, e.frozen / 0.4);
    g.globalAlpha = 0.5 * fa;
    g.fillStyle = "rgb(170,232,255)";
    g.beginPath();
    g.roundRect(dx - 3, dy + dh * 0.06, dw + 6, dh * 0.94, 9);
    g.fill();
    g.globalAlpha = 0.85 * fa;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.5;
    g.stroke();
    g.beginPath();
    g.moveTo(dx + dw * 0.18, dy + dh * 0.22);
    g.lineTo(dx + dw * 0.36, dy + dh * 0.1);
    g.moveTo(dx + dw * 0.7, dy + dh * 0.78);
    g.lineTo(dx + dw * 0.82, dy + dh * 0.6);
    g.stroke();
    g.globalAlpha = 1;
  }
  if (e.boss || (e.big && e.hp < e.maxHp)) {
    const bw = e.r * 1.6;
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(e.x - bw / 2 - 1, e.y - e.r - 20, bw + 2, 7);
    g.fillStyle = `rgb(${d.rgb})`;
    g.fillRect(e.x - bw / 2, e.y - e.r - 19, bw * Math.max(0, e.hp / e.maxHp), 5);
  }
}

export function drawBlades(this: Renderer, g: CanvasRenderingContext2D, w: World, t: number) {
  for (const b of w.blades) {
    drawGlow(g, C.cyan, b.x, b.y, 44, 0.7);
    for (let k = 1; k <= 5; k++) {
      const a = b.a - k * 0.11;
      const R = Math.hypot(b.x - w.hero.x, (b.y - w.hero.y) / 0.85);
      drawGlow(g, C.cyan, w.hero.x + Math.cos(a) * R, w.hero.y + Math.sin(a) * R * 0.85, 22 - k * 3, 0.5 - k * 0.07);
    }
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.a + Math.PI / 2 + t * 4);
    g.globalAlpha = 1;
    g.fillStyle = "#e8fbff";
    g.beginPath();
    g.moveTo(0, -24); g.lineTo(8, 0); g.lineTo(0, 24); g.lineTo(-8, 0);
    g.closePath();
    g.fill();
    g.fillStyle = `rgb(${C.cyan})`;
    g.beginPath();
    g.moveTo(0, -24); g.lineTo(8, 0); g.lineTo(0, 0);
    g.closePath();
    g.fill();
    g.restore();
  }
}
