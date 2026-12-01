// 충전 기술이에요: 모으기와 단계(artTick)·로켓 스타트·회오리 스핀·후진 로켓·점프 슬램·하이빔.

import { ENEMIES } from "./data";
import { launchEnemy } from "./fling";
import { C, TAU, clamp, rand } from "./util";
import type { World } from "./world";
import { ARM_T, BACK_KMH, BOOST_CSS, BOOST_RGB, CAR_S, IGN_CATCH, KMH, ROCKET_CAP, ROCKET_KMH, ROCKET_TIME, WHEELS, artDef, carPt, type ArtDef, type ArtId, type Car } from "./car_base";
import { puff } from "./car_drive";

// ───────── 충전 기술 ─────────
// 키를 꾹 누르면 모이고(차가 떨려요), 떼면 터져요. 1단계가 되기 전에 떼면 아무 일도 없어요.
const artLevel = (d: ArtDef, t: number) => (t >= d.lv[2] ? 3 : t >= d.lv[1] ? 2 : t >= d.lv[0] ? 1 : 0);

export function artTick(w: World, c: Car, dt: number) {
  const inp = w.input;
  const live = c.occ && c.ign <= IGN_CATCH && !w.cine;
  c.cool = Math.max(0, c.cool - dt);
  let want: ArtId | "" = "";
  if (live && c.cool <= 0 && c.air <= 0 && c.rocket <= 0 && (c.art === "spin" || c.spinW < 1)) {
    if (inp.fwd && inp.back) want = "rocket";
    else if (inp.left && inp.right) want = "spin";
    else if (inp.back && inp.dash && !inp.fwd && !inp.left && !inp.right && (c.art === "back" || Math.abs(c.vf) < 140)) want = "back";
    else if (inp.art1) want = "jump";
    else if (inp.art2) want = "beam";
  }
  if (!live && c.art) { c.art = ""; c.artT = 0; c.artLv = 0; }
  if (c.art) {
    if (want === c.art) c.artT += dt;
    else fireArt(w, c);
  } else if (want) {
    c.arm += dt;
    if (c.arm >= (artDef(want).stop ? ARM_T : 0.04)) {
      c.art = want; c.artT = 0; c.artLv = 0; c.arm = 0;
      if (want === "spin") c.spinDir = Math.abs(c.steer) > 0.2 ? Math.sign(c.steer) : Math.random() < 0.5 ? 1 : -1;
    }
  } else c.arm = 0;
  const def = c.art ? artDef(c.art) : null;
  if (def) {
    const lv = artLevel(def, c.artT);
    if (lv > c.artLv) { c.artLv = lv; levelUp(w, c, lv); }
  }
  const prog = def ? clamp(c.artT / def.lv[2], 0, 1) : 0;
  c.lock += ((def?.stop ? 1 : 0) - c.lock) * Math.min(1, dt * 12);
  c.heat += (prog - c.heat) * Math.min(1, dt * 9);
  c.beamK += ((c.art === "beam" ? 0.25 + 0.75 * prog : 0) - c.beamK) * Math.min(1, dt * (c.art === "beam" ? 8 : 14));
  if (c.beam && (c.beam.t += dt) >= 0.5) c.beam = null;
  if (def) chargeTick(w, c, def, prog, dt);
  if (c.art === "spin") c.spinW = 4 + 15 * prog;
  else c.spinW = Math.max(0, c.spinW - 36 * dt);
  if (c.spinW > 0) c.ang = Math.atan2(Math.sin(c.ang + c.spinW * c.spinDir * dt), Math.cos(c.ang + c.spinW * c.spinDir * dt));
  if ((c.art === "rocket" || c.art === "back") && !inp.left !== !inp.right) c.ang += (inp.right ? 1 : -1) * 1.5 * dt;
}

function levelUp(w: World, c: Car, lv: number) {
  const f = w.fx;
  const rgb = BOOST_RGB[lv - 1];
  f.ring(c.x, c.y, 20, 110 + 45 * lv, 0.32, rgb, 4);
  f.burst(c.x, c.y, rgb, 8 + 5 * lv, 320, 0.3, 4, true);
  f.text(c.x, c.y - 120, lv === 3 ? "MAX!" : `LV ${lv}`, BOOST_CSS[lv - 1], 20 + lv * 4);
  w.rumble(0.35 + 0.15 * lv, 100);
  w.snd.play("chargeLv", lv);
}

