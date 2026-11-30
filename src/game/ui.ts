import { MATS, MAT_IDS, MAT_MAX, effShield, itemIcon, matIcon, shieldBroken, swordLeft } from "./craft";
import { cardById, cardDesc, isFinale, type Card } from "./data";
import { FONT } from "./fx";
import type { Game } from "./index";
import { FAST_MUL, type Sword } from "./shop";
import { C, H, HERO_H, TAU, W, drawGlow, fmtTime, glow, mk } from "./util";
import { MAX_FLOOR, WIN_TIME, type Cine } from "./world";

type G = CanvasRenderingContext2D;

export function txt(g: G, s: string, x: number, y: number, size: number, color = "#fff", align: CanvasTextAlign = "left", weight = 800) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(s, x, y);
}

export function outlined(g: G, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center") {
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = Math.max(4, size / 7);
  g.strokeStyle = "rgba(8,4,28,.92)";
  g.strokeText(s, x, y);
  g.fillStyle = color;
  g.fillText(s, x, y);
}

export function panel(g: G, x: number, y: number, w: number, h: number, rgb = C.violet, a = 0.72) {
  g.beginPath();
  g.roundRect(x, y, w, h, 14);
  g.fillStyle = `rgba(10,6,30,${a})`;
  g.fill();
  g.strokeStyle = `rgba(${rgb},.55)`;
  g.lineWidth = 1.5;
  g.stroke();
}

export interface BtnOpt { sub?: string; disabled?: boolean; danger?: boolean }

export function btn(G: Game, g: G, x: number, y: number, w: number, h: number, label: string, onClick: () => void, primary = false, size = 22, o: BtnOpt = {}) {
  const off = !!o.disabled;
  const hover = !off && G.mx >= x && G.mx <= x + w && G.my >= y && G.my <= y + h;
  const hot = primary || !!o.danger;
  if (!off && (hot || hover)) {
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = hover ? 0.55 : 0.32;
    g.drawImage(glow(o.danger ? C.red : primary ? C.gold : C.violet), x - 36, y - 30, w + 72, h + 60);
    g.restore();
  }
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2.4);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  if (off) { gr.addColorStop(0, "rgba(44,36,88,.72)"); gr.addColorStop(1, "rgba(26,20,60,.78)"); }
  else if (o.danger) { gr.addColorStop(0, hover ? "#ff8a98" : "#ff6a7c"); gr.addColorStop(1, hover ? "#e0405c" : "#c42a48"); }
  else if (primary) { gr.addColorStop(0, hover ? "#ffe27a" : "#ffd24a"); gr.addColorStop(1, hover ? "#ffb03a" : "#f29a22"); }
  else { gr.addColorStop(0, hover ? "rgba(120,100,230,.9)" : "rgba(70,55,150,.8)"); gr.addColorStop(1, hover ? "rgba(70,50,170,.9)" : "rgba(36,24,92,.85)"); }
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = off ? "rgba(150,130,220,.28)" : hot ? "rgba(255,255,255,.7)" : "rgba(190,170,255,.6)";
  g.lineWidth = 1.5;
  g.stroke();
  g.restore();
  const dark = primary && !o.danger && !off;
  const main = off ? "#7a72a8" : dark ? "#2a1604" : "#fff";
  if (o.sub) {
    txt(g, label, x + w / 2, y + h * 0.37, size, main, "center", 900);
    txt(g, o.sub, x + w / 2, y + h * 0.76, Math.max(12, Math.round(size * 0.56)), off ? "#6a6298" : dark ? "rgba(42,22,4,.74)" : o.danger ? "#ffe0e4" : "#d4ceff", "center", 700);
  } else txt(g, label, x + w / 2, y + h / 2 + 1, size, main, "center", 900);
  if (hover) {
    G.cursor = "pointer";
    if (G.clicked) { G.clicked = false; G.snd.play("click"); onClick(); }
  }
}

