// 매 프레임이에요: 장면별 갱신과 그리기·멀티 중 메뉴를 열어도 판이 흐르게 하기·느리면 화질 낮추기.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { cosmosOn } from "./cosmos";
import { MAT_IDS } from "./craft";
import { drawDuelHud, drawLobby, drawMpEnd, drawMpHud, drawMpMenu } from "./mpui";
import { drawSettings, drawTitle } from "./menu";
import { FAST_MUL } from "./shop";
import { BLESS_TIME, drawBless, drawClear, drawFloorIntro, drawStory } from "./story";
import { drawInventory, drawMarket } from "./market";
import { drawLitEnd, drawLitHud, drawLitIntro } from "./litui";
import { drawCine, drawEnd, drawHud, drawLevelUp, drawPause } from "./ui";
import { C, H, W } from "./util";
import { FLOOR_INTRO, floorHpMul } from "./world";
import type { Game } from "./index";

// 전투 중 화면이 계속 버벅이면(약 33fps 미만이 5초 이상) 화질을 한 단계 낮춘다. 올리는 건 직접 한다.
export function watchPerf(this: Game, ms: number) {
  if (ms > 250) return;
  this.perfSum += ms;
  if (++this.perfN < 150) return;
  const avg = this.perfSum / this.perfN;
  this.perfSum = 0;
  this.perfN = 0;
  this.perfSlow = avg > 30 ? this.perfSlow + 1 : 0;
  if (this.perfSlow >= 2 && this.settings.quality > 0) {
    this.perfSlow = 0;
    this.setQuality(-1);
    this.world.say(`화면이 버거워 보여 화질을 '${["낮음", "보통", "높음"][this.settings.quality]}'으로 낮췄어요`, C.cyan);
  }
}

// 빛 계산이 너무 느리면(약 20fps 미만이 5초 이상) 빛의 화질을 먼저 낮추고, 그래도 느리면 빛을 꺼요. 설정의 화질은 건드리지 않아요.
export function watchLit(this: Game, ms: number) {
  this.litSum += Math.min(ms, 1500);
  this.litN++;
  if (this.litSum < 2500) return;
  const avg = this.litSum / this.litN;
  this.litSum = this.litN = 0;
  this.litSlow = avg > 50 ? this.litSlow + 1 : 0;
  if (this.litSlow < 2) return;
  this.litSlow = 0;
  if (this.litQ > 0) {
    this.litQ--;
    this.world.say(`빛 계산이 버거워 빛 화질을 '${["낮음", "보통", "높음"][this.litQ]}'으로 낮췄어요`, C.cyan);
  } else if (!this.q.has("debug")) {
    this.litOn = false;
    this.world.say("이 컴퓨터에서는 빛 효과가 너무 느려서 껐어요. 설정에서 다시 켤 수 있어요", C.gold);
  }
}

// 같이 하는 판은 카드·상인·가방을 열어도 시간이 흘러요. 연 사람만 그 자리에 멈추고 무적이에요.
export function holdStep(this: Game, dt: number) {
  const w = this.world;
  const i = w.input;
  i.x = i.y = 0;
  i.dash = i.slash = i.parry = i.potion = i.bomb = i.gather = i.gatherHold = false;
  i.fwd = i.back = i.left = i.right = i.art1 = i.art2 = false;
  w.hold = true;
  w.update(dt);
  if (w.state !== "play") {
    if (this.scene === "market") this.scene = "play";
    else if (this.scene === "inv") this.closeInv();
  }
}

