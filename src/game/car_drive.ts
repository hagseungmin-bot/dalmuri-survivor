// 운전이에요: 시동·연타 가속·핸들과 가속(drive)·드리프트·부스트, 연기와 불꽃·바퀴 자국.

import { C, clamp, rand } from "./util";
import type { World } from "./world";
import { BOOST_CSS, BOOST_MAX, BOOST_RGB, CAR_S, IGN_CATCH, MAX_FWD, MAX_REV, ROCKET_CAP, TAILS, TAP_ADD, TAP_DECAY, TAP_PUSH, WHEELS, artDef, carLampPt, carPt, topSpeed, type Car } from "./car_base";

export function puff(c: Car, x: number, y: number, vx: number, vy: number, r: number, k: number, life: number) {
  if (c.puffs.length > 150) c.puffs.shift();
  c.puffs.push({ x, y, vx, vy, life, max: life, r, k });
}

// 시동을 거는 동안은 차가 덜덜 떨리고, 걸리는 순간 한 번 크게 울려요.
export function ignTick(w: World, c: Car, dt: number) {
  const f = w.fx;
  const before = c.ign;
  c.ign = Math.max(0, c.ign - dt);
  const dx = Math.cos(c.ang), dy = Math.sin(c.ang);
  if (before > IGN_CATCH) {
    f.trauma = Math.max(f.trauma, 0.26);
    if ((c.rum -= dt) <= 0) { c.rum = 0.11; w.rumble(0.3, 120); }
    if (Math.random() < dt * 20) {
      const p = carPt(c, -60 * CAR_S, rand(-14, 14));
      puff(c, p.x, p.y, -dx * rand(20, 60) + rand(-20, 20), -dy * rand(20, 60) + rand(-20, 20), rand(6, 9), 0.5, rand(0.6, 1));
    }
  }
  if (before > IGN_CATCH && c.ign <= IGN_CATCH) {
    c.jit = 2.2;
    f.shake(0.4);
    f.ring(c.x, c.y, 20, 140, 0.3, C.gold, 4);
    w.rumble(0.85, 280);
    for (let i = 0; i < 2; i++) {
      const p = carPt(c, -62 * CAR_S, i ? 13 : -13);
      f.burst(p.x, p.y, "255,170,70", 6, 260, 0.3, 4);
      for (let j = 0; j < 4; j++) puff(c, p.x, p.y, -dx * rand(60, 170) + rand(-40, 40), -dy * rand(60, 170) + rand(-40, 40), rand(8, 13), 0.8, rand(0.8, 1.3));
    }
  }
}

