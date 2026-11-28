import { drawSpirit } from "./art_npc";
import type { Game } from "./index";
import { swordById } from "./shop";
import { swordIcon, drawHeroPortrait, outlined, panel, txt, btn } from "./ui";
import { C, H, W, clamp, drawGlow, hash2, lerp } from "./util";

type G = CanvasRenderingContext2D;

export type StoryKind = "intro" | "ending";
export interface StoryState { kind: StoryKind; i: number; t: number; after: "run" | "settings" | "win" | "mpend" }
type Art = "moon" | "tower" | "hero" | "spirit" | "top" | "wish";
interface Slide { lines: string[]; art: Art }

export const STORY: Record<StoryKind, Slide[]> = {
  intro: [
    { art: "moon", lines: ["달무리가 뜨는 밤,", "하늘 끝까지 닿는 탑이 모습을 드러냈어요."] },
    { art: "tower", lines: ["탑의 꼭대기에 오르면", "단 하나의 소원을 이룰 수 있다고 해요."] },
    { art: "hero", lines: ["은빛 엘프는 마음속 소원 하나를 품고", "첫 번째 계단에 발을 올려요."] },
    { art: "spirit", lines: ["한 층마다 밤은 길고 괴물은 더 강해지지만,", "빛의 정령이 곁에서 힘을 빌려줄 거예요."] },
  ],
  ending: [
    { art: "top", lines: ["마지막 계단 끝,", "달무리가 가장 환하게 빛나는 탑의 꼭대기에 닿았어요."] },
    { art: "top", lines: ["은빛 엘프는 가만히 눈을 감고", "오래 품어 온 소원을 속삭여요."] },
    { art: "wish", lines: ["그녀의 소원이 빛으로 번져요…"] },
  ],
};

const ease = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);

export const slideReveal = (kind: StoryKind, i: number) => 0.35 + (STORY[kind][i].lines.length - 1) * 0.7 + 0.7;

export function sky(g: G, t: number, top = "#06031a", bottom = "#2b1566") {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, top);
  gr.addColorStop(1, bottom);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 1, 7) * W;
    const y = hash2(i, 2, 7) * H * 0.82;
    const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.8 + hash2(i, 3, 7) * 2) + i));
    g.fillStyle = `rgba(255,255,255,${a * (0.4 + hash2(i, 4, 7) * 0.6)})`;
    const s = 1 + hash2(i, 5, 7) * 1.8;
    g.fillRect(x, y, s, s);
  }
}

export function moon(g: G, x: number, y: number, r: number, t: number, glowK = 1) {
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.violet, x, y, r * 4.2, 0.4 * glowK);
  drawGlow(g, C.cyan, x, y, r * 2.6, 0.18 * glowK);
  g.globalCompositeOperation = "source-over";
  for (const [k, a] of [[1.9, 0.5], [2.6, 0.3], [3.4, 0.16]] as const) {
    g.strokeStyle = `rgba(216,206,255,${a * (0.8 + 0.2 * Math.sin(t * 1.4 + k))})`;
    g.lineWidth = 3 - k * 0.5;
    g.beginPath();
    g.arc(x, y, r * k, 0, Math.PI * 2);
    g.stroke();
  }
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  gr.addColorStop(0, "#ffffff");
  gr.addColorStop(1, "#d9d0ff");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(150,130,210,.35)";
  for (const [dx, dy, rr] of [[-0.3, 0.2, 0.2], [0.25, -0.25, 0.14], [0.2, 0.35, 0.1]] as const) {
    g.beginPath();
    g.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
    g.fill();
  }
}

