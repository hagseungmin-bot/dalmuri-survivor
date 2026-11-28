import { PERKS, SWORDS, findSword, perkCost, type Sword } from "./shop";
import { C, TAU } from "./util";

type G = CanvasRenderingContext2D;

export type MatId = "herb" | "scrap" | "cloth" | "dust";
export type Mats = Record<MatId, number>;
export const MAT_IDS: MatId[] = ["herb", "scrap", "cloth", "dust"];
export const MAT_MAX = 99;
export const ITEM_MAX = 5;
export const REPAIR_AMOUNT = 4;
export const SWORD_REPAIR = 80;
export const POTION_HEAL = 0.35;

export interface MatDef { id: MatId; name: string; rgb: string; desc: string; hold: number }
export const MATS: Record<MatId, MatDef> = {
  herb: { id: "herb", name: "약초", rgb: C.green, desc: "회복약을 만들어요", hold: 0.6 },
  scrap: { id: "scrap", name: "쇠조각", rgb: "190,205,225", desc: "방패와 폭탄의 뼈대예요", hold: 0.8 },
  cloth: { id: "cloth", name: "천 조각", rgb: "255,170,215", desc: "방패를 덧대는 데 써요", hold: 0.6 },
  dust: { id: "dust", name: "달빛 가루", rgb: C.violet, desc: "달빛 방패와 폭탄에 써요", hold: 1 },
};

export const emptyMats = (): Mats => ({ herb: 0, scrap: 0, cloth: 0, dust: 0 });
export const cleanMats = (m: Partial<Mats> | undefined): Mats => {
  const out = emptyMats();
  for (const id of MAT_IDS) {
    const v = Number(m?.[id]);
    out[id] = Number.isFinite(v) ? Math.max(0, Math.min(MAT_MAX, Math.floor(v))) : 0;
  }
  return out;
};

export interface ShieldDef { id: string; name: string; max: number; rgb: string; desc: string }
export const SHIELDS: ShieldDef[] = [
  { id: "wood", name: "나무 방패", max: 6, rgb: "214,166,102", desc: "기본 방패예요" },
  { id: "iron", name: "철 방패", max: 10, rgb: "190,215,238", desc: "단단해서 오래 버텨요" },
  { id: "moon", name: "달빛 방패", max: 14, rgb: C.violet, desc: "달빛이 스민 가장 튼튼한 방패예요" },
];
export const shieldById = (id: string) => SHIELDS.find((s) => s.id === id) || SHIELDS[0];
// 7325 코드의 제작자 방패예요. 닳지 않고 패링이 아주 길어요(가방에서 켜고 꺼요).
export const MAKER_SHIELD: ShieldDef = { id: "maker", name: "제작자의 방패", max: 99, rgb: C.gold, desc: "제작자 전용 사기 방패예요. 닳지 않고 패링이 아주 길어요" };

export type RecipeKind = "shield" | "repair" | "sword" | "potion" | "bomb";
export interface Recipe {
  id: string;
  kind: RecipeKind;
  name: string;
  desc: string;
  rgb: string;
  cost: Partial<Mats>;
  shield?: string;
}
export const RECIPES: Recipe[] = [
  { id: "wood", kind: "shield", shield: "wood", name: "나무 방패", desc: "내구도 6 · 기본 방패", rgb: SHIELDS[0].rgb, cost: { scrap: 2, cloth: 1 } },
  { id: "iron", kind: "shield", shield: "iron", name: "철 방패", desc: "내구도 10 · 훨씬 오래 버텨요", rgb: SHIELDS[1].rgb, cost: { scrap: 5, cloth: 2 } },
  { id: "moon", kind: "shield", shield: "moon", name: "달빛 방패", desc: "내구도 14 · 가장 튼튼해요", rgb: SHIELDS[2].rgb, cost: { scrap: 6, cloth: 2, dust: 3 } },
  { id: "repair", kind: "repair", name: "방패 수리", desc: `내구도 +${REPAIR_AMOUNT} · 지금 든 방패를 고쳐요`, rgb: C.gold, cost: { scrap: 2 } },
  { id: "sword", kind: "sword", name: "칼 수리", desc: `내구도 +${SWORD_REPAIR} · 든 칼이나 부러진 칼을 고쳐요`, rgb: C.cyan, cost: { scrap: 3 } },
  { id: "potion", kind: "potion", name: "회복약", desc: "체력 35% 회복 · 1번 키로 마셔요", rgb: C.red, cost: { herb: 2 } },
  { id: "bomb", kind: "bomb", name: "달빛 폭탄", desc: "넓게 터지고 적이 느려져요 · 2번 키", rgb: C.violet, cost: { scrap: 2, dust: 1 } },
];

