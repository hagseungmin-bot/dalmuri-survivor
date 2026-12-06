import type { Game } from "./index";
import { isFull } from "./fullscreen";
import { FAST_MUL, GADGETS, swordById, type GadgetId } from "./shop";
import { bankChip, coinIcon } from "./market";
import { drawCarManual } from "./manual";
import { GAME_VER } from "./net";
import { TP, btn, drawHeroPortrait, outlined, panel, titleArt, txt } from "./ui";
import { C, H, W, drawGlow, fmtTime } from "./util";

type G = CanvasRenderingContext2D;

export function backdrop(G: Game, g: G, t: number, dim = 0.35) {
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
  txt(g, "은빛 엘프의 밤", x, 130, 24, "#b9b0ff", "left", 700);
  g.drawImage(titleArt(), x - 4 - TP, 90);
  txt(g, "소원이 기다리는 탑 꼭대기까지, 한 층마다 10분 밤을 버텨요", x, 396, 19, "#d8d2ff", "left", 500);
  bankChip(g, W - 40, 56, G.inv.bank);

  if (G.menu === "main") {
    btn(G, g, x, 416, 420, 66, "스토리 모드", () => G.openStart(), true, 28, { sub: "혼자서 탑 10층에 도전해요" });
    btn(G, g, x, 490, 420, 54, "멀티플레이", () => G.openMulti(), false, 23, { sub: "협동 · 경쟁 · 대전  ·  방 코드로 최대 4명" });
    btn(G, g, x, 552, 420, 54, "빛의 한 판", () => G.startLit(), false, 23, { sub: "10분 · 빛과 그림자를 계산해 그리는 2D 라이트 체험" });
    btn(G, g, x, 614, 420, 42, "설정", () => G.openSettings("title"), false, 19);
    if (G.best.floor > 0) txt(g, `스토리 최고 기록  ${G.best.floor}층 · ${fmtTime(G.best.time)} 생존 · ${G.best.kills}마리 처치`, x, 679, 16, "#ffe27a", "left", 700);
    txt(g, "Enter 또는 Space 로 스토리 모드를 시작해요", x, 703, 14, "#9a92d8", "left", 600);
  } else {
    const run = G.run;
    const info = run ? `${run.floor}층 · ${fmtTime(run.time)} 지점 · Lv.${run.lvl} · ${swordById(run.sword).name}` : "저장된 판이 없어요";
    btn(G, g, x, 430, 420, 78, "이어서 하기", () => G.continueRun(), !!run, 28, { disabled: !run, sub: info });
    const armed = G.isArmed("new");
    btn(G, g, x, 522, 420, 62, armed ? "한 번 더 누르면 새로 시작해요" : run ? "다시 하기" : "새로 시작", () => G.newRun(), !run, armed ? 20 : 24, {
      danger: armed,
      sub: armed ? "저장된 판은 사라져요" : run ? "1층부터 새로 시작해요" : "1층부터 탑을 올라요",
    });
    btn(G, g, x, 600, 420, 50, "뒤로", () => G.back(), false, 20);
    txt(g, run ? "Enter 이어서 하기  ·  N 다시 하기  ·  Esc 뒤로" : "Enter 새로 시작  ·  Esc 뒤로", x, 686, 15, "#9a92d8", "left", 600);
  }
  if (G.notice.t > 0) txt(g, G.notice.text, x, 660, 17, "#ffb0b8", "left", 800);
  txt(g, `v${GAME_VER}`, W - 24, H - 18, 14, "#8f88c8", "right", 700);
  if (G.loading) txt(g, "불러오는 중…", W / 2, H / 2, 30, "#fff", "center");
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

function toggle(G: Game, g: G, x: number, y: number, label: string, on: boolean, text: string, hint: string, click: () => void, warn = false) {
  txt(g, label, x, y, 20, "#e8e2ff", "left", 800);
  btn(G, g, x + 130, y - 20, 130, 40, text, click, on, 18);
  txt(g, hint, x + 280, y + 1, 15, warn ? "#ffb0b8" : "#9a92d8", "left", 600);
}

// 캐시로 한 번 사면 켜고 끌 수 있는 기능 한 칸이에요.
function gadgetCell(G: Game, g: G, x: number, id: GadgetId) {
  const gd = GADGETS.find((a) => a.id === id)!;
  const owned = G.owns(id);
  const on = G.gadgetOn(id);
  txt(g, gd.name, x, 652, 20, "#fff", "left", 900);
  if (owned) {
    const nw = g.measureText(gd.name).width;
    txt(g, "산 기능", x + nw + 10, 653, 14, "#9fffc4", "left", 800);
  }
  const m = G.gadgetMsg;
  if (m.id === id && m.t > 0) txt(g, m.text, x, 684, 15, m.ok ? "#9fffc4" : "#ffb0b8", "left", 800);
  else txt(g, gd.desc, x, 684, 14, "#9a92d8", "left", 600);
  const bx = x + 268, by = 646;
  if (owned) btn(G, g, bx, by, 132, 44, on ? "켜짐" : "꺼짐", () => G.toggleGadget(id), on, 19);
  else btn(G, g, bx, by, 132, 44, `구매 ${gd.price.toLocaleString("ko-KR")}`, () => G.buyGadget(id), G.inv.bank >= gd.price, 18);
}

function gadgetStrip(G: Game, g: G) {
  panel(g, 60, 626, 1160, 84, C.gold, 0.8);
  txt(g, "캐시로 사는 기능", 88, 652, 19, "#ffe27a", "left", 900);
  txt(g, "보유 캐시", 88, 684, 15, "#b9b0ff", "left", 700);
  const lw = g.measureText("보유 캐시").width;
  coinIcon(g, 88 + lw + 16, 684, 9);
  txt(g, G.inv.bank.toLocaleString("ko-KR"), 88 + lw + 32, 685, 20, "#ffe27a", "left", 900);
  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(318, 644, 1, 48);
  g.fillRect(764, 644, 1, 48);
  gadgetCell(G, g, 344, "fast");
  gadgetCell(G, g, 788, "calm");
}

function codeModal(G: Game, g: G) {
  g.fillStyle = "rgba(4,2,20,.8)";
  g.fillRect(0, 0, W, H);
  panel(g, W / 2 - 250, 210, 500, 276, C.violet, 0.96);
  txt(g, "코드 입력", W / 2, 252, 30, "#fff", "center", 900);
  txt(g, "키보드로 입력하고 Enter 를 눌러요", W / 2, 284, 15, "#b9b0ff", "center", 600);
  g.beginPath();
  g.roundRect(W / 2 - 190, 304, 380, 62, 14);
  g.fillStyle = "rgba(0,0,0,.55)";
  g.fill();
  g.strokeStyle = "rgba(190,170,255,.7)";
  g.lineWidth = 2;
  g.stroke();
  const caret = Math.floor(G.t * 2) % 2 ? "|" : " ";
  txt(g, G.codeText + caret, W / 2, 336, 34, "#ffe27a", "center", 900);
  if (G.codeMsg.t > 0 && !G.codeMsg.ok) txt(g, G.codeMsg.text, W / 2, 392, 17, "#ff9aac", "center", 800);
  btn(G, g, W / 2 - 190, 416, 184, 54, "확인", () => G.submitCode(), true, 22);
  btn(G, g, W / 2 + 6, 416, 184, 54, "취소", () => G.closeCode(), false, 22);
}

export function drawSettings(G: Game, g: G, t: number) {
  const fromTitle = G.settingsFrom === "title";
  if (fromTitle) backdrop(G, g, t, 0.62);
  else {
    g.fillStyle = "rgba(4,2,20,.9)";
    g.fillRect(0, 0, W, H);
  }
  const mx = G.mx, my = G.my;
  if (G.codeOpen || G.manualOpen) { G.mx = -999; G.my = -999; }
  outlined(g, "설정", 60, 62, 46, "#fff", "left");
  btn(G, g, W - 220, 36, 160, 52, "닫기 (Esc)", () => G.closeSettings(), false, 20);
  const s = G.settings;
  const lit = G.litRun && !fromTitle;
  const rows = 8 + (fromTitle ? 1 : 0) + (lit ? 1 : 0);
  const step = Math.floor(352 / (rows - 1));
  const hintY = 198 + 352 + 36;
  const ph = 500;
  panel(g, 60, 112, 640, ph, C.violet, 0.8);
  txt(g, "소리와 화면", 90, 148, 22, "#b9b0ff", "left", 800);
  let y = 198;
  const next = () => (y += step) - step;
  stepper(G, g, 90, next(), "음악", s.music, `${Math.round(s.music * 100)}%`, () => G.setVol("music", -0.1), () => G.setVol("music", 0.1));
  stepper(G, g, 90, next(), "효과음", s.sfx, `${Math.round(s.sfx * 100)}%`, () => G.setVol("sfx", -0.1), () => G.setVol("sfx", 0.1));
  toggle(G, g, 90, next(), "소리", !G.snd.muted, G.snd.muted ? "꺼짐" : "켜짐", "음악과 효과음을 한꺼번에 껐다 켜요", () => G.toggleMute());
  stepper(G, g, 90, next(), "화질", (s.quality + 1) / 3, ["낮음", "보통", "높음"][s.quality], () => G.setQuality(-1), () => G.setQuality(1));
  toggle(G, g, 90, next(), "패드 진동", s.rumble, s.rumble ? "켜짐" : "꺼짐", "게임패드가 맞을 때 떨려요", () => G.toggleRumble());
  const full = isFull();
  const noFull = G.fullMsg.t > 0;
  toggle(G, g, 90, next(), "전체화면", full, full ? "켜짐" : "꺼짐", noFull ? G.fullMsg.text : "화면을 꽉 채워요", () => G.toggleFull(), noFull);
  const cy = next();
  txt(g, "코드 입력", 90, cy, 20, "#e8e2ff", "left", 800);
  btn(G, g, 220, cy - 20, 130, 40, "입력하기", () => G.openCode(), false, 18);
  txt(g, "알고 있는 코드를 넣어요", 370, cy + 1, 15, "#9a92d8", "left", 600);
  if (fromTitle) {
    const sy = next();
    txt(g, "이야기", 90, sy, 20, "#e8e2ff", "left", 800);
    btn(G, g, 220, sy - 20, 130, 40, "다시 보기", () => G.replayStory(), false, 18);
    txt(g, "처음에 나온 오프닝을 다시 봐요", 370, sy + 1, 15, "#9a92d8", "left", 600);
  }
  const my2 = next();
  txt(g, "자동차", 90, my2, 20, "#e8e2ff", "left", 800);
  btn(G, g, 220, my2 - 20, 130, 40, "설명서 보기", () => { G.manualOpen = true; }, false, 18);
  txt(g, "빛의 한 판에서 타는 자동차 조작과 기술", 370, my2 + 1, 15, "#9a92d8", "left", 600);
  if (lit) {
    const ly = next();
    const can = !!G.light?.ok;
    txt(g, "빛 효과", 90, ly, 20, "#e8e2ff", "left", 800);
    btn(G, g, 220, ly - 20, 130, 40, !can ? "못 써요" : G.litOn ? "켜짐" : "꺼짐", () => G.toggleLit(), can && G.litOn, 18, { disabled: !can });
    const view = ["완성 화면", "빛만 보기", "그림자 지도", "표면 방향"][G.light?.view ?? 0];
    btn(G, g, 364, ly - 20, 150, 40, view, () => G.cycleLitView(), false, 17, { disabled: !can || !G.litOn });
    txt(g, can ? "누르면 보기가 바뀌어요" : "이 컴퓨터에서는 쓸 수 없어요", 530, ly + 1, 15, "#9a92d8", "left", 600);
  }
  if (G.codeMsg.t > 0 && G.codeMsg.ok) txt(g, G.codeMsg.text, 90, hintY, 16, "#9fffc4", "left", 800);
  else txt(g, "화면이 버벅이면 화질을 낮춰 보세요", 90, hintY, 15, "#9a92d8", "left", 600);

  panel(g, 730, 112, 490, ph, C.cyan, 0.8);
  txt(g, "조작법", 760, 148, 22, "#9fe8ff", "left", 800);
  const keys: [string, string][] = [
    ["이동", "W A S D · 방향키"],
    ["베기", "마우스 왼쪽"],
    ["패링", "마우스 오른쪽"],
    ["대시", "Shift"],
    ["채집 · 상인 · 자동차", "F (재료는 꾹 누르기)"],
    ["회복약 · 달빛 폭탄", "1 · 2"],
    ["가방 · 작업대", "B"],
    ["일시정지", "Esc"],
    ["패드", "X 베기 · B 패링 · Y 채집"],
  ];
  keys.forEach(([a, b], i) => {
    txt(g, a, 760, 190 + i * 31, 17, "#b9b0ff", "left", 700);
    txt(g, b, 1190, 190 + i * 31, 17, "#fff", "right", 800);
  });
  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(760, 468, 430, 1);
  txt(g, `전체화면 · 소리 · 진동 · ${FAST_MUL}배속은 설정에서만 바꿔요`, 760, 496, 16, "#9fe8ff", "left", 700);
  txt(g, "자동차 조작은 왼쪽의 '설명서 보기'에서 봐요", 760, 524, 16, "#9fe8ff", "left", 700);
  txt(g, "패링하면 방패가, 적을 베면 칼이 닳아요", 760, 552, 16, "#ffe27a", "left", 700);
  txt(g, "부서지면 작업대에서 만들거나 고쳐요", 760, 578, 16, "#d8d2ff", "left", 600);
  gadgetStrip(G, g);
  txt(g, G.settingsFrom === "pause" ? "닫으면 일시정지 화면으로 돌아가요" : "닫으면 타이틀로 돌아가요", W - 240, 62, 15, "#9a92d8", "right", 600);
  G.mx = mx;
  G.my = my;
  if (G.codeOpen) codeModal(G, g);
  else if (G.manualOpen) drawCarManual(G, g);
}