// 모으는 동안의 연기·불꽃·떨림이에요.
function chargeTick(w: World, c: Car, def: ArtDef, prog: number, dt: number) {
  const f = w.fx;
  const dx = Math.cos(c.ang), dy = Math.sin(c.ang);
  const lv = Math.max(0, c.artLv - 1);
  f.trauma = Math.max(f.trauma, def.stop ? 0.12 + 0.34 * prog : 0.05 + 0.12 * prog);
  if ((c.rum -= dt) <= 0) { c.rum = 0.1; w.rumble((def.stop ? 0.22 : 0.1) + 0.5 * prog, 110); }
  if (def.stop) {
    const back = c.art === "back";
    for (let i = 0; i < 2; i++) {
      const wi = c.art === "spin" ? (Math.random() < 0.5 ? 0 : 2) + i : back ? 2 + i : i;
      const [wf, ws] = WHEELS[wi];
      if (Math.random() < dt * (30 + 60 * prog)) {
        const p = carPt(c, wf, ws);
        puff(c, p.x, p.y, rand(-60, 60) - dx * (back ? -1 : 1) * 40, rand(-60, 60) - dy * (back ? -1 : 1) * 40, rand(9, 15), 0.7 + 0.3 * prog, rand(0.8, 1.4));
      }
      if (c.artLv >= 1 && Math.random() < dt * (24 + 20 * c.artLv)) {
        const p = carPt(c, wf, ws);
        const a = rand(0, TAU), sp = rand(160, 420);
        f.emit(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.2, 0.42), rand(3, 5.5), BOOST_RGB[lv], 2.2, 0, true);
      }
    }
    if (c.art !== "spin") burnMarks(c, back);
    if (c.art === "spin") spinGuard(w, c, prog);
    if (c.artLv >= 2 && c.art !== "spin") {
      const sgn = back ? -1 : 1;
      for (let i = 0; i < 2; i++) {
        const p = carPt(c, -58 * CAR_S * sgn, i ? 13 : -13);
        const sp = rand(120, 300) * (0.5 + 0.25 * c.artLv);
        f.emit(p.x, p.y, -dx * sp * sgn + rand(-40, 40), -dy * sp * sgn + rand(-40, 40), rand(0.1, 0.22), rand(5, 9), BOOST_RGB[lv], 1.6, 0, Math.random() < 0.5);
      }
    }
  } else if (c.art === "jump") {
    if (Math.random() < dt * 20) {
      const [wf, ws] = WHEELS[Math.random() < 0.5 ? 0 : 1];
      const p = carPt(c, wf, ws);
      puff(c, p.x, p.y, rand(-40, 40) - c.vx * 0.1, rand(-40, 40) - c.vy * 0.1, rand(7, 11), 0.5, rand(0.5, 0.9));
    }
  } else if (c.art === "beam" && c.artLv >= 1 && Math.random() < dt * 40) {
    const p = carPt(c, 50 * CAR_S, rand(-20, 20));
    f.emit(p.x, p.y, dx * rand(40, 160) + rand(-60, 60), dy * rand(40, 160) + rand(-60, 60), rand(0.2, 0.4), rand(2.5, 4.5), "255,240,190", 2.2, 0, true);
  }
}

// 제자리에서 타이어가 헛도는 검은 자국이에요.
function burnMarks(c: Car, back: boolean) {
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  for (let i = 0; i < 2; i++) {
    if (Math.random() < 0.55) continue;
    const [wf, ws] = WHEELS[back ? 2 + i : i];
    const px = c.x + cs * wf - sn * ws, py = c.y + sn * wf + cs * ws;
    const l = rand(6, 12) * (Math.random() < 0.5 ? 1 : -1);
    c.skids.push({ x0: px, y0: py, x1: px + cs * l, y1: py + sn * l, life: 18, a: 0.95 });
  }
  if (c.skids.length > 560) c.skids.splice(0, c.skids.length - 520);
}