export interface Bag { mats: Mats; shield: string; dur: number; potion: number; bomb: number; sdur: Record<string, number>; maker: boolean }
export const newBag = (): Bag => ({ mats: emptyMats(), shield: SHIELDS[0].id, dur: SHIELDS[0].max, potion: 0, bomb: 0, sdur: {}, maker: false });

export const effShield = (b: Bag) => (b.maker ? MAKER_SHIELD : shieldById(b.shield));
export const shieldBroken = (b: Bag) => !b.maker && b.dur <= 0;

export const swordLeft = (b: Bag, sw: Sword) => (sw.dur ? Math.max(0, b.sdur[sw.id] ?? sw.dur) : 0);
export const swordBroken = (b: Bag, sw: Sword) => !!sw.dur && (b.sdur[sw.id] ?? sw.dur) <= 0;

// 칼 수리 대상: 지금 든 칼이 닳았으면 그 칼, 아니면 가장 많이 닳은(부러진) 칼이에요.
export function swordRepairTarget(b: Bag, cur: string): Sword | null {
  const sw = findSword(cur);
  if (sw?.dur && swordLeft(b, sw) < sw.dur) return sw;
  let best: Sword | null = null;
  let ratio = 2;
  for (const id of Object.keys(b.sdur)) {
    const s = findSword(id);
    if (!s?.dur) continue;
    const r = swordLeft(b, s) / s.dur;
    if (r < 1 && r < ratio) { ratio = r; best = s; }
  }
  return best;
}
export function cleanBag(b: Partial<Bag> | undefined): Bag {
  const out = newBag();
  if (!b) return out;
  out.mats = cleanMats(b.mats);
  out.shield = shieldById(String(b.shield)).id;
  const max = shieldById(out.shield).max;
  const d = Number(b.dur);
  out.dur = Number.isFinite(d) ? Math.max(0, Math.min(max, Math.floor(d))) : max;
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(ITEM_MAX, Math.floor(Number(v)))) : 0);
  out.potion = n(b.potion);
  out.bomb = n(b.bomb);
  out.maker = !!b.maker;
  if (b.sdur && typeof b.sdur === "object") {
    for (const [id, v] of Object.entries(b.sdur)) {
      const sw = findSword(id);
      const d2 = Number(v);
      if (sw?.dur && Number.isFinite(d2)) out.sdur[id] = Math.max(0, Math.min(sw.dur, Math.floor(d2)));
    }
  }
  return out;
}

export function costText(cost: Partial<Mats>) {
  return MAT_IDS.filter((m) => cost[m]).map((m) => `${MATS[m].name} ${cost[m]}`).join(" · ");
}

export const isMulti = (r: Recipe) => r.kind === "potion" || r.kind === "bomb";
export const benchTotal = (n: Mats) => MAT_IDS.reduce((sum, m) => sum + n[m], 0);

// 작업대에 올린 재료가 딱 맞는 조합법을 찾아요. 회복약·폭탄은 같은 비율로 여러 개를 한꺼번에 만들 수 있어요.
export function matchBench(n: Mats): { r: Recipe; k: number } | null {
  if (!benchTotal(n)) return null;
  for (const r of RECIPES) {
    let k = -1;
    let ok = true;
    for (const m of MAT_IDS) {
      const c = r.cost[m] || 0;
      if (!c) { if (n[m]) { ok = false; break; } continue; }
      if (!n[m] || n[m] % c) { ok = false; break; }
      const q = n[m] / c;
      if (k < 0) k = q;
      else if (q !== k) { ok = false; break; }
    }
    if (ok && k >= 1 && (isMulti(r) || k === 1)) return { r, k };
  }
  return null;
}

// 지금 올린 재료에서 조금만 더 올리면 만들 수 있는 조합법이에요(조합법 목록에서 반짝여요).
export function nearRecipe(n: Mats, r: Recipe): boolean {
  if (!benchTotal(n)) return false;
  return MAT_IDS.every((m) => n[m] <= (r.cost[m] || 0) * (isMulti(r) ? ITEM_MAX : 1));
}

