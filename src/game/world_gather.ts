// 재료와 채집이에요: 재료 떨어뜨리기·줍기·채집 포인트·버섯·야시장 상인.
// 이 파일의 함수는 `this: World` 를 받아 World 의 메서드로 붙어요(world.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { nearCar, toggleCar } from "./car";
import { MATS, MAT_IDS, MAT_MAX, VENDOR_NAME, shieldById, type MatId, type VendorKind } from "./craft";
import { C, TAU, rand } from "./util";
import { WIN_TIME, type Enemy } from "./world_rules";
import type { World } from "./world";

export function dropMat(this: World, x: number, y: number, id: MatId) {
  if (this.rec) { this.rec.m.push([Math.round(x), Math.round(y), MAT_IDS.indexOf(id)]); return; }
  this.putMat(x, y, id);
}

export function putMat(this: World, x: number, y: number, id: MatId) {
  if (!id || this.drops.length >= 36) return;
  this.drops.push({ x, y, id, t: 0, vs: 0 });
}

export function dropMats(this: World, e: Enemy) {
  const at = (id: MatId, n = 1) => { for (let k = 0; k < n; k++) this.dropMat(e.x + rand(-26, 26), e.y + rand(-20, 20), id); };
  if (e.boss) { at("herb", 3); at("scrap", 4); at("cloth", 3); at("dust", 2); return; }
  const r = Math.random();
  switch (e.type) {
    case "slime": if (r < 0.03) at("herb"); break;
    case "bat": if (r < 0.035) at("cloth"); break;
    case "ghost": if (r < 0.05) at("dust"); break;
    case "skull": if (r < 0.06) at("scrap"); break;
    case "mage": if (r < 0.1) at("dust"); break;
    case "golem": if (r < 0.5) at("scrap", Math.random() < 0.5 ? 2 : 1); else if (r < 0.65) at("cloth"); break;
  }
}

export function addMat(this: World, id: MatId, n: number, x = this.hero.x, y = this.hero.y - 40) {
  const add = n + (this.finale("wisdom") && Math.random() < 0.3 ? 1 : 0);
  const cur = this.bag.mats[id];
  const got = Math.min(MAT_MAX - cur, add);
  if (got <= 0) { this.fx.text(x, y - 30, `${MATS[id].name} 가득`, "#b9b0ff", 18); return; }
  this.bag.mats[id] = cur + got;
  this.fx.text(x, y - 30, `${MATS[id].name} +${got}`, `rgb(${MATS[id].rgb})`, 22);
  this.snd.play("gem", 1.3);
  this.tip("craft", "B 키로 가방을 열고 작업대에 재료를 올리면 방패·회복약·폭탄을 만들어요");
}

export function spawnNode(this: World) {
  const h = this.hero;
  const w = [30, 30, 25, 15 + Math.min(10, this.floor * 1.5)];
  const ids: MatId[] = ["herb", "scrap", "cloth", "dust"];
  let r = rand(0, w[0] + w[1] + w[2] + w[3]);
  let k = 0;
  for (; k < 3; k++) { if ((r -= w[k]) <= 0) break; }
  const id = ids[k];
  const a = rand(0, TAU), d = rand(240, 620);
  const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * 0.72;
  this.nodes.push({ x, y, id, t: 0, prog: 0 });
  this.fx.ring(x, y, 4, 60, 0.5, MATS[id].rgb, 3);
  this.tip("node", "반짝이는 재료가 생겼어요! 가까이 가서 F 키를 꾹 눌러 모아요");
}

export function collectNode(this: World, i: number) {
  const n = this.nodes.splice(i, 1)[0];
  const m = MATS[n.id];
  const amt = n.id === "dust" ? 1 : n.id === "scrap" ? 1 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
  this.fx.burst(n.x, n.y - 8, m.rgb, 20, 300, 0.6, 4);
  this.fx.ring(n.x, n.y, 6, 90, 0.4, m.rgb, 4);
  this.addMat(n.id, amt, n.x, n.y - 20);
  this.nearNode = -1;
}

