import type { Game } from "./index";
import { btn, drawHeroPortrait, outlined, panel, txt } from "./ui";
import { C, H, TAU, W, clamp, drawGlow, fmtTime } from "./util";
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
  txt(g, "10분을 버텨 보세요  ·  L 빛 켜고 끄기  ·  K 보기 바꾸기", 0, 104, 19, "#c9c2ff", "center", 700);
  g.restore();
}

// 빛의 한 판 화면 오른쪽 위 작은 안내예요.
export function drawLitHud(G: Game, g: G) {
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
