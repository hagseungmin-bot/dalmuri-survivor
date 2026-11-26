import type { Card } from "./data";
import { C } from "./util";

export interface Sword {
  id: string;
  name: string;
  price: number;
  dmg: number;
  cd: number;
  range: number;
  half: number;
  knock: number;
  rgb: string;
  blade: string;
  desc: string;
  burn?: { dps: number; dur: number };
  poison?: { dps: number; dur: number };
  slow?: number;
  chain?: number;
  steal?: number;
}

export const SWORDS: Sword[] = [
  { id: "wood", name: "나무검", price: 0, dmg: 1, cd: 0.42, range: 140, half: 1.0, knock: 0.7, rgb: "230,200,150", blade: "#c89a5a", desc: "기본 검이에요. 피해 1, 가볍게 밀쳐내요" },
  { id: "iron", name: "철검", price: 60, dmg: 2, cd: 0.4, range: 150, half: 1.05, knock: 1, rgb: C.cyan, blade: "#cfe6f2", desc: "단단한 검이에요. 피해 2, 조금 더 빨라요" },
  { id: "fire", name: "불의 검", price: 150, dmg: 1, cd: 0.42, range: 150, half: 1.05, knock: 0.8, rgb: C.fire, blade: "#ff9a4a", desc: "베인 적이 4초 동안 불타요. 초당 3 화상 피해", burn: { dps: 3, dur: 4 } },
  { id: "ice", name: "서리 검", price: 150, dmg: 1, cd: 0.4, range: 150, half: 1.05, knock: 0.8, rgb: C.ice, blade: "#a8e6ff", desc: "베인 적이 2.5초 동안 느려져요", slow: 2.5 },
  { id: "poison", name: "독 송곳", price: 200, dmg: 1, cd: 0.3, range: 135, half: 0.9, knock: 0.5, rgb: C.green, blade: "#8ef0a0", desc: "아주 빨라요. 베인 적이 6초 동안 초당 2 중독 피해", poison: { dps: 2, dur: 6 } },
  { id: "thunder", name: "번개 검", price: 280, dmg: 2, cd: 0.45, range: 155, half: 1.05, knock: 0.9, rgb: C.gold, blade: "#fff08a", desc: "맞은 적 곁의 적 2마리에게 번개가 튀어요", chain: 2 },
  { id: "vampire", name: "흡혈검", price: 380, dmg: 2, cd: 0.42, range: 150, half: 1.05, knock: 0.8, rgb: C.red, blade: "#ff7a90", desc: "적을 벨 때마다 체력을 0.6 회복해요", steal: 0.6 },
  { id: "great", name: "거대 대검", price: 520, dmg: 2, cd: 0.78, range: 215, half: 1.45, knock: 2, rgb: C.pink, blade: "#d9b8ff", desc: "느리지만 아주 넓게 베고 멀리 날려 보내요" },
  { id: "moon", name: "달무리 검", price: 1500, dmg: 12, cd: 0.38, range: 200, half: 1.45, knock: 1.4, rgb: C.violet, blade: "#e6dcff", desc: "가장 강한 전설의 검. 피해 12에 화상까지 입혀요", burn: { dps: 5, dur: 3 } },
];

export const swordById = (id: string) => SWORDS.find((s) => s.id === id) || SWORDS[0];

export interface Perk {
  id: string;
  name: string;
  rgb: string;
  max: number;
  price: number;
  desc: string;
}

export const PERKS: Perk[] = [
  { id: "hp", name: "튼튼한 몸", rgb: C.red, max: 5, price: 40, desc: "시작 체력 +12" },
  { id: "speed", name: "가벼운 발걸음", rgb: C.green, max: 5, price: 40, desc: "이동 속도 +3%" },
  { id: "wisdom", name: "배움의 눈", rgb: C.violet, max: 5, price: 50, desc: "경험치 획득 +6%" },
  { id: "magnet", name: "작은 자석", rgb: C.cyan, max: 3, price: 50, desc: "경험치·금화 흡수 범위 +15%" },
  { id: "coin", name: "황금 손", rgb: C.gold, max: 5, price: 60, desc: "금화 가치 +15%" },
  { id: "crit", name: "날카로운 눈", rgb: C.orange, max: 5, price: 70, desc: "치명타 확률 +4%" },
  { id: "slash", name: "검술 단련", rgb: C.ice, max: 4, price: 70, desc: "베기 간격 -6%" },
  { id: "dash", name: "민첩함", rgb: C.cyan, max: 4, price: 80, desc: "대시 재사용 -6%" },
  { id: "parry", name: "패링 감각", rgb: C.white, max: 3, price: 90, desc: "패링 유지 시간 +0.04초" },
  { id: "regen", name: "숨 고르기", rgb: C.green, max: 3, price: 100, desc: "초당 체력 +0.3 회복" },
  { id: "revive", name: "달빛 부적", rgb: C.pink, max: 1, price: 600, desc: "쓰러지면 체력 절반으로 한 번 부활해요" },
];