// 마우스 왼쪽을 누를 때마다 차가 앞으로 확 밀려요. 많이 누를수록 최고 속도(topSpeed)가 같이 올라가요.
// 기술을 모으는 중이든 로켓·점프 중이든 늘 켜져 있고, 멈추면 천천히 식어요.
export function tapTick(w: World, c: Car, dt: number) {
  const inp = w.input;
  const n = Math.min(inp.taps, 4);
  inp.taps = 0;
  c.tapK = Math.max(0, c.tapK - dt * 5);
  if (!c.occ || c.ign > IGN_CATCH || w.cine) { c.rush = 0; c.rushFull = false; return; }
  c.rush *= Math.max(0, 1 - TAP_DECAY * dt);
  if (c.rush < 0.015) c.rush = 0;
  if (c.rush < 0.5) c.rushFull = false;
  if (n <= 0) return;
  c.tapK = 1;
  c.rush = Math.min(1, c.rush + TAP_ADD * n);
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  if (c.rocket > 0) {
    c.rocketV = Math.min(ROCKET_CAP, c.rocketV + 45 * n);
    c.over = Math.max(c.over, c.rocketV);
  } else if (c.lock < 0.5) {
    const vf = c.vx * cs + c.vy * sn;
    const room = 1 - Math.pow(clamp(vf / topSpeed(c), 0, 1), 2);
    c.vx += cs * TAP_PUSH * n * room;
    c.vy += sn * TAP_PUSH * n * room;
  }
  const f = w.fx;
  const lv = c.rush >= 0.75 ? 2 : c.rush >= 0.4 ? 1 : 0;
  for (let i = 0; i < 2; i++) {
    const p = carPt(c, -58 * CAR_S, i ? 13 : -13);
    const sp = rand(260, 480);
    f.emit(p.x, p.y, -cs * sp + c.vx * 0.4 + rand(-40, 40), -sn * sp + c.vy * 0.4 + rand(-40, 40), rand(0.1, 0.22), rand(4, 8) * (1 + 0.15 * lv), BOOST_RGB[lv], 1.6, 0, true);
  }
  w.snd.play("tap", c.rush);
  w.rumble(0.1 + 0.15 * c.rush, 40);
  f.trauma = Math.max(f.trauma, 0.05 + 0.1 * c.rush);
  w.kickCam(-cs * (14 + 6 * lv), -sn * (14 + 6 * lv), 0.005);
  if (c.rush >= 1 && !c.rushFull) {
    c.rushFull = true;
    f.ring(c.x, c.y, 20, 170, 0.3, BOOST_RGB[2], 5);
    f.text(c.x, c.y - 120, "연타 MAX!", BOOST_CSS[2], 24);
    w.snd.play("chargeLv", 3);
  }
}