export function spawnVendor(this: World) {
  const kinds: VendorKind[] = [];
  if (this.canWitch) kinds.push("witch");
  if (this.canSmith) kinds.push("smith");
  if (!kinds.length) { this.vendorT = 120; return; }
  const others = kinds.filter((k) => k !== this.lastVendor);
  const pool = others.length ? others : kinds;
  const kind = !this.lastVendor && kinds.includes("smith") ? "smith" : pool[Math.floor(Math.random() * pool.length)];
  const h = this.hero;
  const a = rand(0, TAU), d = rand(300, 400);
  const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * 0.75;
  this.vendor = { kind, x, y, t: 85, max: 85, offers: [] };
  this.lastVendor = kind;
  this.fx.ring(x, y, 10, 200, 0.7, C.gold, 7);
  this.fx.burst(x, y - 30, C.gold, 30, 380, 0.8, 4);
  this.say(`${VENDOR_NAME[kind]}이 찾아왔어요! 가까이 가서 F 키를 눌러요`, C.gold);
  this.snd.play("bell");
}

export function updateVendor(this: World, dt: number) {
  const v = this.vendor;
  if (!v) {
    this.vendorT -= dt;
    if (this.vendorT <= 0 && !this.cine && this.time < WIN_TIME - 75) this.spawnVendor();
    return;
  }
  if (!this.hold) v.t -= dt;
  if (Math.random() < dt * 6) this.fx.emit(v.x + rand(-30, 30), v.y - rand(20, 120), rand(-8, 8), rand(-30, -12), 1, 3, C.gold, 1, 0);
  if (v.t > 0) return;
  this.fx.burst(v.x, v.y - 40, C.gold, 24, 300, 0.7, 4);
  this.say(`${VENDOR_NAME[v.kind]}이 다음 가게로 떠났어요`, C.cyan);
  this.vendor = null;
  this.vendorT = rand(150, 210);
}

export function updateDrops(this: World, dt: number) {
  const h = this.hero;
  const mr = this.magnetR * 0.6;
  for (let i = this.drops.length - 1; i >= 0; i--) {
    const d = this.drops[i];
    d.t += dt;
    const dx = h.x - d.x, dy = h.y - d.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < mr || d.vs > 0) {
      d.vs = Math.min(900, d.vs + 1500 * dt);
      d.x += (dx / dist) * d.vs * dt;
      d.y += (dy / dist) * d.vs * dt;
    }
    if (dist < 30) {
      this.addMat(d.id, 1, d.x, d.y);
      this.drops.splice(i, 1);
    } else if (d.t > 40) this.drops.splice(i, 1);
  }
}

