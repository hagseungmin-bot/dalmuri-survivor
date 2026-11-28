import type { Game } from "./index";
import { backdrop } from "./menu";
import { MODES, READY } from "./mp";
import { btn, outlined, panel, txt } from "./ui";
import { ALLY_RGB, C, H, TAU, W, clamp, fmtTime } from "./util";
import { DUEL_HP, DUEL_WINS, MAX_FLOOR, PARRY_CD, ZONE_START, inArena, zoneScale } from "./world";

type G = CanvasRenderingContext2D;

function dot(g: G, x: number, y: number, r: number, rgb: string, a = 1) {
  g.fillStyle = `rgba(${rgb},${a})`;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.7)";
  g.lineWidth = 2;
  g.stroke();
}

// 멀티플레이 입구: 이름을 적고 방을 만들거나 코드로 들어가요.
export function drawMpMenu(G: Game, g: G, t: number) {
  backdrop(G, g, t, 0.5);
  outlined(g, "멀티플레이", W / 2, 88, 54, "#fff");
  txt(g, "방 코드로 친구와 함께 해요  ·  최대 4명", W / 2, 134, 18, "#c9c2ff", "center", 700);
  panel(g, W / 2 - 340, 160, 680, 420, C.violet, 0.84);
  txt(g, "내 이름", W / 2 - 300, 196, 18, "#b9b0ff", "left", 800);
  G.nameField.place(G.canvas, W / 2 - 300, 212, 600, 54);
  btn(G, g, W / 2 - 300, 292, 600, 74, "방 만들기", () => G.mpCreate(), true, 28, { disabled: G.mpBusy });
  if (!G.mpJoin) {
    btn(G, g, W / 2 - 300, 382, 600, 60, "방 코드로 들어가기", () => G.mpOpenJoin(), false, 23, { disabled: G.mpBusy });
    G.codeField.hide();
  } else {
    txt(g, "친구가 알려 준 방 코드 5글자", W / 2 - 300, 408, 18, "#b9b0ff", "left", 800);
    G.codeField.place(G.canvas, W / 2 - 300, 428, 390, 60);
    btn(G, g, W / 2 + 110, 428, 190, 60, "들어가기", () => G.mpJoinNow(), true, 24, { disabled: G.mpBusy });
  }
  const m = G.mpMsg;
  if (G.mpBusy) txt(g, "연결하는 중이에요…", W / 2, 532, 20, "#9fe8ff", "center", 800);
  else if (m.t > 0 && m.text) txt(g, m.text, W / 2, 532, 19, m.ok ? "#9fe8ff" : "#ff9aaa", "center", 800);
  txt(g, "모두 같은 버전의 게임 파일이어야 해요", W / 2, 612, 16, "#9a92d8", "center", 600);
  btn(G, g, 56, H - 84, 170, 54, "뒤로", () => G.mpBack(), false, 21);
}

