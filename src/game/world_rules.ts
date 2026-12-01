// World 가 쓰는 모양(타입)과 수치예요. 규칙·밸런스 숫자(층·대전·베기·패링 등)는 여기서 바꿔요.

import type { Fly } from "./fling";
import { CARDS, ENEMIES, type Card, type EnemyType } from "./data";
import type { Bag, MatId, Offer, VendorKind } from "./craft";
import { C, clamp } from "./util";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ev = { k: string; [x: string]: any };

export interface Enemy {
  type: EnemyType; x: number; y: number; r: number; hp: number; maxHp: number; speed: number; dmg: number; xp: number;
  flash: number; slow: number; t: number; face: number; cd: number; bladeCd: number;
  boss: boolean; tier: number; burn: number; burnD: number; poi: number; poiD: number; dotT: number; dead: boolean; kx: number; ky: number; phase: number; ai: number; ai2: number; big: boolean;
  frozen: number;
  id: number; nx?: number; ny?: number;
  fly?: Fly;
}
export interface Shot {
  x: number; y: number; vx: number; vy: number; dmg: number; pierce: number; life: number; r: number;
  hostile: boolean; rgb: string; hits: Enemy[]; homing: number;
}
export interface Gem { x: number; y: number; v: number; rgb: string; magnet: boolean; vs: number; t: number; heart: boolean; coin: boolean }
export interface Shroom { x: number; y: number; t: number }
export interface Arc { a: number; t: number; max: number; rgb: string; half: number; R: number }
export interface Cine { t: number; dur: number; x: number; y: number; title: string; sub: string; slam: boolean }
export interface Strike { x: number; y: number; t: number; delay: number; r: number; dmg: number; kind: "meteor" | "slam"; hit: boolean; rgb?: string; spawn?: number; fin?: boolean }
export interface Wave { x: number; y: number; r: number; max: number; speed: number; dmg: number; hits: Enemy[]; fin?: boolean }
export interface MatNode { x: number; y: number; id: MatId; t: number; prog: number }
export interface MatDrop { x: number; y: number; id: MatId; t: number; vs: number }
export interface Bomb { x0: number; y0: number; x1: number; y1: number; t: number; dur: number }
export interface Zone { x: number; y: number; r: number; life: number; max: number; kind: "fire" | "elec"; dmg: number; tick: number }
export interface Vendor { kind: VendorKind; x: number; y: number; t: number; max: number; offers: Offer[] }
export interface Decal { x: number; y: number; r: number; life: number; max: number; rgb: string }
export interface Ghost { x: number; y: number; face: number; life: number }
// 같이 하는 다른 사람이에요.
export interface Ally {
  slot: number; name: string; ci: number;
  x: number; y: number; tx: number; ty: number; vx: number; vy: number;
  face: number; hp: number; maxHp: number; lvl: number; kills: number;
  down: number; parry: number; inv: boolean; dash: boolean; anim: number; maker: boolean; seen: boolean; raw: number[];
}
export type HitRep = [number, number, number, number, number];
export const REVIVE_TIME = 20;

