// 주인공의 행동이에요: 맞기·이동·베기·패링·방패·회복약·폭탄·불꽃/번개 구역.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { hurtCar } from "./car";
import { POTION_HEAL, shieldBroken, shieldById } from "./craft";
import { SWORDS, type Sword } from "./shop";
import { C, rand } from "./util";
import { bombPos, type Enemy, type Zone } from "./world_rules";
import type { World } from "./world";

export function hurtHero(this: World, dmg: number) {
  const h = this.hero;
  if (h.inv > 0 || this.state !== "play" || this.down > 0) return;
  if (this.car?.occ) { hurtCar(this, dmg * 0.75); return; }
  if (h.parryT > 0) { this.parrySuccess(); return; }
  for (const n of this.nodes) n.prog = 0;
  h.hp -= dmg;
  this.rumble(Math.min(1, 0.45 + dmg / 40), 260);
  h.inv = 0.85;
  this.fx.shake(0.55);
  this.fx.flash(C.red, 0.4);
  this.fx.burst(h.x, h.y, C.red, 16, 340, 0.5, 4);
  this.fx.ring(h.x, h.y, 10, 90, 0.35, C.red, 5);
  this.fx.text(h.x, h.y - 70, `-${Math.round(dmg)}`, "#ff6a7a", 26);
  this.snd.play("hurt");
  if (!this.mp) this.hitstop = 0.07;
  if (h.hp <= 0 && this.perks.revive && !this.revived) {
    this.revived = true;
    h.hp = h.maxHp * 0.5;
    h.inv = 2.2;
    this.fx.flash(C.white, 0.6);
    this.fx.ring(h.x, h.y, 10, 420, 0.8, C.pink, 8);
    this.fx.burst(h.x, h.y, C.pink, 40, 600, 0.9, 5);
    this.fx.text(h.x, h.y - 90, "부활!", "#ffd0f0", 38);
    this.say("달빛 부적이 빛나며 다시 일어났어요", C.pink);
    this.snd.play("level");
    return;
  }
  if (h.hp <= 0 && this.mp) { this.goDown(); return; }
  if (h.hp <= 0) {
    h.hp = 0;
    this.state = "dead";
    this.endT = 0;
    this.fx.burst(h.x, h.y, C.pink, 80, 700, 1.4, 6);
    this.fx.burst(h.x, h.y, C.white, 30, 500, 0.8, 4, true);
    for (let i = 0; i < 4; i++) this.fx.ring(h.x, h.y, 10, 200 + i * 120, 0.8 + i * 0.2, i % 2 ? C.violet : C.pink, 6);
    this.fx.shake(1);
    this.snd.play("boom");
    this.snd.play("over");
  }
}

export function moveHero(this: World, dt: number) {
  const h = this.hero;
  const inp = this.input;
  let ix = inp.x, iy = inp.y;
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }
  const sp = 235 * this.speedMul;
  h.dashCd -= dt;
  h.inv -= dt;
  if (this.car?.occ) {
    h.anim += dt * 2.2;
    this.regen(dt);
    return;
  }
  if (inp.dash && h.dashCd <= 0 && h.dashT <= 0) {
    const dx = m > 0.1 ? ix : h.face;
    const dy = m > 0.1 ? iy : 0;
    const n = Math.hypot(dx, dy) || 1;
    h.dashDx = dx / n; h.dashDy = dy / n; h.dashT = 0.2; h.dashCd = 1.4 * (1 - 0.06 * (this.perks.dash || 0)) * (this.finale("speed") ? 0.75 : 1);
    h.inv = Math.max(h.inv, 0.38);
    this.fx.ring(h.x, h.y + 40, 10, 130, 0.4, C.cyan, 5);
    this.fx.burst(h.x, h.y + 20, C.cyan, 20, 300, 0.4, 3, true);
    this.snd.play("dash");
  }
  if (h.dashT > 0) {
    h.dashT -= dt;
    h.vx = h.dashDx * 860;
    h.vy = h.dashDy * 860;
    h.ghostT -= dt;
    if (h.ghostT <= 0) { h.ghostT = 0.028; this.ghosts.push({ x: h.x, y: h.y, face: h.face, life: 0.32 }); }
  } else {
    const k = Math.min(1, dt * 12);
    h.vx += (ix * sp - h.vx) * k;
    h.vy += (iy * sp - h.vy) * k;
  }
  h.x += h.vx * dt;
  h.y += h.vy * dt;
  if (Math.abs(h.vx) > 25) h.face = h.vx > 0 ? 1 : -1;
  h.anim += dt * (Math.hypot(h.vx, h.vy) > 30 ? 9 : 2.2);
  this.regen(dt);
  if (Math.random() < dt * 22) this.fx.emit(h.x + rand(-16, 16), h.y + rand(30, 56), rand(-12, 12), rand(-40, -10), 0.9, 2.4, Math.random() < 0.5 ? C.violet : C.cyan, 1, 0);
}

