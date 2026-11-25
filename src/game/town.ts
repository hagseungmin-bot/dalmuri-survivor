import { drawNpc, npcArt } from "./art_npc";
import { cardById } from "./data";
import { FONT } from "./fx";
import type { Game } from "./index";
import { PERKS, PERK_EFFECT, SWORDS, perkCost, swordById } from "./shop";
import { ground, moon, sky, tower } from "./story";
import { btn, drawHeroPortrait, icon, outlined, panel, swordIcon, txt } from "./ui";
import { C, H, TAU, W, drawGlow, rand } from "./util";

type G = CanvasRenderingContext2D;
export type Merchant = "witch" | "smith";

const inside = (G: Game, x: number, y: number, w: number, h: number) => G.mx >= x && G.mx <= x + w && G.my >= y && G.my <= y + h;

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

export function bankChip(g: G, x: number, y: number, bank: number) {
  panel(g, x - 190, y - 24, 190, 48, C.gold, 0.8);
  coinIcon(g, x - 168, y, 11);
  txt(g, bank.toLocaleString("ko-KR"), x - 14, y + 1, 24, "#ffe27a", "right", 900);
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

function house(g: G, x: number, base: number, w: number, h: number, t: number, seed: number) {
  g.fillStyle = "#170c38";
  g.fillRect(x, base - h, w, h);
  g.fillStyle = "#24144f";
  g.beginPath();
  g.moveTo(x - 14, base - h + 2);
  g.lineTo(x + w / 2, base - h - w * 0.4);
  g.lineTo(x + w + 14, base - h + 2);
  g.closePath();
  g.fill();
  const n = Math.max(1, Math.floor(w / 58));
  for (let i = 0; i < n; i++) {
    const wx = x + ((i + 0.5) * w) / n;
    const wy = base - h * 0.68;
    const on = 0.55 + 0.45 * Math.sin(t * 0.9 + seed * 3 + i * 2.3);
    g.fillStyle = `rgba(255,208,120,${0.4 + on * 0.45})`;
    g.fillRect(wx - 10, wy, 20, 26);
    g.fillStyle = "rgba(20,10,50,.7)";
    g.fillRect(wx - 1, wy, 2, 26);
    g.fillRect(wx - 10, wy + 12, 20, 2);
    g.globalCompositeOperation = "lighter";
    drawGlow(g, C.gold, wx, wy + 13, 44, 0.16 + on * 0.1);
    g.globalCompositeOperation = "source-over";
  }
}

function lantern(g: G, x: number, top: number, base: number, t: number, k: number) {
  g.strokeStyle = "#0d0626";
  g.lineWidth = 6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, base);
  g.lineTo(x, top);
  g.lineTo(x + 26, top);
  g.stroke();
  const fl = 0.85 + 0.15 * Math.sin(t * 5 + k * 2);
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.gold, x + 26, top + 28, 100 * fl, 0.5);
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "#ffd66a";
  g.beginPath();
  g.roundRect(x + 19, top + 12, 14, 22, 4);
  g.fill();
  g.strokeStyle = "#7a5410";
  g.lineWidth = 2;
  g.stroke();
}

function plaza(g: G) {
  const gr = g.createLinearGradient(0, H - 190, 0, H);
  gr.addColorStop(0, "#2a1a62");
  gr.addColorStop(1, "#0a0524");
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(W / 2, H - 40, 640, 130, 0, 0, TAU);
  g.fill();
  g.strokeStyle = "rgba(200,180,255,.24)";
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = "rgba(170,150,255,.13)";
  g.lineWidth = 1.5;
  for (let r = 1; r < 4; r++) {
    g.beginPath();
    g.ellipse(W / 2, H - 40, 640 - r * 150, 130 - r * 30, 0, 0, TAU);
    g.stroke();
  }
}

