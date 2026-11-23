import { FONT } from "./fx";
import type { Game } from "./index";
import { PERKS, SWORDS, perkCost, swordById, type Sword } from "./shop";
import { TP, btn, drawHeroPortrait, outlined, panel, titleArt, txt } from "./ui";
import { C, H, TAU, W, drawGlow, fmtTime } from "./util";

type G = CanvasRenderingContext2D;

export function coinIcon(g: G, x: number, y: number, r: number) {
  g.fillStyle = "#c98a0a";
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = "#ffd84a";
  g.beginPath();
  g.arc(x, y, r * 0.8, 0, TAU);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.55)";
  g.beginPath();
  g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.3, r * 0.18, 0, 0, TAU);
  g.fill();
}

function backdrop(G: Game, g: G, t: number, dim = 0.35) {
  const w = G.world;
  w.cam.x = t * 40;
  w.cam.y = Math.sin(t * 0.2) * 60;
  G.renderer.drawBackground(g, w.cam.x, w.cam.y);
  g.fillStyle = `rgba(6,3,24,${dim})`;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.6;
  g.drawImage(G.renderer.vignette, 0, 0, W, H);
  g.globalAlpha = 1;
}

function wrap(g: G, s: string, maxW: number, size: number, weight = 500) {
  g.font = `${weight} ${size}px ${FONT}`;
  const lines: string[] = [];
  let cur = "";
  for (const word of s.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (g.measureText(next).width > maxW && cur) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function bankChip(g: G, x: number, y: number, bank: number) {
  panel(g, x - 190, y - 24, 190, 48, C.gold, 0.8);
  coinIcon(g, x - 168, y, 11);
  txt(g, `${bank.toLocaleString("ko-KR")}`, x - 14, y + 1, 24, "#ffe27a", "right", 900);
}

export function drawTitle(G: Game, g: G, t: number) {
  backdrop(G, g, t);
  const w = G.world;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.violet, 330, 400, 520, 0.45);
  drawGlow(g, C.cyan, 980, 220, 420, 0.12);
  g.globalCompositeOperation = "source-over";
  drawHeroPortrait(G, g, 330, 625, 590, t);
  w.fx.drawAdd(g);
  g.globalCompositeOperation = "source-over";
  if (Math.random() < 0.5) w.fx.emit(120 + Math.random() * 420, 640, (Math.random() - 0.5) * 20, -50 - Math.random() * 60, 2.4, 3, Math.random() < 0.6 ? C.violet : C.cyan, 0, 0);

  const x = 700;
  bankChip(g, W - 40, 44, G.inv.bank);
  txt(g, "은빛 엘프의 밤", x, 130, 24, "#b9b0ff", "left", 700);
  g.drawImage(titleArt(), x - 4 - TP, 90);
  txt(g, "몰려오는 괴물을 마법으로 쓸어버리며 10분 동안 밤을 버텨요", x, 400, 19, "#d8d2ff", "left", 500);
  btn(G, g, x, 436, 420, 68, "게임 시작", () => G.startRun(), true, 30);
  btn(G, g, x, 520, 206, 58, "상점", () => G.go("shop"), false, 22);
  btn(G, g, x + 214, 520, 206, 58, "설정 · 조작법", () => G.go("settings"), false, 20);
  txt(g, `장착한 칼  ${swordById(G.inv.sword).name}`, x, 614, 17, "#d8d2ff", "left", 700);
  if (G.best.time > 0) txt(g, `최고 기록  ${fmtTime(G.best.time)} 생존 · ${G.best.kills}마리 처치`, x, 644, 17, "#ffe27a", "left", 700);
  txt(g, "Enter 또는 Space 로도 시작해요", x, 686, 15, "#9a92d8", "left", 600);
  if (G.loading) txt(g, "불러오는 중…", W / 2, H / 2, 30, "#fff", "center");
}

function swordIcon(g: G, sw: Sword, cx: number, cy: number, size: number, t: number) {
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

type Kind = "buy" | "no" | "equip" | "on";

function sbtn(G: Game, g: G, x: number, y: number, w: number, h: number, label: string, kind: Kind, onClick: () => void) {
  if (kind === "buy" || kind === "equip") return btn(G, g, x, y, w, h, label, onClick, kind === "buy", 18);
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2.4);
  g.fillStyle = kind === "on" ? "rgba(255,210,74,.16)" : "rgba(30,20,70,.7)";
  g.fill();
  g.strokeStyle = kind === "on" ? "rgba(255,210,74,.7)" : "rgba(150,130,220,.35)";
  g.lineWidth = 1.5;
  g.stroke();
  txt(g, label, x + w / 2, y + h / 2 + 1, 17, kind === "on" ? "#ffe27a" : "#8a82b8", "center", 800);
  if (kind === "no" && G.mx >= x && G.mx <= x + w && G.my >= y && G.my <= y + h && G.clicked) {
    G.clicked = false;
    G.shopMsg = { text: "캐시가 모자라요. 판을 더 하고 모아 오세요", t: 2 };
  }
}

export function drawShop(G: Game, g: G, t: number) {
  backdrop(G, g, t, 0.62);
  const inv = G.inv;
  outlined(g, "상점", 60, 62, 46, "#fff", "left");
  const tab = (label: string, x: number, w: number, i: number) => btn(G, g, x, 36, w, 52, label, () => (G.shopTab = i), G.shopTab === i, 21);
  tab("칼", 210, 110, 0);
  tab("패시브", 330, 150, 1);
  bankChip(g, W - 200, 62, inv.bank);
  btn(G, g, W - 180, 36, 120, 52, "닫기", () => G.go("title"), false, 20);
  const msg = G.shopMsg.t > 0 ? G.shopMsg.text : G.shopTab === 0 ? `장착한 칼: ${swordById(inv.sword).name}  ·  한 번에 한 자루만 들 수 있어요` : "패시브는 사 두면 매 판 자동으로 적용돼요";
  txt(g, msg, 60, 126, 17, G.shopMsg.t > 0 ? "#ffb0b8" : "#c9c2ff", "left", 700);

  if (G.shopTab === 0) {
    const cw = 370, ch = 168;
    SWORDS.forEach((sw, i) => {
      const x = 60 + (i % 3) * (cw + 25);
      const y = 148 + Math.floor(i / 3) * (ch + 10);
      const owned = inv.swords.includes(sw.id);
      const on = inv.sword === sw.id;
      panel(g, x, y, cw, ch, on ? C.gold : sw.rgb, 0.82);
      swordIcon(g, sw, x + 56, y + 62, 80, t + i);
      txt(g, sw.name, x + 112, y + 28, 24, "#fff", "left", 900);
      txt(g, `피해 ${sw.dmg} · 간격 ${sw.cd.toFixed(2)}초`, x + 112, y + 56, 15, `rgb(${sw.rgb})`, "left", 800);
      wrap(g, sw.desc, cw - 130, 14).slice(0, 3).forEach((l, k) => txt(g, l, x + 112, y + 80 + k * 20, 14, "#d8d2ff", "left", 500));
      const by = y + ch - 46, bw = cw - 28;
      if (on) sbtn(G, g, x + 14, by, bw, 36, "장착 중", "on", () => {});
      else if (owned) sbtn(G, g, x + 14, by, bw, 36, "장착하기", "equip", () => G.equip(sw.id));
      else sbtn(G, g, x + 14, by, bw, 36, `구매  ${sw.price.toLocaleString("ko-KR")}`, inv.bank >= sw.price ? "buy" : "no", () => G.buySword(sw.id));
    });
  } else {
    const cw = 275, ch = 168;
    PERKS.forEach((p, i) => {
      const x = 60 + (i % 4) * (cw + 20);
      const y = 148 + Math.floor(i / 4) * (ch + 10);
      const lv = inv.perks[p.id] || 0;
      const maxed = lv >= p.max;
      panel(g, x, y, cw, ch, p.rgb, 0.82);
      g.globalCompositeOperation = "lighter";
      drawGlow(g, p.rgb, x + 32, y + 36, 38, 0.5);
      g.globalCompositeOperation = "source-over";
      txt(g, p.name.slice(0, 1), x + 32, y + 37, 26, "#fff", "center", 900);
      txt(g, p.name, x + 62, y + 28, 20, "#fff", "left", 900);
      for (let k = 0; k < p.max; k++) {
        g.fillStyle = k < lv ? `rgb(${p.rgb})` : "rgba(255,255,255,.16)";
        g.beginPath();
        g.arc(x + 68 + k * 17, y + 52, 5.5, 0, TAU);
        g.fill();
      }
      wrap(g, p.desc, cw - 32, 14).slice(0, 2).forEach((l, k) => txt(g, l, x + 16, y + 80 + k * 19, 14, "#d8d2ff", "left", 500));
      const cost = perkCost(p, lv);
      const by = y + ch - 46, bw = cw - 28;
      if (maxed) sbtn(G, g, x + 14, by, bw, 36, "최대 레벨", "on", () => {});
      else sbtn(G, g, x + 14, by, bw, 36, `${lv ? "강화" : "구매"}  ${cost.toLocaleString("ko-KR")}`, inv.bank >= cost ? "buy" : "no", () => G.buyPerk(p.id));
    });
  }
  txt(g, "캐시는 판이 끝날 때 남은 금화와 생존 시간에 따라 쌓여요  ·  Esc 로 돌아가요", W / 2, 703, 14, "#9a92d8", "center", 600);
}

function stepper(G: Game, g: G, x: number, y: number, label: string, frac: number, text: string, minus: () => void, plus: () => void) {
  txt(g, label, x, y, 20, "#e8e2ff", "left", 800);
  btn(G, g, x + 130, y - 20, 40, 40, "−", minus, false, 24);
  g.fillStyle = "rgba(0,0,0,.5)";
  g.beginPath();
  g.roundRect(x + 184, y - 7, 150, 14, 7);
  g.fill();
  if (frac > 0) {
    g.fillStyle = "#8f78ff";
    g.beginPath();
    g.roundRect(x + 184, y - 7, Math.max(14, 150 * frac), 14, 7);
    g.fill();
  }
  btn(G, g, x + 348, y - 20, 40, 40, "+", plus, false, 24);
  txt(g, text, x + 440, y + 1, 18, "#fff", "left", 800);
}

export function drawSettings(G: Game, g: G, t: number) {
  backdrop(G, g, t, 0.62);
  outlined(g, "설정", 60, 62, 46, "#fff", "left");
  btn(G, g, W - 180, 36, 120, 52, "닫기", () => G.go("title"), false, 20);
  const s = G.settings;
  panel(g, 60, 120, 640, 400, C.violet, 0.8);
  txt(g, "소리와 화면", 90, 160, 22, "#b9b0ff", "left", 800);
  stepper(G, g, 90, 224, "음악", s.music, `${Math.round(s.music * 100)}%`, () => G.setVol("music", -0.1), () => G.setVol("music", 0.1));
  stepper(G, g, 90, 292, "효과음", s.sfx, `${Math.round(s.sfx * 100)}%`, () => G.setVol("sfx", -0.1), () => G.setVol("sfx", 0.1));
  stepper(G, g, 90, 360, "화질", (s.quality + 1) / 3, ["낮음", "보통", "높음"][s.quality], () => G.setQuality(-1), () => G.setQuality(1));
  txt(g, "패드 진동", 90, 428, 20, "#e8e2ff", "left", 800);
  btn(G, g, 220, 408, 130, 40, s.rumble ? "켜짐" : "꺼짐", () => G.toggleRumble(), s.rumble, 18);
  txt(g, "화면이 버벅이면 화질을 낮춰 보세요", 90, 482, 15, "#9a92d8", "left", 600);

  panel(g, 730, 120, 490, 400, C.cyan, 0.8);
  txt(g, "조작법", 760, 160, 22, "#9fe8ff", "left", 800);
  const rows: [string, string][] = [
    ["이동", "W A S D · 방향키"],
    ["대시", "Space · Shift"],
    ["베기", "마우스 왼쪽 · J"],
    ["패링", "마우스 오른쪽 · Q"],
    ["버섯 채집", "E"],
    ["일시정지", "Esc"],
    ["전체화면 · 소리 · 진동", "F · M · V"],
    ["패드", "X 베기 · B 패링 · Y 채집"],
  ];
  rows.forEach(([a, b], i) => {
    txt(g, a, 760, 206 + i * 38, 17, "#b9b0ff", "left", 700);
    txt(g, b, 1190, 206 + i * 38, 17, "#fff", "right", 800);
  });
  btn(G, g, W / 2 - 130, 570, 260, 60, "타이틀로", () => G.go("title"), true, 24);
  txt(g, "Esc 로도 돌아가요", W / 2, 662, 15, "#9a92d8", "center", 600);
}
