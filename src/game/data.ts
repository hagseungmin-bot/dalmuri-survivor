import { C } from "./util";

export type EnemyType = "slime" | "bat" | "ghost" | "skull" | "mage" | "golem" | "king" | "queen";

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  rgb: string;
  size: number;
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  slime: { name: "슬라임", hp: 14, speed: 62, dmg: 8, r: 17, xp: 1, rgb: C.green, size: 46 },
  bat: { name: "박쥐", hp: 8, speed: 150, dmg: 6, r: 12, xp: 1, rgb: C.pink, size: 42 },
  ghost: { name: "유령", hp: 24, speed: 88, dmg: 10, r: 16, xp: 2, rgb: C.cyan, size: 50 },
  skull: { name: "불꽃 해골", hp: 40, speed: 78, dmg: 12, r: 18, xp: 3, rgb: C.orange, size: 54 },
  mage: { name: "어둠의 마법사", hp: 30, speed: 70, dmg: 10, r: 17, xp: 4, rgb: C.violet, size: 58 },
  golem: { name: "용암 골렘", hp: 280, speed: 46, dmg: 22, r: 36, xp: 20, rgb: C.fire, size: 104 },
  king: { name: "슬라임 킹", hp: 3200, speed: 52, dmg: 26, r: 74, xp: 120, rgb: C.green, size: 190 },
  queen: { name: "슬라임 퀸", hp: 3800, speed: 58, dmg: 22, r: 66, xp: 150, rgb: C.pink, size: 184 },
};

export function spawnTable(t: number): [EnemyType, number][] {
  const m = t / 60;
  const tb: [EnemyType, number][] = [["slime", Math.max(3, 10 - m * 1.2)]];
  if (m >= 0.4) tb.push(["bat", 5 + m * 0.4]);
  if (m >= 1.2) tb.push(["ghost", 4]);
  if (m >= 2) tb.push(["skull", 4.5]);
  if (m >= 3.2) tb.push(["mage", 3]);
  if (m >= 4.5) tb.push(["golem", 0.5 + m * 0.08]);
  return tb;
}

export interface Card {
  id: string;
  kind: "weapon" | "passive" | "sword";
  name: string;
  max: number;
  rgb: string;
  desc: string[];
}

export const CARDS: Card[] = [
  { id: "bolt", kind: "weapon", name: "마력탄", max: 6, rgb: C.violet, desc: ["가까운 적에게 마력탄을 쏴요", "마력탄 +1발", "마력탄 피해 +30%", "관통 +1", "마력탄 +1발", "발사 속도 +30%"] },
  { id: "blades", kind: "weapon", name: "별빛 검", max: 6, rgb: C.cyan, desc: ["검 2자루가 몸 주위를 돌며 베어요", "검 +1자루", "회전 반경과 피해 증가", "검 +1자루", "회전 속도 +30%", "검 +2자루"] },
  { id: "lightning", kind: "weapon", name: "천둥", max: 6, rgb: C.gold, desc: ["번개가 적 사이를 튕기며 내리쳐요", "연쇄 +1", "피해 +30%", "연쇄 +2", "쿨타임 -25%", "번개 2줄기"] },
  { id: "meteor", kind: "weapon", name: "유성", max: 6, rgb: C.fire, desc: ["하늘에서 유성이 떨어져 폭발해요", "유성 +1개", "폭발 범위 +25%", "유성 +1개", "피해 +40%", "유성 +2개"] },
  { id: "nova", kind: "weapon", name: "서리 파동", max: 6, rgb: C.ice, desc: ["얼음 파동으로 적을 밀치고 느리게 해요", "범위 +20%", "피해 +50%", "쿨타임 -25%", "범위 +25%", "두 번 연속 방출"] },
  { id: "hp", kind: "passive", name: "생명의 축복", max: 5, rgb: C.red, desc: ["최대 체력 +25, 즉시 회복"] },
  { id: "speed", kind: "passive", name: "바람의 걸음", max: 5, rgb: C.green, desc: ["이동 속도 +8%"] },
  { id: "power", kind: "passive", name: "마력 증폭", max: 5, rgb: C.pink, desc: ["모든 피해 +12%"] },
  { id: "haste", kind: "passive", name: "빠른 시전", max: 5, rgb: C.gold, desc: ["쿨타임 -8%"] },
  { id: "magnet", kind: "passive", name: "끌어당김", max: 5, rgb: C.cyan, desc: ["경험치 흡수 범위 +35%"] },
  { id: "regen", kind: "passive", name: "재생", max: 5, rgb: C.green, desc: ["초당 체력 +0.6 회복"] },
  { id: "wisdom", kind: "passive", name: "지혜", max: 5, rgb: C.violet, desc: ["경험치 획득 +12%"] },
];

export const cardById = (id: string) => CARDS.find((c) => c.id === id)!;
export const cardDesc = (c: Card, lv: number) => c.desc[Math.min(lv, c.desc.length - 1)];