export function townBackdrop(G: Game, g: G, t: number, dim = 0) {
  sky(g, t, "#07031c", "#2c1766");
  moon(g, 1040, 138, 62, t, 0.9);
  g.save();
  g.globalAlpha = 0.55;
  tower(g, W / 2, H - 120, 80, t);
  g.restore();
  house(g, 30, H - 110, 200, 170, t, 1);
  house(g, 252, H - 110, 116, 112, t, 2);
  house(g, 912, H - 110, 126, 124, t, 3);
  house(g, 1056, H - 110, 200, 178, t, 4);
  ground(g);
  plaza(g);
  lantern(g, 452, 300, H - 70, t, 0);
  lantern(g, 790, 300, H - 70, t, 1);
  if (Math.random() < 0.3) G.ufx.emit(rand(40, W - 40), rand(380, 660), rand(-10, 10), rand(-26, -8), rand(2.2, 3.4), rand(2, 3.4), Math.random() < 0.7 ? C.gold : C.cyan, 0, 0);
  G.ufx.drawAdd(g);
  g.globalCompositeOperation = "source-over";
  if (dim > 0) {
    g.fillStyle = `rgba(4,2,20,${dim})`;
    g.fillRect(0, 0, W, H);
  }
}

function bubble(g: G, cx: number, y: number, text: string, t: number) {
  const by = y + Math.sin(t * 2.2) * 2;
  g.font = `800 17px ${FONT}`;
  const w = g.measureText(text).width + 44;
  const x = cx - w / 2;
  g.fillStyle = "rgba(255,250,236,.97)";
  g.beginPath();
  g.roundRect(x, by, w, 44, 16);
  g.fill();
  g.beginPath();
  g.moveTo(cx - 10, by + 42);
  g.lineTo(cx, by + 58);
  g.lineTo(cx + 10, by + 42);
  g.closePath();
  g.fill();
  txt(g, text, cx, by + 23, 17, "#2a1a4a", "center", 800);
}

function spot(G: Game, g: G, kind: Merchant, x: number, feet: number, h: number, t: number, line: string, by: number) {
  const hov = inside(G, x - 150, feet - h - 10, 300, h + 20);
  if (hov) {
    G.cursor = "pointer";
    if (G.clicked) { G.clicked = false; G.snd.play("click"); G.openShop(kind); }
  }
  g.globalCompositeOperation = "lighter";
  drawGlow(g, kind === "witch" ? C.violet : C.orange, x, feet - h * 0.45, h * 0.85, hov ? 0.55 : 0.24);
  g.globalCompositeOperation = "source-over";
  drawNpc(g, kind, x, feet, hov ? h * 1.03 : h, t + (kind === "witch" ? 0 : 1.4));
  bubble(g, x, by, line, t + (kind === "witch" ? 0 : 1.1));
}

export function drawTown(G: Game, g: G, t: number) {
  townBackdrop(G, g, t);
  outlined(g, "마을", 60, 62, 46, "#fff", "left");
  txt(g, "상인을 눌러 물건을 사고, 인벤토리에서 칼을 골라요", 60, 108, 17, "#c9c2ff", "left", 700);
  bankChip(g, W - 200, 62, G.inv.bank);
  btn(G, g, W - 180, 36, 120, 52, "나가기", () => G.closeTown(), false, 20);

  drawHeroPortrait(G, g, W / 2, 650, 470, t);
  spot(G, g, "witch", 250, 646, 440, t, "달빛이 스민 힘, 팔아요", 126);
  spot(G, g, "smith", 1030, 652, 440, t, "칼 한 자루 어때요?", 216);

  btn(G, g, 250 - 130, 656, 260, 50, "마녀 · 패시브 (1)", () => G.openShop("witch"), false, 19);
  btn(G, g, W / 2 - 110, 656, 220, 50, "인벤토리 (I)", () => G.openInv("town"), true, 20);
  btn(G, g, 1030 - 130, 656, 260, 50, "대장장이 · 칼 (2)", () => G.openShop("smith"), false, 19);
}

function face(g: G, kind: Merchant, cx: number, cy: number, r: number) {
  const art = npcArt()[kind];
  const s = r / 52;
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.clip();
  g.fillStyle = kind === "witch" ? "#2c1768" : "#4a2a1c";
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.drawImage(art, cx - 150 * s, cy - 146 * s, 300 * s, 420 * s);
  g.restore();
  g.strokeStyle = kind === "witch" ? "#c9b8ff" : "#ffcf9a";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.stroke();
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
  if (kind === "no" && inside(G, x, y, w, h) && G.clicked) {
    G.clicked = false;
    G.snd.play("click");
    G.shopMsg = { text: "캐시가 모자라요. 탑에서 금화를 더 모아 오세요", t: 2.4, ok: false };
  }
}

