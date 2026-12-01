// 한 판의 흐름이에요: 시작(이야기·빛의 한 판)·이어서 하기·다시 하기·일시정지·카드 고르기·층 넘어가기·층과 판의 끝 처리·기록.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { loadCarArt, startCar } from "./car";
import { emptyMats } from "./craft";
import { swordById } from "./shop";
import { Lighting } from "./lights";
import { C, clamp } from "./util";
import { MAX_FLOOR, WIN_TIME, isRunSave, type RunSave } from "./world";
import { RUN } from "./game_rules";
import type { Game } from "./index";

export function reroll(this: Game) {
  if (this.lockT > 0) return;
  if (this.world.reroll()) this.sel = 0;
  else { this.snd.play("click"); this.rerollFail = 1.4; }
}

export function skipCine(this: Game) {
  const c = this.world.cine;
  if (c && c.t > 0.8) c.t = c.dur;
}

export function begin(this: Game) {
  this.scene = "play";
  this.menu = "main";
  this.armed = "";
  this.newBest = false;
  this.runActive = true;
  this.bench = emptyMats();
  this.saveT = 0;
  this.lockT = 0;
  this.blessT = 0;
  this.clear = null;
  this.story = null;
  this.fx.clear();
  this.snd.stopMusic();
  this.snd.intensity = 0;
  this.snd.startMusic();
}

// 타이틀의 '빛의 한 판': 1층 10분을 어둠 속에서 빛과 그림자를 계산해 그리며 해 봐요. 기록·캐시·저장은 건드리지 않아요.
export function startLit(this: Game) {
  if (this.loading) return;
  this.snd.init();
  const w = this.world;
  w.endMulti();
  w.sword = swordById("wood");
  w.perks = {};
  w.makerShield = false;
  w.reset(Number(this.q.get("t") || 0), 1);
  w.hero.weapons = { bolt: 2, blades: 1 };
  w.vendorT = 1e9;
  loadCarArt();
  startCar(w);
  if (this.q.has("god")) { w.hero.maxHp = w.hero.hp = 99999; }
  this.litRun = true;
  this.litQ = this.settings.quality;
  this.litSum = this.litN = this.litSlow = 0;
  this.begin();
  this.runActive = false;
  this.litStat = { lights: 0, shadows: 0 };
  if (!this.light) this.light = new Lighting();
  this.litOn = this.light.ok;
  if (!this.litOn) { this.light = null; w.say("이 컴퓨터에서는 빛 효과를 켤 수 없어요. 보통 화면으로 해요", C.gold); }
}

export function startRun(this: Game) {
  if (this.loading) return;
  this.litRun = false;
  this.snd.init();
  const w = this.world;
  w.endMulti();
  const floor = clamp(Math.round(Number(this.q.get("floor") || 1)) || 1, 1, MAX_FLOOR);
  w.sword = swordById(this.q.get("sword") || this.inv.sword);
  w.perks = { ...this.inv.perks };
  w.makerShield = !!this.inv.dev && !!this.inv.mshield;
  w.reset(Number(this.q.get("t") || 0), floor);
  this.syncVendors();
  if (this.inv.dev) this.fillMats();
  if (this.q.get("w") === "all") w.hero.weapons = { bolt: 3, blades: 3, lightning: 3, meteor: 3, nova: 3 };
  if (this.q.has("god")) { w.hero.maxHp = w.hero.hp = 99999; }
  this.dropRun();
  this.begin();
}

export function continueRun(this: Game) {
  if (this.loading || !this.run) return;
  let s: RunSave | null = null;
  try {
    const p = JSON.parse(localStorage.getItem(RUN) || "null");
    if (isRunSave(p)) s = p;
  } catch { /* broken save */ }
  if (!s) { this.dropRun(); this.say("저장된 판을 불러오지 못했어요"); return; }
  this.snd.init();
  const w = this.world;
  w.endMulti();
  w.perks = { ...this.inv.perks };
  try {
    w.restore(s);
  } catch {
    w.reset();
    this.dropRun();
    this.say("저장된 판을 불러오지 못했어요");
    return;
  }
  this.syncVendors();
  if (this.inv.dev) this.fillMats();
  this.begin();
}

export function openStart(this: Game) {
  this.menu = "start";
  this.armed = "";
}

