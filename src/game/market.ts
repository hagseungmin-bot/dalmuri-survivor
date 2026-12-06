import { npcArt } from "./art_npc";
import { ITEM_MAX, MATS, MAT_IDS, MAT_MAX, RECIPES, VENDOR_NAME, anyShield, benchTotal, benchView, itemIcon, matIcon, nearRecipe, shieldBroken, shieldIcon, supplyById, swordBroken, swordLeft, swordRepairTarget, type MatId, type Offer, type Recipe, type VendorKind } from "./craft";
import { cosmosClick, cosmosOn, drawCosmos } from "./cosmos";
import { CARDS } from "./data";
import { FONT } from "./fx";
import type { Game } from "./index";
import { drawBuyRite, lookStage, riteInput, type Focus } from "./portrait";
import { MAKER_SWORD, PERKS, PERK_EFFECT, SWORDS, perkById, swordById } from "./shop";
import { ground, moon, sky, tower } from "./story";
import { btn, icon, outlined, panel, swordIcon, txt } from "./ui";
import { C, H, TAU, W, clamp, drawGlow, hash2, rand } from "./util";

type G = CanvasRenderingContext2D;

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

export function wrap(g: G, s: string, maxW: number, size: number, weight = 500) {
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

function face(g: G, kind: VendorKind, cx: number, cy: number, r: number) {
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

function softBtn(G: Game, g: G, x: number, y: number, w: number, h: number, label: string, ok: boolean, onClick: () => void, size = 18) {
  if (ok) { btn(G, g, x, y, w, h, label, onClick, true, size); return; }
  const hover = inside(G, x, y, w, h);
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2.4);
  g.fillStyle = "rgba(30,20,70,.72)";
  g.fill();
  g.strokeStyle = hover ? "rgba(190,170,255,.55)" : "rgba(150,130,220,.3)";
  g.lineWidth = 1.5;
  g.stroke();
  txt(g, label, x + w / 2, y + h / 2 + 1, size, "#8a82b8", "center", 800);
  if (hover) {
    G.cursor = "not-allowed";
    if (G.clicked) { G.clicked = false; G.snd.play("click"); onClick(); }
  }
}

function pipRow(g: G, x: number, y: number, w: number, n: number, filled: number, rgb: string, warn = false) {
  const gap = 3;
  const pw = (w - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i < filled ? (warn ? "#ff9a7a" : `rgb(${rgb})`) : "rgba(255,255,255,.16)";
    g.beginPath();
    g.roundRect(x + i * (pw + gap), y, pw, 12, 3);
    g.fill();
  }
}

// ───────────────────────── 야시장 ─────────────────────────

const CW = 380;
const CH = 252;
const GAP = 22;

export function offerPos(i: number, n: number): [number, number] {
  const row = Math.floor(i / 3);
  const rows = Math.ceil(n / 3);
  const cnt = Math.min(3, n - row * 3);
  const x = (W - (cnt * CW + (cnt - 1) * GAP)) / 2 + (i % 3) * (CW + GAP);
  const y = 158 + (rows === 1 ? (CH + 14) / 2 : 0) + row * (CH + 14);
  return [x, y];
}

export const flipAt = (i: number) => 0.5 + i * 0.17;

const GREET: Record<VendorKind, string> = {
  witch: "달빛이 스민 힘이에요. 사 두면 매 판 함께하고, 같은 걸 또 사면 더 강해져요.",
  smith: "튼튼한 칼을 가져왔어요. 사 두면 가방(B)에서 골라 들 수 있어요.",
};

const DISC_RGB: Record<number, string> = { 0.1: "200,190,240", 0.2: C.cyan, 0.3: C.green, 0.4: C.gold, 0.5: C.pink };

function cardBack(g: G, x: number, y: number, w: number, h: number, t: number, i: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, 18);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, "#3a2498");
  gr.addColorStop(1, "#150b4a");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = `rgba(${C.violet},.9)`;
  g.lineWidth = 2.5;
  g.stroke();
  g.beginPath();
  g.roundRect(x + 10, y + 10, w - 20, h - 20, 12);
  g.strokeStyle = `rgba(${C.gold},.4)`;
  g.lineWidth = 1.5;
  g.stroke();
  const cx = x + w / 2, cy = y + h / 2;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, C.violet, cx, cy, 110, 0.55);
  g.globalCompositeOperation = "source-over";
  for (const [k, a] of [[1, 0.75], [1.45, 0.42], [1.95, 0.22]] as const) {
    g.strokeStyle = `rgba(216,206,255,${a})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, 32 * k, 0, TAU);
    g.stroke();
  }
  g.fillStyle = "#f2edff";
  g.beginPath();
  g.arc(cx, cy, 30, 0, TAU);
  g.fill();
  g.fillStyle = "#2a1a74";
  g.beginPath();
  g.arc(cx + 12, cy - 7, 26, 0, TAU);
  g.fill();
  for (let k = 0; k < 9; k++) {
    const a = 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2 + k * 1.7 + i));
    g.fillStyle = `rgba(255,255,255,${a})`;
    const sx = x + 26 + hash2(k, i, 3) * (w - 52), sy = y + 26 + hash2(k, i, 4) * (h - 52);
    if (Math.hypot(sx - cx, sy - cy) < 78) continue;
    g.fillRect(sx, sy, 2.4, 2.4);
  }
}

function discTag(g: G, o: Offer, x: number, y: number, stampT: number, t: number) {
  if (stampT <= 0) return;
  const pct = Math.round(o.disc * 100);
  const rgb = DISC_RGB[o.disc] || C.gold;
  const k = clamp(stampT / 0.34, 0, 1);
  const pop = 1 + Math.pow(1 - k, 3) * 1.1;
  g.save();
  g.translate(x, y);
  g.rotate(0.09);
  g.scale(pop, pop);
  g.globalAlpha = clamp(stampT / 0.1, 0, 1) * (o.bought ? 0.55 : 1);
  if (o.disc >= 0.4) {
    g.globalCompositeOperation = "lighter";
    drawGlow(g, rgb, 0, 0, 70, 0.55 + 0.2 * Math.sin(t * 6));
    g.globalCompositeOperation = "source-over";
  }
  g.beginPath();
  g.roundRect(-52, -17, 104, 34, 11);
  const gr = g.createLinearGradient(0, -17, 0, 17);
  gr.addColorStop(0, `rgb(${rgb})`);
  gr.addColorStop(1, `rgba(${rgb},.78)`);
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.85)";
  g.lineWidth = 2;
  g.stroke();
  txt(g, o.disc >= 0.5 ? `${pct}% 특가!` : `${pct}% 할인`, 0, 1, 17, "#2a1604", "center", 900);
  g.restore();
}

function offerFront(G: Game, g: G, o: Offer, i: number, x: number, y: number, t: number, stampT: number) {
  const w = CW, h = CH;
  const sw = o.kind === "sword" ? swordById(o.id) : null;
  const pk = o.kind === "perk" ? perkById(o.id) : undefined;
  const sp = o.kind === "supply" ? supplyById(o.id) : undefined;
  const rgb = sw ? sw.rgb : pk ? pk.rgb : sp ? sp.rgb : C.violet;
  const bought = o.bought;
  const afford = G.inv.bank >= o.price;
  if (!bought && inside(G, x, y, w, h)) G.sel = i;
  const sel = G.sel === i && !bought;

  g.save();
  g.globalCompositeOperation = "lighter";
  drawGlow(g, bought ? C.green : rgb, x + w / 2, y + h / 2, 250, bought ? 0.2 : sel ? 0.5 : 0.2);
  g.globalCompositeOperation = "source-over";
  g.beginPath();
  g.roundRect(x, y, w, h, 18);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, sel ? "rgba(60,44,140,.97)" : "rgba(30,20,80,.95)");
  gr.addColorStop(1, "rgba(12,8,40,.97)");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = bought ? `rgba(${C.green},.8)` : `rgba(${rgb},${sel ? 1 : 0.62})`;
  g.lineWidth = sel ? 3 : 1.6;
  g.stroke();

  g.globalAlpha = bought ? 0.62 : 1;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, rgb, x + 72, y + 92, 74, 0.5);
  g.globalCompositeOperation = "source-over";
  if (sw) swordIcon(g, sw, x + 72, y + 92, 104, t + i);
  else if (pk) icon(g, pk.id, x + 72, y + 92, 62, "255,255,255");
  else if (sp) {
    if (sp.icon === "potion" || sp.icon === "bomb" || sp.icon === "repair") itemIcon(g, sp.icon, x + 72, y + 92, 70);
    else if (sp.icon === "sword") swordIcon(g, swordById("iron"), x + 72, y + 92, 84, t + i);
    else matIcon(g, sp.icon, x + 72, y + 92, 70, Math.sin(t * 2 + i) * 2);
  }
  txt(g, String(i + 1), x + 18, y + 26, 18, "rgba(255,255,255,.5)", "left", 900);
  const name = sw ? sw.name : pk ? pk.name : sp ? sp.name : "";
  txt(g, name, x + 138, y + 40, 25, "#fff", "left", 900);
  const lv = o.lv ?? 0;
  txt(g, sw ? `피해 ${sw.dmg} · 간격 ${sw.cd.toFixed(2)}초 · 내구 ${sw.dur ?? "∞"}` : sp ? "이번 판에 바로 써요" : `Lv.${lv} → Lv.${lv + 1}`, x + 138, y + 68, 15, `rgb(${rgb})`, "left", 800);
  const lines = wrap(g, sw ? sw.desc : pk ? pk.desc : sp ? sp.desc : "", w - 156, 14);
  lines.slice(0, 3).forEach((l, k) => txt(g, l, x + 138, y + 94 + k * 20, 14, "#d8d2ff", "left", 500));
  if (pk && pk.max > 1 && lines.length < 3) txt(g, `합계 ${PERK_EFFECT[pk.id](lv + 1)}`, x + 138, y + 94 + lines.length * 20, 14, "#9fe8ff", "left", 700);
  g.globalAlpha = 1;

  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(x + 18, y + 170, w - 36, 1);
  if (bought) {
    txt(g, "구매 완료", x + 24, y + 212, 26, "#9fffc4", "left", 900);
    if (sw) {
      const on = G.world.sword.id === sw.id;
      if (on) {
        g.beginPath();
        g.roundRect(x + w - 156, y + 190, 138, 46, 19);
        g.fillStyle = "rgba(255,210,74,.16)";
        g.fill();
        g.strokeStyle = "rgba(255,210,74,.7)";
        g.lineWidth = 1.5;
        g.stroke();
        txt(g, "들고 있어요", x + w - 87, y + 214, 18, "#ffe27a", "center", 800);
      } else btn(G, g, x + w - 156, y + 190, 138, 46, "바로 들기", () => G.equip(sw.id), false, 19);
    } else txt(g, sp ? "가방에 넣었어요" : `Lv.${lv + 1} 적용`, x + w - 24, y + 212, 20, "#9fe8ff", "right", 800);
  } else {
    const base = `정가 ${o.base.toLocaleString("ko-KR")}`;
    txt(g, base, x + 24, y + 192, 15, "#8f87c8", "left", 700);
    g.font = `700 15px ${FONT}`;
    const bw = g.measureText(base).width;
    g.fillStyle = "#8f87c8";
    g.fillRect(x + 22, y + 192, bw + 4, 1.5);
    coinIcon(g, x + 36, y + 222, 12);
    txt(g, o.price.toLocaleString("ko-KR"), x + 56, y + 223, 32, afford ? "#ffe27a" : "#ff8aa0", "left", 900);
    softBtn(G, g, x + w - 156, y + 190, 138, 46, afford ? "사기" : "캐시 부족", afford, () => G.buyOffer(i), 20);
  }
  discTag(g, o, x + w - 66, y + 8, stampT, t);
  g.restore();
}

function offerCard(G: Game, g: G, o: Offer, i: number, n: number, t: number) {
  const [x, y] = offerPos(i, n);
  const at = flipAt(i);
  const p = clamp((G.marketT - at) / 0.5, 0, 1);
  const stampT = G.marketT - (at + 0.5);
  if (p >= 1) { offerFront(G, g, o, i, x, y, t, stampT); return; }
  const cx = x + CW / 2, cy = y + CH / 2;
  g.save();
  g.translate(cx, cy);
  g.scale(Math.max(0.03, Math.abs(Math.cos(p * Math.PI))), 1 + Math.sin(p * Math.PI) * 0.05);
  g.translate(-cx, -cy);
  if (p < 0.5) cardBack(g, x, y, CW, CH, t, i);
  else {
    const mx = G.mx, my = G.my;
    G.mx = G.my = -999;
    offerFront(G, g, o, i, x, y, t, 0);
    G.mx = mx;
    G.my = my;
  }
  g.restore();
}

export function drawMarket(G: Game, g: G, t: number) {
  const v = G.world.vendor;
  riteInput(G);
  townBackdrop(G, g, t, 0.62);
  if (!v) { G.closeMarket(); return; }
  face(g, v.kind, 96, 66, 44);
  outlined(g, `${VENDOR_NAME[v.kind]}의 야시장`, 164, 50, 40, "#fff", "left");
  txt(g, v.offers[0]?.kind === "supply" ? "팔 힘은 다 갖추셨네요. 이번 판에 쓸 보급품을 가져왔어요." : GREET[v.kind], 164, 94, 16, "#c9c2ff", "left", 600);
  bankChip(g, W - 200, 62, G.inv.bank);
  btn(G, g, W - 180, 36, 120, 52, "나가기", () => G.closeMarket(), false, 20);
  const n = v.offers.length;
  if (G.shopMsg.t > 0) txt(g, G.shopMsg.text, 60, 134, 18, G.shopMsg.ok ? "#9fffc4" : "#ffb0b8", "left", 800);
  else txt(g, "카드마다 할인율이 달라요. 한 번에 한 장씩, 한 번만 살 수 있어요", 60, 134, 17, "#c9c2ff", "left", 700);
  if (!n) txt(g, "오늘은 팔 물건이 없어요", W / 2, H / 2, 28, "#fff", "center", 900);
  for (let i = 0; i < n; i++) offerCard(G, g, v.offers[i], i, n, t);
  const all = n > 0 && v.offers.every((o) => o.bought);
  txt(g, all ? "다 샀어요! 상인이 곧 다음 가게로 떠나요  ·  Esc 로 나가요" : "캐시는 층을 클리어하거나 쓰러질 때 쌓여요  ·  1~6 키로도 사요  ·  Esc 로 나가요", W / 2, 703, 14, "#b9b0ff", "center", 600);
  drawBuyRite(G, g, t);
}

// ───────────────────────── 가방 ─────────────────────────

const TABS = ["가방과 작업대", "칼", "마법·패시브"];

// 작업대 결과 칸의 가운데예요(조합할 때 반짝임이 여기서 터져요)
export const BENCH_RES: [number, number] = [1134, 278];

function fit(g: G, s: string, maxW: number, size: number, weight = 500) {
  g.font = `${weight} ${size}px ${FONT}`;
  if (g.measureText(s).width <= maxW) return s;
  let t = s;
  while (t.length > 1 && g.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function recipeIcon(g: G, r: Recipe, x: number, y: number, s: number) {
  if (r.kind === "shield") shieldIcon(g, r.shield!, x, y, s);
  else if (r.kind === "sword") swordIcon(g, swordById("iron"), x, y, s * 0.92, 0);
  else itemIcon(g, r.kind as "repair" | "potion" | "bomb", x, y, s);
}

function matBox(G: Game, g: G, id: MatId, k: number) {
  const n = G.world.bag.mats[id];
  const m = MATS[id];
  const x = 76 + k * 118, y = 206, w = 110, h = 100;
  const hov = inside(G, x, y, w, h);
  g.beginPath();
  g.roundRect(x, y, w, h, 12);
  g.fillStyle = hov && n > 0 ? "rgba(70,52,150,.85)" : "rgba(30,20,70,.7)";
  g.fill();
  g.strokeStyle = n > 0 ? `rgba(${m.rgb},${hov ? 1 : 0.6})` : "rgba(150,130,220,.2)";
  g.lineWidth = hov && n > 0 ? 2.4 : 1.5;
  g.stroke();
  g.save();
  g.globalAlpha = n > 0 ? 1 : 0.4;
  g.globalCompositeOperation = "lighter";
  drawGlow(g, m.rgb, x + 55, y + 34, 36, n > 0 ? 0.4 : 0.12);
  g.globalCompositeOperation = "source-over";
  matIcon(g, id, x + 55, y + 34, 44);
  g.restore();
  txt(g, String(k + 1), x + 12, y + 14, 12, "rgba(255,255,255,.45)", "left", 900);
  txt(g, m.name, x + 55, y + 66, 15, n > 0 ? "#fff" : "#8a82b8", "center", 800);
  txt(g, String(n), x + 55, y + 86, 20, n >= MAT_MAX ? "#ffe27a" : n > 0 ? "#fff" : "#6a62a0", "center", 900);
  if (hov) {
    G.cursor = n > 0 ? "pointer" : "not-allowed";
    if (G.clicked) { G.clicked = false; G.benchAdd(id, G.clickShift); }
  }
}

function benchSlot(G: Game, g: G, id: MatId, k: number, t: number) {
  const m = MATS[id];
  const n = G.bench[id];
  const x = 622 + k * 104, y = 224, w = 96, h = 108;
  const hov = n > 0 && inside(G, x, y, w, h);
  const pop = Math.max(0, G.benchPop[id]) / 0.3;
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.scale(1 + 0.1 * pop, 1 + 0.1 * pop);
  g.translate(-(x + w / 2), -(y + h / 2));
  g.beginPath();
  g.roundRect(x, y, w, h, 12);
  g.fillStyle = n > 0 ? (hov ? "rgba(78,56,164,.95)" : "rgba(58,40,120,.9)") : "rgba(14,8,40,.7)";
  g.fill();
  g.strokeStyle = n > 0 ? `rgba(${m.rgb},${hov ? 1 : 0.75})` : "rgba(150,130,220,.28)";
  g.lineWidth = n > 0 ? 2.2 : 1.4;
  if (!n) g.setLineDash([5, 5]);
  g.stroke();
  g.setLineDash([]);
  g.save();
  g.globalAlpha = n > 0 ? 1 : 0.2;
  if (n > 0) {
    g.globalCompositeOperation = "lighter";
    drawGlow(g, m.rgb, x + w / 2, y + 44, 40, 0.4);
    g.globalCompositeOperation = "source-over";
  }
  matIcon(g, id, x + w / 2, y + 44, 50, n > 0 ? Math.sin(t * 2.4 + k) * 1.5 : 0);
  g.restore();
  txt(g, m.name, x + w / 2, y + 86, 14, n > 0 ? "#fff" : "#6a62a0", "center", 800);
  if (n > 0) {
    g.beginPath();
    g.arc(x + w - 14, y + 16, 14, 0, TAU);
    g.fillStyle = "#ffd24a";
    g.fill();
    txt(g, String(n), x + w - 14, y + 17, 15, "#2a1604", "center", 900);
  }
  g.restore();
  if (hov) {
    G.cursor = "pointer";
    if (G.clicked) { G.clicked = false; G.benchTake(id, G.clickShift); }
  }
}

function equipBox(g: G, x: number, y: number, w: number, h: number, rgb: string, bad = false) {
  g.beginPath();
  g.roundRect(x, y, w, h, 12);
  g.fillStyle = bad ? "rgba(90,20,40,.45)" : "rgba(30,20,70,.7)";
  g.fill();
  g.strokeStyle = bad ? "rgba(255,110,130,.7)" : `rgba(${rgb},.6)`;
  g.lineWidth = 1.5;
  g.stroke();
}

function bagTab(G: Game, g: G, t: number) {
  const w = G.world;
  const b = w.bag;
  const sh = anyShield(b.maker ? "maker" : b.shield);
  const broken = shieldBroken(b);
  const cur = w.sword;
  const view = benchView(b, G.bench, G.inv.sword);

  // ── 가방(왼쪽) ──
  panel(g, 60, 156, 500, 534, C.violet, 0.82);
  txt(g, "가방", 86, 190, 20, "#b9b0ff", "left", 800);
  txt(g, "재료를 눌러 작업대에 올려요 (Shift: 5개)", 538, 190, 13, "#8f87c8", "right", 600);
  MAT_IDS.forEach((id, k) => matBox(G, g, id, k));

  txt(g, "장비", 86, 330, 16, "#b9b0ff", "left", 800);
  equipBox(g, 76, 344, 468, 90, b.maker ? C.gold : sh.rgb, broken);
  g.globalCompositeOperation = "lighter";
  drawGlow(g, sh.rgb, 126, 389, 54, broken ? 0.12 : 0.4);
  g.globalCompositeOperation = "source-over";
  shieldIcon(g, sh.id, 126, 389, 68, broken);
  txt(g, sh.name, 176, 364, 21, "#fff", "left", 900);
  if (b.maker) {
    g.beginPath();
    g.roundRect(176, 380, 220, 12, 4);
    g.fillStyle = `rgb(${C.gold})`;
    g.fill();
    txt(g, "닳지 않아요", 536, 389, 15, "#ffe27a", "right", 900);
  } else {
    pipRow(g, 176, 380, 220, sh.max, b.dur, sh.rgb, b.dur <= 2);
    txt(g, broken ? "부서졌어요!" : `내구도 ${b.dur} / ${sh.max}`, 536, 389, 15, broken ? "#ff8aa0" : b.dur <= 2 ? "#ffd27a" : "#9fe8ff", "right", 900);
  }
  txt(g, b.maker ? "패링이 아주 길고 주변을 크게 날려요" : broken ? "작업대에서 새로 만들거나 고쳐요" : "패링에 성공할 때마다 1씩 닳아요", 176, 412, 13, broken ? "#ffb0b8" : "#c9c2ff", "left", 600);
  if (G.inv.dev) btn(G, g, 392, 350, 144, 28, b.maker ? "일반 방패 들기" : "제작자 방패 들기", () => G.toggleMakerShield(), !b.maker, 14);

  const swLeft = cur.dur ? swordLeft(b, cur) : 0;
  equipBox(g, 76, 442, 468, 76, cur.maker ? C.gold : cur.rgb);
  swordIcon(g, cur, 120, 482, 56, t);
  txt(g, cur.name, 176, 462, 20, "#fff", "left", 900);
  if (cur.dur) {
    pipBar(g, 176, 478, 220, 10, swLeft / cur.dur, cur.rgb, swLeft <= cur.dur * 0.1);
    txt(g, `내구도 ${swLeft} / ${cur.dur}`, 536, 483, 15, swLeft <= cur.dur * 0.1 ? "#ffd27a" : "#9fe8ff", "right", 900);
    txt(g, "적을 벨 때마다 1씩 닳아요", 176, 503, 13, "#c9c2ff", "left", 600);
  } else {
    txt(g, "부러지지 않아요", 536, 464, 15, "#ffe27a", "right", 900);
    txt(g, fit(g, cur.desc, 290, 13), 176, 490, 13, "#c9c2ff", "left", 600);
  }

  txt(g, "소모품", 86, 540, 16, "#b9b0ff", "left", 800);
  const items: { kind: "potion" | "bomb"; name: string; n: number; line: string; key: string; rgb: string }[] = [
    { kind: "potion", name: "회복약", n: b.potion, line: "체력 35% 회복", key: "1", rgb: C.red },
    { kind: "bomb", name: "달빛 폭탄", n: b.bomb, line: "마우스 쪽으로 던져요", key: "2", rgb: C.violet },
  ];
  items.forEach((it, k) => {
    const x = 76 + k * 238, y = 554, iw = 230, ih = 124;
    g.beginPath();
    g.roundRect(x, y, iw, ih, 12);
    g.fillStyle = "rgba(30,20,70,.7)";
    g.fill();
    g.strokeStyle = it.n > 0 ? `rgba(${it.rgb},.6)` : "rgba(150,130,220,.2)";
    g.lineWidth = 1.5;
    g.stroke();
    g.save();
    g.globalAlpha = it.n > 0 ? 1 : 0.4;
    itemIcon(g, it.kind, x + 44, y + 52, 54);
    g.restore();
    txt(g, it.name, x + 86, y + 30, 19, it.n > 0 ? "#fff" : "#8a82b8", "left", 900);
    txt(g, `${it.n} / ${ITEM_MAX}`, x + iw - 14, y + 30, 18, it.n > 0 ? "#ffe27a" : "#6a62a0", "right", 900);
    txt(g, it.line, x + 86, y + 56, 14, "#c9c2ff", "left", 600);
    g.beginPath();
    g.roundRect(x + 86, y + 72, 62, 28, 8);
    g.fillStyle = "rgba(255,255,255,.14)";
    g.fill();
    txt(g, `${it.key} 키`, x + 117, y + 87, 16, "#fff", "center", 800);
    txt(g, it.n > 0 ? "전투 중에 바로 써요" : "작업대에서 만들어요", x + 14, y + 112, 13, "#9a92d8", "left", 600);
  });

  // ── 작업대(오른쪽) ──
  panel(g, 590, 156, 630, 534, C.gold, 0.82);
  txt(g, "작업대", 616, 190, 20, "#ffe27a", "left", 800);
  txt(g, "재료를 직접 올려서 만들어요", 1200, 190, 14, "#8f87c8", "right", 600);
  g.beginPath();
  g.roundRect(606, 208, 598, 140, 16);
  const tg = g.createLinearGradient(0, 208, 0, 348);
  tg.addColorStop(0, "rgba(54,36,104,.9)");
  tg.addColorStop(1, "rgba(24,14,58,.9)");
  g.fillStyle = tg;
  g.fill();
  g.strokeStyle = `rgba(${C.gold},.5)`;
  g.lineWidth = 1.6;
  g.stroke();
  MAT_IDS.forEach((id, k) => benchSlot(G, g, id, k, t));
  g.fillStyle = view.r ? "#ffe27a" : "rgba(200,190,255,.35)";
  g.beginPath();
  g.moveTo(1038, 264);
  g.lineTo(1062, 278);
  g.lineTo(1038, 292);
  g.closePath();
  g.fill();
  const rx = 1076, ry = 224, rw = 116, rh = 108;
  const ready = !!view.r && !view.why;
  const shown = G.craftFlash > 0 && !benchTotal(G.bench) ? G.craftLast : null;
  g.beginPath();
  g.roundRect(rx, ry, rw, rh, 12);
  g.fillStyle = ready || shown ? "rgba(84,62,18,.9)" : "rgba(14,8,40,.7)";
  g.fill();
  g.strokeStyle = ready || shown ? `rgba(${C.gold},${0.75 + 0.25 * Math.sin(t * 6)})` : "rgba(150,130,220,.28)";
  g.lineWidth = ready || shown ? 2.6 : 1.4;
  if (!view.r && !shown) g.setLineDash([5, 5]);
  g.stroke();
  g.setLineDash([]);
  if (shown) {
    const pop = 1 + 0.3 * Math.max(0, G.craftFlash - 0.5) / 0.4;
    g.save();
    g.translate(BENCH_RES[0], 262);
    g.scale(pop, pop);
    g.globalCompositeOperation = "lighter";
    drawGlow(g, shown.r.rgb, 0, 0, 62, 0.7);
    g.globalCompositeOperation = "source-over";
    if (shown.r.kind === "sword") swordIcon(g, swordById(shown.sword || "iron"), 0, 0, 62, t);
    else recipeIcon(g, shown.r, 0, 0, 62);
    g.restore();
    txt(g, "완성!", BENCH_RES[0], 318, 15, "#ffe27a", "center", 900);
  } else if (view.r) {
    g.save();
    g.globalAlpha = view.why ? 0.45 : 1;
    g.globalCompositeOperation = "lighter";
    drawGlow(g, view.r.rgb, BENCH_RES[0], 262, 54, 0.45);
    g.globalCompositeOperation = "source-over";
    if (view.r.kind === "sword") {
      const tg2 = swordRepairTarget(b, G.inv.sword);
      swordIcon(g, tg2 || swordById("iron"), BENCH_RES[0], 262, 62, t);
    } else recipeIcon(g, view.r, BENCH_RES[0], 262, 62);
    g.restore();
    txt(g, fit(g, view.title, 104, 14, 800), BENCH_RES[0], 318, 14, ready ? "#ffe27a" : "#a8a0d4", "center", 800);
  } else txt(g, "?", BENCH_RES[0], 276, 50, G.bench && benchTotal(G.bench) ? "#7a72a8" : "#4a4378", "center", 900);

  if (view.r && !view.why) {
    txt(g, view.title, 606, 372, 20, "#ffe27a", "left", 900);
    txt(g, view.line, 1204, 372, 14, "#d8d2ff", "right", 600);
  } else if (view.r) {
    txt(g, view.title, 606, 372, 20, "#a8a0d4", "left", 900);
    txt(g, view.why, 1204, 372, 14, "#ffb0b8", "right", 700);
  } else if (benchTotal(G.bench)) {
    txt(g, "맞는 조합법이 없어요", 606, 372, 18, "#ffb08a", "left", 800);
    txt(g, "아래 조합법을 보고 개수를 맞춰 봐요", 1204, 372, 14, "#c9c2ff", "right", 600);
  } else {
    txt(g, "왼쪽 가방의 재료를 눌러 올려 봐요", 606, 372, 17, "#9a92d8", "left", 700);
    txt(g, "다 올렸으면 조합하기", 1204, 372, 14, "#8f87c8", "right", 600);
  }

  softBtn(G, g, 606, 392, 224, 46, "조합하기 (Enter)", ready, () => G.benchCraft(), 20);
  btn(G, g, 842, 392, 176, 46, "모두 내리기 (C)", () => G.benchClear(), false, 17, { disabled: !benchTotal(G.bench) });
  txt(g, "1~4 키: 올리기", 1204, 408, 12, "#8f87c8", "right", 600);
  txt(g, "Shift + 1~4: 내리기", 1204, 426, 12, "#8f87c8", "right", 600);

  txt(g, "조합법", 616, 468, 16, "#ffe27a", "left", 800);
  txt(g, "개수가 딱 맞아야 해요 · 회복약·폭탄은 같은 비율로 여러 개", 1204, 468, 12, "#8f87c8", "right", 600);
  RECIPES.forEach((r, k) => {
    const x = 606, y = 482 + k * 29, rw2 = 598, rh2 = 27;
    const hit = view.r === r;
    const near = !hit && nearRecipe(G.bench, r);
    g.beginPath();
    g.roundRect(x, y, rw2, rh2, 8);
    g.fillStyle = hit ? "rgba(255,210,74,.18)" : near ? "rgba(120,100,230,.26)" : "rgba(30,20,70,.55)";
    g.fill();
    g.strokeStyle = hit ? `rgba(${C.gold},.9)` : near ? "rgba(190,170,255,.6)" : "rgba(150,130,220,.18)";
    g.lineWidth = hit ? 1.8 : 1.2;
    g.stroke();
    recipeIcon(g, r, x + 20, y + 14, 22);
    txt(g, r.name, x + 40, y + 14, 15, hit ? "#ffe27a" : "#fff", "left", 800);
    MAT_IDS.filter((m) => r.cost[m]).forEach((m, c) => {
      const cx = x + 140 + c * 56;
      matIcon(g, m, cx, y + 14, 18);
      txt(g, `×${r.cost[m]}`, cx + 13, y + 15, 14, "#d8d2ff", "left", 800);
    });
    txt(g, fit(g, r.desc, 262, 12.5, 500), x + 318, y + 14, 12.5, "#b9b0ff", "left", 500);
  });
  G.ufx.drawAdd(g);
  g.globalCompositeOperation = "source-over";
}

function pipBar(g: G, x: number, y: number, w: number, h: number, frac: number, rgb: string, warn = false) {
  g.beginPath();
  g.roundRect(x, y, w, h, 4);
  g.fillStyle = "rgba(255,255,255,.16)";
  g.fill();
  if (frac <= 0) return;
  g.beginPath();
  g.roundRect(x, y, Math.max(h, w * Math.min(1, frac)), h, 4);
  g.fillStyle = warn ? "#ff9a7a" : `rgb(${rgb})`;
  g.fill();
}

function swordTab(G: Game, g: G, t: number) {
  const cur = G.world.sword;
  const b = G.world.bag;
  const left = cur.dur ? swordLeft(b, cur) : 0;
  panel(g, 60, 156, 500, 534, C.gold, 0.82);
  txt(g, "지금 든 칼", 86, 190, 20, "#ffe27a", "left", 800);
  g.globalCompositeOperation = "lighter";
  drawGlow(g, cur.rgb, 190, 300, 130, 0.35);
  g.globalCompositeOperation = "source-over";
  swordIcon(g, cur, 190, 300, 168, t);
  txt(g, cur.name, 300, 252, 30, "#fff", "left", 900);
  txt(g, `피해 ${cur.dmg} · 간격 ${cur.cd.toFixed(2)}초`, 300, 290, 17, `rgb(${cur.rgb})`, "left", 800);
  wrap(g, cur.desc, 230, 15).slice(0, 4).forEach((l, i) => txt(g, l, 300, 322 + i * 22, 15, "#d8d2ff", "left", 500));
  if (cur.dur) {
    txt(g, `내구도 ${left} / ${cur.dur}`, 86, 424, 16, left <= cur.dur * 0.1 ? "#ffd27a" : "#9fe8ff", "left", 900);
    pipBar(g, 86, 440, 448, 12, left / cur.dur, cur.rgb, left <= cur.dur * 0.1);
  } else txt(g, "내구도 — 부러지지 않아요", 86, 424, 16, "#ffe27a", "left", 900);
  g.fillStyle = "rgba(255,255,255,.12)";
  g.fillRect(86, 468, 448, 1);
  const notes = [
    "오른쪽에서 가진 칼을 눌러 바꿔 들어요",
    "칼은 적을 벨 때마다 닳고, 부러지면 나무검으로 바뀌어요",
    "작업대에서 쇠조각 3개로 칼을 고쳐요",
    "무기 상인의 야시장에서 새 칼을 살 수 있어요",
  ];
  notes.forEach((s, i) => txt(g, fit(g, s, 448, 15, i === 0 ? 800 : 600), 86, 498 + i * 32, 15, i === 0 ? "#ffe27a" : "#c9c2ff", "left", i === 0 ? 800 : 600));

  const list = G.inv.dev ? [...SWORDS, MAKER_SWORD] : SWORDS;
  panel(g, 590, 156, 630, 534, C.cyan, 0.82);
  txt(g, "가진 칼", 616, 190, 20, "#9fe8ff", "left", 800);
  txt(g, `${G.inv.swords.length} / ${list.length}`, 1200, 190, 18, "#9fe8ff", "right", 800);
  list.forEach((s, i) => {
    const x = 606 + (i % 3) * 202, y = 208 + Math.floor(i / 3) * 118, tw = 190, th = 110;
    const own = G.inv.swords.includes(s.id);
    const on = cur.id === s.id;
    const broke = own && swordBroken(b, s);
    const hov = own && !on && inside(G, x, y, tw, th);
    g.beginPath();
    g.roundRect(x, y, tw, th, 12);
    g.fillStyle = on ? "rgba(255,210,74,.14)" : hov ? "rgba(120,100,230,.38)" : "rgba(30,20,70,.7)";
    g.fill();
    g.strokeStyle = on ? "rgba(255,210,74,.85)" : broke ? "rgba(255,110,130,.6)" : own ? `rgba(${s.rgb},.55)` : "rgba(150,130,220,.2)";
    g.lineWidth = on ? 2.4 : 1.5;
    g.stroke();
    const show = own || on;
    g.save();
    g.globalAlpha = show ? (broke ? 0.5 : 1) : 0.28;
    swordIcon(g, s, x + 36, y + 40, 54, t + i);
    g.restore();
    txt(g, show ? fit(g, s.name, 110, 16, 900) : "???", x + 68, y + 28, 16, show ? "#fff" : "#6a62a0", "left", 900);
    txt(g, on ? "들고 있어요" : broke ? "부러졌어요" : own ? "눌러서 들기" : "미보유", x + 68, y + 52, 13, on ? "#ffe27a" : broke ? "#ff8aa0" : own ? "#9fe8ff" : "#6a62a0", "left", 800);
    if (own && s.dur) {
      const l = swordLeft(b, s);
      pipBar(g, x + 14, y + 80, tw - 28, 8, l / s.dur, s.rgb, l <= s.dur * 0.1);
      txt(g, `${l} / ${s.dur}`, x + tw - 14, y + 98, 12, broke ? "#ff8aa0" : "#c9c2ff", "right", 700);
    } else if (own) txt(g, "부러지지 않아요", x + tw / 2, y + 90, 12, "#ffe27a", "center", 700);
    if (hov) {
      G.cursor = "pointer";
      if (G.clicked) { G.clicked = false; G.equip(s.id); }
    }
  });
}

function powerTab(G: Game, g: G, t: number) {
  const h = G.world.hero;
  let focus: Focus | null = null;
  panel(g, 60, 156, 316, 534, C.violet, 0.82);

  panel(g, 388, 156, 372, 534, C.violet, 0.82);
  txt(g, "이번 판에 고른 힘", 412, 190, 20, "#b9b0ff", "left", 800);
  const ids = [...Object.keys(h.weapons), ...Object.keys(h.passives)];
  if (!ids.length) txt(g, "아직 고른 것이 없어요. 레벨업 때 골라요", 412, 240, 16, "#9a92d8", "left", 600);
  ids.slice(0, 12).forEach((id, i) => {
    const c = CARDS.find((x) => x.id === id)!;
    const lv = h.weapons[id] || h.passives[id];
    const fin = lv >= c.max && !!c.finale;
    const x = 404, y = 210 + i * 39, rw = 340;
    const hot = inside(G, x, y, rw, 35);
    if (hot) focus = { id, name: fin ? c.finale!.name : c.name, rgb: fin ? "255,236,150" : c.rgb };
    g.beginPath();
    g.roundRect(x, y, rw, 35, 9);
    g.fillStyle = fin ? "rgba(255,200,80,.12)" : hot ? "rgba(70,50,140,.8)" : "rgba(30,20,70,.7)";
    g.fill();
    g.strokeStyle = fin ? "rgba(255,210,90,.8)" : `rgba(${c.rgb},${hot ? 0.9 : 0.45})`;
    g.lineWidth = fin ? 2 : 1.3;
    g.stroke();
    icon(g, id, x + 22, y + 18, 24, fin ? "255,236,150" : c.rgb);
    txt(g, fin ? c.finale!.name : c.name, x + 46, y + 18, 16, fin ? "#ffe9a0" : "#fff", "left", 900);
    for (let k = 0; k < c.max; k++) {
      g.fillStyle = k < lv ? (fin ? "#ffd24a" : `rgb(${c.rgb})`) : "rgba(255,255,255,.2)";
      g.beginPath();
      g.arc(x + 176 + k * 11, y + 18, 3.4, 0, TAU);
      g.fill();
    }
    if (fin) {
      g.beginPath();
      g.roundRect(x + rw - 56, y + 6, 46, 23, 11);
      g.fillStyle = "#ffd24a";
      g.fill();
      txt(g, "종결", x + rw - 33, y + 18, 14, "#2a1604", "center", 900);
    } else txt(g, `Lv.${lv}`, x + rw - 12, y + 18, 16, `rgb(${c.rgb})`, "right", 900);
  });

  panel(g, 772, 156, 448, 534, C.cyan, 0.82);
  txt(g, "산 패시브", 798, 190, 20, "#9fe8ff", "left", 800);
  const have = PERKS.filter((p) => (G.inv.perks[p.id] || 0) > 0).length;
  txt(g, `${have} / ${PERKS.length}`, 1196, 190, 18, "#9fe8ff", "right", 800);
  PERKS.forEach((p, i) => {
    const y = 232 + i * 40;
    const lv = G.inv.perks[p.id] || 0;
    if (inside(G, 784, y - 19, 424, 38)) {
      focus = { id: p.id, name: p.name, rgb: p.rgb };
      g.fillStyle = "rgba(120,100,220,.16)";
      g.beginPath();
      g.roundRect(784, y - 19, 424, 38, 9);
      g.fill();
    }
    g.save();
    g.globalAlpha = lv > 0 ? 1 : 0.4;
    g.fillStyle = `rgb(${p.rgb})`;
    g.beginPath();
    g.arc(808, y, 6, 0, TAU);
    g.fill();
    txt(g, p.name, 826, y + 1, 17, "#fff", "left", 800);
    for (let k = 0; k < p.max; k++) {
      g.fillStyle = k < lv ? `rgb(${p.rgb})` : "rgba(255,255,255,.22)";
      g.beginPath();
      g.arc(946 + k * 13, y, 4.2, 0, TAU);
      g.fill();
    }
    g.restore();
    txt(g, lv > 0 ? PERK_EFFECT[p.id](lv) : "아직 없어요", 1198, y + 1, 14, lv > 0 ? "#d8d2ff" : "#6a62a0", "right", 600);
  });
  txt(g, "패시브는 마법 상인의 야시장에서 살 수 있어요", 798, 672, 14, "#9a92d8", "left", 600);

  lookStage(G, g, t, 60, 156, 316, 534, focus);
}

export function drawInventory(G: Game, g: G, t: number) {
  const space = cosmosOn(G);
  if (space) drawCosmos(G, g, t);
  else {
    g.fillStyle = "rgba(4,2,20,.92)";
    g.fillRect(0, 0, W, H);
  }
  outlined(g, "가방", 60, 56, 46, "#fff", "left");
  txt(g, "시간이 멈춰 있어요  ·  천천히 살펴봐요", 176, 64, 17, "#c9c2ff", "left", 700);
  bankChip(g, W - 200, 58, G.inv.bank);
  btn(G, g, W - 180, 32, 120, 52, "닫기", () => G.closeInv(), false, 20);
  TABS.forEach((name, i) => btn(G, g, 60 + i * 176, 102, 166, 44, name, () => { G.invTab = i; }, G.invTab === i, 18));
  txt(g, "← → 로 탭을 바꿔요", 1220, 124, 14, "#8f87c8", "right", 600);

  if (space) { cosmosClick(G); return; }
  if (G.invTab === 0) bagTab(G, g, t);
  else if (G.invTab === 1) swordTab(G, g, t);
  else powerTab(G, g, t);

  if (G.shopMsg.t > 0) txt(g, G.shopMsg.text, W / 2, 706, 17, G.shopMsg.ok ? "#9fffc4" : "#ffb0b8", "center", 800);
  else txt(g, "Esc 또는 B 로 돌아가요", W / 2, 706, 14, "#9a92d8", "center", 600);
}