// 재료는 이미 작업대에 올라가 있으니, 여기서는 만든 결과를 받을 수 있는지만 살펴요.
export function craftCheck(b: Bag, r: Recipe, cur: string, k = 1): string {
  const sh = shieldById(b.shield);
  if (r.kind === "shield") {
    const nx = shieldById(r.shield!);
    if (sh.id === nx.id && b.dur >= sh.max) return "이미 새 방패예요";
    if (sh.max > nx.max && b.dur > 0) return "더 좋은 방패를 쓰고 있어요";
  } else if (r.kind === "repair") {
    if (b.dur >= sh.max) return "방패가 멀쩡해요";
  } else if (r.kind === "sword") {
    if (!swordRepairTarget(b, cur)) return "칼이 멀쩡해요";
  } else if (r.kind === "potion") {
    if (b.potion + k > ITEM_MAX) return `회복약은 ${ITEM_MAX}개까지 들 수 있어요`;
  } else if (b.bomb + k > ITEM_MAX) return `폭탄은 ${ITEM_MAX}개까지 들 수 있어요`;
  return "";
}

export interface CraftDone { msg: string; sword?: string }

function fixSword(b: Bag, cur: string, amount: number): CraftDone {
  const sw = swordRepairTarget(b, cur)!;
  const left = Math.min(sw.dur!, swordLeft(b, sw) + amount);
  b.sdur[sw.id] = left;
  return { msg: `${sw.name}을 고쳤어요 (${left}/${sw.dur})`, sword: sw.id };
}

export function applyCraft(b: Bag, r: Recipe, cur: string, k = 1): CraftDone {
  if (r.kind === "shield") {
    const nx = shieldById(r.shield!);
    b.shield = nx.id;
    b.dur = nx.max;
    return { msg: `${nx.name}를 만들었어요` };
  }
  if (r.kind === "repair") {
    const sh = shieldById(b.shield);
    b.dur = Math.min(sh.max, b.dur + REPAIR_AMOUNT);
    return { msg: `방패를 고쳤어요 (${b.dur}/${sh.max})` };
  }
  if (r.kind === "sword") return fixSword(b, cur, SWORD_REPAIR);
  if (r.kind === "potion") {
    b.potion += k;
    return { msg: k > 1 ? `회복약 ${k}개를 만들었어요` : "회복약을 만들었어요" };
  }
  b.bomb += k;
  return { msg: k > 1 ? `달빛 폭탄 ${k}개를 만들었어요` : "달빛 폭탄을 만들었어요" };
}

// 작업대 결과 칸에 미리 보여 줄 내용이에요.
export interface BenchView { r: Recipe | null; k: number; why: string; title: string; line: string }
export function benchView(b: Bag, n: Mats, cur: string): BenchView {
  const m = matchBench(n);
  if (!m) return { r: null, k: 0, why: "", title: "", line: "" };
  const { r, k } = m;
  let title = k > 1 ? `${r.name} ×${k}` : r.name;
  let line = r.desc;
  if (r.kind === "sword") {
    const sw = swordRepairTarget(b, cur);
    if (sw) {
      const left = swordLeft(b, sw);
      title = `${sw.name} 수리`;
      line = `내구도 ${left} → ${Math.min(sw.dur!, left + SWORD_REPAIR)}`;
    }
  }
  return { r, k, why: craftCheck(b, r, cur, k), title, line };
}

export type VendorKind = "witch" | "smith";
export const VENDOR_NAME: Record<VendorKind, string> = { witch: "마법 상인", smith: "무기 상인" };
export interface Offer { kind: "sword" | "perk" | "supply"; id: string; disc: number; base: number; price: number; bought: boolean; lv?: number }

const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

const pickDisc = () => {
  const r = Math.random();
  return r < 0.3 ? 0.1 : r < 0.6 ? 0.2 : r < 0.8 ? 0.3 : r < 0.92 ? 0.4 : 0.5;
};