// 대기실: 방 코드, 모인 사람, 방식 고르기.
export function drawLobby(G: Game, g: G, t: number) {
  const m = G.mp;
  if (!m) return;
  const host = m.role === "host";
  backdrop(G, g, t, 0.5);
  outlined(g, "대기실", W / 2, 70, 48, "#fff");
  panel(g, W / 2 - 330, 106, 660, 96, C.gold, 0.84);
  txt(g, "방 코드", W / 2 - 296, 136, 16, "#b9b0ff", "left", 700);
  txt(g, m.code.split("").join(" "), W / 2 - 296, 178, 46, "#ffe27a", "left", 900);
  btn(G, g, W / 2 + 150, 128, 150, 52, "복사", () => G.mpCopy(), false, 20);

  panel(g, 70, 224, 560, 396, C.violet, 0.84);
  txt(g, `모인 사람  ${m.players.length}/4`, 98, 254, 20, "#d8d2ff", "left", 900);
  for (let i = 0; i < 4; i++) {
    const p = m.players.find((o) => o.slot === i);
    const y = 280 + i * 82;
    g.fillStyle = "rgba(255,255,255,.05)";
    g.beginPath();
    g.roundRect(94, y, 512, 70, 12);
    g.fill();
    if (!p) {
      txt(g, "빈 자리 · 친구를 기다려요", 130, y + 36, 19, "#6e66a0", "left", 700);
      continue;
    }
    dot(g, 128, y + 35, 14, ALLY_RGB[p.slot]);
    txt(g, p.name, 156, y + 36, 26, "#fff", "left", 900);
    if (p.slot === 0) txt(g, "방장", 590, y + 36, 17, "#ffe27a", "right", 900);
    if (p.slot === m.slot) txt(g, "나", p.slot === 0 ? 540 : 590, y + 36, 17, "#9fe8ff", "right", 900);
  }

  panel(g, 654, 224, 556, 396, C.violet, 0.84);
  txt(g, host ? "방식 고르기" : "방장이 고른 방식", 682, 254, 20, "#d8d2ff", "left", 900);
  if (host) {
    MODES.forEach((md, i) => {
      const on = m.mode === md.id;
      btn(G, g, 682, 278 + i * 64, 500, 54, md.name, () => m.setMode(md.id), on, 22, { disabled: !READY[md.id], sub: READY[md.id] ? undefined : "다음 업데이트에서 열려요" });
    });
  }
  const md = MODES.find((o) => o.id === m.mode)!;
  const ty = host ? 482 : 290;
  txt(g, md.name, 682, ty, 22, "#ffe27a", "left", 900);
  md.lines.forEach((l, i) => txt(g, `· ${l}`, 682, ty + 34 + i * 28, 16, "#d8d2ff", "left", 600));

  const n = G.mpMsg;
  if (n.t > 0 && n.text) txt(g, n.text, W / 2, 646, 18, n.ok ? "#9fe8ff" : "#ff9aaa", "center", 800);
  btn(G, g, 70, H - 84, 190, 54, host ? "방 닫기" : "나가기", () => G.mpLeave(), false, 21);
  if (host) btn(G, g, W - 70 - 330, H - 90, 330, 66, "시작", () => m.start(), true, 28);
  else txt(g, "방장이 시작하기를 기다려요", W - 70, H - 56, 20, "#c9c2ff", "right", 800);
}

// 판 안에서 구석에 보이는 동료 목록이에요.
export function drawParty(G: Game, g: G) {
  const w = G.world;
  let y = 62;
  for (const a of w.allies) {
    const rgb = ALLY_RGB[a.ci % ALLY_RGB.length];
    panel(g, W - 236, y, 222, 50, rgb, 0.78);
    dot(g, W - 216, y + 16, 7, rgb);
    txt(g, a.name, W - 202, y + 16, 16, "#fff", "left", 900);
    txt(g, `Lv.${a.lvl}`, W - 24, y + 16, 15, "#ffe27a", "right", 800);
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(W - 224, y + 31, 198, 10);
    if (a.down > 0) txt(g, `쓰러짐 · ${Math.ceil(a.down)}초 뒤 일어나요`, W - 125, y + 36, 12, "#ff9aaa", "center", 800);
    else {
      const hp = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
      g.fillStyle = hp < 0.3 ? "#ff5a6a" : "#ff7aa8";
      g.fillRect(W - 224, y + 31, 198 * hp, 10);
    }
    y += 56;
  }
}

// 경쟁 중 구석에 보이는 지금 순위예요.
function drawRacePanel(G: Game, g: G) {
  const m = G.mp;
  if (!m) return;
  const rows = m.raceView();
  const x = W - 262, y = 196;
  panel(g, x, y, 250, 38 + rows.length * 38, C.gold, 0.74);
  txt(g, "지금 순위", x + 14, y + 20, 15, "#ffe27a", "left", 900);
  rows.forEach((r, i) => {
    const yy = y + 38 + i * 38;
    const out = r.st === 1 || r.st === 3;
    if (r.slot === m.slot) {
      g.fillStyle = "rgba(255,226,122,.14)";
      g.fillRect(x + 6, yy - 2, 238, 36);
    }
    txt(g, r.st === 3 ? "-" : `${i + 1}`, x + 20, yy + 16, 17, "#ffe27a", "center", 900);
    dot(g, x + 42, yy + 9, 6, ALLY_RGB[r.slot % ALLY_RGB.length]);
    txt(g, m.nameOf(r.slot), x + 54, yy + 9, 15, out ? "#8a82b0" : "#fff", "left", 900);
    txt(g, `${r.st === 2 ? MAX_FLOOR : r.floor}층`, x + 236, yy + 9, 15, out ? "#8a82b0" : "#9fe8ff", "right", 900);
    const sub = r.st === 1 ? "쓰러졌어요" : r.st === 2 ? "탑을 정복했어요" : r.st === 3 ? "나갔어요" : `${fmtTime(r.time)} 버티는 중`;
    txt(g, sub, x + 54, yy + 26, 12, out ? "#7a7298" : "#c9c2ff", "left", 700);
  });
}