export function icon(g: G, id: string, x: number, y: number, s: number, rgb: string) {
  g.save();
  g.translate(x, y);
  g.scale(s / 40, s / 40);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = `rgb(${rgb})`;
  g.fillStyle = `rgb(${rgb})`;
  g.lineWidth = 3.4;
  const path = (pts: number[], close = false) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, pts[i], pts[i + 1]);
    if (close) g.closePath();
  };
  switch (id) {
    case "bolt": g.beginPath(); g.arc(6, -4, 8, 0, TAU); g.fill(); path([-6, 6, -18, 16]); g.stroke(); path([-2, 2, -12, 12]); g.stroke(); break;
    case "blades": path([0, -17, 6, 0, 0, 17, -6, 0], true); g.stroke(); path([-17, 0, 0, -6, 17, 0, 0, 6], true); g.stroke(); break;
    case "lightning": path([4, -18, -8, 2, 0, 2, -5, 18, 9, -4, 1, -4], true); g.fill(); break;
    case "meteor": g.beginPath(); g.arc(7, 7, 9, 0, TAU); g.fill(); path([-2, -2, -17, -17]); g.stroke(); path([0, -8, -8, -17]); g.stroke(); path([-8, 0, -17, -8]); g.stroke(); break;
    case "nova": for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, 6 + i * 6, 0, TAU); g.globalAlpha = 1 - i * 0.28; g.stroke(); } g.globalAlpha = 1; break;
    case "hp": case "heal": g.beginPath(); g.moveTo(0, 15); g.bezierCurveTo(-24, 0, -14, -18, 0, -8); g.bezierCurveTo(14, -18, 24, 0, 0, 15); g.fill(); break;
    case "speed": path([-14, -10, -2, 0, -14, 10]); g.stroke(); path([0, -10, 12, 0, 0, 10]); g.stroke(); break;
    case "power": for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; path([Math.cos(a) * 6, Math.sin(a) * 6, Math.cos(a) * 17, Math.sin(a) * 17]); g.stroke(); } g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fill(); break;
    case "haste": g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke(); path([0, -9, 0, 0, 7, 5]); g.stroke(); break;
    case "magnet": g.beginPath(); g.arc(0, 0, 11, Math.PI, 0); g.lineTo(11, 14); g.moveTo(-11, 0); g.lineTo(-11, 14); g.stroke(); break;
    case "regen": path([0, -14, 0, 14]); g.stroke(); path([-14, 0, 14, 0]); g.stroke(); break;
    case "wisdom": path([0, -17, 5, -5, 17, 0, 5, 5, 0, 17, -5, 5, -17, 0, -5, -5], true); g.fill(); break;
    case "coin": g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); break;
    case "crit": g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.stroke(); path([0, -19, 0, -12]); g.stroke(); path([0, 12, 0, 19]); g.stroke(); path([-19, 0, -12, 0]); g.stroke(); path([12, 0, 19, 0]); g.stroke(); g.beginPath(); g.arc(0, 0, 2.8, 0, TAU); g.fill(); break;
    case "slash": path([-14, -16, 4, 16]); g.stroke(); path([-5, -17, 13, 11]); g.stroke(); path([4, -16, 18, 6]); g.stroke(); break;
    case "dash": path([-17, -9, -5, -9]); g.stroke(); path([-19, 0, -3, 0]); g.stroke(); path([-17, 9, -5, 9]); g.stroke(); path([3, -13, 17, 0, 3, 13]); g.stroke(); break;
    case "parry": g.beginPath(); g.moveTo(0, -17); g.lineTo(14, -11); g.lineTo(13, 4); g.quadraticCurveTo(10, 14, 0, 18); g.quadraticCurveTo(-10, 14, -13, 4); g.lineTo(-14, -11); g.closePath(); g.stroke(); break;
    case "revive": g.beginPath(); g.moveTo(0, 15); g.bezierCurveTo(-24, 0, -14, -18, 0, -8); g.bezierCurveTo(14, -18, 24, 0, 0, 15); g.stroke(); path([0, -2, 0, 8]); g.stroke(); path([-5, 3, 5, 3]); g.stroke(); break;
  }
  g.restore();
}

export function swordIcon(g: G, sw: Sword, cx: number, cy: number, size: number, t: number) {
  const len = size * 0.95;
  const bw = sw.id === "great" ? size * 0.2 : sw.id === "poison" ? size * 0.07 : size * 0.12;
  g.save();
  g.translate(cx, cy);
  g.globalCompositeOperation = "lighter";
  drawGlow(g, sw.rgb, 0, 0, size * (sw.id === "moon" ? 1.1 : 0.8), 0.35 + 0.12 * Math.sin(t * 3));
  g.globalCompositeOperation = "source-over";
  g.rotate(-Math.PI / 4);
  g.fillStyle = "#5a3a22";
  g.fillRect(-size * 0.04, len * 0.34, size * 0.08, size * 0.26);
  g.fillStyle = "#e0b45a";
  g.fillRect(-size * 0.2, len * 0.3, size * 0.4, size * 0.06);
  g.fillStyle = sw.blade;
  g.beginPath();
  g.moveTo(-bw, len * 0.3);
  g.lineTo(-bw, -len * 0.4);
  g.lineTo(0, -len * 0.62);
  g.lineTo(bw, -len * 0.4);
  g.lineTo(bw, len * 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,.55)";
  g.fillRect(-bw * 0.2, -len * 0.5, bw * 0.4, len * 0.78);
  g.restore();
}