export function drive(w: World, c: Car, dt: number) {
  const h = w.hero;
  const inp = w.input;
  let up = 0, steerIn = 0, hb = false;
  if (c.occ) {
    up = clamp(-inp.y, -1, 1);
    steerIn = clamp(inp.x, -1, 1);
    hb = inp.dash;
    if (c.ign > IGN_CATCH && up > 0) up = 0;
    if (c.art && artDef(c.art).stop) { up = 0; hb = false; steerIn = 0; }
    if (c.rocket > 0) {
      if (c.rocketAge > 0.45 && up * c.rocketDir < -0.5) c.rocket = 0;
      else { up = 0; hb = false; }
    }
    if (c.air > 0) { up = 0; hb = false; }
  }
  const flying = c.air > 0;
  c.steer += (steerIn - c.steer) * Math.min(1, dt * 9);
  let cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  let vf = c.vx * cs + c.vy * sn;
  const sf = clamp(Math.abs(vf) / MAX_FWD, 0, 1);
  const bite = clamp(Math.abs(vf) / 140, 0, 1);
  c.ang += c.steer * (hb ? 2.9 : 3.0) * (1 - 0.42 * sf) * bite * (1 + 0.2 * c.drift) * (vf >= 0 ? 1 : -1) * (c.rocket > 0 ? 0.3 : flying ? 0.5 : 1) * dt;
  c.ang = Math.atan2(Math.sin(c.ang), Math.cos(c.ang));
  cs = Math.cos(c.ang); sn = Math.sin(c.ang);
  vf = c.vx * cs + c.vy * sn;
  let vr = -c.vx * sn + c.vy * cs;
  const slip = Math.abs(vr);
  const top = topSpeed(c);
  const lim = c.boost > 0 ? Math.max(BOOST_MAX, top) : top;
  let brk = 0;
  if (up > 0.05) {
    if (vf < -25) brk = up;
    else vf += up * 780 * (1 - Math.pow(clamp(vf / lim, 0, 1), 1.5)) * dt;
  } else if (up < -0.05) {
    if (vf > 25) brk = -up;
    else vf += up * 340 * (1 - clamp(-vf / MAX_REV, 0, 1)) * dt;
  }
  if (c.rocket > 0) {
    c.rocket -= dt;
    c.rocketAge += dt;
    c.boost = Math.max(c.boost, 0.12);
    vf += (c.rocketV * c.rocketDir - vf) * Math.min(1, dt * (c.rocketAge < 0.5 ? 10 : 6));
  } else if (c.boost > 0) vf += 1500 * clamp(c.boost / 0.3, 0, 1) * dt;
  if (brk > 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1400 * brk * dt);
  if (hb) vf *= Math.exp(-0.55 * dt);
  // 로켓이 끝난 직후에는 감속을 줄여서 속도가 서서히 빠져요.
  const soft = c.occ && c.rocket <= 0 && c.over > BOOST_MAX + 20 ? 0.6 : 1;
  const roll = flying ? 0 : c.rocket > 0 ? 0 : !c.occ ? 600 : Math.abs(up) < 0.05 ? (55 + Math.abs(vf) * 0.4) * soft : Math.abs(vf) * 0.05;
  vf -= Math.sign(vf) * Math.min(Math.abs(vf), roll * dt);
  if (vf > top && c.boost <= 0 && !flying) vf -= (vf - top) * Math.min(1, 1.3 * soft * dt);
  vf = clamp(vf, -ROCKET_CAP, Math.max(BOOST_MAX, c.over));
  // 관성: 바퀴가 놓친 만큼 차는 계속 옆으로 미끄러지고, 핸드브레이크를 풀어도 잠깐 더 미끄러져요.
  const sfc = clamp(Math.hypot(vf, vr) / MAX_FWD, 0, 1);
  const grip = !c.occ ? 7 : flying ? 0.5 : c.rocket > 0 ? 12 : hb ? 1.4 : 9 - 4.6 * Math.abs(c.steer) * Math.pow(sfc, 0.8);
  if (grip < c.grip) c.grip = grip;
  else c.grip += (grip - c.grip) * Math.min(1, dt * 2.6);
  if (vf > 40) {
    const b = Math.atan2(vr, vf);
    const g = c.grip + 6 * clamp((Math.abs(b) - (hb ? 0.5 : 0.55)) / (hb ? 0.4 : 0.5), 0, 1);
    const nb = b * Math.exp(-g * dt);
    const s0 = Math.hypot(vf, vr) * Math.exp(-(c.occ ? 0.5 : 4) * Math.abs(Math.sin(b)) * dt);
    vf = Math.cos(nb) * s0;
    vr = Math.sin(nb) * s0;
  } else vr *= Math.exp(-(c.occ ? Math.max(c.grip, 4) : 7) * dt);
  if (c.lock > 0.01) {
    const kl = Math.exp(-7 * c.lock * dt);
    vf *= kl;
    vr *= kl;
  }
  c.vx = cs * vf - sn * vr;
  c.vy = sn * vf + cs * vr;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.vf = vf; c.vr = vr;
  c.beta = vf > 40 ? Math.atan2(vr, vf) : 0;
  c.sp = Math.hypot(c.vx, c.vy) / MAX_FWD;
  const k = Math.min(1, dt * 7);
  c.gas += ((c.occ && up > 0.05 ? up : 0) - c.gas) * k;
  c.brake += ((c.occ && (brk > 0 || hb || up < -0.05) ? 1 : 0) - c.brake) * Math.min(1, dt * 14);
  const burn = c.occ && c.art && artDef(c.art).stop ? 0.3 + 0.7 * c.heat : 0;
  const skid = !flying && c.occ && !burn && ((slip > 95 && Math.abs(vf) > 90) || (brk > 0.4 && Math.abs(vf) > 240) || (hb && Math.abs(vf) > 130));
  const want = burn ? burn : skid ? clamp(0.35 + slip / 300 + (brk > 0.4 ? 0.3 : 0), 0, 1) : 0;
  c.slide += (want - c.slide) * Math.min(1, dt * 10);
  if (skid) marks(w, c, cs, sn, hb || brk > 0.4);
  else if (c.art === "spin" && c.spinW > 3) marks(w, c, cs, sn, true);
  else c.last.fill(null);
  driftState(w, c, dt, hb);
  if (c.occ) {
    h.x = c.x; h.y = c.y; h.vx = c.vx; h.vy = c.vy;
    if (Math.abs(vf) > 30) h.face = cs >= 0 ? 1 : -1;
  }
}