// 칼·패시브를 다 모았을 때 상인이 대신 파는 보급품이에요(이번 판에서 바로 쓰는 물건).
export interface Supply { id: string; name: string; desc: string; base: number; rgb: string; icon: "potion" | "bomb" | "repair" | "sword" | MatId; potion?: number; bomb?: number; repair?: number; sword?: number; mats?: Partial<Mats> }
const SUPPLIES: Supply[] = [
  { id: "s_potion1", name: "회복약 1개", desc: "체력을 35% 회복해요", base: 40, rgb: C.red, icon: "potion", potion: 1 },
  { id: "s_potion3", name: "회복약 3개", desc: "한꺼번에 사면 더 싸요", base: 105, rgb: C.red, icon: "potion", potion: 3 },
  { id: "s_bomb1", name: "달빛 폭탄 1개", desc: "범위 폭발로 몬스터를 둔하게 해요", base: 55, rgb: C.violet, icon: "bomb", bomb: 1 },
  { id: "s_bomb3", name: "달빛 폭탄 3개", desc: "한꺼번에 사면 더 싸요", base: 145, rgb: C.violet, icon: "bomb", bomb: 3 },
  { id: "s_set", name: "보급 세트", desc: "회복약 2개와 폭탄 1개", base: 120, rgb: C.gold, icon: "potion", potion: 2, bomb: 1 },
  { id: "s_repair1", name: "방패 수리", desc: `내구도 +${REPAIR_AMOUNT} · 든 방패를 고쳐요`, base: 35, rgb: C.gold, icon: "repair", repair: 1 },
  { id: "s_repair2", name: "방패 정비", desc: `내구도 +${REPAIR_AMOUNT * 2} · 든 방패를 크게 고쳐요`, base: 65, rgb: C.gold, icon: "repair", repair: 2 },
  { id: "s_sword1", name: "칼 수리", desc: `내구도 +${SWORD_REPAIR} · 든 칼이나 부러진 칼을 고쳐요`, base: 45, rgb: C.cyan, icon: "sword", sword: 1 },
  { id: "s_sword2", name: "칼 정비", desc: `내구도 +${SWORD_REPAIR * 2} · 칼을 크게 고쳐요`, base: 80, rgb: C.cyan, icon: "sword", sword: 2 },
  { id: "s_herb", name: "약초 꾸러미", desc: "약초 6개", base: 50, rgb: C.green, icon: "herb", mats: { herb: 6 } },
  { id: "s_dust", name: "달빛 가루 꾸러미", desc: "달빛 가루 4개", base: 70, rgb: C.violet, icon: "dust", mats: { dust: 4 } },
  { id: "s_scrap", name: "쇠조각 꾸러미", desc: "쇠조각 6개", base: 50, rgb: "190,205,225", icon: "scrap", mats: { scrap: 6 } },
  { id: "s_cloth", name: "천 조각 꾸러미", desc: "천 조각 4개", base: 40, rgb: "255,170,215", icon: "cloth", mats: { cloth: 4 } },
];
const SUPPLY_OF: Record<VendorKind, string[]> = {
  witch: ["s_potion1", "s_potion3", "s_bomb1", "s_set", "s_herb", "s_dust"],
  smith: ["s_sword1", "s_sword2", "s_repair1", "s_repair2", "s_scrap", "s_cloth"],
};
export const supplyById = (id: string) => SUPPLIES.find((x) => x.id === id);

export function supplyCheck(b: Bag, s: Supply, cur: string): string {
  const sh = shieldById(b.shield);
  if (s.repair && b.dur >= sh.max) return "방패가 멀쩡해요";
  if (s.sword && !swordRepairTarget(b, cur)) return "칼이 멀쩡해요";
  if (s.potion && !s.bomb && b.potion >= ITEM_MAX) return `회복약은 ${ITEM_MAX}개까지 들 수 있어요`;
  if (s.bomb && !s.potion && b.bomb >= ITEM_MAX) return `폭탄은 ${ITEM_MAX}개까지 들 수 있어요`;
  if (s.potion && s.bomb && b.potion >= ITEM_MAX && b.bomb >= ITEM_MAX) return "회복약과 폭탄이 가득해요";
  if (s.mats && MAT_IDS.every((m) => !s.mats![m] || b.mats[m] >= MAT_MAX)) return `재료는 ${MAT_MAX}개까지 들 수 있어요`;
  return "";
}

export function applySupply(b: Bag, s: Supply, cur: string): CraftDone {
  let sword: string | undefined;
  if (s.sword) sword = fixSword(b, cur, SWORD_REPAIR * s.sword).sword;
  if (s.potion) b.potion = Math.min(ITEM_MAX, b.potion + s.potion);
  if (s.bomb) b.bomb = Math.min(ITEM_MAX, b.bomb + s.bomb);
  if (s.repair) {
    const sh = shieldById(b.shield);
    b.dur = Math.min(sh.max, b.dur + REPAIR_AMOUNT * s.repair);
  }
  if (s.mats) for (const m of MAT_IDS) if (s.mats[m]) b.mats[m] = Math.min(MAT_MAX, b.mats[m] + s.mats[m]!);
  return { msg: `「${s.name}」 구매 완료!`, sword };
}