export function drawHeroPortrait(G: Game, g: G, x: number, feetY: number, h: number, t: number) {
  const r = G.renderer;
  const k = h / HERO_H;
  g.globalCompositeOperation = "lighter";
  g.save();
  g.translate(x, feetY);
  g.scale(1, 0.32);
  g.rotate(t * 0.4);
  g.globalAlpha = 0.9;
  const cs = h * 0.9;
  g.drawImage(r.circle, -cs / 2, -cs / 2, cs, cs);
  g.restore();
  drawGlow(g, C.violet, x, feetY - h * 0.5, h * 0.7, 0.35);
  g.globalCompositeOperation = "source-over";
  g.save();
  g.translate(x, feetY);
  g.scale(k, k);
  r.drawHeroSprite(g, 0, Math.sin(t * 2) * -3, 1, 1, 0, 1, 1, r.hero.big);
  g.restore();
}

export const TP = 60;
let titleCanvas: HTMLCanvasElement | null = null;
export function titleArt() {
  if (titleCanvas) return titleCanvas;
  const { c, g } = mk(620, 340);
  g.shadowColor = "rgba(140,120,255,.9)";
  g.shadowBlur = 36;
  const gr = g.createLinearGradient(0, TP, 0, TP + 180);
  gr.addColorStop(0, "#ffffff");
  gr.addColorStop(0.6, "#c4b6ff");
  gr.addColorStop(1, "#8672ff");
  g.fillStyle = gr;
  g.font = `900 108px ${FONT}`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText("달무리", TP, 115);
  g.fillText("서바이버", TP, 225);
  titleCanvas = c;
  return c;
}

const BOSS_NAME: Record<string, string> = { king: "슬라임 킹", queen: "슬라임 퀸" };