export function tower(g: G, cx: number, base: number, top: number, t: number) {
  const bw = 120, tw = 44;
  const body = g.createLinearGradient(cx - bw, 0, cx + bw, 0);
  body.addColorStop(0, "#150a38");
  body.addColorStop(0.5, "#33206e");
  body.addColorStop(1, "#150a38");
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(cx - bw, base);
  g.lineTo(cx - tw, top + 40);
  g.lineTo(cx - tw * 0.7, top + 20);
  g.lineTo(cx, top - 20);
  g.lineTo(cx + tw * 0.7, top + 20);
  g.lineTo(cx + tw, top + 40);
  g.lineTo(cx + bw, base);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(190,170,255,.35)";
  g.lineWidth = 2;
  g.stroke();
  for (let i = 0; i < 9; i++) {
    const p = (i + 0.5) / 9;
    const y = lerp(base - 30, top + 70, p);
    const half = lerp(bw, tw, p) * 0.5;
    for (const s of [-1, 0, 1]) {
      if (s !== 0 && p > 0.7) continue;
      const on = 0.5 + 0.5 * Math.sin(t * 1.2 + i * 1.7 + s);
      g.fillStyle = `rgba(255,214,120,${0.25 + on * 0.6})`;
      g.fillRect(cx + s * half * 0.6 - 4, y - 7, 8, 14);
    }
  }
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.gold, cx, top - 20, 90, 0.6 + 0.2 * Math.sin(t * 2));
  g.globalCompositeOperation = "source-over";
}

export function ground(g: G) {
  const gr = g.createLinearGradient(0, H - 130, 0, H);
  gr.addColorStop(0, "rgba(10,5,30,0)");
  gr.addColorStop(0.5, "rgba(10,5,30,.8)");
  gr.addColorStop(1, "#05020f");
  g.fillStyle = gr;
  g.fillRect(0, H - 130, W, 130);
}

function artScene(G: Game, g: G, art: Art, t: number, p: number) {
  const ux = G.ufx;
  switch (art) {
    case "moon":
      sky(g, t);
      moon(g, W / 2, 250 - ease(p) * 20, 92, t);
      ground(g);
      break;
    case "tower":
      sky(g, t);
      moon(g, W * 0.7, 190, 64, t, 0.8);
      tower(g, W * 0.36, H + 10, 40 + (1 - ease(p)) * 60, t);
      ground(g);
      break;
    case "hero":
      sky(g, t);
      moon(g, W * 0.76, 170, 58, t, 0.8);
      tower(g, W * 0.7, H + 10, 70, t);
      ground(g);
      drawHeroPortrait(G, g, 330, 640, 520, t);
      break;
    case "spirit":
      sky(g, t);
      moon(g, W * 0.78, 160, 54, t, 0.7);
      ground(g);
      drawHeroPortrait(G, g, 300, 650, 540, t);
      drawSpirit(g, 520 + Math.sin(t * 1.3) * 18, 250 + Math.cos(t * 1.1) * 12, t, 1.25);
      break;
    case "top": {
      sky(g, t, "#0a0524", "#3a2080");
      moon(g, W / 2, 190, 110, t, 1.2);
      const gr = g.createLinearGradient(0, H - 190, 0, H);
      gr.addColorStop(0, "#2a1a62");
      gr.addColorStop(1, "#0a0524");
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(W / 2, H - 50, 520, 120, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(200,180,255,.5)";
      g.lineWidth = 2;
      g.stroke();
      drawHeroPortrait(G, g, W / 2, H - 100, 400, t);
      break;
    }
    case "wish": {
      sky(g, t, "#0a0524", "#3a2080");
      moon(g, W / 2, 190, 110, t, 1.3);
      drawHeroPortrait(G, g, W / 2, H - 100, 400, t);
      const k = ease(p);
      g.globalCompositeOperation = "lighter";
      drawGlow(g, C.white, W / 2, H * 0.45, 200 + k * 1500, 0.35 + k * 0.65);
      drawGlow(g, C.gold, W / 2, H * 0.45, 100 + k * 900, 0.4 + k * 0.4);
      g.globalCompositeOperation = "source-over";
      break;
    }
  }
  ux.drawAdd(g);
}

export function drawStory(G: Game, g: G, t: number) {
  const st = G.story!;
  const slide = STORY[st.kind][st.i];
  const slideT = st.t;
  artScene(G, g, slide.art, t, slideT / 3);
  const band = g.createLinearGradient(0, H - 290, 0, H);
  band.addColorStop(0, "rgba(2,1,14,0)");
  band.addColorStop(0.45, "rgba(2,1,14,.55)");
  band.addColorStop(1, "rgba(2,1,14,.74)");
  g.fillStyle = band;
  g.fillRect(0, H - 290, W, 290);
  slide.lines.forEach((ln, i) => {
    const a = clamp((slideT - 0.35 - i * 0.7) / 0.7, 0, 1);
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    outlined(g, ln, W / 2, H - 168 + i * 54 + (1 - a) * 12, slide.lines.length > 1 ? 30 : 38, "#fff");
    g.restore();
  });
  const n = STORY[st.kind].length;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i === st.i ? "#ffe27a" : "rgba(255,255,255,.3)";
    g.beginPath();
    g.arc(W / 2 + (i - (n - 1) / 2) * 24, H - 54, i === st.i ? 6 : 4.5, 0, Math.PI * 2);
    g.fill();
  }
  txt(g, "Enter · 클릭으로 넘기기   Esc 건너뛰기", W - 24, H - 24, 15, "#c9c2ff", "right", 600);
  if (st.kind === "intro" && st.i === 0) outlined(g, "달무리 서바이버", W / 2, 70, 34, "#d8d2ff");
}