// 도는 차에 닿은 몬스터는 튕겨 나가요. 차는 다치지 않아요.
function spinGuard(w: World, c: Car, prog: number) {
  if (c.artT < 0.2) return;
  const f = w.fx;
  for (const e of w.enemies) {
    if (e.dead || e.fly) continue;
    const dx = e.x - c.x, dy = e.y + e.r * 0.7 - c.y;
    if (dx > 190 || dx < -190 || dy > 190 || dy < -190) continue;
    const d = Math.hypot(dx, dy);
    if (d > 80 + e.r * 0.85 || (c.hits.get(e.id) ?? 0) > c.t) continue;
    c.hits.set(e.id, c.t + 0.4);
    const rgb = ENEMIES[e.type].rgb;
    f.burst(e.x, e.y, C.white, 5, 340, 0.25, 3, true);
    f.burst(e.x, e.y, rgb, 5, 240, 0.3, 4);
    w.snd.play("thump", 1 + 0.3 * prog);
    if (!e.boss && !e.big) { launchEnemy(e, dx || 1, dy, 760 + 520 * prog, 0.6, 70, 0); continue; }
    w.hurtEnemy(e, e.maxHp * (e.boss ? 0.004 : 0.03));
    if (e.dead) continue;
    const k = (e.boss ? 0.15 : 0.55) * (520 + 400 * prog);
    e.kx = (dx / (d || 1)) * k;
    e.ky = (dy / (d || 1)) * k;
    e.slow = Math.max(e.slow, 0.6);
  }
}

function fireArt(w: World, c: Car) {
  const id = c.art as ArtId;
  const lv = c.artLv, t = c.artT;
  c.art = ""; c.arm = 0; c.artT = 0; c.artLv = 0;
  if (lv < 1) {
    c.cool = 0.2;
    if (t > 0.25) { w.fx.text(c.x, c.y - 100, "충전이 모자라요", "#cfc8ff", 16); w.snd.play("pop", 0.8); }
    return;
  }
  c.cool = 0.45;
  w.hero.inv = Math.max(w.hero.inv, 0.35);
  if (id === "rocket" || id === "back") fireRocket(w, c, lv, id === "back" ? -1 : 1);
  else if (id === "spin") fireSpin(w, c, lv);
  else if (id === "jump") fireJump(w, c, lv);
  else fireBeam(w, c, lv);
}

function fireRocket(w: World, c: Car, lv: number, dir: number) {
  const f = w.fx;
  const kmh = (dir > 0 ? ROCKET_KMH : BACK_KMH)[lv - 1];
  c.rocket = ROCKET_TIME[lv - 1] * (dir > 0 ? 1 : 0.9);
  c.rocketV = Math.min(ROCKET_CAP, kmh * KMH * (1 + 0.1 * c.rush));
  c.rocketDir = dir;
  c.rocketAge = 0;
  c.over = c.rocketV;
  c.lock = 0;
  c.boost = Math.max(c.boost, c.rocket + 0.1);
  c.boostLv = lv;
  c.boostK = Math.max(c.boostK, 0.9);
  const dx = Math.cos(c.ang) * dir, dy = Math.sin(c.ang) * dir;
  const rgb = BOOST_RGB[lv - 1];
  w.kickCam(-dx * (170 + 90 * lv), -dy * (170 + 90 * lv), 0.1 + 0.04 * lv);
  for (let i = 0; i < 2 + lv; i++) f.ring(c.x, c.y, 16, 170 + i * 90 + lv * 50, 0.35 + i * 0.1, i % 2 ? C.white : rgb, 6);
  f.burst(c.x, c.y, rgb, 20 + lv * 10, 640, 0.5, 5, true);
  for (let i = 0; i < 2; i++) {
    const p = carPt(c, -62 * CAR_S * dir, i ? 13 : -13);
    f.burst(p.x, p.y, "255,170,70", 8, 360, 0.35, 4);
    for (let j = 0; j < 5; j++) puff(c, p.x, p.y, -dx * rand(100, 320) + rand(-60, 60), -dy * rand(100, 320) + rand(-60, 60), rand(10, 16), 0.9, rand(0.9, 1.5));
  }
  f.shake(0.3 + 0.12 * lv);
  if (lv === 3) f.flash(C.white, 0.35);
  w.rumble(0.7 + 0.1 * lv, 380);
  w.snd.play("rocket", lv);
  const names = dir > 0 ? ["로켓 스타트!", "슈퍼 로켓!", `울트라 로켓! ${kmh}km/h`] : ["후진 로켓!", "슈퍼 후진 로켓!", `울트라 후진 로켓! ${kmh}km/h`];
  f.text(c.x, c.y - 130, names[lv - 1], BOOST_CSS[lv - 1], 26 + lv * 5);
}