export function drawHud(G: Game, g: G, overlay = false) {
  const w = G.world;
  const h = w.hero;
  g.fillStyle = "rgba(0,0,0,.55)";
  g.fillRect(0, 0, W, 14);
  const gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, "#52e0ff");
  gr.addColorStop(1, "#a07cff");
  g.fillStyle = gr;
  const xw = W * Math.min(1, h.xp / h.xpNext);
  g.fillRect(0, 0, xw, 14);
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = 0.7;
  g.drawImage(glow(C.cyan), xw - 30, -18, 60, 50);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  outlined(g, `Lv.${h.lvl}`, 18, 38, 24, "#fff", "left");
  outlined(g, fmtTime(Math.min(w.time, WIN_TIME)), W / 2, 40, 38, "#fff");
  outlined(g, `${w.floor}층`, W / 2 - 74, 40, 26, "#ffe27a", "right");
  if (G.gadgetOn("fast") && !G.mp) {
    g.lineJoin = "round";
    g.lineWidth = 4;
    for (let i = 0; i < 2; i++) {
      const bx = W / 2 + 76 + i * 13;
      g.beginPath();
      g.moveTo(bx, 31); g.lineTo(bx + 11, 40); g.lineTo(bx, 49);
      g.closePath();
      g.strokeStyle = "rgba(8,4,28,.92)";
      g.stroke();
      g.fillStyle = "#9fe8ff";
      g.fill();
    }
    outlined(g, `${FAST_MUL}배속`, W / 2 + 108, 40, 22, "#9fe8ff", "left");
  }
  outlined(g, `처치 ${h.kills}`, W - 18, 38, 22, "#ffe27a", "right");
  g.fillStyle = "#c98a0a";
  g.beginPath();
  g.arc(27, 72, 10, 0, TAU);
  g.fill();
  g.fillStyle = "#ffd84a";
  g.beginPath();
  g.arc(27, 72, 8, 0, TAU);
  g.fill();
  outlined(g, `${h.cash}`, 44, 73, 22, "#ffe27a", "left");
  matsRow(G, g);
  if (!overlay) fieldMarks(G, g);

  const bosses = overlay ? [] : w.enemies.filter((e) => e.boss && !e.dead).slice(0, 2);
  const boss = bosses.length > 0;
  bosses.forEach((b, i) => {
    const bw = bosses.length > 1 ? 400 : 560;
    const cx = bosses.length > 1 ? W / 2 + (i ? 215 : -215) : W / 2;
    panel(g, cx - bw / 2 - 10, 66, bw + 20, 46, C.red, 0.7);
    txt(g, BOSS_NAME[b.type] || "보스", cx, 78, 15, "#ffb0b8", "center", 800);
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(cx - bw / 2, 92, bw, 12);
    g.fillStyle = "#ff4a64";
    g.fillRect(cx - bw / 2, 92, bw * Math.max(0, b.hp / b.maxHp), 12);
  });

  if (w.banner.t > 0 && !overlay) {
    g.globalAlpha = Math.min(1, w.banner.t * 2);
    outlined(g, w.banner.text, W / 2, boss ? 162 : 158, 34, `rgb(${w.banner.rgb})`);
    g.globalAlpha = 1;
  }

  panel(g, 14, H - 118, 440, 104, C.violet, 0.7);
  g.save();
  g.beginPath();
  g.arc(70, H - 66, 42, 0, TAU);
  g.clip();
  g.fillStyle = "#1b1240";
  g.fillRect(20, H - 116, 100, 100);
  g.drawImage(G.renderer.hero.face, 28, H - 108, 84, 84);
  g.restore();
  g.strokeStyle = h.inv > 0 ? "#ff6a7a" : "#c9b8ff";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(70, H - 66, 42, 0, TAU);
  g.stroke();
  const hp = Math.max(0, h.hp / h.maxHp);
  g.fillStyle = "rgba(0,0,0,.6)";
  g.fillRect(126, H - 98, 310, 24);
  const hg = g.createLinearGradient(0, H - 98, 0, H - 74);
  hg.addColorStop(0, hp < 0.3 ? "#ff7a7a" : "#ff6a9a");
  hg.addColorStop(1, hp < 0.3 ? "#d01a2a" : "#d81e5a");
  g.fillStyle = hg;
  g.fillRect(126, H - 98, 310 * hp, 24);
  txt(g, `${Math.ceil(h.hp)} / ${h.maxHp}`, 281, H - 85, 15, "#fff", "center", 800);
  const dc = 1 - Math.max(0, h.dashCd) / 1.4;
  g.fillStyle = "rgba(0,0,0,.6)";
  g.fillRect(126, H - 60, 310, 10);
  g.fillStyle = dc >= 1 ? "#7ae8ff" : "#4a7ab0";
  g.fillRect(126, H - 60, 310 * dc, 10);
  const chip = (label: string, x: number, frac: number, off = false) => {
    const ready = frac >= 1;
    txt(g, label, x, H - 40, 13, off ? "#ff8aa0" : ready ? "#e8e2ff" : "#7a72a8", "left", 700);
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(x, H - 31, 92, 4);
    g.fillStyle = off ? "#5a3a58" : ready ? "#7ae8ff" : "#4a7ab0";
    g.fillRect(x, H - 31, 92 * (off ? 1 : Math.max(0, Math.min(1, frac))), 4);
  };
  chip("대시 Space", 126, dc);
  chip(w.sword.name.length > 5 ? w.sword.name : `${w.sword.name} 클릭`, 232, 1 - Math.max(0, h.slashCd) / w.sword.cd);
  const sh = effShield(w.bag);
  const broken = shieldBroken(w.bag);
  chip(broken ? "방패 부서짐!" : "패링 우클릭", 338, h.parryT > 0 ? 1 : 1 - Math.max(0, h.parryCd) / w.parryCdMax, broken);
  if (w.bag.maker) pips(g, 338, H - 24, 92, 1, 1, sh.rgb, false, 0);
  else pips(g, 338, H - 24, 92, sh.max, w.bag.dur, sh.rgb, w.bag.dur <= 2, t6(G));
  if (w.sword.dur) {
    const left = swordLeft(w.bag, w.sword);
    const low = left <= w.sword.dur * 0.1;
    g.fillStyle = "rgba(255,255,255,.16)";
    g.fillRect(232, H - 24, 92, 7);
    g.fillStyle = low ? `rgb(255,${Math.round(120 + 70 * t6(G))},100)` : `rgb(${w.sword.rgb})`;
    g.fillRect(232, H - 24, 92 * (left / w.sword.dur), 7);
  } else if (w.sword.maker) pips(g, 232, H - 24, 92, 1, 1, w.sword.rgb, false, 0);

  const room = 1062 - 8 - 478;
  const ids = Object.keys(h.weapons).concat(Object.keys(h.passives));
  const step = Math.min(58, room / Math.max(1, ids.length));
  const iw = Math.min(52, step - 6);
  let ix = 478;
  for (const id of ids) {
    const c = cardById(id);
    const lv = h.weapons[id] || h.passives[id];
    const fin = lv >= 10;
    panel(g, ix, H - 70, iw, 56, fin ? C.gold : c.rgb, 0.7);
    g.globalCompositeOperation = "lighter";
    drawGlow(g, fin ? C.gold : c.rgb, ix + iw / 2, H - 50, 26, fin ? 0.65 : 0.4);
    g.globalCompositeOperation = "source-over";
    icon(g, id, ix + iw / 2, H - 50, 30, c.rgb);
    txt(g, fin ? "종결" : `Lv${lv}`, ix + iw / 2, H - 24, 13, fin ? "#ffe27a" : "#fff", "center", 800);
    ix += step;
  }

  panel(g, W - 218, H - 118, 204, 104, C.gold, 0.7);
  slot(g, "1", W - 214, "potion", w.bag.potion, "회복약", w.potionCd > 0 || h.hp >= h.maxHp - 0.5);
  slot(g, "2", W - 114, "bomb", w.bag.bomb, "달빛 폭탄", w.bombCd > 0);
}

