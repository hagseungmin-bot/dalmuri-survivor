import { ARTS, BOOST_CSS, BOOST_RGB, artDef, type ArtId, type Car } from "./car";
import type { Game } from "./index";
import { btn, drawHeroPortrait, outlined, panel, txt } from "./ui";
import { C, H, TAU, W, clamp, drawGlow, fmtTime, hash2 } from "./util";
import { WIN_TIME } from "./world";

type G = CanvasRenderingContext2D;

// 시작할 때 잠깐 보이는 제목이에요.
export function drawLitIntro(g: G, left: number, total: number) {
  const a = clamp(left / 0.7, 0, 1) * clamp((total - left) / 0.45, 0, 1);
  if (a <= 0) return;
  g.save();
  g.globalAlpha = a;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.gold, W / 2, 132, 420, 0.4);
  g.globalCompositeOperation = "source-over";
  const sc = 1 + (1 - clamp((total - left) / 0.5, 0, 1)) * 0.2;
  g.translate(W / 2, 132);
  g.scale(sc, sc);
  outlined(g, "빛의 한 판", 0, 0, 96, "#fff");
  txt(g, "빛이 닿는 곳만 보이고, 몬스터 뒤에는 그림자가 생겨요", 0, 68, 24, "#ffe9a8", "center", 800);
  txt(g, "10분을 버텨 보세요  ·  E 로 자동차를 타고 몬스터를 치어 보세요", 0, 104, 19, "#c9c2ff", "center", 700);
  g.restore();
}

// 빛의 한 판 화면 오른쪽 위 작은 안내예요.
export function drawLitHud(G: Game, g: G) {
  drawCarHud(G, g);
  const s = G.litStat;
  const view = ["", "빛만 보기", "그림자 지도", "표면 방향"][G.light?.view ?? 0];
  const line = G.litOn ? `빛 ${s.lights}개 · 그림자 ${s.shadows}개` : "빛 효과 꺼짐";
  g.textAlign = "right";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 5;
  g.strokeStyle = "rgba(8,4,28,.9)";
  const row = (text: string, y: number, color: string, font: string) => {
    g.font = font;
    g.strokeText(text, W - 18, y);
    g.fillStyle = color;
    g.fillText(text, W - 18, y);
  };
  row(line, 80, G.litOn ? "#ffe27a" : "#9a92d8", "800 15px Pretendard, sans-serif");
  if (view) row(`보기: ${view}`, 102, "#8fe9ff", "800 14px Pretendard, sans-serif");
  row(G.litOn ? "L 빛 끄기 · K 보기 바꾸기" : "L 빛 켜기", view ? 124 : 102, "#c9c2ff", "700 13px Pretendard, sans-serif");
}