export function regen(this: World, dt: number) {
  const h = this.hero;
  const reg = 0.6 * this.fl("regen") + (this.finale("regen") ? 2.4 : 0) + (this.finale("hp") ? 1 : 0) + 0.3 * (this.perks.regen || 0);
  if (reg) h.hp = Math.min(h.maxHp, h.hp + reg * dt);
}

export function aimAngle(this: World) {
  const h = this.hero;
  const i = this.input;
  if (i.aim) return Math.atan2(i.ay - h.y, i.ax - h.x);
  if (this.duel) {
    let best = 520;
    let ang = h.face > 0 ? 0 : Math.PI;
    for (const a of this.allies) {
      if (a.down > 0) continue;
      const d = Math.hypot(a.x - h.x, a.y - h.y);
      if (d < best) { best = d; ang = Math.atan2(a.y - h.y, a.x - h.x); }
    }
    return ang;
  }
  const t = this.nearest(h.x, h.y, 1, 320)[0];
  if (t) return Math.atan2(t.y - h.y, t.x - h.x);
  return h.face > 0 ? 0 : Math.PI;
}

export function combat(this: World, dt: number) {
  const h = this.hero;
  const inp = this.input;
  h.slashCd -= dt;
  h.parryCd -= dt;
  h.parryFx -= dt;
  if (this.car?.occ) { inp.slash = false; inp.parry = false; }
  if (h.parryT > 0) {
    h.parryT -= dt;
    this.parryShots();
  }
  if (inp.parry) {
    inp.parry = false;
    if (!this.duel && shieldBroken(this.bag)) this.hint("방패가 부서져서 패링할 수 없어요. B 키로 수리하거나 새로 만들어요");
    else if (h.parryCd <= 0 && h.parryT <= 0) {
      h.parryT = this.parryDur;
      h.parryCd = this.parryCdMax;
      this.parryPaid = false;
      this.fx.ring(h.x, h.y, 20, 120, 0.25, C.cyan, 4);
      this.snd.play("blade", 0.6);
    }
  }
  if (inp.potion) { inp.potion = false; this.drinkPotion(); }
  if (inp.bomb) { inp.bomb = false; this.throwBomb(); }
  if (inp.slash && h.slashCd <= 0 && (h.parryT <= 0 || this.bag.maker)) this.slash();
  for (let i = this.arcs.length - 1; i >= 0; i--) if ((this.arcs[i].t += dt) >= this.arcs[i].max) this.arcs.splice(i, 1);
}