const t6 = (G: Game) => 0.5 + 0.5 * Math.sin(G.t * 8);

function pips(g: G, x: number, y: number, w: number, n: number, filled: number, rgb: string, warn: boolean, pulse: number) {
  const gap = n > 10 ? 1.5 : 2;
  const pw = (w - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i < filled ? (warn ? `rgba(255,${Math.round(120 + 70 * pulse)},100,1)` : `rgb(${rgb})`) : "rgba(255,255,255,.16)";
    g.fillRect(x + i * (pw + gap), y, pw, 7);
  }
}

function slot(g: G, key: string, x: number, kind: "potion" | "bomb", count: number, label: string, wait: boolean) {
  const y = H - 114, w = 94, h = 96;
  g.save();
  g.globalAlpha = count > 0 ? 1 : 0.42;
  g.beginPath();
  g.roundRect(x, y, w, h, 12);
  g.fillStyle = "rgba(36,24,90,.75)";
  g.fill();
  g.strokeStyle = kind === "potion" ? "rgba(255,106,154,.6)" : "rgba(160,124,255,.7)";
  g.lineWidth = 1.5;
  g.stroke();
  itemIcon(g, kind, x + w / 2, y + 44, 46);
  if (count > 0 && wait) {
    g.fillStyle = "rgba(4,2,20,.5)";
    g.beginPath();
    g.roundRect(x, y, w, h, 12);
    g.fill();
  }
  g.restore();
  g.beginPath();
  g.arc(x + 17, y + 17, 11, 0, TAU);
  g.fillStyle = "rgba(255,255,255,.9)";
  g.fill();
  txt(g, key, x + 17, y + 18, 15, "#1b1240", "center", 900);
  txt(g, `×${count}`, x + w - 10, y + 18, 18, count > 0 ? "#fff" : "#8a82b8", "right", 900);
  txt(g, label, x + w / 2, y + h - 11, 14, count > 0 ? "#e8e2ff" : "#8a82b8", "center", 800);
}

function matsRow(G: Game, g: G) {
  const m = G.world.bag.mats;
  panel(g, 14, 92, 296, 40, C.violet, 0.62);
  MAT_IDS.forEach((id, i) => {
    const x = 26 + i * 72;
    matIcon(g, id, x + 12, 113, 28);
    txt(g, String(m[id]), x + 32, 113, 20, m[id] >= MAT_MAX ? "#ffe27a" : m[id] > 0 ? "#fff" : "#7a72a8", "left", 900);
  });
}

function edgeArrow(G: Game, g: G, wx: number, wy: number, rgb: string, size = 1, label = "") {
  const w = G.world;
  const h = w.hero;
  const sx = (wx - w.cam.x) * w.zoom + W / 2, sy = (wy - w.cam.y) * w.zoom + H / 2;
  if (sx > 30 && sx < W - 30 && sy > 90 && sy < H - 130) return;
  const a = Math.atan2(wy - h.y, wx - h.x);
  const mx = Math.min(W / 2 - 46, Math.max(-(W / 2 - 46), Math.cos(a) * 2000));
  const my = Math.min(H / 2 - 150, Math.max(-(H / 2 - 120), Math.sin(a) * 2000));
  const k = Math.min(Math.abs(mx) / (Math.abs(Math.cos(a)) * 2000 || 1), Math.abs(my) / (Math.abs(Math.sin(a)) * 2000 || 1));
  const px = W / 2 + Math.cos(a) * 2000 * k, py = H / 2 - 10 + Math.sin(a) * 2000 * k;
  g.save();
  g.translate(px, py);
  g.save();
  g.rotate(a);
  g.scale(size, size);
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = 0.6 + 0.3 * Math.sin(G.t * 6);
  g.drawImage(glow(rgb), -36, -36, 72, 72);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.fillStyle = `rgb(${rgb})`;
  g.beginPath();
  g.moveTo(14, 0); g.lineTo(-8, -10); g.lineTo(-8, 10);
  g.closePath();
  g.fill();
  g.restore();
  if (label) outlined(g, label, -Math.cos(a) * 46, -Math.sin(a) * 30, 17, `rgb(${rgb})`);
  g.restore();
}