// 자동차를 타고 있을 때 아래쪽 가운데에 속도와 차 상태를 보여 주고, 빠르면 바람줄기가 스쳐요.
function drawCarHud(G: Game, g: G) {
  const w = G.world;
  const c = w.car;
  if (!c || c.wreck || !c.occ || w.cine) return;
  const v = Math.hypot(c.vx, c.vy);
  const k = clamp((c.sp - 0.42) / 0.58 + c.boostK * 0.7, 0, 1.6);
  const blv = Math.max(0, c.boostLv - 1);
  if (c.boostK > 0.02) {
    g.save();
    g.globalCompositeOperation = "lighter";
    const gr = g.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, H * 0.98);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, `rgba(${BOOST_RGB[blv]},${0.42 * c.boostK})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.restore();
  }
  if (k > 0 && v > 1) {
    const dx = c.vx / v, dy = c.vy / v;
    g.save();
    g.lineCap = "round";
    g.globalCompositeOperation = "lighter";
    const n = 28 + Math.round(20 * c.boostK);
    for (let i = 0; i < n; i++) {
      const lat = (hash2(i, 4) - 0.5) * 1500;
      if (Math.abs(lat) < 190) continue;
      const ph = (G.t * (0.8 + hash2(i, 7) * 0.9) + hash2(i, 9)) % 1;
      const along = (0.5 - ph) * 1700;
      const len = (80 + hash2(i, 5) * 200) * (0.5 + k);
      const x = W / 2 + dx * along - dy * lat, y = H / 2 + dy * along + dx * lat;
      g.globalAlpha = Math.min(0.6, 0.2 * k) * Math.sin(Math.PI * ph);
      g.strokeStyle = c.boostK > 0.3 ? `rgb(${BOOST_RGB[blv]})` : "#cfe6ff";
      g.lineWidth = 1.5 + hash2(i, 6) * 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - dx * len, y - dy * len);
      g.stroke();
    }
    g.restore();
  }
  const cx = W / 2, y = H - 196;
  panel(g, cx - 210, y, 420, 58, "140,220,255", 0.78);
  outlined(g, `${Math.round(c.sp * 220)}`, cx - 142, y + 31, 34, c.boostK > 0.3 ? BOOST_CSS[blv] : "#fff", "right");
  if (c.ign > 0.24) outlined(g, "시동 거는 중…", cx, y - 40, 24, "#ffe27a");
  if (c.art) drawArtGauge(G, g, c, cx, y - 24);
  else if (c.drifting || c.charge > 0.05) {
    const lv = c.charge >= 3.4 ? 3 : c.charge >= 2.2 ? 2 : c.charge >= 1 ? 1 : 0;
    const bw2 = 300, bx2 = cx - bw2 / 2, by2 = y - 20;
    g.fillStyle = "rgba(0,0,0,.55)";
    g.fillRect(bx2 - 2, by2 - 2, bw2 + 4, 14);
    g.fillStyle = lv ? `rgb(${BOOST_RGB[lv - 1]})` : "#e8e4ff";
    g.fillRect(bx2, by2, bw2 * clamp(c.charge / 3.9, 0, 1), 10);
    g.fillStyle = "rgba(255,255,255,.7)";
    for (const m of [1, 2.2, 3.4]) g.fillRect(bx2 + (bw2 * m) / 3.9 - 1, by2 - 2, 2, 14);
    txt(g, ["드리프트!", "부스트 충전", "슈퍼 부스트 충전", "울트라 부스트 충전"][lv], cx, by2 - 14, 17, lv ? BOOST_CSS[lv - 1] : "#e8e4ff", "center", 900);
  }
  txt(g, "km/h", cx - 134, y + 38, 15, "#bfeaff", "left", 800);
  const bx = cx - 62, bw = 150, hp = clamp(c.hp / c.maxHp, 0, 1);
  txt(g, "차 상태", bx, y + 14, 13, "#bfeaff", "left", 800);
  g.fillStyle = "rgba(0,0,0,.55)";
  g.fillRect(bx, y + 26, bw, 12);
  g.fillStyle = hp > 0.5 ? "#7ae8ff" : hp > 0.25 ? "#ffcc55" : `rgb(255,${Math.round(90 + 50 * Math.sin(G.t * 12))},80)`;
  g.fillRect(bx, y + 26, bw * hp, 12);
  txt(g, `로드킬 ${c.kills}`, cx + 160, y + 31, 18, "#ffe27a", "center", 900);
  outlined(g, "E 내리기  ·  W S 가속·후진  ·  A D 핸들  ·  Space 핸드브레이크로 드리프트 → 부스트", cx, y + 76, 15, "#d8d2ff");
  drawArtList(g, c);
}

// 모으는 중인 기술의 이름과 충전 막대예요. 1·2·3단계마다 색이 바뀌어요.
function drawArtGauge(G: Game, g: G, c: Car, cx: number, by: number) {
  const d = artDef(c.art as ArtId);
  const bw = 340, bx = cx - bw / 2, total = d.lv[2] * 1.06;
  const k = clamp(c.artT / total, 0, 1);
  const lv = c.artLv;
  const rgb = lv ? BOOST_RGB[lv - 1] : "232,228,255";
  const css = lv ? BOOST_CSS[lv - 1] : "#e8e4ff";
  const pulse = lv === 3 ? 0.65 + 0.35 * Math.sin(G.t * 26) : 1;
  g.fillStyle = "rgba(0,0,0,.62)";
  g.fillRect(bx - 3, by - 3, bw + 6, 18);
  g.save();
  g.globalAlpha = pulse;
  g.fillStyle = `rgb(${rgb})`;
  g.fillRect(bx, by, bw * k, 12);
  g.restore();
  g.fillStyle = "rgba(255,255,255,.75)";
  for (const m of [d.lv[0], d.lv[1], d.lv[2]]) g.fillRect(bx + (bw * m) / total - 1, by - 3, 2, 18);
  const state = ["모으는 중…", "1단계", "2단계", "MAX! 지금 손을 떼요"][lv];
  txt(g, `${d.name}  ${state}`, cx, by - 16, lv === 3 ? 20 : 18, css, "center", 900);
}

// 왼쪽에 충전 기술 목록을 보여 줘요. 멈춰 있을 때만 설명까지 보이고, 달릴 때는 작고 흐리게 줄어요.
function drawArtList(g: G, c: Car) {
  const full = c.sp < 0.15 && (!c.art || artDef(c.art).stop);
  const x = 14, y = 168, w = full ? 236 : 188, row = full ? 46 : 23, head = full ? 38 : 28;
  g.save();
  if (!full) g.globalAlpha = 0.62;
  panel(g, x, y, w, head + 4 + row * ARTS.length, "140,220,255", 0.7);
  txt(g, "충전 기술", x + 14, y + (full ? 20 : 15), full ? 16 : 13, "#bfeaff", "left", 900);
  if (full) txt(g, "꾹 눌러 모으고, 떼면 발동", x + w - 12, y + 20, 12, "#9fc8e0", "right", 700);
  ARTS.forEach((a, i) => {
    const ry = y + head + i * row;
    const on = c.art === a.id;
    const wait = c.cool > 0 && !c.art;
    if (on) {
      g.fillStyle = "rgba(255,226,122,.2)";
      g.fillRect(x + 6, ry - 2, w - 12, row - 3);
    }
    const mid = full ? ry + 10 : ry + row / 2 - 2;
    txt(g, a.name, x + 14, mid, full ? 16 : 13, on ? "#ffe27a" : wait ? "#8f9bb0" : "#fff", "left", 900);
    txt(g, a.keys, x + w - 12, mid, full ? 14 : 11.5, on ? "#ffe27a" : "#8fe9ff", "right", 900);
    if (full) txt(g, a.tip, x + 14, ry + 29, 11.5, on ? "#fff3c0" : "#aab6d0", "left", 700);
  });
  g.restore();
}

function stat(g: G, x: number, y: number, w: number, label: string, value: string, color = "#fff") {
  panel(g, x, y, w, 92, C.violet, 0.8);
  txt(g, label, x + w / 2, y + 28, 17, "#b9b0ff", "center", 700);
  txt(g, value, x + w / 2, y + 62, 32, color, "center", 900);
}

export function drawLitEnd(G: Game, g: G, t: number, win: boolean) {
  const w = G.world;
  g.fillStyle = win ? "rgba(20,14,50,.88)" : "rgba(18,2,14,.9)";
  g.fillRect(0, 0, W, H);
  if (win) {
    drawHeroPortrait(G, g, 230, 700, 520, t);
    const cx = 840;
    outlined(g, "10분을 버텼어요!", cx, 100, 58, "#ffe27a");
    txt(g, "빛과 그림자가 살아 움직인 한 판이었어요", cx, 156, 19, "#c9c2ff", "center", 700);
    stat(g, cx - 270, 210, 170, "버틴 시간", fmtTime(Math.min(w.time, WIN_TIME)), "#ffe27a");
    stat(g, cx - 85, 210, 170, "처치한 몬스터", `${w.hero.kills}마리`);
    stat(g, cx + 100, 210, 170, "도달 레벨", `Lv.${w.hero.lvl}`);
    txt(g, "이 판은 기록과 캐시에 반영되지 않아요", cx, 346, 16, "#9a92d8", "center", 700);
    btn(G, g, cx - 260, 400, 250, 62, "한 판 더", () => G.startLit(), true, 24);
    btn(G, g, cx + 10, 400, 250, 62, "타이틀로", () => G.toTitle(), false, 22);
    return;
  }
  const d = G.renderer.hero.down;
  const k = 3;
  const dw = d.width * k, dh = d.height * k;
  const ix = (W - dw) / 2, iy = 280;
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
  stat(g, W / 2 - 270, 100, 170, "버틴 시간", fmtTime(Math.min(w.time, WIN_TIME)), "#ffe27a");
  stat(g, W / 2 - 85, 100, 170, "처치한 몬스터", `${w.hero.kills}마리`);
  stat(g, W / 2 + 100, 100, 170, "도달 레벨", `Lv.${w.hero.lvl}`);
  txt(g, "이 판은 기록과 캐시에 반영되지 않아요", W / 2, 224, 16, "#9a92d8", "center", 700);
  btn(G, g, W / 2 - 250, 640, 240, 60, "한 판 더", () => G.startLit(), true, 24);
  btn(G, g, W / 2 + 10, 640, 240, 60, "타이틀로", () => G.toTitle(), false, 22);
}