export function slash(this: World) {
  if (this.duel) { this.duelSlash(); return; }
  const h = this.hero;
  const a = this.aimAngle();
  const sw = this.sword;
  h.slashCd = sw.cd * this.cdMul * (1 - 0.06 * (this.perks.slash || 0));
  if (Math.abs(Math.cos(a)) > 0.25) h.face = Math.cos(a) > 0 ? 1 : -1;
  if (h.dashT <= 0) { h.vx += Math.cos(a) * 240; h.vy += Math.sin(a) * 240; }
  this.arcs.push({ a, t: 0, max: 0.22, rgb: sw.rgb, half: sw.half, R: sw.range });
  if (this.mp) this.viz.push({ k: "arc", v: [Math.round(a * 100) / 100, sw.half, sw.range, sw.rgb] });
  this.snd.play("blade", 0.55);
  const dmg = sw.dmg;
  let hit = 0;
  let first: Enemy | null = null;
  let steal = 0;
  for (const e of this.enemies) {
    if (e.dead) continue;
    const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy);
    if (d > sw.range + e.r) continue;
    let da = Math.atan2(dy, dx) - a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > sw.half + Math.atan2(e.r, Math.max(d, 1))) continue;
    const k = (560 * sw.knock) / (d || 1);
    this.hurtEnemy(e, dmg, { kx: dx * k, ky: dy * k });
    this.fx.burst(e.x, e.y, sw.rgb, 6, 300, 0.3, 3, true);
    this.swordEffect(e, sw);
    if (sw.steal) steal += sw.steal;
    if (!first) first = e;
    hit++;
  }
  for (const s of this.shots) {
    if (!s.hostile) continue;
    const dx = s.x - h.x, dy = s.y - h.y;
    if (Math.hypot(dx, dy) > sw.range + 20) continue;
    let da = Math.atan2(dy, dx) - a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > sw.half) continue;
    s.life = 0;
    this.fx.burst(s.x, s.y, s.rgb, 6, 200, 0.3, 3, true);
  }
  if (first && sw.chain) {
    let n = 0;
    for (const o of this.nearest(first.x, first.y, sw.chain + 1, 190)) {
      if (o === first || o.dead || n >= sw.chain) continue;
      n++;
      this.fx.bolt(first.x, first.y - 10, o.x, o.y - 10, sw.rgb, 0.25, 3);
      this.hurtEnemy(o, sw.dmg * 0.8);
    }
  }
  if (steal > 0) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.min(steal, 1.5));
  if (hit) this.wearSword(sw);
  if (hit) {
    this.hitstop = Math.max(this.hitstop, 0.035);
    this.fx.shake(0.12);
    this.rumble(0.25, 70);
  }
}

export function wearSword(this: World, sw: Sword) {
  if (!sw.dur) return;
  const b = this.bag;
  const h = this.hero;
  const f = this.fx;
  const left = Math.max(0, (b.sdur[sw.id] ?? sw.dur) - 1);
  b.sdur[sw.id] = left;
  if (left > 0) {
    if (left === Math.ceil(sw.dur * 0.1)) {
      f.text(h.x, h.y - 110, `${sw.name} ${left}/${sw.dur}`, "#ffd27a", 22);
      this.say(`${sw.name}이 많이 닳았어요! B 키에서 쇠조각으로 고칠 수 있어요`, C.orange);
    }
    return;
  }
  f.burst(h.x + h.face * 50, h.y + 4, sw.rgb, 30, 520, 0.7, 5);
  f.burst(h.x + h.face * 50, h.y + 4, C.white, 10, 380, 0.4, 3, true);
  f.ring(h.x, h.y, 10, 150, 0.45, C.red, 6);
  f.text(h.x, h.y - 110, `${sw.name}이 부러졌어요!`, "#ff8aa0", 28);
  this.snd.play("break");
  this.say(`${sw.name}이 부러져서 나무검으로 바꿨어요. B 키에서 고칠 수 있어요`, C.red);
  this.rumble(0.8, 260);
  this.sword = SWORDS[0];
  h.slashCd = Math.max(h.slashCd, 0.3);
}

export function swordEffect(this: World, e: Enemy, sw: Sword) {
  if (e.dead) return;
  const st: Parameters<World["status"]>[1] = {};
  if (sw.burn) { st.burn = sw.burn.dur; st.burnD = sw.burn.dps; }
  if (sw.poison) { st.poi = sw.poison.dur; st.poiD = sw.poison.dps; }
  if (sw.slow) st.slow = sw.slow;
  this.status(e, st);
}