export function makeOffers(kind: VendorKind, owned: string[], perks: Record<string, number>): Offer[] {
  const out: Offer[] = [];
  const add = (k: Offer["kind"], id: string, base: number, lv?: number) => {
    const disc = pickDisc();
    out.push({ kind: k, id, disc, base, price: Math.max(1, Math.round(base * (1 - disc))), bought: false, lv });
  };
  if (kind === "smith") for (const s of shuffle(SWORDS.filter((x) => x.price > 0 && !owned.includes(x.id))).slice(0, 6)) add("sword", s.id, s.price);
  else for (const p of shuffle(PERKS.filter((x) => (perks[x.id] || 0) < x.max)).slice(0, 6)) add("perk", p.id, perkCost(p, perks[p.id] || 0), perks[p.id] || 0);
  if (!out.length) for (const id of SUPPLY_OF[kind]) add("supply", id, supplyById(id)!.base);
  return out;
}

export function matIcon(g: G, id: MatId, cx: number, cy: number, s: number, bob = 0) {
  g.save();
  g.translate(cx, cy + bob);
  g.scale(s / 40, s / 40);
  g.lineJoin = "round";
  g.lineCap = "round";
  if (id === "herb") {
    g.strokeStyle = "#2c7d3e";
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(0, 17);
    g.lineTo(0, 2);
    g.stroke();
    for (const [a, len] of [[-0.95, 17], [0.95, 17], [0, 21]] as const) {
      g.save();
      g.translate(0, 9);
      g.rotate(a);
      g.fillStyle = a === 0 ? "#8dffa8" : "#58e481";
      g.beginPath();
      g.ellipse(0, -len / 2, 6.6, len / 2, 0, 0, TAU);
      g.fill();
      g.strokeStyle = "rgba(18,88,40,.75)";
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -len + 2);
      g.stroke();
      g.restore();
    }
  } else if (id === "scrap") {
    const shard = (pts: number[], fill: string) => {
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, pts[i], pts[i + 1]);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.55)";
      g.lineWidth = 1.4;
      g.stroke();
    };
    shard([-17, 8, -9, -9, 2, -3, -1, 12], "#8fa0b8");
    shard([-2, 12, 3, -14, 15, -6, 13, 11], "#c3d0e4");
    shard([-9, 14, -4, 6, 6, 8, 5, 16], "#6b7a92");
  } else if (id === "cloth") {
    g.fillStyle = "#ffb2dc";
    g.strokeStyle = "#ff7cc0";
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(-16, -12, 32, 26, 6);
    g.fill();
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,.7)";
    g.setLineDash([3, 3]);
    g.beginPath();
    g.roundRect(-12, -8, 24, 18, 4);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = "rgba(190,60,140,.55)";
    g.beginPath();
    g.moveTo(-16, 2);
    g.quadraticCurveTo(0, 8, 16, 0);
    g.stroke();
  } else {
    g.fillStyle = "#6a4ad0";
    g.beginPath();
    g.moveTo(-15, 15);
    g.quadraticCurveTo(-13, 0, 0, -2);
    g.quadraticCurveTo(13, 0, 15, 15);
    g.closePath();
    g.fill();
    g.fillStyle = "#b99bff";
    for (const [x, y, r] of [[-5, 8, 2.4], [4, 5, 3], [8, 11, 2], [-9, 12, 1.8], [0, 12, 2.2]] as const) {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(0, -17);
    g.lineTo(3, -8);
    g.lineTo(12, -5);
    g.lineTo(3, -2);
    g.lineTo(0, 6);
    g.lineTo(-3, -2);
    g.lineTo(-12, -5);
    g.lineTo(-3, -8);
    g.closePath();
    g.fill();
  }
  g.restore();
}

export const anyShield = (id: string) => (id === MAKER_SHIELD.id ? MAKER_SHIELD : shieldById(id));