function fireSpin(w: World, c: Car, lv: number) {
  const f = w.fx;
  const R = [300, 430, 590][lv - 1], pw = [0.5, 0.75, 1][lv - 1];
  shock(w, c, c.x, c.y, R, pw, lv);
  const rgb = BOOST_RGB[lv - 1];
  for (let i = 0; i < 3; i++) f.ring(c.x, c.y, 20, R * (0.5 + 0.25 * i), 0.4 + i * 0.1, i % 2 ? C.white : rgb, 8 - i);
  f.burst(c.x, c.y, rgb, 30 + lv * 14, 760, 0.55, 5, true);
  f.shake(0.35 + 0.15 * lv);
  if (lv === 3) f.flash(C.white, 0.3);
  w.rumble(0.8, 360);
  w.snd.play("wave", lv);
  f.text(c.x, c.y - 130, ["회오리 스핀!", "슈퍼 회오리!", "울트라 회오리!"][lv - 1], BOOST_CSS[lv - 1], 26 + lv * 5);
}

// 충격파: 작은 몬스터는 멀리 날리고, 큰 몬스터는 다치며 밀려나요.
function shock(w: World, c: Car, x: number, y: number, R: number, pw: number, lv: number) {
  const f = w.fx;
  for (const e of w.enemies) {
    if (e.dead || e.fly) continue;
    const dx = e.x - x, dy = e.y - y;
    if (dx > R + 90 || dx < -R - 90 || dy > R + 90 || dy < -R - 90) continue;
    const d = Math.hypot(dx, dy);
    if (d > R + e.r * 0.5) continue;
    const near = 1 - clamp(d / R, 0, 1);
    if (!e.boss && !e.big) {
      launchEnemy(e, dx || 1, dy, 640 + 1100 * pw * (0.45 + 0.55 * near), 0.6 + 0.35 * pw, 70 + 80 * pw, 0);
      continue;
    }
    w.hurtEnemy(e, e.maxHp * (e.boss ? 0.02 : 0.14) * (0.4 + pw) * (0.5 + 0.5 * near));
    if (e.dead) {
      c.kills++;
      f.burst(e.x, e.y, ENEMIES[e.type].rgb, 10, 420, 0.5, 5);
      continue;
    }
    const k = (e.boss ? 0.12 : 0.55) * (520 + 900 * pw) * (0.4 + 0.6 * near);
    e.kx = (dx / (d || 1)) * k;
    e.ky = (dy / (d || 1)) * k;
    e.slow = Math.max(e.slow, 1.2);
  }
  f.burst(x, y, BOOST_RGB[lv - 1], 14, 520, 0.4, 4);
}

function fireJump(w: World, c: Car, lv: number) {
  const f = w.fx;
  c.airDur = [0.6, 0.9, 1.25][lv - 1];
  c.air = c.airDur;
  c.airPeak = [90, 170, 270][lv - 1];
  c.airLv = lv;
  c.airH = 0;
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  const fw = [420, 620, 820][lv - 1];
  const vf = c.vx * cs + c.vy * sn;
  if (vf < fw) { c.vx += cs * (fw - vf); c.vy += sn * (fw - vf); }
  c.last.fill(null);
  const rgb = BOOST_RGB[lv - 1];
  f.ring(c.x, c.y, 20, 160 + 30 * lv, 0.35, rgb, 5);
  for (const [wf, ws] of WHEELS) {
    const p = carPt(c, wf, ws);
    for (let j = 0; j < 2; j++) puff(c, p.x, p.y, rand(-120, 120), rand(-120, 120), rand(10, 15), 0.8, rand(0.6, 1.1));
  }
  w.kickCam(0, 0, 0.1);
  f.shake(0.2);
  w.rumble(0.6, 200);
  w.snd.play("jump", lv);
  f.text(c.x, c.y - 140, ["점프!", "슈퍼 점프!", "울트라 점프!"][lv - 1], BOOST_CSS[lv - 1], 24 + lv * 4);
}