function fieldMarks(G: Game, g: G) {
  const w = G.world;
  const at = (x: number, y: number) => [(x - w.cam.x) * w.zoom + W / 2, (y - w.cam.y) * w.zoom + H / 2] as const;
  w.shrooms.forEach((s, i) => {
    if (i === w.near && w.target === "shroom") {
      const [sx, sy] = at(s.x, s.y);
      outlined(g, "E  채집", sx, sy - 96, 22, "#ffd0f5");
    } else edgeArrow(G, g, s.x, s.y, "255,150,235");
  });
  w.nodes.forEach((n, i) => {
    const m = MATS[n.id];
    if (i === w.nearNode && w.target === "node") {
      const [sx, sy] = at(n.x, n.y);
      outlined(g, `E 꾹 누르기  ·  ${m.name}`, sx, sy - 84, 21, `rgb(${m.rgb})`);
    } else edgeArrow(G, g, n.x, n.y, m.rgb, 0.8);
  });
  const car = w.car;
  if (car && !car.wreck && !car.occ) {
    if (w.target === "car") {
      const [sx, sy] = at(car.x, car.y);
      outlined(g, "E  자동차 타기", sx, sy - 118, 24, "#bfeaff");
    } else edgeArrow(G, g, car.x, car.y, "140,220,255", 1.1, "자동차");
  }
  const v = w.vendor;
  if (v) {
    if (w.target === "vendor") {
      const [sx, sy] = at(v.x, v.y);
      outlined(g, "E  야시장 열기", sx, sy - 206, 24, "#ffe27a");
    } else edgeArrow(G, g, v.x, v.y, C.gold, 1.3, "야시장");
  }
}

export function drawCine(g: G, c: Cine) {
  const t = c.t;
  const open = Math.min(1, t / 0.5) * Math.min(1, (c.dur - t) / 0.5);
  const bar = 96 * Math.max(0, open);
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, bar);
  g.fillRect(0, H - bar, W, bar);
  g.fillStyle = `rgba(120,0,30,${0.22 * Math.max(0, open)})`;
  g.fillRect(0, bar, W, H - bar * 2);
  if (t < 1.4) {
    g.globalAlpha = Math.sin(t * 16) > 0 ? 1 : 0.25;
    outlined(g, "경고", W / 2, bar + 56, 44, "#ff5a70");
    g.globalAlpha = 1;
  }
  const a = Math.max(0, Math.min(1, (t - 0.9) / 0.5)) * Math.min(1, (c.dur - t) / 0.4);
  if (a > 0) {
    g.save();
    g.globalAlpha = a;
    const sc = 1 + (1 - Math.min(1, (t - 0.9) / 0.5)) * 0.25;
    g.translate(W / 2, H - bar - 120);
    g.scale(sc, sc);
    g.globalCompositeOperation = "lighter";
    g.drawImage(glow(C.red), -420, -90, 840, 180);
    g.globalCompositeOperation = "source-over";
    outlined(g, c.title, 0, 0, 78, "#ffd0d6");
    txt(g, c.sub, 0, 58, 22, "#ffb0b8", "center", 700);
    g.restore();
  }
  if (t > 0.8) txt(g, "Enter · 클릭으로 건너뛰기", W - 24, H - 22, 14, "#c9c2ff", "right", 600);
}

function card(G: Game, g: G, c: Card, i: number, x: number, y: number, w: number, h: number, t: number) {
  const hov = G.mx >= x && G.mx <= x + w && G.my >= y && G.my <= y + h;
  if (hov) G.sel = i;
  const sel = G.sel === i;
  const lv = c.id === "heal" ? 0 : (c.kind === "weapon" ? G.world.hero.weapons : G.world.hero.passives)[c.id] || 0;
  const fin = c.id !== "heal" && isFinale(c, lv);
  const rgb = fin ? C.gold : c.rgb;
  const dy = sel ? -10 + Math.sin(t * 6) * 2 : 0;
  g.save();
  g.translate(0, dy);
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = (sel ? 0.75 : 0.3) + (fin ? 0.25 + 0.1 * Math.sin(t * 5) : 0);
  g.drawImage(glow(rgb), x - 50, y - 50, w + 100, h + 100);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.beginPath();
  g.roundRect(x, y, w, h, 18);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, sel ? "rgba(60,44,140,.97)" : "rgba(30,20,80,.94)");
  gr.addColorStop(1, "rgba(12,8,40,.97)");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = `rgba(${rgb},${sel || fin ? 1 : 0.6})`;
  g.lineWidth = fin ? 4 : sel ? 3 : 1.5;
  g.stroke();
  g.globalCompositeOperation = "lighter";
  drawGlow(g, rgb, x + w / 2, y + 100, 80, sel ? 0.55 : 0.3);
  g.globalCompositeOperation = "source-over";
  icon(g, c.id, x + w / 2, y + 100, 74, fin ? "255,236,150" : c.rgb);
  txt(g, String(i + 1), x + 18, y + 24, 20, "rgba(255,255,255,.55)", "left", 900);
  if (fin) {
    g.beginPath();
    g.roundRect(x + w - 66, y + 12, 52, 26, 13);
    const bg = g.createLinearGradient(0, y + 12, 0, y + 38);
    bg.addColorStop(0, "#ffe27a");
    bg.addColorStop(1, "#f29a22");
    g.fillStyle = bg;
    g.fill();
    txt(g, "종결", x + w - 40, y + 26, 16, "#2a1604", "center", 900);
  }
  txt(g, fin ? c.finale!.name : c.name, x + w / 2, y + 180, 26, fin ? "#ffe9a0" : "#fff", "center", 900);
  const tag = c.id === "heal" ? "체력 회복" : fin ? `Lv.${lv} → Lv.${lv + 1}  ·  ${c.name} 종결!` : lv === 0 ? (c.kind === "weapon" ? "새로운 마법!" : "새로운 축복!") : `Lv.${lv} → Lv.${lv + 1}`;
  txt(g, tag, x + w / 2, y + 212, fin ? 15 : 16, lv === 0 && c.id !== "heal" ? "#ffe27a" : `rgb(${rgb})`, "center", 800);
  const desc = c.id === "heal" ? c.desc[0] : cardDesc(c, lv);
  wrapText(g, desc, x + w / 2, y + 258, w - 40, 22, 17);
  g.restore();
  if (hov && G.clicked) { G.clicked = false; G.pickCard(i); }
}

