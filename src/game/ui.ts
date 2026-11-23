import { cardById, cardDesc, type Card } from "./data";
import { FONT } from "./fx";
import type { Game } from "./index";
import { C, H, HERO_H, TAU, W, drawGlow, fmtTime, glow, mk } from "./util";
import { PARRY_CD, SLASH_CD, WIN_TIME, type Cine } from "./world";

type G = CanvasRenderingContext2D;

export function txt(g: G, s: string, x: number, y: number, size: number, color = "#fff", align: CanvasTextAlign = "left", weight = 800) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(s, x, y);
}

function outlined(g: G, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center") {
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

function panel(g: G, x: number, y: number, w: number, h: number, rgb = C.violet, a = 0.72) {
  g.beginPath();
  g.roundRect(x, y, w, h, 14);
  g.fillStyle = `rgba(10,6,30,${a})`;
  g.fill();
  g.strokeStyle = `rgba(${rgb},.55)`;
  g.lineWidth = 1.5;
  g.stroke();
}

export function btn(G: Game, g: G, x: number, y: number, w: number, h: number, label: string, onClick: () => void, primary = false, size = 22) {
  const hover = G.mx >= x && G.mx <= x + w && G.my >= y && G.my <= y + h;
  if (primary || hover) {
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = hover ? 0.55 : 0.32;
    g.drawImage(glow(primary ? C.gold : C.violet), x - 36, y - 30, w + 72, h + 60);
    g.restore();
  }
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2.4);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  if (primary) { gr.addColorStop(0, hover ? "#ffe27a" : "#ffd24a"); gr.addColorStop(1, hover ? "#ffb03a" : "#f29a22"); }
  else { gr.addColorStop(0, hover ? "rgba(120,100,230,.9)" : "rgba(70,55,150,.8)"); gr.addColorStop(1, hover ? "rgba(70,50,170,.9)" : "rgba(36,24,92,.85)"); }
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = primary ? "rgba(255,255,255,.7)" : "rgba(190,170,255,.6)";
  g.lineWidth = 1.5;
  g.stroke();
  g.restore();
  txt(g, label, x + w / 2, y + h / 2 + 1, size, primary ? "#2a1604" : "#fff", "center", 900);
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
  }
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

const TP = 60;
let titleCanvas: HTMLCanvasElement | null = null;
function titleArt() {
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

export function drawTitle(G: Game, g: G, t: number) {
  const w = G.world;
  w.cam.x = t * 40;
  w.cam.y = Math.sin(t * 0.2) * 60;
  G.renderer.drawBackground(g, w.cam.x, w.cam.y);
  g.fillStyle = "rgba(6,3,24,.35)";
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.violet, 330, 400, 520, 0.45);
  drawGlow(g, C.cyan, 980, 220, 420, 0.12);
  g.globalCompositeOperation = "source-over";
  drawHeroPortrait(G, g, 330, 625, 590, t);
  w.fx.drawAdd(g);
  g.globalCompositeOperation = "source-over";
  if (Math.random() < 0.5) w.fx.emit(120 + Math.random() * 420, 640, (Math.random() - 0.5) * 20, -50 - Math.random() * 60, 2.4, 3, Math.random() < 0.6 ? C.violet : C.cyan, 0, 0);
  g.globalAlpha = 0.6;
  g.drawImage(G.renderer.vignette, 0, 0, W, H);
  g.globalAlpha = 1;

  const x = 700;
  txt(g, "은빛 엘프의 밤", x, 130, 24, "#b9b0ff", "left", 700);
  g.drawImage(titleArt(), x - 4 - TP, 90);
  txt(g, "몰려오는 괴물을 마법으로 쓸어버리며 10분 동안 밤을 버텨요", x, 400, 19, "#d8d2ff", "left", 500);
  btn(G, g, x, 440, 260, 62, "게임 시작", () => G.startRun(), true, 28);
  btn(G, g, x + 280, 440, 150, 62, "조작법", () => (G.help = !G.help), false, 20);
  settingsRow(G, g, x, 530);
  if (G.best.time > 0) txt(g, `최고 기록  ${fmtTime(G.best.time)} 생존 · ${G.best.kills}마리 처치`, x, 622, 17, "#ffe27a", "left", 700);
  if (G.help) {
    panel(g, x, 640, 520, 62, C.violet, 0.85);
    txt(g, "이동 WASD   대시 Space   베기 좌클릭   패링 우클릭   채집 E   진동 V", x + 16, 671, 16, "#fff", "left", 600);
  } else txt(g, "Enter 또는 Space 로도 시작해요", x, 680, 15, "#9a92d8", "left", 600);
  if (G.loading) txt(g, "불러오는 중…", W / 2, H / 2, 30, "#fff", "center");
}