// 오래 미끄러질수록 충전이 쌓이고, 미끄러짐을 끝내면 그만큼 부스트가 터져요.
function driftState(w: World, c: Car, dt: number, hb: boolean) {
  const th = c.drifting ? 0.17 : 0.3;
  const sliding = c.occ && c.ign <= IGN_CATCH && c.vf > (c.drifting ? 150 : 220) && Math.abs(c.beta) > th && (hb || c.drifting);
  c.drift += ((sliding ? 1 : 0) - c.drift) * Math.min(1, dt * 7);
  if (sliding) {
    c.charge = Math.min(3.9, c.charge + dt * (0.55 + Math.abs(c.beta)));
    c.drifting = true;
    return;
  }
  if (c.drifting && c.charge >= 1) startBoost(w, c, c.charge >= 3.4 ? 3 : c.charge >= 2.2 ? 2 : 1);
  if (c.drifting) c.charge = 0;
  c.drifting = false;
  c.charge = Math.max(0, c.charge - dt * 3);
}

function startBoost(w: World, c: Car, lv: number) {
  c.boost = 0.5 + 0.4 * lv;
  c.boostLv = lv;
  c.boostK = Math.max(c.boostK, 0.6);
  const f = w.fx;
  const dx = Math.cos(c.ang), dy = Math.sin(c.ang);
  w.kickCam(-dx * (80 + 50 * lv), -dy * (80 + 50 * lv), 0.06);
  f.ring(c.x, c.y, 20, 200 + lv * 40, 0.4, BOOST_RGB[lv - 1], 6);
  f.burst(c.x, c.y, BOOST_RGB[lv - 1], 14 + lv * 6, 520, 0.4, 5, true);
  f.shake(0.16 + 0.08 * lv);
  w.rumble(0.4 + 0.15 * lv, 260);
  w.snd.play("boost", lv);
  f.text(c.x, c.y - 120, ["부스트!", "슈퍼 부스트!", "울트라 부스트!"][lv - 1], BOOST_CSS[lv - 1], 24 + lv * 4);
}