export function shieldIcon(g: G, id: string, cx: number, cy: number, s: number, broken = false) {
  const d = anyShield(id);
  g.save();
  g.translate(cx, cy);
  g.scale(s / 40, s / 40);
  g.lineJoin = "round";
  const body = () => {
    g.beginPath();
    g.moveTo(-15, -17);
    g.lineTo(15, -17);
    g.lineTo(15, 0);
    g.quadraticCurveTo(15, 12, 0, 19);
    g.quadraticCurveTo(-15, 12, -15, 0);
    g.closePath();
  };
  body();
  const gr = g.createLinearGradient(0, -17, 0, 19);
  if (id === "wood") { gr.addColorStop(0, "#c4915a"); gr.addColorStop(1, "#7a4c2a"); }
  else if (id === "iron") { gr.addColorStop(0, "#dbe8f5"); gr.addColorStop(1, "#7d93ad"); }
  else if (id === "maker") { gr.addColorStop(0, "#fff3b8"); gr.addColorStop(1, "#c98a0a"); }
  else { gr.addColorStop(0, "#c8b0ff"); gr.addColorStop(1, "#5a3fb8"); }
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = `rgb(${d.rgb})`;
  g.lineWidth = 3;
  g.stroke();
  g.save();
  body();
  g.clip();
  g.strokeStyle = "rgba(255,255,255,.4)";
  g.lineWidth = 1.6;
  if (id === "wood") for (const x of [-5, 5]) { g.beginPath(); g.moveTo(x, -17); g.lineTo(x, 19); g.stroke(); }
  else if (id === "iron") for (const [x, y] of [[-10, -11], [10, -11], [-10, 2], [10, 2], [0, 12]] as const) { g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(x, y, 1.9, 0, TAU); g.fill(); }
  else if (id === "maker") {
    g.fillStyle = "rgba(255,255,255,.95)";
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 4.2 : 10;
      (i ? g.lineTo : g.moveTo).call(g, Math.cos(a) * r, -1 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  } else {
    g.fillStyle = "rgba(255,255,255,.92)";
    g.beginPath();
    g.arc(0, -1, 8, 0, TAU);
    g.fill();
    g.fillStyle = "#5a3fb8";
    g.beginPath();
    g.arc(3.5, -3, 7, 0, TAU);
    g.fill();
  }
  g.restore();
  if (broken) {
    g.strokeStyle = "rgba(10,4,24,.95)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-3, -17);
    g.lineTo(2, -6);
    g.lineTo(-4, 2);
    g.lineTo(3, 12);
    g.lineTo(0, 19);
    g.stroke();
  }
  g.restore();
}

export function itemIcon(g: G, kind: "potion" | "bomb" | "repair", cx: number, cy: number, s: number) {
  g.save();
  g.translate(cx, cy);
  g.scale(s / 40, s / 40);
  g.lineJoin = "round";
  g.lineCap = "round";
  if (kind === "potion") {
    g.fillStyle = "#ff5a82";
    g.strokeStyle = "rgba(255,230,240,.9)";
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-5, -16);
    g.lineTo(5, -16);
    g.lineTo(5, -7);
    g.quadraticCurveTo(16, -2, 14, 10);
    g.quadraticCurveTo(12, 18, 0, 18);
    g.quadraticCurveTo(-12, 18, -14, 10);
    g.quadraticCurveTo(-16, -2, -5, -7);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#c9a26a";
    g.fillRect(-6, -21, 12, 6);
    g.fillStyle = "rgba(255,255,255,.55)";
    g.beginPath();
    g.ellipse(-6, 6, 2.6, 6, 0.3, 0, TAU);
    g.fill();
  } else if (kind === "bomb") {
    const gr = g.createRadialGradient(-4, 0, 2, 0, 3, 16);
    gr.addColorStop(0, "#d9c6ff");
    gr.addColorStop(1, "#5a3fb8");
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 4, 14, 0, TAU);
    g.fill();
    g.strokeStyle = "#e8dcff";
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = "#c9a26a";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(4, -9);
    g.quadraticCurveTo(10, -16, 14, -14);
    g.stroke();
    g.fillStyle = "#ffe27a";
    g.beginPath();
    g.arc(15, -15, 3.4, 0, TAU);
    g.fill();
  } else {
    g.strokeStyle = `rgb(${C.gold})`;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-14, 14);
    g.lineTo(8, -8);
    g.stroke();
    g.fillStyle = "#d9e2f0";
    g.beginPath();
    g.roundRect(4, -18, 14, 12, 3);
    g.fill();
    g.strokeStyle = "#7d93ad";
    g.lineWidth = 2;
    g.stroke();
  }
  g.restore();
}