export function settingsRow(G: Game, g: G, x: number, y: number) {
  const s = G.settings;
  const row = (label: string, val: string, dx: number, minus: () => void, plus: () => void) => {
    txt(g, label, x + dx, y, 15, "#b9b0ff", "left", 700);
    btn(G, g, x + dx + 52, y - 15, 30, 30, "−", minus, false, 20);
    txt(g, val, x + dx + 106, y, 16, "#fff", "center", 800);
    btn(G, g, x + dx + 130, y - 15, 30, 30, "+", plus, false, 20);
  };
  row("음악", `${Math.round(s.music * 100)}%`, 0, () => G.setVol("music", -0.1), () => G.setVol("music", 0.1));
  row("효과음", `${Math.round(s.sfx * 100)}%`, 196, () => G.setVol("sfx", -0.1), () => G.setVol("sfx", 0.1));
  const q = ["낮음", "보통", "높음"][s.quality];
  row("화질", q, 392, () => G.setQuality(-1), () => G.setQuality(1));
}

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
  if (!overlay) shroomMarks(G, g);

  const boss = overlay ? undefined : w.enemies.find((e) => e.boss && !e.dead);
  if (boss) {
    const bw = 560;
    panel(g, W / 2 - bw / 2 - 10, 66, bw + 20, 46, C.red, 0.7);
    txt(g, boss.type === "king" ? "슬라임 킹" : "공허의 눈", W / 2, 78, 15, "#ffb0b8", "center", 800);
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(W / 2 - bw / 2, 92, bw, 12);
    g.fillStyle = "#ff4a64";
    g.fillRect(W / 2 - bw / 2, 92, bw * Math.max(0, boss.hp / boss.maxHp), 12);
  }

  if (w.banner.t > 0 && !overlay) {
    g.globalAlpha = Math.min(1, w.banner.t * 2);
    outlined(g, w.banner.text, W / 2, boss ? 150 : 110, 34, `rgb(${w.banner.rgb})`);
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
  const chip = (label: string, x: number, frac: number) => {
    const ready = frac >= 1;
    txt(g, label, x, H - 36, 13, ready ? "#e8e2ff" : "#7a72a8", "left", 700);
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(x, H - 26, 92, 4);
    g.fillStyle = ready ? "#7ae8ff" : "#4a7ab0";
    g.fillRect(x, H - 26, 92 * Math.max(0, Math.min(1, frac)), 4);
  };
  chip("대시 Space", 126, dc);
  chip("베기 좌클릭", 232, 1 - Math.max(0, h.slashCd) / SLASH_CD);
  chip("패링 우클릭", 338, h.parryT > 0 ? 1 : 1 - Math.max(0, h.parryCd) / PARRY_CD);

  let ix = 478;
  const ids = Object.keys(h.weapons).concat(Object.keys(h.passives));
  for (const id of ids) {
    const c = cardById(id);
    const lv = h.weapons[id] || h.passives[id];
    panel(g, ix, H - 70, 52, 56, c.rgb, 0.7);
    g.globalCompositeOperation = "lighter";
    drawGlow(g, c.rgb, ix + 26, H - 50, 26, 0.4);
    g.globalCompositeOperation = "source-over";
    icon(g, id, ix + 26, H - 50, 30, c.rgb);
    txt(g, `Lv${lv}`, ix + 26, H - 24, 13, "#fff", "center", 800);
    ix += 58;
  }
}

