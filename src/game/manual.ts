import { ARTS, BACK_KMH, CAR_HP, EXIT_SPEED, KMH, REPLACE_T, ROCKET_KMH, TAP_TOP, type ArtId } from "./car";
import { FONT } from "./fx";
import type { Game } from "./index";
import { wrap } from "./market";
import { btn, outlined, panel, txt } from "./ui";
import { C, H, W } from "./util";

type G = CanvasRenderingContext2D;

const ART_TEXT: Record<ArtId, string> = {
  rocket: `제자리에서 타이어를 태우다가 시속 ${ROCKET_KMH.join("·")}km 로 발사해요.`,
  spin: "제자리에서 돌며 다가오는 작은 몬스터를 날리고, 끝에 충격파를 터뜨려요.",
  back: `거의 멈춰 있을 때 모으면 뒤로 시속 ${BACK_KMH.join("·")}km 로 발사해요.`,
  jump: "달리다 뛰어올라요. 떠 있는 동안은 무적이고, 내려앉으면 충격파가 나가요.",
  beam: "전조등을 모아 앞쪽 부채꼴을 쓸어요. 보스는 조금만 다쳐요.",
};

const KEY_COL = 160;
const LINE = 18;

// 키 모양 칸 하나를 그리고 너비를 돌려줘요.
function chip(g: G, x: number, y: number, label: string, gold = false) {
  g.font = `900 14px ${FONT}`;
  const w = Math.max(28, g.measureText(label).width + 18);
  g.beginPath();
  g.roundRect(x, y, w, 28, 8);
  g.fillStyle = gold ? "rgba(120,86,10,.9)" : "rgba(52,40,120,.92)";
  g.fill();
  g.strokeStyle = gold ? "rgba(255,226,122,.9)" : "rgba(190,170,255,.75)";
  g.lineWidth = 1.5;
  g.stroke();
  txt(g, label, x + w / 2, y + 15, 14, gold ? "#ffe9a8" : "#fff", "center", 900);
  return w;
}

// 왼쪽에 키 칸, 오른쪽에 제목과 설명을 그려요. 다음 줄이 시작할 y 를 돌려줘요.
function row(g: G, x: number, y: number, w: number, keys: string[], title: string, desc: string, gold = false) {
  let cx = x;
  for (const k of keys) {
    if (k === "+") { txt(g, "+", cx + 7, y + 15, 15, "#9fc8e0", "center", 900); cx += 15; continue; }
    cx += chip(g, cx, y, k, gold) + 4;
  }
  const tx = x + KEY_COL;
  txt(g, title, tx, y + 14, 18, gold ? "#ffe27a" : "#fff", "left", 900);
  const lines = wrap(g, desc, w - KEY_COL - 6, 14, 600);
  lines.forEach((l, i) => txt(g, l, tx, y + 38 + i * LINE, 14, "#cfc8ff", "left", 600));
  return y + 30 + lines.length * LINE + 14;
}

export function drawCarManual(G: Game, g: G) {
  g.fillStyle = "#070418";
  g.fillRect(0, 0, W, H);
  outlined(g, "자동차 설명서", 60, 62, 46, "#fff", "left");
  txt(g, "빛의 한 판에서만 나와요", 372, 68, 17, "#9fe8ff", "left", 700);
  btn(G, g, W - 220, 36, 160, 52, "닫기 (Esc)", () => { G.manualOpen = false; }, false, 20);

  const lx = 60, lw = 576, rx = 656, rw = 564, top = 112, ph = 478;
  panel(g, lx, top, lw, ph, C.cyan, 0.8);
  txt(g, "운전", lx + 30, 148, 22, "#9fe8ff", "left", 800);
  let y = 178;
  const w = lw - 60;
  y = row(g, lx + 30, y, w, ["F"], "타고 내리기", `차 가까이에서 F 를 눌러 타요. 시속 ${Math.round(EXIT_SPEED / KMH / 5) * 5}km 아래로 속도를 줄인 뒤 F 를 누르면 내려요.`);
  y = row(g, lx + 30, y, w, ["W", "S", "A", "D"], "달리기", "W 가속, S 브레이크(멈추면 후진), A D 핸들이에요.");
  y = row(g, lx + 30, y, w, ["Shift"], "핸드브레이크", "달리면서 A D 와 함께 누르면 옆으로 미끄러져요 (드리프트). 미끄러지는 동안 게이지가 차고, 끝나는 순간 부스트가 터져요.");
  y = row(g, lx + 30, y, w, ["마우스 왼쪽 연타"], "연타 가속", `누를 때마다 앞으로 확 밀리고, 많이 누르면 최고 속도가 최대 ${Math.round(TAP_TOP * 100)}% 올라요. 멈추면 천천히 식어요. 기술을 쓰는 중에도 늘 켜져 있어요.`, true);

  panel(g, rx, top, rw, ph, C.violet, 0.8);
  txt(g, "충전 기술", rx + 30, 148, 22, "#b9b0ff", "left", 800);
  txt(g, "꾹 눌러 모으고, 떼면 발동해요 (1단계 전에 떼면 취소)", rx + rw - 26, 150, 14, "#9a92d8", "right", 700);
  y = 178;
  for (const a of ARTS) {
    const keys = a.keys.split(" + ").flatMap((k, i) => (i ? ["+", k] : [k]));
    y = row(g, rx + 30, y, rw - 30, keys, a.name, ART_TEXT[a.id]);
  }

  panel(g, lx, 606, 1160, 94, C.gold, 0.8);
  const tips = [
    `타 있는 동안은 베기·패링을 못 쓰고, 몬스터가 때리면 차가 대신 맞아요 (차 체력 ${CAR_HP}). 체력이 0이 되면 폭발하고 ${REPLACE_T}초 뒤 가까이에 새 차가 와요.`,
    "빠르게 부딪히면 로드킬이에요. 작은 몬스터는 멀리 날아가며 다른 몬스터를 볼링처럼 쳐요.",
    "게임패드: X 로켓 · B 스핀 · R3 점프 · L3 하이빔 · RT 연타 가속 · A 핸드브레이크 · Y 타고 내리기",
  ];
  tips.forEach((t, i) => txt(g, t, lx + 30, 630 + i * 26, 15, i === 2 ? "#9fe8ff" : "#d8d2ff", "left", 600));
}
