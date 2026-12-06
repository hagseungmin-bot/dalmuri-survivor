// 자동차의 모양과 수치예요: 크기·체력·속도·충전 기술 5가지의 정의·연타 가속 수치·차의 상태(Car)와 자리 계산. 수치 밸런스는 여기서 바꿔요.

// 빛의 한 판에만 나오는 자동차예요. 그림은 앞(전조등)이 아래를 보는 100×150 도트 그림 그대로예요.
export const CAR_W = 100;
export const CAR_H = 150;
export const CAR_CY = 72.5;
export const CAR_S = 1.15;
export const CAR_HP = 220;
export const MAX_FWD = 840;
export const BOOST_MAX = 1260;
export const EXIT_SPEED = 150;
export const BOOST_RGB = ["90,190,255", "255,150,60", "235,120,255"];
export const BOOST_CSS = ["#8fe9ff", "#ffb066", "#ff8cf0"];
export const REPLACE_T = 28;
// 화면에 보이는 km/h 는 속도 ÷ KMH 예요 (최고 속도 840 = 220km/h).
export const KMH = MAX_FWD / 220;
export const ROCKET_KMH = [260, 330, 400];
export const ROCKET_TIME = [0.85, 1.15, 1.5];
export const BACK_KMH = [190, 250, 310];
export const ROCKET_CAP = 1600;
export const ARM_T = 0.16;
export type ArtId = "rocket" | "spin" | "back" | "jump" | "beam";
export interface ArtDef { id: ArtId; name: string; keys: string; tip: string; lv: [number, number, number]; stop: boolean }
// 꾹 눌러 모으고(충전) 떼면 터지는 기술들이에요. lv 는 1·2·3단계가 되는 충전 시간(초)이에요.
export const ARTS: ArtDef[] = [
  { id: "rocket", name: "로켓 스타트", keys: "W + S", tip: "제자리에서 떨다가 최고 400km/h 로 쾅", lv: [0.5, 1.1, 1.8], stop: true },
  { id: "spin", name: "회오리 스핀", keys: "A + D", tip: "제자리에서 돌다가 충격파로 날려요", lv: [0.5, 1.1, 1.8], stop: true },
  { id: "back", name: "후진 로켓", keys: "S + Shift", tip: "멈춘 채 모았다가 뒤로 쾅", lv: [0.5, 1.1, 1.8], stop: true },
  { id: "jump", name: "점프 슬램", keys: "Space", tip: "달리다 뛰어올라 착지 충격파", lv: [0.3, 0.75, 1.3], stop: false },
  { id: "beam", name: "하이빔", keys: "마우스 오른쪽", tip: "전조등을 모아 눈부신 빛줄기를 쏴요", lv: [0.45, 0.95, 1.6], stop: false },
];
// 마우스 왼쪽 연타: 누를 때마다 앞으로 확 밀리고(TAP_PUSH), 모이면 최고 속도가 TAP_TOP 만큼 올라가요. 기술을 쓰는 중에도 늘 켜져 있어요.
// 연타 속도가 빠를수록 많이 쌓여요(초당 5번쯤이면 가득). 멈추면 TAP_DECAY 만큼씩 식어요.
// 가득 차면 W 만 누를 때(약 212km/h)보다 1.5배(약 318km/h)까지 올라가요.
export const TAP_TOP = 0.5;
export const TAP_ADD = 0.12;
export const TAP_PUSH = 80;
export const TAP_DECAY = 0.6;
export const artDef = (id: ArtId) => ARTS.find((a) => a.id === id)!;
export const MAX_REV = 260;
export const IGN_T = 0.9;
export const IGN_CATCH = 0.24;
export const FOOT = 46;
export const HL = 61 * CAR_S;
export const HW = 34 * CAR_S;
const sc = (a: [number, number][]) => a.map(([f, s]) => [f * CAR_S, s * CAR_S] as [number, number]);
// 앞쪽 끝을 +로 잰 (앞뒤, 좌우) 자리예요. 바퀴는 앞 두 개가 뒷바퀴예요.
export const WHEELS = sc([[-36, -29], [-36, 29], [36, -29], [36, 29]]);
export const LAMPS = sc([[44.5, -22.5], [44.5, 22.5]]);
export const TAILS = sc([[-49.5, -21], [-49.5, 21]]);