export function parryShots(this: World) {
  const h = this.hero;
  let ok = false;
  for (const s of this.shots) {
    if (!s.hostile || Math.hypot(s.x - h.x, s.y - h.y) > 115) continue;
    const a = this.aimAngle();
    const sp = Math.max(520, Math.hypot(s.vx, s.vy)) * 1.15;
    s.vx = Math.cos(a) * sp;
    s.vy = Math.sin(a) * sp;
    s.hostile = false;
    s.dmg = s.dmg * 1.5 + 4;
    s.pierce = 3;
    s.hits = [];
    s.life = 1.6;
    s.rgb = C.cyan;
    s.homing = 2;
    s.r = Math.max(s.r, 10);
    ok = true;
  }
  if (ok) this.parrySuccess();
}

export function parrySuccess(this: World) {
  const h = this.hero;
  const f = this.fx;
  h.inv = Math.max(h.inv, 0.7);
  h.parryCd = Math.min(h.parryCd, 0.35);
  h.dashCd = Math.max(0, h.dashCd - 0.7);
  if (h.parryFx > 0) return;
  h.parryFx = 0.2;
  this.wearShield();
  this.hitstop = Math.max(this.hitstop, 0.09);
  this.rumble(0.6, 150);
  f.shake(0.35);
  f.flash(C.white, 0.22);
  f.ring(h.x, h.y, 10, 240, 0.4, C.white, 7);
  f.ring(h.x, h.y, 10, 170, 0.5, C.cyan, 5);
  f.burst(h.x, h.y, C.white, 26, 520, 0.5, 4, true);
  f.text(h.x, h.y - 84, "패링!", "#bff4ff", 34);
  this.snd.play("zap");
  if (this.duel) return;
  const mk = this.bag.maker;
  const dmg = (4 + h.lvl * 0.3) * (mk ? 8 : 1);
  for (const e of this.enemies) {
    if (e.dead) continue;
    const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy);
    if (d > (mk ? 330 : 210) + e.r) continue;
    const k = 520 / (d || 1);
    this.hurtEnemy(e, dmg, { kx: dx * k, ky: dy * k });
  }
  for (let i = 0; i < 2; i++) this.dropGem(h.x + rand(-40, 40), h.y + rand(-30, 30), 2, false, true);
}

export function wearShield(this: World) {
  if (this.duel || this.parryPaid) return;
  this.parryPaid = true;
  const b = this.bag;
  if (b.maker) return;
  const sh = shieldById(b.shield);
  const h = this.hero;
  const f = this.fx;
  b.dur = Math.max(0, b.dur - 1);
  if (b.dur <= 0) {
    h.parryT = Math.min(h.parryT, 0.05);
    f.burst(h.x + h.face * 40, h.y + 6, sh.rgb, 30, 520, 0.7, 5);
    f.burst(h.x + h.face * 40, h.y + 6, C.white, 10, 380, 0.4, 3, true);
    f.ring(h.x, h.y, 10, 150, 0.45, C.red, 6);
    f.text(h.x, h.y - 110, "방패가 부서졌어요!", "#ff8aa0", 28);
    this.snd.play("break");
    this.say("방패가 부서졌어요! B 키로 수리하거나 새로 만들어요", C.red);
    this.rumble(0.8, 260);
  } else if (b.dur <= 2) {
    f.text(h.x, h.y - 110, `방패 ${b.dur}/${sh.max}`, "#ffd27a", 22);
  }
}

export function drinkPotion(this: World) {
  const h = this.hero;
  const b = this.bag;
  if (this.potionCd > 0 || this.state !== "play") return;
  if (b.potion <= 0) { this.hint("회복약이 없어요. B 키에서 약초 2개로 만들어요"); return; }
  if (h.hp >= h.maxHp - 0.5) { this.hint("체력이 이미 가득해요", C.cyan); return; }
  b.potion--;
  this.potionCd = 0.7;
  const heal = Math.round(h.maxHp * POTION_HEAL);
  h.hp = Math.min(h.maxHp, h.hp + heal);
  this.fx.burst(h.x, h.y, C.green, 26, 300, 0.7, 4);
  this.fx.ring(h.x, h.y + 20, 10, 130, 0.5, C.green, 5);
  this.fx.text(h.x, h.y - 80, `+${heal}`, "#7dffb0", 30);
  this.snd.play("heal");
}