// 서로 대전: 몬스터 없는 경기장에서 칼·패링·대시로만 싸워요.
export const DUEL_HP = 100;
export const DUEL_DMG = 20;
export const DUEL_WINDUP = 0.18;
export const DUEL_SLASH_CD = 0.5;
export const DUEL_STUN = 0.9;
export const DUEL_COUNT = 3.2;
export const DUEL_BODY = 30;
export const DUEL_WINS = 2;
export const ARENA = { cx: 0, cy: 24, a: 560, b: 300 };
export const ZONE_START = 25;
export const ZONE_SHRINK = 40;
export const ZONE_MIN = 0.3;
export const ZONE_DPS = 14;
export const zoneScale = (ft: number) => 1 - (1 - ZONE_MIN) * clamp((ft - ZONE_START) / ZONE_SHRINK, 0, 1);
export const inArena = (x: number, y: number, s = 1, pad = 0) => {
  const nx = (x - ARENA.cx) / (ARENA.a * s - pad);
  const ny = (y - ARENA.cy) / (ARENA.b * s - pad);
  return nx * nx + ny * ny <= 1;
};
export interface Duel {
  ph: "count" | "fight" | "end";
  rd: number; cnt: number; ft: number; stun: number; mute: number;
  wins: Record<number, number>; win: number; order: number[]; zoneT: number; over: boolean;
}
export interface DuelStrike { x: number; y: number; a: number; half: number; R: number; t: number; max: number; rgb: string; from: number }
export const ETYPES = Object.keys(ENEMIES) as EnemyType[];
export interface HeroState {
  x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; face: number; inv: number;
  dashT: number; dashCd: number; dashDx: number; dashDy: number; ghostT: number;
  lvl: number; xp: number; xpNext: number; kills: number; anim: number;
  weapons: Record<string, number>; passives: Record<string, number>; cd: Record<string, number>;
  cash: number; rerolls: number; slashCd: number; parryT: number; parryCd: number; parryFx: number;
}
export interface RunSave {
  v: 1; at: number;
  time: number; evIdx: number; acc: number; shroomT: number; bladeAng: number;
  floor?: number; floorCash?: number; ph?: number;
  sword: string; pending: number; swordQ?: number[];
  hero: HeroState; enemies: Enemy[]; gems: Gem[]; shrooms: Shroom[]; shots: Shot[];
  bag?: Bag; vendorT?: number; nodes?: MatNode[]; lv?: string;
}
export const RUN_VERSION = 1;
export const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
export const isPt = (o: unknown) => !!o && num((o as { x: unknown }).x) && num((o as { y: unknown }).y);
export const known = (r: Record<string, number>, kind: "weapon" | "passive") =>
  Object.fromEntries(
    Object.entries(r || {})
      .filter(([id, v]) => num(v) && CARDS.some((c) => c.id === id && c.kind === kind))
      .map(([id, v]) => [id, Math.min(10, Math.max(1, Math.floor(v)))]),
  );

export function isRunSave(x: unknown): x is RunSave {
  const r = x as RunSave | null;
  if (!r || r.v !== RUN_VERSION || !num(r.time) || r.time < 0 || r.time >= WIN_TIME || !num(r.evIdx)) return false;
  if (r.floor !== undefined && !(num(r.floor) && r.floor >= 1 && r.floor <= MAX_FLOOR)) return false;
  const h = r.hero;
  if (!h || !isPt(h) || !num(h.hp) || !num(h.maxHp) || !num(h.lvl) || !num(h.xp) || !num(h.xpNext) || !h.weapons || !h.passives || !h.cd) return false;
  return [r.enemies, r.gems, r.shrooms, r.shots].every(Array.isArray);
}
export const SLASH_R = 150;
export const SLASH_HALF = 1.05;
export const PARRY_TIME = 0.28;
export const PARRY_CD = 1.2;
export const MAKER_PARRY_TIME = 1.15;
export const MAKER_PARRY_CD = 0.3;
export const SLASH_CD = 0.42;
export const BOSS_INTRO: Record<string, [string, string]> = {
  king: ["슬라임 킹", "끈적이는 왕좌의 주인이 깨어났어요"],
  queen: ["슬라임 퀸", "탑의 여왕이 보석 왕관을 쓰고 나타났어요"],
};

export const HEAL_CARD: Card = { id: "heal", kind: "passive", name: "회복 간식", max: 1, rgb: C.red, desc: ["체력을 40% 회복해요"] };
export const WIN_TIME = 600;
export const MAX_FLOOR = 10;
export const FLOOR_INTRO = 2.8;
export const floorHpMul = (f: number) => 1 + 0.25 * (f - 1);
export const floorDmgMul = (f: number) => 1 + 0.15 * (f - 1);
export const xpFor = (l: number) => Math.floor(5 + l * 6 + l * l * 0.45);
export function bombPos(b: Bomb) {
  const p = Math.min(1, b.t / b.dur);
  return { x: b.x0 + (b.x1 - b.x0) * p, y: b.y0 + (b.y1 - b.y0) * p - Math.sin(p * Math.PI) * 130 };
}

export const EVENTS: { t: number; kind: "ring" | "boss"; type?: EnemyType; n?: number; both?: boolean }[] = [
  { t: 40, kind: "ring", type: "bat", n: 18 },
  { t: 95, kind: "ring", type: "slime", n: 30 },
  { t: 150, kind: "ring", type: "bat", n: 34 },
  { t: 180, kind: "boss", type: "king" },
  { t: 240, kind: "ring", type: "skull", n: 24 },
  { t: 300, kind: "ring", type: "ghost", n: 26 },
  { t: 360, kind: "boss", type: "queen" },
  { t: 420, kind: "ring", type: "mage", n: 14 },
  { t: 480, kind: "ring", type: "bat", n: 60 },
  { t: 540, kind: "boss", both: true },
];