function wrapText(g: G, s: string, x: number, y: number, maxW: number, lh: number, size: number) {
  g.font = `600 ${size}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#d8d2ff";
  let line = "";
  let yy = y;
  for (const word of s.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxW && line) { g.fillText(line, x, yy); line = word; yy += lh; } else line = test;
  }
  g.fillText(line, x, yy);
}

export function drawLevelUp(G: Game, g: G, t: number) {
  const w = G.world;
  g.fillStyle = "rgba(4,2,20,.8)";
  g.fillRect(0, 0, W, H);
  drawHeroPortrait(G, g, 214, 596, 470, t);
  outlined(g, "정령의 축복", 810, 96, 56, "#ffe27a");
  txt(g, "레벨 업! 마음에 드는 힘을 하나 골라요  ·  1 2 3 또는 ← → Enter", 810, 150, 17, "#c9c2ff", "center", 600);
  const cw = 262, gap = 22, x0 = 810 - (cw * 3 + gap * 2) / 2;
  w.choices.forEach((c, i) => card(G, g, c, i, x0 + i * (cw + gap), 190, cw, 340, t));
  if (G.lockT > 0) {
    g.fillStyle = `rgba(4,2,20,${0.6 * Math.min(1, G.lockT / 0.6)})`;
    g.fillRect(x0 - 40, 150, cw * 3 + gap * 2 + 80, 410);
  }
  const cost = w.rerollCost;
  const can = w.hero.cash >= cost;
  btn(G, g, 810 - 160, 560, 320, 54, `다시 뽑기 (R) · 캐시 ${cost}`, () => G.reroll(), can, 20);
  if (G.rerollFail > 0) txt(g, "캐시가 모자라요", 810, 636, 18, "#ff8aa0", "center", 800);
  else txt(g, `보유 캐시 ${w.hero.cash}`, 810, 636, 18, "#ffe27a", "center", 800);
  if (w.pending > 1) txt(g, `남은 선택 ${w.pending - 1}번`, 810, 672, 18, "#ffe27a", "center", 800);
}

export function drawPause(G: Game, g: G) {
  const lit = G.litRun;
  g.fillStyle = "rgba(4,2,20,.82)";
  g.fillRect(0, 0, W, H);
  outlined(g, "일시정지", W / 2, 120, 60, "#fff");
  txt(g, lit ? `빛의 한 판  ·  ${fmtTime(Math.min(G.world.time, WIN_TIME))}` : `${G.world.floor}층  ·  ${fmtTime(Math.min(G.world.time, WIN_TIME))}`, W / 2, 174, 20, "#ffe27a", "center", 800);
  txt(g, G.pauseSaved ? "지금까지의 진행을 저장했어요" : "", W / 2, 202, 16, "#9fe8ff", "center", 700);
  const x = W / 2 - 160;
  btn(G, g, x, 228, 320, 64, "계속하기", () => G.resume(), true, 26);
  btn(G, g, x, 306, 320, 54, "가방 (I)", () => G.openInv("pause"), false, 21);
  const armed = G.isArmed("restart");
  btn(G, g, x, 374, 320, 54, armed ? (lit ? "한 번 더 누르면 처음부터" : "한 번 더 누르면 1층부터") : "다시 시작", () => G.restart(), false, armed ? 20 : 21, { danger: armed });
  btn(G, g, x, 442, 320, 54, "설정", () => G.openSettings("pause"), false, 21);
  btn(G, g, x, 510, 320, 54, lit ? "타이틀로" : "저장하고 타이틀로", () => G.toTitle(), false, 21);
  txt(g, lit ? "Esc 로 돌아가요  ·  빛의 한 판은 저장하지 않아요" : "Esc 로 돌아가요  ·  타이틀의 '이어서 하기'로 다시 이어 할 수 있어요", W / 2, 604, 15, "#9a92d8", "center", 600);
}

function statCard(g: G, x: number, y: number, w: number, label: string, value: string, color = "#fff") {
  panel(g, x, y, w, 96, C.violet, 0.8);
  txt(g, label, x + w / 2, y + 28, 17, "#b9b0ff", "center", 700);
  txt(g, value, x + w / 2, y + 64, 32, color, "center", 900);
}

export function drawEnd(G: Game, g: G, t: number, win: boolean) {
  const w = G.world;
  const time = fmtTime(Math.min(w.time, WIN_TIME));
  const sw = w.sword;
  const gn = G.gain;
  const b = G.best;
  g.fillStyle = win ? "rgba(20,14,50,.86)" : "rgba(18,2,14,.88)";
  g.fillRect(0, 0, W, H);
  const record = G.newBest ? "새 기록이에요!" : b.floor > 0 ? `최고 기록  ${b.floor}층 · ${fmtTime(b.time)} 생존 · ${b.kills}마리 처치` : "";
  const cashLine = gn.total > 0 ? `이번에 번 캐시  +${gn.total}   (모은 금화 ${gn.cash} · 생존 ${gn.time}${gn.bonus ? ` · 보너스 ${gn.bonus}` : ""})` : "";

  if (win) {
    drawHeroPortrait(G, g, 230, 700, 520, t);
    const cx = 840;
    outlined(g, "탑의 꼭대기에 올랐어요!", cx, 84, 56, "#ffe27a");
    txt(g, "소원을 이룬 은빛 엘프의 이야기는 여기까지예요", cx, 134, 18, "#c9c2ff", "center", 700);
    panel(g, cx - 260, 160, 520, 300, C.violet, 0.8);
    const row = (l: string, v: string, y: number, c = "#fff") => { txt(g, l, cx - 220, y, 21, "#b9b0ff", "left", 700); txt(g, v, cx + 220, y, 26, c, "right", 900); };
    row("오른 층", `${MAX_FLOOR}층 완료`, 206, "#ffe27a");
    row("처치한 몬스터", `${w.hero.kills}마리`, 256);
    row("도달 레벨", `Lv.${w.hero.lvl}`, 306);
    g.fillStyle = "rgba(255,255,255,.12)";
    g.fillRect(cx - 220, 340, 440, 1);
    row("쓴 칼", sw.name, 394, `rgb(${sw.rgb})`);
    swordIcon(g, sw, cx - 112, 394, 52, t);
    txt(g, record, cx, 494, 19, G.newBest ? "#ffe27a" : "#c9c2ff", "center", 900);
    txt(g, cashLine, cx, 524, 17, "#ffe27a", "center", 800);
    btn(G, g, cx - 260, 560, 300, 62, "다시 하기", () => G.startRun(), true, 24);
    btn(G, g, cx + 60, 560, 200, 62, "타이틀로", () => G.toTitle(), false, 22);
    return;
  }

  const d = G.renderer.hero.down;
  const k = 3;
  const dw = d.width * k, dh = d.height * k;
  const ix = (W - dw) / 2, iy = 292;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, "255,90,140", W / 2, iy + dh * 0.65, 560, 0.28);
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "rgba(0,0,0,.45)";
  g.beginPath();
  g.ellipse(W / 2, iy + dh - 6, dw * 0.46, 22, 0, 0, TAU);
  g.fill();
  g.imageSmoothingEnabled = false;
  g.drawImage(d, ix, iy, dw, dh);
  g.imageSmoothingEnabled = true;

  outlined(g, "쓰러졌어요…", W / 2, 58, 56, "#ff8aa0");
  const cw = 208, gap = 14, x0 = (W - (cw * 5 + gap * 4)) / 2;
  statCard(g, x0, 100, cw, "도달한 층", `${w.floor}층`, "#ffe27a");
  statCard(g, x0 + (cw + gap), 100, cw, "버틴 시간", time);
  statCard(g, x0 + (cw + gap) * 2, 100, cw, "처치한 몬스터", `${w.hero.kills}마리`);
  statCard(g, x0 + (cw + gap) * 3, 100, cw, "도달 레벨", `Lv.${w.hero.lvl}`);
  statCard(g, x0 + (cw + gap) * 4, 100, cw, "쓴 칼", sw.name, `rgb(${sw.rgb})`);
  txt(g, record, W / 2, 226, 18, G.newBest ? "#ffe27a" : "#c9c2ff", "center", 800);
  txt(g, cashLine, W / 2, 255, 17, "#ffe27a", "center", 800);
  btn(G, g, W / 2 - 250, 640, 240, 60, "다시 하기", () => G.startRun(), true, 24);
  btn(G, g, W / 2 + 10, 640, 240, 60, "타이틀로", () => G.toTitle(), false, 22);
}