export function frame(this: Game, now: number) {
  this.raf = requestAnimationFrame((n) => this.frame(n));
  const raw = now - (this.last || now);
  const dt = Math.min(0.05, raw / 1000);
  this.last = now;
  this.t += dt;
  const g = this.g;
  const w = this.world;
  this.cursor = "default";
  g.setTransform(this.S, 0, 0, this.S, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";

  if (this.loading) {
    g.fillStyle = "#07041a";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#c9c2ff";
    g.font = "700 28px sans-serif";
    g.textAlign = "center";
    g.fillText("불러오는 중…", W / 2, H / 2);
    this.canvas.style.cursor = "default";
    return;
  }
  const pad = this.pad();
  this.ufx.update(dt);
  if (this.craftFlash > 0) this.craftFlash -= dt;
  for (const m of MAT_IDS) if (this.benchPop[m] > 0) this.benchPop[m] -= dt;
  if (this.lockT > 0) { this.lockT -= dt; this.clicked = false; }
  if (this.shopMsg.t > 0) this.shopMsg.t -= dt;
  if (this.gadgetMsg.t > 0) this.gadgetMsg.t -= dt;
  if (this.codeMsg.t > 0) this.codeMsg.t -= dt;
  if (this.fullMsg.t > 0) this.fullMsg.t -= dt;
  const sc = this.scene;
  const mpLive = !!this.mp && this.mp.live && !!w.mp;
  if (mpLive && (sc === "market" || sc === "inv" || sc === "bless" || sc === "levelup")) this.holdStep(dt);

  if (sc === "play") {
    if (this.litRun && this.litOn) this.watchLit(raw);
    else this.watchPerf(raw);
    w.hold = false;
    const k = this.keys;
    w.input.x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) + pad.x;
    w.input.y = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) + pad.y;
    w.input.dash = k.has("ShiftLeft") || k.has("ShiftRight") || pad.dash;
    w.input.slash = this.mouseL || pad.slash;
    const kf = k.has("KeyW") || k.has("ArrowUp"), kb = k.has("KeyS") || k.has("ArrowDown");
    const kl = k.has("KeyA") || k.has("ArrowLeft"), kr = k.has("KeyD") || k.has("ArrowRight");
    w.input.fwd = kf || pad.y < -0.45 || pad.rocket;
    w.input.back = kb || pad.y > 0.45 || pad.rocket;
    w.input.left = kl || pad.x < -0.45 || pad.spin;
    w.input.right = kr || pad.x > 0.45 || pad.spin;
    w.input.art1 = k.has("Space") || pad.jump;
    w.input.art2 = this.mouseR || pad.beam;
    w.input.gatherHold = k.has("KeyF") || pad.gather;
    w.input.taps = this.leaveAsk ? 0 : this.tapN;
    this.tapN = 0;
    if (pad.aim) { w.input.aim = true; w.input.ax = pad.ax; w.input.ay = pad.ay; }
    else if (this.mx >= 0) { w.input.aim = true; w.input.ax = w.cam.x + (this.mx - W / 2) / w.zoom; w.input.ay = w.cam.y + (this.my - H / 2) / w.zoom; }
    else w.input.aim = false;
    if (this.leaveAsk) w.input.slash = w.input.parry = w.input.art1 = w.input.art2 = false;
    w.update(dt * (w.slowT > 0 ? 0.45 : 1), !this.mp && this.gadgetOn("fast") ? FAST_MUL : 1);
    this.snd.intensity = w.duel ? (w.duel.ph === "fight" ? 2 : 1) : w.time < 60 ? 0 : w.time < 240 ? 1 : 2;
    if (w.state === "play" && w.pending > 0) { w.wantMarket = false; this.beginBless(); }
    else if (w.wantMarket) { w.wantMarket = false; if (w.state === "play" && !w.cine) this.openMarket(); }
    if (w.state !== "play") {
      if (w.state !== "cleared" && this.runActive) { this.runActive = false; this.dropRun(); }
      if (w.endT > 1.8) this.finish();
    } else if (!w.cine && !this.mp && (this.saveT += dt) >= 10) {
      this.saveT = 0;
      this.saveRun();
    }
  } else if (sc === "market") {
    this.marketT += dt;
  } else if (sc === "bless") {
    this.blessT += dt;
    if (this.blessT >= BLESS_TIME) {
      this.scene = "levelup";
      this.sel = 0;
      this.lockT = 0.6;
      this.clicked = false;
    }
  } else if (sc === "story") {
    const st = this.story;
    if (st) {
      st.t += dt;
      if (this.clicked) { this.clicked = false; this.storyNext(); }
    }
  } else if (sc === "over" || sc === "win" || sc === "mpend" || sc === "title" || (sc === "settings" && this.settingsFrom === "title")) {
    this.fx.update(dt);
  }
  const car = w.car;
  w.calm = this.gadgetOn("calm");
  if (sc === "play" && car?.occ && !car.wreck && !w.cine) this.snd.engine({ sp: car.sp, gas: car.gas, slide: car.slide, brake: car.brake, dt, boost: car.boostK, charge: car.lock > 0.5 ? car.heat : 0 });
  else this.snd.engine(null);
  this.snd.setDrive(sc === "play" && !!car?.occ && !car.wreck && !w.cine);
  if (this.mpMsg.t > 0) this.mpMsg.t -= dt;
  this.mp?.tick(dt);
  if (this.armedT > 0 && (this.armedT -= dt) <= 0) this.armed = "";
  if (this.notice.t > 0) this.notice.t -= dt;

  const cur = this.scene;
  if (cur === "title" || (cur === "settings" && this.settingsFrom === "title")) {
    if (cur === "title") drawTitle(this, g, this.t);
    else drawSettings(this, g, this.t);
  } else if (cur === "mpmenu") drawMpMenu(this, g, this.t);
  else if (cur === "lobby") drawLobby(this, g, this.t);
  else if (cur === "market") drawMarket(this, g, this.t);
  else if (cur === "story") drawStory(this, g, this.t);
  else if (cur === "inv" && cosmosOn(this)) drawInventory(this, g, this.t);
  else {
    const calm = cur === "pause" || cur === "levelup" || cur === "bless" || cur === "settings" || cur === "inv" || cur === "clear" || cur === "mpend";
    const shake = calm || this.gadgetOn("calm") ? { x: 0, y: 0 } : this.fx.shakeOffset();
    this.renderer.lit = this.litRun && this.litOn && !!this.light;
    this.renderer.draw(g, w, shake, this.t);
    if (this.litRun && this.litOn && this.light) {
      if (this.light.apply(g, this.canvas, this.renderer, w, shake, this.t, this.litQ)) this.litStat = { lights: this.light.lights, shadows: this.light.casters };
      else { this.litOn = false; w.say("빛 효과를 끌게요. 이 화면에서는 쓸 수 없어요", C.gold); }
    }
    this.renderer.postProcess(g, this.canvas, w, this.t);
    if (cur === "play" && w.duel) drawDuelHud(this, g, this.t);
    else if (cur === "play") {
      drawHud(this, g, !!w.cine);
      if (this.litRun) drawLitHud(this, g);
      if (this.mp) drawMpHud(this, g);
      if (w.cine) drawCine(g, w.cine);
      else if (w.floorIntro > 0) {
        if (this.litRun) drawLitIntro(g, w.floorIntro, FLOOR_INTRO);
        else drawFloorIntro(g, w.floor, w.floorIntro, FLOOR_INTRO, Math.round((floorHpMul(w.floor) - 1) * 100));
      }
    } else if (cur === "bless") { drawHud(this, g, true); drawBless(this, g, this.t); }
    else if (cur === "levelup") { if (this.rerollFail > 0) this.rerollFail -= dt; drawHud(this, g, true); drawLevelUp(this, g, this.t); }
    else if (cur === "pause") { drawHud(this, g, true); drawPause(this, g); }
    else if (cur === "inv") drawInventory(this, g, this.t);
    else if (cur === "settings") { drawHud(this, g, true); drawSettings(this, g, this.t); }
    else if (cur === "clear") drawClear(this, g, this.t);
    else if (this.litRun && (cur === "win" || cur === "over")) drawLitEnd(this, g, this.t, cur === "win");
    else if (cur === "mpend") {
      if (this.mpResult?.wait && this.mp?.mode === "race") this.mpResult = this.raceResult(false);
      drawMpEnd(this, g);
    }
    else drawEnd(this, g, this.t, cur === "win");
  }
  if (this.scene !== "mpmenu") { this.nameField.hide(); this.codeField.hide(); }
  this.canvas.style.cursor = this.cursor;
  this.clicked = false;
}
