import type { Game } from "./index";
import { swordById } from "./shop";
import { TP, btn, drawHeroPortrait, outlined, panel, titleArt, txt } from "./ui";
import { C, H, W, drawGlow, fmtTime } from "./util";

type G = CanvasRenderingContext2D;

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
  txt(g, "몰려오는 괴물을 마법으로 쓸어버리며 10분 동안 밤을 버텨요", x, 400, 19, "#d8d2ff", "left", 500);

  if (G.menu === "main") {
    btn(G, g, x, 436, 420, 68, "게임 시작", () => G.openStart(), true, 30);
    btn(G, g, x, 520, 420, 58, "설정", () => G.openSettings("title"), false, 22);
    if (G.best.time > 0) txt(g, `최고 기록  ${fmtTime(G.best.time)} 생존 · ${G.best.kills}마리 처치`, x, 628, 17, "#ffe27a", "left", 700);
    txt(g, "Enter 또는 Space 로도 시작해요", x, 686, 15, "#9a92d8", "left", 600);
  } else {
    const run = G.run;
    const info = run ? `${fmtTime(run.time)} 지점 · Lv.${run.lvl} · ${swordById(run.sword).name}` : "저장된 판이 없어요";
    btn(G, g, x, 430, 420, 78, "이어서 하기", () => G.continueRun(), !!run, 28, { disabled: !run, sub: info });
    const armed = G.isArmed("new");
    btn(G, g, x, 522, 420, 62, armed ? "한 번 더 누르면 새로 시작해요" : "다시 하기", () => G.newRun(), false, armed ? 20 : 24, {
      danger: armed,
      sub: armed ? "저장된 판은 사라져요" : run ? "처음부터 새로 시작해요" : undefined,
    });
    btn(G, g, x, 600, 420, 50, "뒤로", () => G.back(), false, 20);
    txt(g, run ? "Enter 이어서 하기  ·  N 다시 하기  ·  Esc 뒤로" : "Enter 다시 하기  ·  Esc 뒤로", x, 686, 15, "#9a92d8", "left", 600);
  }
  if (G.notice.t > 0) txt(g, G.notice.text, x, 660, 17, "#ffb0b8", "left", 800);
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

function toggle(G: Game, g: G, x: number, y: number, label: string, on: boolean, text: string, hint: string, click: () => void) {
  txt(g, label, x, y, 20, "#e8e2ff", "left", 800);
  btn(G, g, x + 130, y - 20, 130, 40, text, click, on, 18);
  txt(g, hint, x + 280, y + 1, 15, "#9a92d8", "left", 600);
}

export function drawSettings(G: Game, g: G, t: number) {
  if (G.settingsFrom === "title") backdrop(G, g, t, 0.62);
  else {
    g.fillStyle = "rgba(4,2,20,.9)";
    g.fillRect(0, 0, W, H);
  }
  outlined(g, "설정", 60, 62, 46, "#fff", "left");
  btn(G, g, W - 220, 36, 160, 52, "닫기 (Esc)", () => G.closeSettings(), false, 20);
  const s = G.settings;
  const rows = G.downloadUrl ? 7 : 6;
  const hintY = 206 + (rows - 1) * 58 + 52;
  const ph = hintY + 26 - 112;
  panel(g, 60, 112, 640, ph, C.violet, 0.8);
  txt(g, "소리와 화면", 90, 148, 22, "#b9b0ff", "left", 800);
  let y = 206;
  const next = () => (y += 58) - 58;
  stepper(G, g, 90, next(), "음악", s.music, `${Math.round(s.music * 100)}%`, () => G.setVol("music", -0.1), () => G.setVol("music", 0.1));
  stepper(G, g, 90, next(), "효과음", s.sfx, `${Math.round(s.sfx * 100)}%`, () => G.setVol("sfx", -0.1), () => G.setVol("sfx", 0.1));
  toggle(G, g, 90, next(), "소리", !G.snd.muted, G.snd.muted ? "꺼짐" : "켜짐", "M 으로도 끄고 켜요", () => G.toggleMute());
  stepper(G, g, 90, next(), "화질", (s.quality + 1) / 3, ["낮음", "보통", "높음"][s.quality], () => G.setQuality(-1), () => G.setQuality(1));
  toggle(G, g, 90, next(), "패드 진동", s.rumble, s.rumble ? "켜짐" : "꺼짐", "V 로도 바꿔요", () => G.toggleRumble());
  const full = !!document.fullscreenElement;
  toggle(G, g, 90, next(), "전체화면", full, full ? "켜짐" : "꺼짐", "F 로도 바꿔요", () => G.toggleFull());
  if (G.downloadUrl) {
    txt(g, "내 PC에 저장", 90, y, 20, "#e8e2ff", "left", 800);
    btn(G, g, 236, y - 20, 160, 40, "내려받기", () => G.download(), false, 18);
    txt(g, "인터넷 없이도 하는 실행 파일이에요", 416, y + 1, 15, "#9a92d8", "left", 600);
  }
  txt(g, "화면이 버벅이면 화질을 낮춰 보세요", 90, hintY, 15, "#9a92d8", "left", 600);

  panel(g, 730, 112, 490, ph, C.cyan, 0.8);
  txt(g, "조작법", 760, 148, 22, "#9fe8ff", "left", 800);
  const keys: [string, string][] = [
    ["이동", "W A S D · 방향키"],
    ["대시", "Space · Shift"],
    ["베기", "마우스 왼쪽 · J"],
    ["패링", "마우스 오른쪽 · Q"],
    ["버섯 채집", "E"],
    ["일시정지", "Esc"],
    ["전체화면 · 소리 · 진동", "F · M · V"],
    ["패드", "X 베기 · B 패링 · Y 채집"],
  ];
  keys.forEach(([a, b], i) => {
    txt(g, a, 760, 190 + i * 36, 17, "#b9b0ff", "left", 700);
    txt(g, b, 1190, 190 + i * 36, 17, "#fff", "right", 800);
  });
  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(760, 490, 430, 1);
  txt(g, "칼은 보스를 쓰러뜨리면 새로 골라요", 760, 520, 16, "#ffe27a", "left", 700);
  txt(g, "버섯에서도 아주 가끔 나와요", 760, 548, 16, "#d8d2ff", "left", 600);
  txt(g, G.settingsFrom === "pause" ? "닫으면 일시정지 화면으로 돌아가요" : "닫으면 타이틀로 돌아가요", 1220, 670, 15, "#9a92d8", "right", 600);
}