function shroomMarks(G: Game, g: G) {
  const w = G.world;
  const h = w.hero;
  w.shrooms.forEach((s, i) => {
    const sx = s.x - w.cam.x + W / 2, sy = s.y - w.cam.y + H / 2;
    if (i === w.near) {
      outlined(g, "E  채집", sx, sy - 96, 22, "#ffd0f5");
      return;
    }
    if (sx > 30 && sx < W - 30 && sy > 90 && sy < H - 130) return;
    const a = Math.atan2(s.y - h.y, s.x - h.x);
    const mx = Math.min(W / 2 - 46, Math.max(-(W / 2 - 46), Math.cos(a) * 2000));
    const my = Math.min(H / 2 - 150, Math.max(-(H / 2 - 120), Math.sin(a) * 2000));
    const k = Math.min(Math.abs(mx) / (Math.abs(Math.cos(a)) * 2000 || 1), Math.abs(my) / (Math.abs(Math.sin(a)) * 2000 || 1));
    const px = W / 2 + Math.cos(a) * 2000 * k, py = H / 2 - 10 + Math.sin(a) * 2000 * k;
    g.save();
    g.translate(px, py);
    g.rotate(a);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.6 + 0.3 * Math.sin(G.t * 6);
    g.drawImage(glow("255,150,235"), -36, -36, 72, 72);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = "#ffb0ee";
    g.beginPath();
    g.moveTo(14, 0); g.lineTo(-8, -10); g.lineTo(-8, 10);
    g.closePath();
    g.fill();
    g.restore();
  });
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
  const dy = sel ? -10 + Math.sin(t * 6) * 2 : 0;
  g.save();
  g.translate(0, dy);
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = sel ? 0.75 : 0.3;
  g.drawImage(glow(c.rgb), x - 50, y - 50, w + 100, h + 100);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.beginPath();
  g.roundRect(x, y, w, h, 18);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, sel ? "rgba(60,44,140,.97)" : "rgba(30,20,80,.94)");
  gr.addColorStop(1, "rgba(12,8,40,.97)");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = `rgba(${c.rgb},${sel ? 1 : 0.6})`;
  g.lineWidth = sel ? 3 : 1.5;
  g.stroke();
  g.globalCompositeOperation = "lighter";
  drawGlow(g, c.rgb, x + w / 2, y + 100, 80, sel ? 0.55 : 0.3);
  g.globalCompositeOperation = "source-over";
  icon(g, c.id, x + w / 2, y + 100, 74, c.rgb);
  txt(g, String(i + 1), x + 18, y + 24, 20, "rgba(255,255,255,.55)", "left", 900);
  txt(g, c.name, x + w / 2, y + 180, 26, "#fff", "center", 900);
  const tag = c.id === "heal" ? "체력 회복" : lv === 0 ? "새로운 마법!" : `Lv.${lv} → Lv.${lv + 1}`;
  txt(g, tag, x + w / 2, y + 212, 16, lv === 0 && c.id !== "heal" ? "#ffe27a" : `rgb(${c.rgb})`, "center", 800);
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
  g.fillStyle = "rgba(4,2,20,.8)";
  g.fillRect(0, 0, W, H);
  drawHeroPortrait(G, g, 214, 596, 470, t);
  outlined(g, "레벨 업!", 810, 96, 56, "#ffe27a");
  txt(g, "마음에 드는 힘을 하나 골라요  ·  1 2 3 또는 ← → Enter", 810, 150, 17, "#c9c2ff", "center", 600);
  const cw = 262, gap = 22, x0 = 810 - (cw * 3 + gap * 2) / 2;
  G.world.choices.forEach((c, i) => card(G, g, c, i, x0 + i * (cw + gap), 190, cw, 340, t));
  const w = G.world;
  const cost = w.rerollCost;
  const can = w.hero.cash >= cost;
  btn(G, g, 810 - 160, 560, 320, 54, `다시 뽑기 (R) · 캐시 ${cost}`, () => G.reroll(), can, 20);
  if (G.rerollFail > 0) txt(g, "캐시가 모자라요", 810, 636, 18, "#ff8aa0", "center", 800);
  else txt(g, `보유 캐시 ${w.hero.cash}`, 810, 636, 18, "#ffe27a", "center", 800);
  if (w.pending > 1) txt(g, `남은 선택 ${w.pending - 1}번`, 810, 672, 18, "#ffe27a", "center", 800);
}

export function drawPause(G: Game, g: G) {
  g.fillStyle = "rgba(4,2,20,.82)";
  g.fillRect(0, 0, W, H);
  outlined(g, "일시정지", W / 2, 170, 60, "#fff");
  btn(G, g, W / 2 - 150, 240, 300, 62, "계속하기", () => G.resume(), true, 26);
  btn(G, g, W / 2 - 150, 318, 300, 56, "다시 시작", () => G.startRun(), false, 22);
  btn(G, g, W / 2 - 150, 390, 300, 56, "타이틀로", () => G.toTitle(), false, 22);
  settingsRow(G, g, W / 2 - 276, 500);
  txt(g, "Esc 로 돌아가요", W / 2, 560, 15, "#9a92d8", "center", 600);
}

export function drawEnd(G: Game, g: G, t: number, win: boolean) {
  const w = G.world;
  g.fillStyle = win ? "rgba(20,14,50,.8)" : "rgba(20,2,14,.84)";
  g.fillRect(0, 0, W, H);
  const cx = win ? 840 : W / 2;
  const oy = win ? 0 : -75;
  if (win) drawHeroPortrait(G, g, 230, 700, 520, t);
  else {
    const d = G.renderer.hero.down;
    const dw = 720;
    const dh = (d.height / d.width) * dw;
    drawGlow(g, "255,90,140", W / 2, H - 60, 380, 0.22);
    g.drawImage(d, W / 2 - dw / 2, H - 16 - dh, dw, dh);
  }
  outlined(g, win ? "밤을 버텨냈어요!" : "쓰러졌어요…", cx, 140 + oy, 64, win ? "#ffe27a" : "#ff8aa0");
  panel(g, cx - 240, 200 + oy, 480, 190, C.violet, 0.8);
  const row = (l: string, v: string, y: number) => { txt(g, l, cx - 200, y + oy, 22, "#b9b0ff", "left", 700); txt(g, v, cx + 200, y + oy, 26, "#fff", "right", 900); };
  row("생존 시간", fmtTime(Math.min(w.time, WIN_TIME)), 245);
  row("처치한 몬스터", `${w.hero.kills}마리`, 300);
  row("도달 레벨", `Lv.${w.hero.lvl}`, 355);
  if (G.newBest) txt(g, "새 기록이에요!", cx, 425 + oy, 24, "#ffe27a", "center", 900);
  btn(G, g, cx - 200, 470 + oy, 200, 62, "다시 하기", () => G.startRun(), true, 24);
  btn(G, g, cx + 20, 470 + oy, 200, 62, "타이틀로", () => G.toTitle(), false, 22);
  txt(g, "Enter 로 바로 다시 시작해요", cx, 570 + oy, 15, "#9a92d8", "center", 600);
}