export function updateField(this: World, dt: number) {
  const h = this.hero;
  const b = this.bag;
  this.potionCd = Math.max(0, this.potionCd - dt);
  this.bombCd = Math.max(0, this.bombCd - dt);

  this.shroomT -= dt;
  if (this.shroomT <= 0) {
    if (this.shrooms.length < 3) {
      const a = rand(0, TAU), d = rand(280, 520);
      const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * 0.8;
      this.shrooms.push({ x, y, t: rand(0, 6) });
      this.fx.ring(x, y, 6, 90, 0.6, "255,140,230", 4);
    }
    this.shroomT = rand(20, 30);
  }
  this.nodeT -= dt;
  if (this.nodeT <= 0) {
    if (this.nodes.length < 4) this.spawnNode();
    this.nodeT = rand(9, 14);
  }

  this.near = -1;
  let best = 74;
  for (let i = this.shrooms.length - 1; i >= 0; i--) {
    const s = this.shrooms[i];
    s.t += dt;
    const d = Math.hypot(s.x - h.x, s.y - h.y);
    if (d > 1700) { this.shrooms.splice(i, 1); continue; }
    if (d < best) { best = d; this.near = i; }
    if (Math.random() < dt * 4) this.fx.emit(s.x + rand(-18, 18), s.y - rand(10, 40), rand(-8, 8), rand(-36, -14), 0.9, 2.6, "255,150,235", 1, 0);
  }
  this.nearNode = -1;
  let nb = 82;
  for (let i = this.nodes.length - 1; i >= 0; i--) {
    const n = this.nodes[i];
    n.t += dt;
    const d = Math.hypot(n.x - h.x, n.y - h.y);
    if (d > 1700 || n.t > 80) { this.nodes.splice(i, 1); continue; }
    if (d < nb) { nb = d; this.nearNode = i; }
    if (Math.random() < dt * 3) this.fx.emit(n.x + rand(-14, 14), n.y - rand(4, 30), rand(-6, 6), rand(-30, -12), 0.8, 2.4, MATS[n.id].rgb, 1, 0);
  }
  this.updateVendor(dt);

  const v = this.vendor;
  const vd = v ? Math.hypot(v.x - h.x, v.y - h.y) : Infinity;
  this.target = vd < 140 ? "vendor" : this.near >= 0 ? "shroom" : this.nearNode >= 0 ? "node" : "";
  const car = this.car;
  if (car && !car.wreck && (car.occ || (this.target === "" && nearCar(car, h)))) this.target = "car";
  const press = this.input.gather;
  this.input.gather = false;
  if (press) {
    if (this.target === "vendor") this.wantMarket = true;
    else if (this.target === "shroom") this.gather(this.near);
    else if (this.target === "car") toggleCar(this);
  }
  if (this.target === "node" && this.input.gatherHold) {
    const n = this.nodes[this.nearNode];
    n.prog += dt / MATS[n.id].hold;
    if (Math.random() < dt * 40) {
      const a = rand(0, TAU);
      this.fx.emit(n.x + Math.cos(a) * 46, n.y - 10 + Math.sin(a) * 30, -Math.cos(a) * 80, -Math.sin(a) * 50, 0.4, 3, MATS[n.id].rgb, 1, 0);
    }
    if (n.prog >= 1) this.collectNode(this.nearNode);
  } else for (const n of this.nodes) if (n.prog > 0) n.prog = Math.max(0, n.prog - dt * 1.6);

  if (this.finale("regen")) {
    this.shieldT -= dt;
    if (this.shieldT <= 0) {
      this.shieldT = 30;
      const max = shieldById(b.shield).max;
      if (b.dur < max) {
        b.dur++;
        this.fx.text(h.x, h.y - 110, `방패 +1  (${b.dur}/${max})`, "#bfa8ff", 22);
        this.fx.ring(h.x, h.y, 10, 120, 0.5, C.violet, 5);
      }
    }
  }
}

export function gather(this: World, i: number) {
  const s = this.shrooms.splice(i, 1)[0];
  const h = this.hero;
  const f = this.fx;
  const pink = "255,150,235";
  f.burst(s.x, s.y - 10, pink, 22, 320, 0.7, 4);
  f.ring(s.x, s.y, 8, 110, 0.5, pink, 5);
  this.near = -1;
  const r = Math.random();
  if (r < 0.36) {
    const n = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) this.dropGem(s.x + rand(-30, 30), s.y + rand(-30, 10), 3, false, true);
    f.text(s.x, s.y - 50, "캐시 발견!", "#ffe27a", 26);
    this.snd.play("heal");
  } else if (r < 0.65) {
    const gain = Math.round(h.xpNext * rand(0.3, 0.45));
    h.xp += gain;
    f.text(s.x, s.y - 50, `경험치 +${gain}`, "#7ae8ff", 26);
    f.burst(s.x, s.y - 10, C.cyan, 20, 300, 0.6, 4);
    this.snd.play("level");
  } else if (r < 0.84) {
    this.pending++;
    f.flash(C.gold, 0.35);
    f.burst(s.x, s.y - 10, C.gold, 40, 460, 0.9, 5);
    this.say("행운! 스킬 카드를 하나 얻었어요", C.gold);
    this.snd.play("level");
  } else {
    if (this.mp === "guest") this.reqs.push([Math.round(h.x), Math.round(h.y)]);
    else this.spawnPack(h.x, h.y);
    f.flash(C.pink, 0.3);
    f.shake(0.3);
    this.say("독버섯이었어요! 몬스터가 튀어나와요", C.pink);
    this.snd.play("warn");
  }
}