export function throwBomb(this: World) {
  const h = this.hero;
  const b = this.bag;
  if (this.bombCd > 0 || this.state !== "play") return;
  if (b.bomb <= 0) { this.hint("달빛 폭탄이 없어요. B 키에서 쇠조각 2개와 달빛 가루 1개로 만들어요"); return; }
  let tx: number, ty: number;
  if (this.input.aim) {
    const dx = this.input.ax - h.x, dy = this.input.ay - h.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(d, 440) / d;
    tx = h.x + dx * k; ty = h.y + dy * k;
  } else {
    const t = this.nearest(h.x, h.y, 1, 520)[0];
    tx = t ? t.x : h.x + h.face * 260;
    ty = t ? t.y : h.y;
  }
  b.bomb--;
  this.bombCd = 0.6;
  this.bombs.push({ x0: h.x, y0: h.y, x1: tx, y1: ty, t: 0, dur: 0.55 });
  this.snd.play("blade", 0.5);
}

export function detonate(this: World, x: number, y: number) {
  const f = this.fx;
  const R = 220;
  const dmg = (70 + 3 * this.hero.lvl) * (1 + 0.2 * (this.floor - 1));
  for (const e of this.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d >= R + e.r) continue;
    this.status(e, { slow: 3.5 });
    const k = 420 / (d || 1);
    this.hurtEnemy(e, dmg, { kx: (e.x - x) * k, ky: (e.y - y) * k });
  }
  for (const s of this.shots) if (s.hostile && Math.hypot(s.x - x, s.y - y) < R) s.life = 0;
  f.ring(x, y, 10, R * 1.2, 0.5, C.violet, 9);
  f.ring(x, y, 6, R * 0.8, 0.4, C.white, 5);
  f.burst(x, y, C.violet, 46, 460, 0.8, 6);
  f.burst(x, y, C.white, 22, 560, 0.5, 3, true);
  f.shake(0.4);
  f.flash(C.violet, 0.2);
  this.decals.push({ x, y, r: R * 0.6, life: 4, max: 4, rgb: C.violet });
  this.snd.play("boom");
}

export function updateBombs(this: World, dt: number) {
  for (let i = this.bombs.length - 1; i >= 0; i--) {
    const b = this.bombs[i];
    b.t += dt;
    const p = bombPos(b);
    this.fx.emit(p.x, p.y, rand(-20, 20), rand(-20, 20), 0.35, 4, Math.random() < 0.5 ? C.violet : C.white, 1, 0);
    if (b.t >= b.dur) { this.bombs.splice(i, 1); this.detonate(b.x1, b.y1); }
  }
}

export function addZone(this: World, z: Omit<Zone, "tick">) {
  if (this.zones.length >= 26) this.zones.shift();
  this.zones.push({ ...z, tick: 0.2 });
}

export function updateZones(this: World, dt: number) {
  for (let i = this.zones.length - 1; i >= 0; i--) {
    const z = this.zones[i];
    z.life -= dt;
    if (z.life <= 0) { this.zones.splice(i, 1); continue; }
    const fire = z.kind === "fire";
    if (Math.random() < dt * 9) this.fx.emit(z.x + rand(-z.r, z.r) * 0.8, z.y + rand(-z.r, z.r) * 0.5, rand(-8, 8), fire ? rand(-70, -30) : rand(-20, 20), 0.5, 3.4, fire ? C.fire : C.cyan, 1, 0);
    z.tick -= dt;
    if (z.tick > 0) continue;
    z.tick = fire ? 0.5 : 0.35;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - z.x, (e.y - z.y) / 0.75) < z.r + e.r * 0.6) {
        this.hurtEnemy(e, z.dmg);
        if (!fire) this.status(e, { slow: 0.6 }, false);
      }
    }
  }
}
