// 상인 화면과 가방·작업대예요: 열고 닫기·칼과 패시브 사기·재료를 올려 조합하기·장비 바꾸기.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { MAT_IDS, applyCraft, applySupply, benchTotal, benchView, emptyMats, makeOffers, shieldById, supplyById, supplyCheck, swordBroken, type MatId } from "./craft";
import { PERK_EFFECT, perkById, swordById } from "./shop";
import { BENCH_RES } from "./market";
import { endBuyRite, startBuyRite } from "./portrait";
import { C } from "./util";
import type { Game } from "./index";

export function openMarket(this: Game) {
  const v = this.world.vendor;
  if (!v) return;
  if (!v.offers.length) v.offers = makeOffers(v.kind, this.inv.swords, this.inv.perks);
  this.scene = "market";
  this.marketT = 0;
  this.sel = 0;
  this.lockT = 0.35;
  this.shopMsg.t = 0;
  this.ufx.clear();
  this.snd.play("bell");
}

export function closeMarket(this: Game) {
  const v = this.world.vendor;
  if (v && (!v.offers.length || v.offers.every((o) => o.bought))) v.t = Math.min(v.t, 2.5);
  endBuyRite(this);
  this.scene = "play";
}

export function openInv(this: Game, from: "play" | "pause") {
  if (from === "play" && (this.world.state !== "play" || this.world.cine)) return;
  this.invFrom = from;
  this.scene = "inv";
  this.shopMsg.t = 0;
}

export function closeInv(this: Game) {
  this.benchReturn();
  this.craftFlash = 0;
  this.scene = this.invFrom === "pause" ? "pause" : "play";
}

export function setInvTab(this: Game, d: number) {
  this.invTab = (this.invTab + d + 3) % 3;
  this.snd.play("click");
}

export function shopSay(this: Game, text: string, ok = true) { this.shopMsg = { text, t: 2.8, ok }; }

export function buyOffer(this: Game, i: number) {
  if (this.lockT > 0) return;
  const w = this.world;
  const o = w.vendor?.offers[i];
  if (!o || o.bought) return;
  if (this.inv.bank < o.price) {
    this.snd.play("click");
    this.shopSay("캐시가 모자라요. 층을 클리어하거나 쓰러지면 캐시가 쌓여요", false);
    return;
  }
  let msg: string;
  if (o.kind === "supply") {
    const sp = supplyById(o.id);
    if (!sp) { o.bought = true; return; }
    const why = supplyCheck(w.bag, sp, this.inv.sword);
    if (why) { this.snd.play("click"); this.shopSay(why, false); return; }
    const done = applySupply(w.bag, sp, this.inv.sword);
    if (done.sword && this.inv.sword === done.sword && w.sword.id !== done.sword) w.sword = swordById(done.sword);
    msg = done.msg;
  } else if (o.kind === "sword") {
    const sw = swordById(o.id);
    if (!this.inv.swords.includes(sw.id)) this.inv.swords.push(sw.id);
    msg = `「${sw.name}」 구매 완료! 바로 들거나 가방(B)에서 고를 수 있어요`;
  } else {
    const p = perkById(o.id);
    const cur = p ? this.inv.perks[p.id] || 0 : 0;
    if (!p || cur >= p.max) { o.bought = true; return; }
    this.inv.perks[p.id] = cur + 1;
    w.syncPerks(this.inv.perks);
    msg = `「${p.name}」 Lv.${cur + 1}  ·  ${PERK_EFFECT[p.id](cur + 1)}`;
    startBuyRite(this, p, cur + 1);
  }
  this.inv.bank -= o.price;
  o.bought = true;
  this.save();
  this.syncVendors();
  if (o.kind !== "perk") this.snd.play("card");
  this.shopSay(msg);
}

export function benchAdd(this: Game, m: MatId, many = false) {
  const b = this.world.bag;
  const n = Math.min(b.mats[m], many ? 5 : 1);
  if (n <= 0) { this.snd.play("click"); return; }
  b.mats[m] -= n;
  this.bench[m] += n;
  this.benchPop[m] = 0.3;
  this.shopMsg.t = 0;
  this.snd.play("click");
}

export function benchTake(this: Game, m: MatId, many = false) {
  const n = Math.min(this.bench[m], many ? 5 : 1);
  if (n <= 0) return;
  this.bench[m] -= n;
  this.world.bag.mats[m] += n;
  this.benchPop[m] = 0.3;
  this.shopMsg.t = 0;
}

export function benchReturn(this: Game) {
  const b = this.world.bag;
  for (const m of MAT_IDS) { b.mats[m] += this.bench[m]; this.bench[m] = 0; }
}

export function benchClear(this: Game) {
  if (!benchTotal(this.bench)) return;
  for (const m of MAT_IDS) if (this.bench[m]) this.benchPop[m] = 0.3;
  this.benchReturn();
  this.shopMsg.t = 0;
  this.snd.play("click");
}

export function benchCraft(this: Game) {
  if (!benchTotal(this.bench)) { this.snd.play("click"); this.shopSay("작업대가 비었어요. 가방의 재료를 눌러 올려요", false); return; }
  const w = this.world;
  const b = w.bag;
  const v = benchView(b, this.bench, this.inv.sword);
  if (!v.r) { this.snd.play("click"); this.shopSay("맞는 조합법이 없어요. 오른쪽 조합법을 보고 다시 올려 봐요", false); return; }
  if (v.why) { this.snd.play("click"); this.shopSay(v.why, false); return; }
  const done = applyCraft(b, v.r, this.inv.sword, v.k);
  this.bench = emptyMats();
  if (done.sword && this.inv.sword === done.sword && w.sword.id !== done.sword) w.sword = swordById(done.sword);
  this.craftFlash = 0.9;
  this.craftLast = { r: v.r, sword: done.sword };
  this.ufx.ring(BENCH_RES[0], BENCH_RES[1], 8, 120, 0.5, v.r.rgb, 5);
  this.ufx.burst(BENCH_RES[0], BENCH_RES[1], v.r.rgb, 30, 360, 0.8, 4);
  this.ufx.burst(BENCH_RES[0], BENCH_RES[1], C.white, 10, 260, 0.5, 3, true);
  this.shopSay(done.msg);
  this.snd.play("level");
}

export function toggleMakerShield(this: Game) {
  if (!this.inv.dev) return;
  const w = this.world;
  w.bag.maker = !w.bag.maker;
  this.inv.mshield = w.bag.maker;
  this.save();
  this.snd.play("card");
  this.shopSay(w.bag.maker ? "제작자의 방패를 들었어요. 닳지 않고 패링이 아주 길어요" : `${shieldById(w.bag.shield).name}로 바꿔 들었어요`);
}

export function equip(this: Game, id: string) {
  const w = this.world;
  if (!this.inv.swords.includes(id) || (w.sword.id === id && this.inv.sword === id)) return;
  if (this.litRun) { this.snd.play("click"); this.shopSay("빛의 한 판은 나무검으로만 해요", false); return; }
  const sw = swordById(id);
  if (swordBroken(w.bag, sw)) { this.snd.play("click"); this.shopSay(`${sw.name}은 부러졌어요. 작업대에서 쇠조각 3개로 고쳐요`, false); return; }
  this.inv.sword = id;
  w.sword = sw;
  w.hero.slashCd = 0;
  this.save();
  this.snd.play("card");
  this.shopSay(`「${sw.name}」을 들었어요. 다음 판도 이 칼로 시작해요`);
}