export const BLESS_TIME = 1.9;

export function drawBless(G: Game, g: G, t: number) {
  const b = G.blessT;
  const dark = ease(b / 0.5) * 0.82;
  g.fillStyle = `rgba(4,2,20,${dark})`;
  g.fillRect(0, 0, W, H);

  g.save();
  g.globalAlpha = ease((b - 0.15) / 0.5);
  drawHeroPortrait(G, g, 214, 596, 470, t);
  g.restore();

  const p = clamp((b - 0.25) / 1.15, 0, 1);
  const e = ease(p);
  const sx = lerp(980, 392, e) + Math.sin(p * 7) * 46 * (1 - e);
  const sy = lerp(-60, 300, e);
  if (b > 0.25) {
    G.ufx.emit(sx + (Math.random() - 0.5) * 16, sy + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 40, 30 + Math.random() * 50, 0.8, 3 + Math.random() * 3, Math.random() < 0.5 ? C.gold : C.white, 1, 0);
    drawSpirit(g, sx, sy, t, 1.15, ease((b - 0.25) / 0.3));
  }
  if (b >= 1.4 && !G.blessBurst) {
    G.blessBurst = true;
    G.ufx.ring(392, 300, 20, 360, 0.8, C.gold, 7);
    G.ufx.ring(392, 300, 10, 240, 0.6, C.white, 5);
    G.ufx.burst(392, 300, C.gold, 46, 460, 0.9, 5);
    G.ufx.burst(392, 300, C.white, 18, 360, 0.6, 3, true);
    G.snd.play("level");
  }
  G.ufx.drawAdd(g);

  const tp = clamp((b - 1.35) / 0.4, 0, 1);
  if (tp > 0) {
    g.save();
    g.globalAlpha = tp * clamp((BLESS_TIME - b) / 0.25 + 0.4, 0, 1);
    g.translate(830, 300);
    const sc = 1 + (1 - ease(tp)) * 0.3;
    g.scale(sc, sc);
    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.gold, 0, 0, 340, 0.5);
    g.globalCompositeOperation = "source-over";
    outlined(g, "정령의 축복", 0, 0, 88, "#fff3c0");
    txt(g, "빛의 정령이 새로운 힘을 내려 줘요", 0, 70, 24, "#ffe9a8", "center", 700);
    g.restore();
  }
}

export interface ClearInfo {
  floor: number;
  kills: number;
  lvl: number;
  sword: string;
  cash: number;
  time: number;
  bonus: number;
  total: number;
  next: number;
}