// 다치면 보닛에서 연기가 나고, 많이 다치면 불꽃이 나요. 달리면 먼지가 일고, 미끄러지면 바퀴 연기와 불꽃이 나요.
export function wear(w: World, c: Car, dt: number) {
  const f = w.fx;
  const k = c.hp / c.maxHp;
  if (k < 0.5 && Math.random() < dt * (1 - k) * 46) {
    const p = carLampPt(c, 38 * CAR_S, rand(-16, 16));
    f.emit(p.x, p.y, rand(-20, 20) + c.vx * 0.2, rand(-70, -34) + c.vy * 0.2, rand(0.7, 1.3), rand(6, 12), k < 0.25 ? C.orange : "130,130,165", 1.2, 0);
    if (k < 0.25 && Math.random() < 0.5) f.emit(p.x, p.y, rand(-24, 24), rand(-90, -50), rand(0.3, 0.6), rand(4, 8), C.fire, 1, 0);
  }
  if (!c.occ) return;
  const dx = Math.cos(c.ang), dy = Math.sin(c.ang);
  const sf = Math.min(1.5, Math.hypot(c.vx, c.vy) / MAX_FWD);
  if (c.sp > 0.2 && Math.random() < dt * 34 * Math.min(1, c.sp)) {
    const [wf, ws] = WHEELS[Math.random() < 0.5 ? 0 : 1];
    const p = carPt(c, wf, ws);
    f.emit(p.x, p.y, rand(-30, 30) - c.vx * 0.12, rand(-30, 30) - c.vy * 0.12, rand(0.3, 0.6), rand(4, 8), "120,105,190", 2, 0);
  }
  const burn = c.gas > 0.8 && c.vf > -50 && c.vf < 260 && c.ign <= IGN_CATCH ? 0.5 * (1 - Math.max(0, c.vf) / 260) : 0;
  const sm = Math.max(c.slide, c.drift * 0.9, burn);
  if (sm > 0.08) {
    for (let i = 0; i < 2; i++) {
      if (Math.random() >= dt * 62 * sm) continue;
      const p = carPt(c, WHEELS[i][0], WHEELS[i][1]);
      puff(c, p.x, p.y, rand(-34, 34) - c.vx * 0.12 - dx * 20, rand(-34, 34) - c.vy * 0.12 - dy * 20 - 10, rand(9, 14), sm, rand(0.8, 1.35));
    }
  }
  if (c.drifting && c.charge >= 1) {
    const lv = c.charge >= 3.4 ? 2 : c.charge >= 2.2 ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      if (Math.random() >= dt * (40 + 20 * lv)) continue;
      const p = carPt(c, WHEELS[i][0], WHEELS[i][1]);
      const a = Math.atan2(c.vy, c.vx) + Math.PI + rand(-0.9, 0.9);
      const sp = rand(180, 420);
      f.emit(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.2, 0.42), rand(3, 5.5), BOOST_RGB[lv], 2.2, 0, true);
    }
  }
  if (c.boost > 0 || c.boostK > 0.1) {
    const lv = Math.max(0, c.boostLv - 1);
    const sg = c.rocket > 0 ? c.rocketDir : 1;
    const big = c.rocket > 0 ? 1 + 0.35 * c.boostLv : 1;
    for (let i = 0; i < 2; i++) {
      const p = carLampPt(c, -58 * CAR_S * sg, i ? 13 : -13);
      const sp = rand(420, 760) * big;
      f.emit(p.x, p.y, -dx * sp * sg + c.vx * 0.5 + rand(-40, 40), -dy * sp * sg + c.vy * 0.5 + rand(-40, 40), rand(0.14, 0.3), rand(6, 11) * big, BOOST_RGB[lv], 1.6, 0, Math.random() < 0.5);
      if (Math.random() < 0.6) f.emit(p.x, p.y, -dx * sp * 0.6 * sg + c.vx * 0.5, -dy * sp * 0.6 * sg + c.vy * 0.5, rand(0.1, 0.2), rand(3, 5) * big, C.white, 1.6, 0, true);
    }
  }
  if (c.sp > 0.5 || c.boost > 0) {
    const a = carLampPt(c, TAILS[0][0], TAILS[0][1]), b = carLampPt(c, TAILS[1][0], TAILS[1][1]);
    c.trail.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, life: 0.5, k: c.boost > 0 ? 1 + c.boostLv : clamp(c.sp - 0.4, 0, 1) });
    if (c.trail.length > 36) c.trail.shift();
  }
  f.trauma = Math.max(f.trauma, 0.1 * sf * sf + 0.3 * c.boostK);
}

function marks(w: World, c: Car, cs: number, sn: number, all: boolean) {
  const a = 0.4 + 0.5 * c.slide;
  for (let i = 0; i < (all ? 4 : 2); i++) {
    const [f, s] = WHEELS[i];
    const px = c.x + cs * f - sn * s, py = c.y + sn * f + cs * s;
    const p = c.last[i];
    if (p) {
      if (Math.hypot(px - p.x, py - p.y) < 5) continue;
      c.skids.push({ x0: p.x, y0: p.y, x1: px, y1: py, life: 18, a });
    }
    c.last[i] = { x: px, y: py };
    if (Math.random() < 0.5) w.fx.emit(px, py, rand(-26, 26) - c.vx * 0.06, rand(-26, 26) - c.vy * 0.06, rand(0.35, 0.7), rand(5, 8), "170,170,205", 2.2, 0);
  }
  if (c.skids.length > 560) c.skids.splice(0, c.skids.length - 520);
}