export function back(this: Game) {
  this.menu = "main";
  this.armed = "";
}

export function newRun(this: Game) {
  if (this.run && !this.confirm("new")) return;
  if (!this.seenIntro && !this.q.has("autostart")) { this.playStory("intro", "run"); return; }
  this.startRun();
}

export function restart(this: Game) {
  if (!this.confirm("restart")) return;
  if (this.litRun) this.startLit();
  else this.startRun();
}

export function beginBless(this: Game) {
  this.scene = "bless";
  this.blessT = 0;
  this.blessBurst = false;
  this.sel = 0;
  this.ufx.clear();
  if (!this.world.choices.length) this.world.rollChoices();
}

export function nextFloorGo(this: Game) {
  if (this.lockT > 0 || !this.clear) return;
  if (this.mp?.mode === "coop") { this.mp.pressNext(); return; }
  this.begin();
  if (this.mp) this.runActive = false;
}

export function toTitle(this: Game) {
  if (this.mp) { this.mp.leave(); this.mp = null; this.world.endMulti(); this.leaveAsk = false; this.mpResult = null; }
  this.saveRun();
  this.runActive = false;
  this.litRun = false;
  this.scene = "title";
  this.menu = "main";
  this.armed = "";
  this.clear = null;
  this.story = null;
  this.codeOpen = false;
  this.snd.stopMusic();
  this.fx.clear();
}

export function pause(this: Game) {
  if (this.mp || this.scene !== "play" || this.world.state !== "play") return;
  this.scene = "pause";
  this.armed = "";
  this.pauseSaved = this.saveRun();
}

export function resume(this: Game) {
  this.scene = "play";
  this.armed = "";
}

export function pickCard(this: Game, i: number) {
  if (this.lockT > 0) return;
  this.world.choose(i);
  if (this.world.pending <= 0) this.scene = "play";
  else this.lockT = 0.5;
  this.sel = 0;
}

export function record(this: Game, floor: number, time: number, kills: number) {
  if (this.cheat) return;
  const b = this.best;
  if (floor > b.floor || (floor === b.floor && (time > b.time || (time === b.time && kills > b.kills)))) {
    this.newBest = floor > 1 || time > 5;
    this.best = { floor, time, kills };
    this.save();
  }
}

export function pay(this: Game, cash: number, time: number, bonus: number) {
  const parts = this.cheat ? { cash: 0, time: 0, bonus: 0 } : { cash, time, bonus };
  const total = parts.cash + parts.time + parts.bonus;
  this.gain = { ...parts, total };
  this.inv.bank += total;
  this.save();
}

export function finishFloor(this: Game) {
  const w = this.world;
  const floor = w.floor;
  if (this.mp) this.mpMark(floor, false);
  else this.record(floor, WIN_TIME, w.hero.kills);
  this.pay(Math.floor(w.floorCash), Math.floor(WIN_TIME / 10), floor * 20);
  this.clear = { floor, kills: w.hero.kills, lvl: w.hero.lvl, sword: w.sword.id, ...this.gain, next: floor + 1 };
  w.nextFloor();
  if (this.mp) {
    this.mpCash += this.gain.total;
    if (this.mp.mode === "coop") this.mp.ready.clear();
  } else {
    this.runActive = true;
    this.saveRun();
  }
  this.snd.stopMusic();
  this.lockT = 0.8;
  this.scene = "clear";
}

export function finish(this: Game) {
  const w = this.world;
  if (this.litRun) {
    this.runActive = false;
    this.snd.stopMusic();
    this.lockT = 0.8;
    this.scene = w.state === "dead" ? "over" : "win";
    return;
  }
  if (w.state === "cleared") { this.finishFloor(); return; }
  if (this.mp) { if (this.mp.mode === "race") this.finishRaceRun(); else this.finishMulti(); return; }
  const won = w.state === "won";
  const time = Math.min(w.time, WIN_TIME);
  this.record(w.floor, time, w.hero.kills);
  this.pay(Math.floor(w.floorCash), Math.floor(time / 10), won ? w.floor * 20 + 300 : 0);
  this.runActive = false;
  this.snd.stopMusic();
  this.lockT = 0.8;
  if (won) this.playStory("ending", "win");
  else this.scene = "over";
}