export function drawClear(G: Game, g: G, t: number) {
  const c = G.clear!;
  const sw = swordById(c.sword);
  g.fillStyle = "rgba(10,6,34,.86)";
  g.fillRect(0, 0, W, H);
  drawHeroPortrait(G, g, 230, 700, 520, t);
  const cx = 840;
  outlined(g, `${c.floor}층 클리어!`, cx, 84, 66, "#ffe27a");
  txt(g, "밤을 버텨냈어요. 체력이 가득 차서 다음 층으로 올라가요", cx, 138, 18, "#c9c2ff", "center", 700);
  panel(g, cx - 270, 168, 540, 332, C.violet, 0.8);
  const row = (l: string, v: string, y: number, col = "#fff") => {
    txt(g, l, cx - 230, y, 20, "#b9b0ff", "left", 700);
    txt(g, v, cx + 230, y, 24, col, "right", 900);
  };
  row("처치한 몬스터", `${c.kills}마리`, 208);
  row("도달 레벨", `Lv.${c.lvl}`, 252);
  row("쓰고 있는 칼", sw.name, 296, `rgb(${sw.rgb})`);
  swordIcon(g, sw, cx - 36, 296, 40, t);
  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(cx - 230, 326, 460, 1);
  txt(g, "이번 층에서 번 캐시", cx - 230, 354, 18, "#ffe27a", "left", 800);
  txt(g, `+${c.total}`, cx + 230, 354, 32, "#ffe27a", "right", 900);
  txt(g, `모은 금화 ${c.cash}  ·  생존 ${c.time}  ·  ${c.floor}층 보너스 ${c.bonus}`, cx - 230, 398, 16, "#d8d2ff", "left", 600);
  txt(g, "무기 상인에게 칼을, 마법 상인에게 패시브를 살 때 써요", cx - 230, 426, 15, "#9a92d8", "left", 600);
  txt(g, `다음은 ${c.next}층  ·  몬스터가 더 강해져요 (체력 +25%)`, cx, 468, 17, "#ffb0b8", "center", 800);
  const mp = G.mp;
  if (mp && mp.mode === "race") {
    const rk = mp.raceRank();
    btn(G, g, cx - 270, 530, 330, 66, `${c.next}층으로 (Enter)`, () => G.nextFloorGo(), true, 26);
    btn(G, g, cx + 76, 530, 194, 66, "나가기", () => G.mpLeave(), false, 21);
    txt(g, `지금 ${rk.total}명 중 ${rk.rank}위  ·  각자 올라가요, 서로 기다리지 않아요`, cx, 626, 17, "#9fe8ff", "center", 800);
    return;
  }
  if (mp) {
    const r = mp.readyInfo();
    btn(G, g, cx - 270, 530, 330, 66, r.me ? "기다리는 중…" : `${c.next}층 준비 (Enter)`, () => G.nextFloorGo(), !r.me, 25, { disabled: r.me });
    btn(G, g, cx + 76, 530, 194, 66, "나가기", () => G.mpLeave(), false, 21);
    txt(g, `준비 ${r.n}/${r.total}  ·  모두 준비하면 같이 올라가요`, cx, 622, 17, "#9fe8ff", "center", 800);
    txt(g, mp.players.map((p) => `${mp.ready.has(p.slot) ? "✓" : "·"} ${p.name}`).join("   "), cx, 650, 15, "#c9c2ff", "center", 700);
    return;
  }
  btn(G, g, cx - 270, 530, 330, 66, `${c.next}층으로 (Enter)`, () => G.nextFloorGo(), true, 26);
  btn(G, g, cx + 76, 530, 194, 66, "타이틀로", () => G.toTitle(), false, 21);
  txt(g, "타이틀로 나가도 '이어서 하기'로 다음 층부터 이어 할 수 있어요", cx, 630, 15, "#9a92d8", "center", 600);
}

export function drawFloorIntro(g: G, floor: number, left: number, total: number, hpUp: number) {
  const a = clamp(left / 0.7, 0, 1) * clamp((total - left) / 0.45, 0, 1);
  if (a <= 0) return;
  g.save();
  g.globalAlpha = a;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.violet, W / 2, 132, 420, 0.45);
  g.globalCompositeOperation = "source-over";
  const sc = 1 + (1 - clamp((total - left) / 0.5, 0, 1)) * 0.2;
  g.translate(W / 2, 132);
  g.scale(sc, sc);
  outlined(g, `${floor}층`, 0, 0, 104, "#fff");
  txt(g, FLOOR_LINES[floor - 1] || "", 0, 70, 26, "#d8d2ff", "center", 800);
  if (hpUp > 0) txt(g, `몬스터 체력이 1층보다 ${hpUp}% 높아요`, 0, 108, 19, "#ffb0b8", "center", 800);
  g.restore();
}

export const FLOOR_LINES = [
  "첫 번째 계단", "밤이 조금 더 깊어져요", "바람이 차가워져요", "달빛이 흔들려요", "탑의 한가운데예요",
  "괴물들이 거세게 몰려와요", "별빛마저 숨죽였어요", "꼭대기가 멀지 않았어요", "마지막 어둠이 내려앉아요", "소원이 기다리는 마지막 층",
];