export const perkCost = (p: Perk, lv: number) => p.price * (lv + 1);

export interface Save {
  bank: number;
  swords: string[];
  sword: string;
  perks: Record<string, number>;
  buys: string[];
}

// 설정에서 캐시로 한 번 사 두면, 설정(또는 단축키)에서 켜고 끌 수 있는 편의 기능이에요.
export const FAST_MUL = 3;
export type GadgetId = "fast" | "calm";
export interface Gadget { id: GadgetId; name: string; price: number; desc: string }
export const GADGETS: Gadget[] = [
  { id: "fast", name: `시간 ${FAST_MUL}배속`, price: 800, desc: `게임 전체가 ${FAST_MUL}배 빠르게 흘러요` },
  { id: "calm", name: "화면 진동 없애기", price: 200, desc: "맞거나 터져도 화면이 안 흔들려요" },
];
export const gadgetById = (id: string) => GADGETS.find((x) => x.id === id);

const r1 = (n: number) => String(Math.round(n * 100) / 100);

// 산 레벨 전체의 효과를 한 줄로 보여 줘요.
export const PERK_EFFECT: Record<string, (lv: number) => string> = {
  hp: (n) => `시작 체력 +${12 * n}`,
  speed: (n) => `이동 속도 +${3 * n}%`,
  wisdom: (n) => `경험치 획득 +${6 * n}%`,
  magnet: (n) => `흡수 범위 +${15 * n}%`,
  coin: (n) => `금화 가치 +${15 * n}%`,
  crit: (n) => `치명타 확률 +${4 * n}%`,
  slash: (n) => `베기 간격 -${6 * n}%`,
  dash: (n) => `대시 재사용 -${6 * n}%`,
  parry: (n) => `패링 유지 +${r1(0.04 * n)}초`,
  regen: (n) => `초당 체력 +${r1(0.3 * n)} 회복`,
  revive: () => "쓰러지면 한 번 부활해요",
};

export const perkById = (id: string) => PERKS.find((p) => p.id === id);

// 코드로 얻는 전부: 칼 9종, 패시브 11종 최대 레벨
export function applyAllCode(inv: Save): boolean {
  let changed = false;
  for (const sw of SWORDS) if (!inv.swords.includes(sw.id)) { inv.swords.push(sw.id); changed = true; }
  for (const p of PERKS) if ((inv.perks[p.id] || 0) < p.max) { inv.perks[p.id] = p.max; changed = true; }
  return changed;
}

export const SWORD_TIERS: string[][] = [[], ["iron", "fire", "ice", "poison"], ["thunder", "vampire", "great"], ["moon"]];

const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// 단계(1~3)에 맞는 칼 3자루. 지금 든 칼은 빼고 보여 줘요.
export function swordChoices(tier: number, cur: string): Sword[] {
  const t = Math.min(3, Math.max(1, tier));
  let ids = t === 3 ? ["moon", ...shuffle(SWORD_TIERS[2]).slice(0, 2)] : shuffle(SWORD_TIERS[t]);
  ids = ids.filter((id) => id !== cur).slice(0, 3);
  for (let k = t - 1; ids.length < 3 && k >= 1; k--)
    for (const id of shuffle(SWORD_TIERS[k])) if (ids.length < 3 && id !== cur && !ids.includes(id)) ids.push(id);
  return ids.map(swordById);
}

export const swordCard = (sw: Sword): Card => ({ id: sw.id, kind: "sword", name: sw.name, max: 1, rgb: sw.rgb, desc: [sw.desc] });