const SHOP: Record<Merchant, { title: string; hello: string }> = {
  witch: { title: "마녀의 가게", hello: "달빛이 스민 힘이에요. 한 번 사 두면 매 판 함께하고, 같은 걸 또 사면 더 강해져요." },
  smith: { title: "대장장이의 가게", hello: "튼튼한 칼을 만들어 둬요. 산 칼은 인벤토리에서 골라 들 수 있어요." },
};

export function drawShop(G: Game, g: G, t: number) {
  const kind = G.town === "smith" ? "smith" : "witch";
  townBackdrop(G, g, t, 0.78);
  const inv = G.inv;
  face(g, kind, 96, 66, 44);
  outlined(g, SHOP[kind].title, 164, 52, 40, "#fff", "left");
  txt(g, SHOP[kind].hello, 164, 94, 16, "#c9c2ff", "left", 600);
  bankChip(g, W - 200, 62, inv.bank);
  btn(G, g, W - 180, 36, 120, 52, "뒤로", () => G.leaveShop(), false, 20);
  const msg = G.shopMsg.t > 0 ? G.shopMsg.text : kind === "smith" ? `장착한 칼: ${swordById(inv.sword).name}  ·  한 번에 한 자루만 들 수 있어요` : "패시브는 사 두면 매 판 자동으로 적용돼요";
  txt(g, msg, 60, 128, 17, G.shopMsg.t > 0 ? (G.shopMsg.ok ? "#9fffc4" : "#ffb0b8") : "#c9c2ff", "left", 700);

  if (kind === "smith") {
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
      else if (owned) sbtn(G, g, x + 14, by, bw, 36, "보유 · 장착하기", "equip", () => G.equip(sw.id));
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
      icon(g, p.id, x + 32, y + 36, 34, "255,255,255");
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
  txt(g, "캐시는 층을 클리어하거나 쓰러질 때 모은 금화와 생존 시간에 따라 쌓여요  ·  Esc 로 돌아가요", W / 2, 703, 14, "#9a92d8", "center", 600);
}

export function drawInventory(G: Game, g: G, t: number) {
  const run = G.invFrom !== "town";
  if (run) {
    g.fillStyle = "rgba(4,2,20,.9)";
    g.fillRect(0, 0, W, H);
  } else townBackdrop(G, g, t, 0.76);
  outlined(g, "인벤토리", 60, 62, 46, "#fff", "left");
  txt(g, run ? "지금 든 칼, 이번 판에 고른 힘, 산 패시브를 볼 수 있어요" : "칼을 눌러 장착해요  ·  산 패시브는 매 판 자동으로 적용돼요", 290, 72, 17, "#c9c2ff", "left", 700);
  bankChip(g, W - 200, 62, G.inv.bank);
  btn(G, g, W - 180, 36, 120, 52, "닫기", () => G.closeInv(), false, 20);

  const sw = run ? G.world.sword : swordById(G.inv.sword);
  panel(g, 60, 112, 560, 560, C.gold, 0.82);
  txt(g, run ? "지금 든 칼" : "장착한 칼", 86, 146, 20, "#ffe27a", "left", 800);
  swordIcon(g, sw, 150, 226, 116, t);
  txt(g, sw.name, 232, 190, 30, "#fff", "left", 900);
  txt(g, `피해 ${sw.dmg} · 간격 ${sw.cd.toFixed(2)}초`, 232, 224, 17, `rgb(${sw.rgb})`, "left", 800);
  wrap(g, sw.desc, 360, 15).slice(0, 3).forEach((l, i) => txt(g, l, 232, 254 + i * 22, 15, "#d8d2ff", "left", 500));
  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(86, 304, 508, 1);

  if (!run) {
    txt(g, `보유한 칼  ${G.inv.swords.length} / ${SWORDS.length}`, 86, 330, 18, "#b9b0ff", "left", 800);
    SWORDS.forEach((s, i) => {
      const x = 76 + (i % 3) * 180;
      const y = 350 + Math.floor(i / 3) * 106;
      const own = G.inv.swords.includes(s.id);
      const on = G.inv.sword === s.id;
      const hov = own && !on && inside(G, x, y, 168, 96);
      g.beginPath();
      g.roundRect(x, y, 168, 96, 12);
      g.fillStyle = on ? "rgba(255,210,74,.14)" : hov ? "rgba(120,100,230,.38)" : "rgba(30,20,70,.7)";
      g.fill();
      g.strokeStyle = on ? "rgba(255,210,74,.85)" : own ? `rgba(${s.rgb},.55)` : "rgba(150,130,220,.2)";
      g.lineWidth = on ? 2.4 : 1.5;
      g.stroke();
      g.save();
      g.globalAlpha = own ? 1 : 0.3;
      swordIcon(g, s, x + 34, y + 46, 46, t + i);
      g.restore();
      txt(g, own ? s.name : "???", x + 66, y + 28, 17, own ? "#fff" : "#6a62a0", "left", 900);
      txt(g, on ? "장착 중" : own ? "눌러서 장착" : "미보유", x + 66, y + 54, 14, on ? "#ffe27a" : own ? "#9fe8ff" : "#6a62a0", "left", 800);
      if (own) txt(g, `피해 ${s.dmg} · ${s.cd.toFixed(2)}초`, x + 66, y + 76, 12, "#b9b0ff", "left", 600);
      if (hov) {
        G.cursor = "pointer";
        if (G.clicked) { G.clicked = false; G.equip(s.id); }
      }
    });
  } else {
    txt(g, "이번 판에 고른 마법·패시브", 86, 330, 18, "#b9b0ff", "left", 800);
    const h = G.world.hero;
    const items = [...Object.keys(h.weapons), ...Object.keys(h.passives)];
    if (!items.length) txt(g, "아직 고른 것이 없어요. 레벨업 때 골라요", 86, 376, 16, "#9a92d8", "left", 600);
    items.slice(0, 14).forEach((id, i) => {
      const c = cardById(id);
      const lv = h.weapons[id] || h.passives[id];
      const x = 76 + (i % 2) * 270;
      const y = 350 + Math.floor(i / 2) * 46;
      g.beginPath();
      g.roundRect(x, y, 258, 40, 10);
      g.fillStyle = "rgba(30,20,70,.7)";
      g.fill();
      g.strokeStyle = `rgba(${c.rgb},.5)`;
      g.lineWidth = 1.5;
      g.stroke();
      icon(g, id, x + 24, y + 20, 28, c.rgb);
      txt(g, c.name, x + 48, y + 21, 16, "#fff", "left", 800);
      txt(g, `Lv.${lv}`, x + 246, y + 21, 16, `rgb(${c.rgb})`, "right", 900);
    });
  }

  panel(g, 650, 112, 570, 560, C.cyan, 0.82);
  txt(g, "산 패시브", 676, 146, 20, "#9fe8ff", "left", 800);
  const have = PERKS.filter((p) => (G.inv.perks[p.id] || 0) > 0).length;
  txt(g, `${have} / ${PERKS.length}`, 1194, 146, 18, "#9fe8ff", "right", 800);
  PERKS.forEach((p, i) => {
    const y = 190 + i * 42;
    const lv = G.inv.perks[p.id] || 0;
    g.save();
    g.globalAlpha = lv > 0 ? 1 : 0.4;
    g.fillStyle = `rgb(${p.rgb})`;
    g.beginPath();
    g.arc(684, y, 6, 0, TAU);
    g.fill();
    txt(g, p.name, 702, y + 1, 18, "#fff", "left", 800);
    for (let k = 0; k < p.max; k++) {
      g.fillStyle = k < lv ? `rgb(${p.rgb})` : "rgba(255,255,255,.22)";
      g.beginPath();
      g.arc(868 + k * 14, y, 4.5, 0, TAU);
      g.fill();
    }
    g.restore();
    txt(g, lv > 0 ? PERK_EFFECT[p.id](lv) : "아직 없어요", 1194, y + 1, 14, lv > 0 ? "#d8d2ff" : "#6a62a0", "right", 600);
  });
  txt(g, run ? "패시브는 마을의 마녀에게서 살 수 있어요" : "마녀에게서 패시브를 더 살 수 있어요", 676, 652, 14, "#9a92d8", "left", 600);
  if (G.shopMsg.t > 0) txt(g, G.shopMsg.text, W / 2, 700, 17, G.shopMsg.ok ? "#9fffc4" : "#ffb0b8", "center", 800);
  else txt(g, run ? "Esc 또는 I 로 돌아가요" : "Esc 또는 I 로 마을로 돌아가요", W / 2, 700, 14, "#9a92d8", "center", 600);
}