function drawLeaveAsk(G: Game, g: G) {
  if (!G.leaveAsk || G.scene !== "play") return;
  g.fillStyle = "rgba(4,2,20,.7)";
  g.fillRect(0, 0, W, H);
  panel(g, W / 2 - 300, 210, 600, 270, C.violet, 0.94);
  outlined(g, "게임에서 나갈까요?", W / 2, 262, 36, "#fff");
  txt(g, G.mp?.role === "host" ? "방장이 나가면 방이 닫히고 모두의 판이 끝나요" : "나가도 다른 사람들은 계속 해요", W / 2, 312, 18, "#ffb0b8", "center", 800);
  txt(g, G.mp?.mode === "duel" ? "대전 기록은 남지 않아요" : "이번 층에서 모은 금화는 받지 못해요", W / 2, 340, 16, "#c9c2ff", "center", 700);
  btn(G, g, W / 2 - 270, 384, 260, 62, "계속하기", () => { G.leaveAsk = false; }, true, 24);
  btn(G, g, W / 2 + 10, 384, 260, 62, "나가기", () => G.mpLeave(), false, 22, { danger: true });
}

// 판 안에서 덧그리는 것들이에요: 동료 목록(또는 경쟁 순위), 쓰러짐 안내, 나가기 묻기.
export function drawMpHud(G: Game, g: G) {
  const w = G.world;
  if (G.mp?.mode === "race") drawRacePanel(G, g);
  else {
    drawParty(G, g);
    if (w.down > 0 && w.state === "play") {
      outlined(g, `쓰러졌어요  ·  ${Math.ceil(w.down)}초 뒤 일어나요`, W / 2, 200, 30, "#ff9aaa");
      txt(g, "동료가 싸우는 동안 잠깐 쉬어요", W / 2, 234, 17, "#e8d8ff", "center", 700);
    }
  }
  drawLeaveAsk(G, g);
}