export interface Skid { x0: number; y0: number; x1: number; y1: number; life: number; a: number }
export interface Puff { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; k: number }
export interface Rung { x0: number; y0: number; x1: number; y1: number; life: number; k: number }
export interface Car {
  x: number; y: number; ang: number; vx: number; vy: number;
  steer: number; occ: boolean; wreck: boolean; wreckT: number;
  hp: number; maxHp: number; lamps: boolean;
  gas: number; brake: number; slide: number; sp: number;
  t: number; flash: number; born: number; prune: number;
  combo: number; comboT: number; kills: number;
  skids: Skid[]; last: ({ x: number; y: number } | null)[];
  hits: Map<number, number>; atk: Map<number, number>;
  vf: number; vr: number; beta: number; grip: number;
  drift: number; drifting: boolean; charge: number;
  boost: number; boostK: number; boostLv: number;
  ign: number; jit: number; rum: number; pin: number; pinT: number;
  puffs: Puff[]; trail: Rung[];
  art: ArtId | ""; artT: number; artLv: number; arm: number; cool: number; lock: number; heat: number; beamK: number;
  rocket: number; rocketV: number; rocketDir: number; rocketAge: number; over: number;
  spinW: number; spinDir: number;
  air: number; airDur: number; airPeak: number; airH: number; airLv: number;
  beam: { t: number; lv: number; x: number; y: number; ang: number } | null;
  rush: number; tapK: number; rushFull: boolean;
}

export function newCar(x: number, y: number, ang: number): Car {
  return {
    x, y, ang, vx: 0, vy: 0, steer: 0, occ: false, wreck: false, wreckT: 0, hp: CAR_HP, maxHp: CAR_HP, lamps: true,
    gas: 0, brake: 0, slide: 0, sp: 0, t: 0, flash: 0, born: 1, prune: 2, combo: 0, comboT: 0, kills: 0,
    skids: [], last: [null, null, null, null], hits: new Map(), atk: new Map(),
    vf: 0, vr: 0, beta: 0, grip: 8, drift: 0, drifting: false, charge: 0, boost: 0, boostK: 0, boostLv: 0,
    ign: 0, jit: 0, rum: 0, pin: 0, pinT: 0, puffs: [], trail: [],
    art: "", artT: 0, artLv: 0, arm: 0, cool: 0, lock: 0, heat: 0, beamK: 0,
    rocket: 0, rocketV: 0, rocketDir: 1, rocketAge: 0, over: BOOST_MAX, spinW: 0, spinDir: 1,
    air: 0, airDur: 1, airPeak: 0, airH: 0, airLv: 0, beam: null,
    rush: 0, tapK: 0, rushFull: false,
  };
}

// 연타로 올라간 최고 속도예요. 연타를 멈추면 rush 가 식으면서 원래대로 돌아와요.
export const topSpeed = (c: Car) => MAX_FWD * (1 + TAP_TOP * c.rush);

// 차 기준 (앞뒤 f, 좌우 s) 자리를 화면 자리로 바꿔요.
export function carPt(c: Car, f: number, s: number) {
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  return { x: c.x + cs * f - sn * s, y: c.y + sn * f + cs * s };
}

// 점프로 떠 있는 동안 차 그림은 올라간 높이의 AIR_RISE 배만큼 위로 가고 (1 + 높이 / AIR_GROW) 배로 커져요.
// 전조등·브레이크등·불꽃처럼 차에 붙은 빛은 carLampPt 로 자리를 잡아야 그림과 같이 떠요.
export const AIR_RISE = 0.55;
export const AIR_GROW = 700;
// 떠 있는 차의 빛은 땅에 있는 것들이 가리지 못해요: 높이 1마다 그림자를 무시하는 반지름이 이만큼 늘어요.
export const AIR_IGN = 2.4;
export const airScale = (c: Car) => 1 + c.airH / AIR_GROW;

// 차 그림 위의 (앞뒤 f, 좌우 s) 자리예요. 땅에서는 carPt 와 같고, 점프 중에는 그림이 올라간 만큼 같이 올라가요.
export function carLampPt(c: Car, f: number, s: number) {
  const k = airScale(c);
  const p = carPt(c, f * k, s * k);
  return { x: p.x, y: p.y - c.airH * AIR_RISE };
}

// 몸통(직사각형)까지의 거리예요. 몸통 안이면 0이에요.
export function carGap(c: Car, px: number, py: number) {
  const dx = px - c.x, dy = py - c.y;
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  const lf = dx * cs + dy * sn, ls = -dx * sn + dy * cs;
  return Math.hypot(Math.max(Math.abs(lf) - HL, 0), Math.max(Math.abs(ls) - HW, 0));
}

// 주인공의 발밑이 차 가까이에 있나요?
export function nearCar(c: Car, h: { x: number; y: number }) {
  return carGap(c, h.x, h.y + FOOT) < 62;
}