export function airTick(w: World, c: Car, dt: number) {
  if (c.air <= 0) { c.airH = 0; return; }
  c.air -= dt;
  const u = clamp(1 - c.air / c.airDur, 0, 1);
  c.airH = 4 * c.airPeak * u * (1 - u);
  w.hero.inv = Math.max(w.hero.inv, 0.2);
  if (c.air > 0) return;
  c.air = 0;
  c.airH = 0;
  const lv = c.airLv;
  const f = w.fx;
  const R = [200, 310, 440][lv - 1], pw = [0.4, 0.7, 1][lv - 1];
  shock(w, c, c.x, c.y, R, pw, lv);
  const rgb = BOOST_RGB[lv - 1];
  for (let i = 0; i < 2 + lv; i++) f.ring(c.x, c.y, 16, R * (0.45 + 0.3 * i), 0.35 + i * 0.1, i % 2 ? C.white : rgb, 7);
  for (const [wf, ws] of WHEELS) {
    const p = carPt(c, wf, ws);
    for (let j = 0; j < 3; j++) puff(c, p.x, p.y, rand(-260, 260), rand(-260, 260), rand(10, 16), 0.9, rand(0.7, 1.2));
  }
  c.jit = 2.4;
  f.shake(0.3 + 0.2 * lv);
  w.rumble(0.9, 300);
  w.snd.play("slam", lv);
  f.text(c.x, c.y - 120, ["쾅!", "슬램!", "초대형 슬램!"][lv - 1], BOOST_CSS[lv - 1], 26 + lv * 5);
}

function fireBeam(w: World, c: Car, lv: number) {
  const f = w.fx;
  const L = [760, 1020, 1350][lv - 1], half = [0.2, 0.26, 0.32][lv - 1];
  const cs = Math.cos(c.ang), sn = Math.sin(c.ang);
  c.beam = { t: 0, lv, x: c.x, y: c.y, ang: c.ang };
  const tn = Math.tan(half);
  let n = 0;
  for (const e of w.enemies) {
    if (e.dead) continue;
    const dx = e.x - c.x, dy = e.y - c.y;
    const lf = dx * cs + dy * sn, ls = -dx * sn + dy * cs;
    if (lf < -30 || lf > L + e.r || Math.abs(ls) > (lf + 90) * tn + e.r * 0.8) continue;
    const rgb = ENEMIES[e.type].rgb;
    f.burst(e.x, e.y, "255,244,200", 8, 420, 0.4, 4, true);
    if (e.boss || e.big) {
      w.hurtEnemy(e, e.maxHp * (e.boss ? [0.03, 0.05, 0.08][lv - 1] : [0.25, 0.4, 0.6][lv - 1]));
      if (!e.dead) {
        e.slow = Math.max(e.slow, 2.5);
        const k = e.boss ? 60 : 420;
        e.kx = cs * k;
        e.ky = sn * k;
        continue;
      }
    } else w.hurtEnemy(e, e.maxHp * 4);
    n++;
    c.kills++;
    c.combo = c.comboT > 0 ? c.combo + 1 : 1;
    c.comboT = 2.4;
    f.burst(e.x, e.y, rgb, 8, 300, 0.4, 4);
  }
  const p = carPt(c, 60 * CAR_S, 0);
  f.ring(p.x, p.y, 20, 240 + 60 * lv, 0.4, "255,244,200", 7);
  f.burst(p.x, p.y, "255,244,200", 24 + 10 * lv, 700, 0.45, 4, true);
  f.flash(C.white, 0.18 + 0.08 * lv);
  f.shake(0.2 + 0.08 * lv);
  w.kickCam(-cs * 120, -sn * 120, 0.05);
  w.rumble(0.6, 260);
  w.snd.play("beam", lv);
  f.text(c.x, c.y - 130, [`하이빔!`, `슈퍼 하이빔!`, `울트라 하이빔!`][lv - 1] + (n >= 3 ? ` ${n}마리` : ""), "#fff3b0", 26 + lv * 5);
}
