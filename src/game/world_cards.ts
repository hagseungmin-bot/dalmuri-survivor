// 경험치와 레벨업 카드예요: 경험 구슬·금화 줍기·레벨업·카드 뽑기/다시 뽑기/고르기·종결 연출.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { CARDS, isFinale, type Card } from "./data";
import { C, rand } from "./util";
import { HEAL_CARD, xpFor } from "./world_rules";
import type { World } from "./world";

export function dropGem(this: World, x: number, y: number, v: number, heart = false, coin = false) {
  if (this.rec) { this.rec.g.push([Math.round(x), Math.round(y), Math.round(v * 100) / 100, heart ? 1 : 0, coin ? 1 : 0]); return; }
  this.addGem(x, y, v, heart, coin);
}

export function addGem(this: World, x: number, y: number, v: number, heart = false, coin = false) {
  const rgb = coin ? C.gold : heart ? C.red : v >= 20 ? C.pink : v >= 5 ? C.green : C.cyan;
  this.gems.push({ x, y, v, rgb, magnet: false, vs: 0, t: rand(0, 6), heart, coin });
  if (this.gems.length > 420) {
    const g = this.gems.shift()!;
    if (g.coin) this.addCash(g.v);
    else if (!g.heart) this.hero.xp += g.v * this.xpMul;
  }
}

export function levelFx(this: World) {
  const h = this.hero;
  this.fx.burst(h.x, h.y, C.gold, 50, 520, 1, 5);
  this.fx.burst(h.x, h.y, C.white, 20, 400, 0.6, 3, true);
  for (let i = 0; i < 3; i++) this.fx.ring(h.x, h.y + 30, 10, 200 + i * 90, 0.6 + i * 0.15, i % 2 ? C.white : C.gold, 5);
  this.fx.flash(C.gold, 0.3);
  this.fx.text(h.x, h.y - 90, "LEVEL UP!", "#ffe27a", 34);
  this.snd.play("level");
  this.slowT = 0.5;
}

export function rollChoices(this: World) {
  const h = this.hero;
  const pool: { c: Card; w: number }[] = [];
  for (const c of CARDS) {
    const have = (c.kind === "weapon" ? h.weapons : h.passives)[c.id] || 0;
    if (have < c.max) pool.push({ c, w: (c.kind === "weapon" ? (have ? 1.1 : 1.5) : 0.7) * (1 + have * 0.07) });
  }
  const out: Card[] = [];
  while (out.length < 3 && pool.length) {
    let sum = 0;
    for (const p of pool) sum += p.w;
    let r = rand(0, sum);
    let i = 0;
    for (; i < pool.length - 1; i++) { if ((r -= pool[i].w) <= 0) break; }
    out.push(pool[i].c);
    pool.splice(i, 1);
  }
  while (out.length < 3) out.push(HEAL_CARD);
  this.choices = out;
}

export function reroll(this: World) {
  const c = this.rerollCost;
  if (this.hero.cash < c) return false;
  this.hero.cash -= c;
  this.hero.rerolls++;
  this.rollChoices();
  this.snd.play("card", 1.4);
  return true;
}

export function choose(this: World, i: number) {
  const c = this.choices[i];
  if (!c) return;
  const h = this.hero;
  if (c.id === "heal") h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.4);
  else {
    const book = c.kind === "weapon" ? h.weapons : h.passives;
    const before = book[c.id] || 0;
    book[c.id] = before + 1;
    if (c.id === "hp") {
      const add = before + 1 >= c.max ? 120 : 25;
      h.maxHp += add;
      h.hp = Math.min(h.maxHp, h.hp + add + h.maxHp * 0.2);
    }
    if (isFinale(c, before)) this.finaleFx(c);
  }
  this.snd.play("card");
  this.pending--;
  this.choices = [];
  if (this.pending > 0) this.rollChoices();
}

export function finaleFx(this: World, c: Card) {
  const h = this.hero;
  const f = this.fx;
  f.flash(C.white, 0.7);
  f.shake(0.7);
  for (let i = 0; i < 5; i++) f.ring(h.x, h.y + 20, 10, 220 + i * 120, 0.8 + i * 0.12, i % 2 ? C.white : c.rgb, 8);
  f.burst(h.x, h.y, c.rgb, 70, 640, 1.1, 5);
  f.burst(h.x, h.y, C.white, 24, 500, 0.7, 3, true);
  this.say(`종결 달성!  ${c.finale!.name}`, c.rgb);
  this.snd.play("win");
}

export function updateGems(this: World, dt: number) {
  const h = this.hero;
  this.gemT -= dt;
  if (this.gemT <= 0) this.gemCombo = 0;
  const mr = this.magnetR;
  for (let i = this.gems.length - 1; i >= 0; i--) {
    const g = this.gems[i];
    g.t += dt;
    const dx = h.x - g.x, dy = h.y - g.y;
    const d = Math.hypot(dx, dy) || 1;
    if (!g.magnet && d < (g.heart ? 60 : mr)) g.magnet = true;
    if (g.magnet) {
      g.vs = Math.min(1100, g.vs + 1800 * dt);
      g.x += (dx / d) * g.vs * dt;
      g.y += (dy / d) * g.vs * dt;
    }
    if (d < 26) {
      if (g.coin) {
        this.addCash(g.v);
        this.gemCombo++;
        this.gemT = 0.45;
        this.snd.play("gem", 1.5 + Math.min(0.6, this.gemCombo * 0.04));
        this.fx.burst(g.x, g.y, C.gold, 4, 160, 0.35, 3);
      } else if (g.heart) {
        h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.25);
        this.fx.text(h.x, h.y - 70, "+회복", "#7dffb0", 22);
        this.fx.burst(h.x, h.y, C.red, 14, 260, 0.6, 4);
        this.snd.play("heal");
      } else {
        h.xp += g.v * this.xpMul;
        this.gemCombo++;
        this.gemT = 0.45;
        this.snd.play("gem", 1 + Math.min(0.9, this.gemCombo * 0.05));
        this.fx.burst(g.x, g.y, g.rgb, 4, 160, 0.35, 3);
      }
      this.gems[i] = this.gems[this.gems.length - 1];
      this.gems.pop();
    }
  }
  this.levelUp();
}

export function levelUp(this: World, fx = true) {
  const h = this.hero;
  while (h.xp >= h.xpNext) {
    h.xp -= h.xpNext;
    h.lvl++;
    h.xpNext = xpFor(h.lvl);
    this.pending++;
    if (fx) this.levelFx();
  }
}

export function syncPerks(this: World, p: Record<string, number>) {
  const dh = 12 * ((p.hp || 0) - (this.perks.hp || 0));
  this.perks = { ...p };
  if (!dh) return;
  const h = this.hero;
  h.maxHp = Math.max(20, h.maxHp + dh);
  h.hp = Math.min(h.maxHp, Math.max(1, h.hp + (dh > 0 ? dh : 0)));
}
