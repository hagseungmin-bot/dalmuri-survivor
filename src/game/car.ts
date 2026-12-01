// 빛의 한 판에만 나오는 자동차의 입구예요. 타고 내리기(toggleCar)·시작(startCar)·매 프레임(updateCar)만 여기 있고,
// 나머지는 주제별 car_*.ts 로 나뉘어 있어요. 밖에서는 예전처럼 "./car" 에서 가져다 써요(아래에서 다시 내보내요).
// 어디에 무엇이 있는지는 docs/코드-지도.md 를 봐요.

import { C } from "./util";
import type { World } from "./world";
import { airTick, artTick } from "./car_arts";
import { BOOST_MAX, EXIT_SPEED, FOOT, HW, IGN_CATCH, IGN_T, artDef, nearCar, newCar } from "./car_base";
import { crash, wreckTick } from "./car_crash";
import { drive, ignTick, tapTick, wear } from "./car_drive";

export * from "./car_base";
export * from "./car_art";
export * from "./car_crash";

// 한 판을 시작할 때 주인공 바로 앞(오른쪽)에 세워 둬요. 전조등이 주인공을 비춰요.
export function startCar(w: World) {
  const h = w.hero;
  w.car = newCar(h.x + 300, h.y + FOOT - 8, Math.PI + 0.18);
  w.zoom = 1;
  w.zoomV = 0;
  w.camV.x = w.camV.y = 0;
}

export function toggleCar(w: World) {
  const c = w.car;
  if (!c || c.wreck) return;
  const h = w.hero;
  if (c.occ) {
    if (c.air > 0 || Math.hypot(c.vx, c.vy) > EXIT_SPEED) { w.hint("달리는 중에는 내릴 수 없어요. 속도를 줄여 주세요", C.pink); return; }
    const rx = -Math.sin(c.ang), ry = Math.cos(c.ang);
    const side = HW + 40;
    const crowd = (s: number) => {
      let n = 0;
      for (const e of w.enemies) if (!e.dead && Math.hypot(e.x - (c.x + rx * s), e.y - (c.y + ry * s)) < 80) n++;
      return n;
    };
    const s = crowd(side) <= crowd(-side) ? side : -side;
    c.occ = false;
    c.charge = 0; c.drifting = false; c.boost = 0; c.ign = 0;
    c.art = ""; c.artT = 0; c.artLv = 0; c.rocket = 0; c.spinW = 0;
    c.rush = 0; c.rushFull = false;
    h.x = c.x + rx * s; h.y = c.y + ry * s - FOOT;
    h.vx = h.vy = 0;
    h.face = rx * s >= 0 ? 1 : -1;
    h.inv = Math.max(h.inv, 0.6);
    w.snd.play("door");
  } else {
    if (!nearCar(c, h)) return;
    c.occ = true;
    c.ign = IGN_T; c.rum = 0;
    h.x = c.x; h.y = c.y; h.vx = c.vx; h.vy = c.vy;
    h.dashT = 0;
    h.inv = Math.max(h.inv, IGN_T + 0.3);
    for (const n of w.nodes) n.prog = 0;
    w.snd.play("door");
    w.after(0.12, () => w.snd.play("ignite"));
    w.tip("car", "운전과 기술은 Esc → 설정 → '설명서 보기'에서 볼 수 있어요");
  }
  w.fx.ring(c.x, c.y, 24, 150, 0.35, C.white, 4);
}

export function updateCar(w: World, dt: number) {
  const c = w.car;
  if (!c) return;
  c.t += dt;
  c.born = Math.min(1, c.born + dt * 2.2);
  c.flash = Math.max(0, c.flash - dt * 4);
  if ((c.comboT -= dt) <= 0) c.combo = 0;
  if ((c.pinT -= dt) <= 0) c.pin = 0;
  let gone = 0;
  for (const s of c.skids) if ((s.life -= dt) <= 0) gone++;
  if (gone) c.skids.splice(0, gone);
  for (let i = c.puffs.length - 1; i >= 0; i--) {
    const p = c.puffs[i];
    if ((p.life -= dt) <= 0) { c.puffs.splice(i, 1); continue; }
    const d = Math.exp(-1.8 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= d; p.vy *= d;
  }
  let tg = 0;
  for (const r of c.trail) if ((r.life -= dt) <= 0) tg++;
  if (tg) c.trail.splice(0, tg);
  if (c.wreck) { c.jit = 0; wreckTick(w, c, dt); return; }
  c.boost = Math.max(0, c.boost - dt);
  c.boostK = c.boost > 0 ? Math.min(1, c.boostK + dt * 8) : Math.max(0, c.boostK - dt * 2.5);
  if (c.occ && c.ign > 0) ignTick(w, c, dt);
  artTick(w, c, dt);
  airTick(w, c, dt);
  tapTick(w, c, dt);
  if (c.rocket <= 0) c.over = Math.max(BOOST_MAX, c.over - (c.over - BOOST_MAX) * Math.min(1, dt));
  const ad = c.art ? artDef(c.art) : null;
  const aj = ad ? (ad.stop ? 0.6 + 2.4 * c.heat : 0.25 + 0.9 * c.heat) : 0;
  const jt = c.ign > IGN_CATCH ? 1 : c.occ ? Math.max(0.16 + 0.14 * c.gas + 0.2 * c.boostK, aj) : 0;
  c.jit += (jt - c.jit) * Math.min(1, dt * 12);
  drive(w, c, dt);
  if (c.occ && c.air <= 0) crash(w, c);
  wear(w, c, dt);
  if ((c.prune -= dt) <= 0) {
    c.prune = 2;
    for (const m of [c.hits, c.atk]) if (m.size > 200) for (const [k, v] of m) if (v < c.t) m.delete(k);
  }
}