// 서로 대전 화면: 위쪽에 모두의 체력과 승리 수, 가운데에 카운트다운과 안내가 떠요.
export function drawDuelHud(G: Game, g: G, t: number) {
  const w = G.world;
  const d = w.duel;
  if (!d) return;
  const h = w.hero;
  const cards = [
    { slot: w.meSlot, name: w.meName, hp: h.hp, out: w.down > 0, me: true },
    ...w.allies.map((a) => ({ slot: a.slot, name: a.name, hp: a.hp, out: a.down > 0 || a.hp <= 0, me: false })),
  ].sort((a, b) => a.slot - b.slot);
  const cw = 262, gap = 12;
  let x = (W - (cards.length * cw + (cards.length - 1) * gap)) / 2;
  for (const c of cards) {
    const rgb = ALLY_RGB[c.slot % ALLY_RGB.length];
    panel(g, x, 14, cw, 70, rgb, c.out ? 0.4 : 0.82);
    dot(g, x + 22, 34, 7, rgb);
    txt(g, c.name + (c.me ? "  (나)" : ""), x + 38, 34, 17, c.out ? "#8a82b0" : "#fff", "left", 900);
    for (let i = 0; i < DUEL_WINS; i++) {
      g.fillStyle = i < (d.wins[c.slot] || 0) ? "#ffe27a" : "rgba(255,255,255,.2)";
      g.beginPath();
      g.arc(x + cw - 22 - i * 20, 34, 7, 0, TAU);
      g.fill();
    }
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(x + 14, 52, cw - 28, 16);
    const hp = clamp(c.hp / DUEL_HP, 0, 1);
    g.fillStyle = c.out ? "#4a4468" : hp < 0.35 ? "#ff5a6a" : "#7affc8";
    g.fillRect(x + 14, 52, (cw - 28) * hp, 16);
    txt(g, c.out ? "탈락" : `${Math.ceil(c.hp)}`, x + cw / 2, 61, 12, "#fff", "center", 900);
    x += cw + gap;
  }
  txt(g, `라운드 ${d.rd}  ·  먼저 ${DUEL_WINS}판을 이기면 우승`, W / 2, 104, 15, "#c9c2ff", "center", 800);

  if (d.ph === "count") {
    const n = Math.ceil(d.cnt - 0.2);
    const k = (d.cnt - 0.2) % 1;
    g.save();
    g.translate(W / 2, 330);
    const sc = 1 + (n >= 1 ? (1 - k) * 0.25 : 0);
    g.scale(sc, sc);
    outlined(g, n >= 1 ? String(n) : "시작!", 0, 0, n >= 1 ? 150 : 110, "#fff");
    g.restore();
    outlined(g, `라운드 ${d.rd}`, W / 2, 218, 34, "#ffe27a");
    if (d.rd === 1) {
      txt(g, "좌클릭 베기  ·  우클릭 패링  ·  Space 대시", W / 2, H - 112, 20, "#e8d8ff", "center", 800);
      txt(g, "칼이 닿기 직전에 우클릭하면 막고, 상대가 잠깐 굳어요", W / 2, H - 82, 16, "#b9b0ff", "center", 700);
    }
  } else if (d.ph === "fight") {
    if (d.ft < 0.8) {
      g.globalAlpha = 1 - d.ft / 0.8;
      outlined(g, "시작!", W / 2, 330, 110, "#ffe27a");
      g.globalAlpha = 1;
    }
    const zs = zoneScale(d.ft);
    if (d.ft > ZONE_START - 6 && zs >= 0.999) {
      g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8);
      outlined(g, "곧 경기장이 좁아져요!", W / 2, 140, 26, "#ff9aaa");
      g.globalAlpha = 1;
    } else if (zs < 0.999 && zs > 0.31) txt(g, "경기장이 좁아지고 있어요", W / 2, 132, 17, "#ff9aaa", "center", 800);
    if (w.down <= 0 && zs < 0.999 && !inArena(h.x, h.y, zs)) {
      g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 10);
      outlined(g, "구역 밖이에요! 체력이 닳아요", W / 2, 176, 28, "#ff5a6a");
      g.globalAlpha = 1;
    }
    if (w.down > 0) {
      outlined(g, "탈락했어요", W / 2, 200, 34, "#ff9aaa");
      txt(g, "남은 사람들의 싸움을 지켜봐요", W / 2, 236, 17, "#e8d8ff", "center", 700);
    }
  } else {
    const winName = d.win === w.meSlot ? w.meName : w.allies.find((a) => a.slot === d.win)?.name ?? "";
    const mineWin = d.win === w.meSlot;
    g.fillStyle = "rgba(4,2,20,.45)";
    g.fillRect(0, 214, W, 150);
    outlined(g, d.win === -1 ? "무승부!" : d.over ? (mineWin ? "우승했어요!" : `${winName}님이 우승했어요!`) : mineWin ? "라운드 승리!" : `${winName}님이 이겼어요`, W / 2, 270, 56, mineWin ? "#ffe27a" : d.win === -1 ? "#c9c2ff" : "#ff9aaa");
    txt(g, d.over ? "곧 결과가 나와요" : d.win === -1 ? "아무도 이기지 못해서 다시 해요" : "다음 판을 준비해요", W / 2, 322, 19, "#e8d8ff", "center", 800);
  }

  if (d.ph !== "end") {
    const chip = (label: string, cx: number, k: number) => {
      g.fillStyle = "rgba(0,0,0,.55)";
      g.fillRect(cx - 70, H - 46, 140, 10);
      g.fillStyle = k >= 1 ? "#7ae8ff" : "#4a7ab0";
      g.fillRect(cx - 70, H - 46, 140 * clamp(k, 0, 1), 10);
      txt(g, label, cx, H - 58, 13, k >= 1 ? "#d8f4ff" : "#8a9ac8", "center", 800);
    };
    chip("대시  Space", W / 2 - 90, 1 - Math.max(0, h.dashCd) / 1.4);
    chip("패링  우클릭", W / 2 + 90, 1 - Math.max(0, h.parryCd) / PARRY_CD);
  }
  if (w.banner.t > 0) {
    g.globalAlpha = Math.min(1, w.banner.t * 2);
    outlined(g, w.banner.text, W / 2, 400, 26, `rgb(${w.banner.rgb})`);
    g.globalAlpha = 1;
  }
  drawLeaveAsk(G, g);
}

// 판이 끝났을 때의 결과표예요.
export function drawMpEnd(G: Game, g: G) {
  const r = G.mpResult;
  if (!r) return;
  g.fillStyle = r.won ? "rgba(20,14,50,.9)" : "rgba(18,2,14,.9)";
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.5;
  g.drawImage(G.renderer.vignette, 0, 0, W, H);
  g.globalAlpha = 1;
  outlined(g, r.title, W / 2, 84, 56, r.won ? "#ffe27a" : "#ff8aa0");
  txt(g, r.sub, W / 2, 134, 20, "#d8d2ff", "center", 800);
  const n = r.rows.length;
  const ph = 84 + n * 66;
  panel(g, W / 2 - 380, 168, 760, ph, C.violet, 0.84);
  txt(g, "이름", W / 2 - 330, 198, 16, "#b9b0ff", "left", 800);
  r.cols.forEach((c, i) => txt(g, c, W / 2 + 380 - 40 - (r.cols.length - 1 - i) * 130, 198, 16, "#b9b0ff", "right", 800));
  r.rows.forEach((row, i) => {
    const y = 214 + i * 66;
    g.fillStyle = row.me ? "rgba(255,226,122,.12)" : "rgba(255,255,255,.05)";
    g.beginPath();
    g.roundRect(W / 2 - 360, y, 720, 56, 12);
    g.fill();
    txt(g, row.rank ?? "", W / 2 - 340, y + 29, 18, "#ffe27a", "center", 900);
    dot(g, W / 2 - 296, y + 28, 12, ALLY_RGB[row.slot % ALLY_RGB.length]);
    txt(g, row.name + (row.me ? "  (나)" : ""), W / 2 - 270, row.tag ? y + 22 : y + 29, 22, "#fff", "left", 900);
    if (row.tag) txt(g, row.tag, W / 2 - 270, y + 43, 13, "#9fe8ff", "left", 700);
    row.vals.forEach((v, j) => txt(g, v, W / 2 + 380 - 40 - (row.vals.length - 1 - j) * 130, y + 29, 22, "#fff", "right", 900));
  });
  const by = 168 + ph + 22;
  if (r.cash > 0) txt(g, `이번에 번 캐시  +${r.cash.toLocaleString("ko-KR")}`, W / 2, by + 8, 20, "#ffe27a", "center", 900);
  if (r.note) txt(g, r.note, W / 2, by + 40, 17, "#c9c2ff", "center", 700);
  const yb = Math.min(H - 86, by + 66);
  if (r.wait) {
    btn(G, g, W / 2 - 120, yb, 240, 60, "나가기", () => G.mpLeave(), false, 22);
    if (G.mp?.role === "host") txt(g, "방장이 나가면 방이 닫히고 모두의 판이 끝나요", W / 2, yb + 82, 15, "#9a92d8", "center", 600);
    return;
  }
  btn(G, g, W / 2 - 250, yb, 240, 60, "대기실로", () => G.mpToLobby(), true, 24);
  btn(G, g, W / 2 + 10, yb, 240, 60, "나가기", () => G.mpLeave(), false, 22);
}
