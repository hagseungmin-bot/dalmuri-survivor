import { loadHero } from "./art";
import { Sound } from "./audio";
import { loadCarArt, startCar } from "./car";
import { MAT_IDS, MAT_MAX, applyCraft, applySupply, benchTotal, benchView, cleanBag, emptyMats, makeOffers, shieldById, supplyById, supplyCheck, swordBroken, type MatId, type Mats, type Recipe } from "./craft";
import { Field } from "./field";
import { Fx } from "./fx";
import { Multi, type MpResult, type RaceRow } from "./mp";
import { drawDuelHud, drawLobby, drawMpEnd, drawMpHud, drawMpMenu } from "./mpui";
import { CODE_LEN, NetError, WHY_TEXT, cleanCode } from "./net";
import { Renderer } from "./render";
import { drawSettings, drawTitle } from "./menu";
import { DEV_CASH, FAST_MUL, MAKER_SWORD, PERK_EFFECT, applyAllCode, gadgetById, perkById, swordById, type GadgetId, type Save } from "./shop";
import { BLESS_TIME, STORY, drawBless, drawClear, drawFloorIntro, drawStory, slideReveal, type ClearInfo, type StoryKind, type StoryState } from "./story";
import { BENCH_RES, drawInventory, drawMarket } from "./market";
import { Lighting } from "./lights";
import { drawLitEnd, drawLitHud, drawLitIntro } from "./litui";
import { drawCine, drawEnd, drawHud, drawLevelUp, drawPause } from "./ui";
import { C, H, W, clamp, fmtTime } from "./util";
import { DUEL_WINS, FLOOR_INTRO, MAX_FLOOR, WIN_TIME, World, floorHpMul, isRunSave, type RunSave } from "./world";

type Scene = "title" | "settings" | "market" | "inv" | "story" | "play" | "bless" | "levelup" | "pause" | "clear" | "over" | "win" | "mpmenu" | "lobby" | "mpend";
const SAVE = "dalmuri-save-v1";
const RUN = "dalmuri-run-v1";
const MPSAVE = "dalmuri-mp-v1";

// 멀티플레이 기록은 스토리 저장과 따로, 이 PC에만 보관해요.
interface MpSave { name: string; coop: number; coopWins: number; race: number; raceWins: number; duelWins: number; duelPlayed: number }
const newMpSave = (): MpSave => ({ name: "", coop: 0, coopWins: 0, race: 0, raceWins: 0, duelWins: 0, duelPlayed: 0 });

export interface RunInfo { time: number; lvl: number; sword: string; floor: number }

export class Game {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  fx = new Fx();
  ufx = new Fx();
  snd = new Sound();
  world = new World(this.fx, this.snd);
  renderer!: Renderer;
  scene: Scene = "title";
  loading = true;
  help = false;
  sel = 0;
  newBest = false;
  mx = -1;
  my = -1;
  clicked = false;
  cursor = "default";
  keys = new Set<string>();
  settings = { music: 0.5, sfx: 0.7, quality: 2, rumble: true, fast: false, calm: false };
  mouseL = false;
  mouseR = false;
  rerollFail = 0;
  best = { floor: 0, time: 0, kills: 0 };
  seenIntro = false;
  inv: Save = { bank: 0, swords: ["wood"], sword: "wood", perks: {}, buys: [] };
  menu: "main" | "start" = "main";
  settingsFrom: "title" | "pause" = "title";
  run: RunInfo | null = null;
  runActive = false;
  pauseSaved = false;
  notice = { text: "", t: 0 };
  fullMsg = { text: "", t: 0 };
  invFrom: "play" | "pause" = "play";
  invTab = 0;
  bench: Mats = emptyMats();
  benchPop: Record<MatId, number> = { herb: 0, scrap: 0, cloth: 0, dust: 0 };
  craftFlash = 0;
  craftLast: { r: Recipe; sword?: string } | null = null;
  clickShift = false;
  marketT = 0;
  shopMsg = { text: "", t: 0, ok: true };
  gadgetMsg = { id: "", text: "", t: 0, ok: true };
  codeOpen = false;
  codeText = "";
  codeMsg = { text: "", t: 0, ok: false };
  story: StoryState | null = null;
  blessT = 0;
  blessBurst = false;
  lockT = 0;
  clear: ClearInfo | null = null;
  mp: Multi | null = null;
  mpBusy = false;
  mpJoin = false;
  mpMsg = { text: "", t: 0, ok: true };
  mpResult: MpResult | null = null;
  mpSave: MpSave = newMpSave();
  mpCash = 0;
  mpNew = false;
  leaveAsk = false;
  nameField: Field;
  codeField: Field;
  gain = { cash: 0, time: 0, bonus: 0, total: 0 };
  armed = "";
  litRun = false;
  litOn = true;
  light: Lighting | null = null;
  litStat = { lights: 0, shadows: 0 };
  litQ = 1;
  private litSum = 0;
  private litN = 0;
  private litSlow = 0;
  S = 1;
  t = 0;
  private last = 0;
  private perfSum = 0;
  private perfN = 0;
  private perfSlow = 0;
  private saveT = 0;
  private armedT = 0;
  private raf = 0;
  private padPrev: boolean[] = [];
  private off: (() => void)[] = [];
  private q = new URLSearchParams(location.search);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false })!;
    const fieldHost = canvas.parentElement ?? document.body;
    this.nameField = new Field(fieldHost, { maxLen: 8, label: "내 이름" }, () => void this.mpCreate());
    this.codeField = new Field(fieldHost, { maxLen: CODE_LEN, upper: true, label: "방 코드", align: "center" }, () => void this.mpJoinNow());
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) || "{}");
      Object.assign(this.settings, s.settings);
      Object.assign(this.best, s.best);
      if (s.inv) Object.assign(this.inv, s.inv);
      if (this.best.time > 0 && !this.best.floor) this.best.floor = 1;
      this.seenIntro = !!s.seenIntro;
      if (!this.inv.swords.includes("wood")) this.inv.swords.unshift("wood");
      if (!this.inv.swords.includes(this.inv.sword)) this.inv.sword = "wood";
      this.inv.buys = Array.isArray(this.inv.buys) ? this.inv.buys.filter((id) => !!gadgetById(id)) : [];
    } catch { /* ignore broken save */ }
    this.run = this.peekRun();
    try { this.mpSave = { ...newMpSave(), ...JSON.parse(localStorage.getItem(MPSAVE) || "{}") }; } catch { /* ignore broken save */ }
    this.snd.musVol = this.settings.music;
    this.snd.sfxVol = this.settings.sfx;
    this.fx.density = this.ufx.density = [0.4, 0.75, 1][this.settings.quality];

    const on = (t: Window | HTMLElement | Document, ev: string, fn: (e: never) => void) => {
      t.addEventListener(ev, fn as EventListener);
      this.off.push(() => t.removeEventListener(ev, fn as EventListener));
    };
    on(window, "keydown", (e: KeyboardEvent) => this.onKey(e));
    on(window, "keyup", (e: KeyboardEvent) => this.keys.delete(e.code));
    on(window, "blur", () => { this.keys.clear(); this.mouseL = false; this.mouseR = false; if (this.scene === "play") this.pause(); });
    on(window, "resize", () => this.fit());
    on(window, "pagehide", () => this.saveRun());
    on(document, "visibilitychange", () => { if (document.hidden) this.saveRun(); });
    on(canvas, "pointermove", (e: PointerEvent) => this.pointer(e));
    on(canvas, "pointerdown", (e: PointerEvent) => {
      this.pointer(e);
      if (e.button === 0) { this.clicked = true; this.clickShift = e.shiftKey; }
      this.snd.init();
      if (this.scene !== "play") return;
      if (this.world.cine) this.skipCine();
      else if (e.button === 0) this.mouseL = true;
      else if (e.button === 2) { this.world.input.parry = true; this.mouseR = true; }
    });
    on(window, "pointerup", () => { this.mouseL = false; this.mouseR = false; });
    on(canvas, "contextmenu", (e: Event) => e.preventDefault());
    this.world.rumble = (p, ms) => this.rumble(p, ms);
    const ro = new ResizeObserver(() => this.fit());
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    this.off.push(() => ro.disconnect());
    this.fit();
    if (this.q.has("debug")) (window as unknown as { __game: Game }).__game = this;

    loadHero().then((hero) => {
      this.renderer = new Renderer(hero);
      this.renderer.quality = this.settings.quality;
      this.loading = false;
      if (this.q.has("lit")) this.startLit();
      else if (this.q.has("autostart")) this.startRun();
    });
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.mp?.leave();
    this.nameField.remove();
    this.codeField.remove();
    this.off.forEach((f) => f());
    this.snd.stopMusic();
  }

  fit() {
    const p = this.canvas.parentElement;
    if (!p) return;
    const foot = p.querySelector<HTMLElement>("[data-foot]");
    const fh = foot && foot.offsetParent ? foot.offsetHeight : 0;
    const w = Math.max(320, Math.min(p.clientWidth, ((p.clientHeight - fh) * 16) / 9));
    const h = (w * 9) / 16;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    const k = Math.min(window.devicePixelRatio || 1, 2, [1280, 1600, 2560][this.settings.quality] / w);
    this.canvas.width = Math.round(w * k);
    this.canvas.height = Math.round(h * k);
    this.S = this.canvas.width / W;
  }

  private pointer(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.mx = ((e.clientX - r.left) / r.width) * W;
    this.my = ((e.clientY - r.top) / r.height) * H;
  }

  private save() {
    try { localStorage.setItem(SAVE, JSON.stringify({ settings: this.settings, best: this.best, inv: this.inv, seenIntro: this.seenIntro })); } catch { /* ignore */ }
  }

  private peekRun(): RunInfo | null {
    try {
      const raw = localStorage.getItem(RUN);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!isRunSave(s)) { localStorage.removeItem(RUN); return null; }
      return { time: s.time, lvl: s.hero.lvl, sword: s.sword, floor: s.floor ?? 1 };
    } catch { return null; }
  }

  saveRun() {
    const w = this.world;
    if (!this.runActive || w.state !== "play") return false;
    this.benchReturn();
    try {
      const snap = w.serialize();
      localStorage.setItem(RUN, JSON.stringify(snap, (_k, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));
      this.run = { time: snap.time, lvl: snap.hero.lvl, sword: snap.sword, floor: snap.floor ?? 1 };
      return true;
    } catch { return false; }
  }

  private dropRun() {
    try { localStorage.removeItem(RUN); } catch { /* ignore */ }
    this.run = null;
  }

  setVol(kind: "music" | "sfx", d: number) {
    const v = Math.round(clamp(this.settings[kind] + d, 0, 1) * 10) / 10;
    this.settings[kind] = v;
    if (kind === "music") this.snd.musVol = v; else this.snd.sfxVol = v;
    this.snd.apply();
    this.save();
  }

  setQuality(d: number) {
    this.settings.quality = clamp(this.settings.quality + d, 0, 2);
    this.litQ = this.settings.quality;
    if (this.renderer) this.renderer.quality = this.settings.quality;
    this.fx.density = this.ufx.density = [0.4, 0.75, 1][this.settings.quality];
    this.fit();
    this.save();
  }

  // 전투 중 화면이 계속 버벅이면(약 33fps 미만이 5초 이상) 화질을 한 단계 낮춘다. 올리는 건 직접 한다.
  private watchPerf(ms: number) {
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
  private watchLit(ms: number) {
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
      this.world.say("이 컴퓨터에서는 빛 효과가 너무 느려서 껐어요. L 로 다시 켤 수 있어요", C.gold);
    }
  }

  rumble(power: number, ms: number) {
    if (!this.settings.rumble) return;
    type Pad = Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } };
    const p = navigator.getGamepads?.()[0] as Pad | null | undefined;
    p?.vibrationActuator?.playEffect?.("dual-rumble", { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, power * 0.8), strongMagnitude: Math.min(1, power) })?.catch?.(() => {});
  }

  reroll() {
    if (this.lockT > 0) return;
    if (this.world.reroll()) this.sel = 0;
    else { this.snd.play("click"); this.rerollFail = 1.4; }
  }

  skipCine() {
    const c = this.world.cine;
    if (c && c.t > 0.8) c.t = c.dur;
  }

  private get cheat() {
    const q = this.q;
    return this.litRun || q.has("god") || q.has("sword") || q.has("floor") || Number(q.get("t") || 0) > 0 || q.get("w") === "all";
  }

  isArmed(id: string) { return this.armed === id && this.armedT > 0; }

  private confirm(id: string) {
    if (this.isArmed(id)) { this.armed = ""; this.armedT = 0; return true; }
    this.armed = id;
    this.armedT = 4;
    return false;
  }

  private say(text: string) { this.notice = { text, t: 3 }; }

  private begin() {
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
  startLit() {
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

  startRun() {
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

  continueRun() {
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

  openStart() {
    this.menu = "start";
    this.armed = "";
  }

  back() {
    this.menu = "main";
    this.armed = "";
  }

  newRun() {
    if (this.run && !this.confirm("new")) return;
    if (!this.seenIntro && !this.q.has("autostart")) { this.playStory("intro", "run"); return; }
    this.startRun();
  }

  restart() {
    if (!this.confirm("restart")) return;
    if (this.litRun) this.startLit();
    else this.startRun();
  }

  openSettings(from: "title" | "pause") {
    this.settingsFrom = from;
    this.scene = "settings";
    this.armed = "";
    if (from === "title") this.fx.clear();
  }

  closeSettings() {
    this.scene = this.settingsFrom === "pause" ? "pause" : "title";
    this.armed = "";
    this.codeOpen = false;
  }

  replayStory() { this.playStory("intro", "settings"); }

  openCode() {
    this.codeOpen = true;
    this.codeText = "";
    this.codeMsg.t = 0;
  }

  closeCode() { this.codeOpen = false; }

  submitCode() {
    const c = this.codeText.trim();
    if (!c) return;
    this.codeText = "";
    if (c === "7325") {
      const first = !this.inv.dev;
      applyAllCode(this.inv);
      if (first) {
        this.inv.sword = MAKER_SWORD.id;
        this.inv.mshield = true;
        const w = this.world;
        if (this.runActive && w.state === "play") { w.sword = MAKER_SWORD; w.bag.maker = true; }
        this.patchRun((s) => { s.sword = MAKER_SWORD.id; s.bag = { ...cleanBag(s.bag), maker: true }; });
      }
      this.fillMats();
      this.save();
      this.syncVendors();
      this.snd.play("level");
      this.codeOpen = false;
      this.codeMsg = {
        text: first ? `제작자의 검·방패와 칼·패시브 전부, 재료 ${MAT_MAX}개씩, 캐시 ${DEV_CASH.toLocaleString("ko-KR")}를 받았어요!` : `캐시와 재료(${MAT_MAX}개씩)를 가득 채웠어요`,
        t: 5, ok: true,
      };
    } else {
      this.snd.play("click");
      this.codeMsg = { text: "알 수 없는 코드예요. 다시 확인해 주세요", t: 3, ok: false };
    }
  }

  private codeKey(e: KeyboardEvent) {
    const c = e.code;
    if (c === "Escape") this.closeCode();
    else if (c === "Enter" || c === "NumpadEnter") { if (!e.repeat) this.submitCode(); }
    else if (c === "Backspace") { e.preventDefault(); this.codeText = this.codeText.slice(0, -1); this.codeMsg.t = 0; }
    else if (!e.repeat && !e.ctrlKey && !e.metaKey && /^[0-9A-Za-z]$/.test(e.key) && this.codeText.length < 12) { this.codeText += e.key.toUpperCase(); this.codeMsg.t = 0; }
  }

  private fillMats() {
    for (const m of MAT_IDS) this.world.bag.mats[m] = MAT_MAX;
  }

  private patchRun(edit: (s: RunSave) => void) {
    try {
      const p = JSON.parse(localStorage.getItem(RUN) || "null");
      if (!isRunSave(p)) return;
      edit(p);
      localStorage.setItem(RUN, JSON.stringify(p));
    } catch { /* 저장이 없거나 깨졌으면 그대로 둬요 */ }
  }

  private syncVendors() {
    const w = this.world;
    w.canWitch = true;
    w.canSmith = true;
  }

  openMarket() {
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

  closeMarket() {
    const v = this.world.vendor;
    if (v && (!v.offers.length || v.offers.every((o) => o.bought))) v.t = Math.min(v.t, 2.5);
    this.scene = "play";
  }

  openInv(from: "play" | "pause") {
    if (from === "play" && (this.world.state !== "play" || this.world.cine)) return;
    this.invFrom = from;
    this.scene = "inv";
    this.shopMsg.t = 0;
  }

  closeInv() {
    this.benchReturn();
    this.craftFlash = 0;
    this.scene = this.invFrom === "pause" ? "pause" : "play";
  }

  setInvTab(d: number) {
    this.invTab = (this.invTab + d + 3) % 3;
    this.snd.play("click");
  }

  private shopSay(text: string, ok = true) { this.shopMsg = { text, t: 2.8, ok }; }

  buyOffer(i: number) {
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
      msg = `「${sw.name}」 구매 완료! 바로 들거나 가방(I)에서 고를 수 있어요`;
    } else {
      const p = perkById(o.id);
      const cur = p ? this.inv.perks[p.id] || 0 : 0;
      if (!p || cur >= p.max) { o.bought = true; return; }
      this.inv.perks[p.id] = cur + 1;
      w.syncPerks(this.inv.perks);
      msg = `「${p.name}」 Lv.${cur + 1}  ·  ${PERK_EFFECT[p.id](cur + 1)}`;
    }
    this.inv.bank -= o.price;
    o.bought = true;
    this.save();
    this.syncVendors();
    this.snd.play("card");
    this.shopSay(msg);
  }

  benchAdd(m: MatId, many = false) {
    const b = this.world.bag;
    const n = Math.min(b.mats[m], many ? 5 : 1);
    if (n <= 0) { this.snd.play("click"); return; }
    b.mats[m] -= n;
    this.bench[m] += n;
    this.benchPop[m] = 0.3;
    this.shopMsg.t = 0;
    this.snd.play("click");
  }

  benchTake(m: MatId, many = false) {
    const n = Math.min(this.bench[m], many ? 5 : 1);
    if (n <= 0) return;
    this.bench[m] -= n;
    this.world.bag.mats[m] += n;
    this.benchPop[m] = 0.3;
    this.shopMsg.t = 0;
  }

  benchReturn() {
    const b = this.world.bag;
    for (const m of MAT_IDS) { b.mats[m] += this.bench[m]; this.bench[m] = 0; }
  }

  benchClear() {
    if (!benchTotal(this.bench)) return;
    for (const m of MAT_IDS) if (this.bench[m]) this.benchPop[m] = 0.3;
    this.benchReturn();
    this.shopMsg.t = 0;
    this.snd.play("click");
  }

  benchCraft() {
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

  toggleMakerShield() {
    if (!this.inv.dev) return;
    const w = this.world;
    w.bag.maker = !w.bag.maker;
    this.inv.mshield = w.bag.maker;
    this.save();
    this.snd.play("card");
    this.shopSay(w.bag.maker ? "제작자의 방패를 들었어요. 닳지 않고 패링이 아주 길어요" : `${shieldById(w.bag.shield).name}로 바꿔 들었어요`);
  }

  equip(id: string) {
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

  playStory(kind: StoryKind, after: StoryState["after"]) {
    this.story = { kind, i: 0, t: 0, after };
    this.scene = "story";
    this.armed = "";
    this.snd.init();
    this.ufx.clear();
  }

  storyNext() {
    const st = this.story;
    if (!st || st.t < 0.5) return;
    const full = slideReveal(st.kind, st.i);
    if (st.t < full) { st.t = full; return; }
    st.i++;
    st.t = 0;
    this.ufx.clear();
    this.snd.play("click");
    if (st.i >= STORY[st.kind].length) this.endStory();
    else if (STORY[st.kind][st.i].art === "wish") this.snd.play("win");
  }

  endStory() {
    const st = this.story;
    this.story = null;
    this.ufx.clear();
    if (!st) return;
    if (st.kind === "intro" && !this.seenIntro) { this.seenIntro = true; this.save(); }
    if (st.after === "run") this.startRun();
    else if (st.after === "settings") this.scene = "settings";
    else if (st.after === "mpend") { this.scene = "mpend"; this.lockT = 0.6; }
    else { this.scene = "win"; this.lockT = 0.6; }
  }

  private beginBless() {
    this.scene = "bless";
    this.blessT = 0;
    this.blessBurst = false;
    this.sel = 0;
    this.ufx.clear();
    if (!this.world.choices.length) this.world.rollChoices();
  }

  nextFloorGo() {
    if (this.lockT > 0 || !this.clear) return;
    if (this.mp?.mode === "coop") { this.mp.pressNext(); return; }
    this.begin();
    if (this.mp) this.runActive = false;
  }

  toggleRumble() {
    this.settings.rumble = !this.settings.rumble;
    this.save();
    if (this.settings.rumble) this.rumble(0.6, 200);
  }

  owns(id: string) { return this.inv.buys.includes(id); }

  gadgetOn(id: GadgetId) { return this.settings[id] && this.owns(id); }

  buyGadget(id: GadgetId) {
    const gd = gadgetById(id);
    if (!gd || this.owns(id)) return;
    if (this.inv.bank < gd.price) {
      this.snd.play("click");
      this.gadgetMsg = { id, text: `캐시가 ${(gd.price - this.inv.bank).toLocaleString("ko-KR")} 모자라요`, t: 2.8, ok: false };
      return;
    }
    this.inv.bank -= gd.price;
    this.inv.buys.push(id);
    this.settings[id] = true;
    this.save();
    this.snd.play("card");
    this.gadgetMsg = { id, text: "샀어요! 바로 켜졌어요", t: 2.8, ok: true };
  }

  toggleGadget(id: GadgetId) {
    if (!this.owns(id)) return;
    this.settings[id] = !this.settings[id];
    this.gadgetMsg.t = 0;
    this.save();
    this.snd.play("click");
  }

  toggleMute() {
    this.snd.muted = !this.snd.muted;
    this.snd.apply();
  }

  toTitle() {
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

  pause() {
    if (this.mp || this.scene !== "play" || this.world.state !== "play") return;
    this.scene = "pause";
    this.armed = "";
    this.pauseSaved = this.saveRun();
  }

  resume() {
    this.scene = "play";
    this.armed = "";
  }

  pickCard(i: number) {
    if (this.lockT > 0) return;
    this.world.choose(i);
    if (this.world.pending <= 0) this.scene = "play";
    else this.lockT = 0.5;
    this.sel = 0;
  }

  private onKey(e: KeyboardEvent) {
    const tg = e.target as HTMLElement | null;
    if (tg && tg.tagName === "INPUT") {
      if (e.code === "Escape") { tg.blur(); if (this.scene === "mpmenu") this.mpBack(); }
      return;
    }
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    this.keys.add(e.code);
    if (this.codeOpen && this.scene === "settings") { this.codeKey(e); return; }
    if (e.repeat) return;
    this.snd.init();
    const c = e.code;
    if (c === "KeyM") { this.toggleMute(); return; }
    if (c === "KeyF") { this.toggleFull(); return; }
    if (c === "KeyL" && this.litRun && this.scene === "play") {
      this.litOn = !!this.light?.ok && !this.litOn;
      this.litSum = this.litN = this.litSlow = 0;
      this.world.say(this.litOn ? "빛 효과 켬" : "빛 효과 끔 (보통 화면)", C.gold);
      return;
    }
    if (c === "KeyK" && this.litRun && this.scene === "play" && this.light && this.litOn) {
      this.light.view = (this.light.view + 1) % 4;
      this.world.say(["완성 화면", "빛만 보기", "그림자 지도 (빨강=불투명한 물체)", "표면 방향"][this.light.view], C.gold);
      return;
    }
    if (c === "KeyV") {
      this.toggleRumble();
      this.world.say(this.settings.rumble ? "진동 켬" : "진동 끔", C.cyan);
      return;
    }
    if (c === "KeyT" && this.scene === "play") {
      if (this.mp) this.world.say("함께 하는 판에서는 배속을 쓸 수 없어요", C.cyan);
      else if (this.owns("fast")) {
        this.toggleGadget("fast");
        this.world.say(this.settings.fast ? `${FAST_MUL}배속 켬` : `${FAST_MUL}배속 끔`, C.cyan);
      } else this.world.say(`${FAST_MUL}배속은 설정에서 캐시로 살 수 있어요`, C.cyan);
      return;
    }
    const ok = c === "Enter" || c === "Space";
    switch (this.scene) {
      case "title":
        if (this.menu === "main") { if (ok) this.openStart(); }
        else if (c === "Escape") this.back();
        else if (ok) { if (this.run) this.continueRun(); else this.newRun(); }
        else if (c === "KeyN") this.newRun();
        break;
      case "settings": if (c === "Escape") this.closeSettings(); break;
      case "mpmenu": if (c === "Escape") this.mpBack(); break;
      case "lobby":
        if (c === "Escape") this.mpLeave();
        else if (c === "Enter" || c === "NumpadEnter") this.mp?.start();
        break;
      case "mpend":
        if (this.lockT > 0) break;
        if (c === "Enter") this.mpToLobby();
        else if (c === "Escape" && !this.mpResult?.wait) this.mpLeave();
        break;
      case "market": {
        const n = this.world.vendor?.offers.length ?? 0;
        if (c === "Escape") this.closeMarket();
        else if (/^(Digit|Numpad)[1-6]$/.test(c)) this.buyOffer(Number(c.slice(-1)) - 1);
        else if (c === "Enter" || c === "NumpadEnter") this.buyOffer(this.sel);
        else if (c === "ArrowLeft" || c === "KeyA") this.sel = Math.max(0, this.sel - 1);
        else if (c === "ArrowRight" || c === "KeyD") this.sel = Math.min(n - 1, this.sel + 1);
        else if ((c === "ArrowUp" || c === "KeyW") && this.sel >= 3) this.sel -= 3;
        else if ((c === "ArrowDown" || c === "KeyS") && this.sel + 3 < n) this.sel += 3;
        break;
      }
      case "inv": {
        const mat = /^(Digit|Numpad)[1-4]$/.test(c) ? MAT_IDS[Number(c.slice(-1)) - 1] : null;
        if (c === "Escape" || c === "KeyI") this.closeInv();
        else if (c === "ArrowLeft" || c === "KeyA") this.setInvTab(-1);
        else if (c === "ArrowRight" || c === "KeyD") this.setInvTab(1);
        else if (this.invTab !== 0) break;
        else if (mat) { if (e.shiftKey) this.benchTake(mat); else this.benchAdd(mat); }
        else if (c === "KeyC") this.benchClear();
        else if (c === "Enter" || c === "NumpadEnter") this.benchCraft();
        break;
      }
      case "story":
        if (c === "Escape") this.endStory();
        else if (ok) this.storyNext();
        break;
      case "play":
        if (this.world.cine) { if (ok || c === "Escape") this.skipCine(); break; }
        if (c === "Escape" || c === "KeyP") { if (this.mp) { if (c === "Escape") this.leaveAsk = !this.leaveAsk; } else this.pause(); }
        else if (this.leaveAsk) break;
        else if (c === "KeyQ" || c === "KeyK") this.world.input.parry = true;
        else if (c === "KeyE") this.world.input.gather = true;
        else if (c === "Digit1" || c === "Numpad1") this.world.input.potion = true;
        else if (c === "Digit2" || c === "Numpad2") this.world.input.bomb = true;
        else if (c === "KeyI" && !this.world.duel) this.openInv("play");
        break;
      case "pause":
        if (c === "Escape" || c === "KeyP") this.resume();
        else if (c === "KeyI") this.openInv("pause");
        break;
      case "levelup": {
        if (this.lockT > 0) break;
        const n = ({ Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 } as Record<string, number>)[c];
        if (n !== undefined) this.pickCard(n);
        else if (c === "ArrowLeft" || c === "KeyA") this.sel = (this.sel + 2) % 3;
        else if (c === "ArrowRight" || c === "KeyD") this.sel = (this.sel + 1) % 3;
        else if (c === "KeyR") this.reroll();
        else if (c === "Enter" || c === "NumpadEnter") this.pickCard(this.sel);
        break;
      }
      case "clear":
        if (this.lockT > 0) break;
        if (c === "Enter") this.nextFloorGo();
        else if (c === "Escape" && !this.mp) this.toTitle();
        break;
      case "over":
      case "win":
        if (this.lockT > 0) break;
        if (c === "Enter" || c === "KeyR") { if (this.litRun) this.startLit(); else this.startRun(); }
        else if (c === "Escape") this.toTitle();
        break;
    }
  }

  // ── 멀티플레이 ─────────────────────────────────────────

  private saveMp() {
    try { localStorage.setItem(MPSAVE, JSON.stringify(this.mpSave)); } catch { /* ignore */ }
  }

  mpNote(text: string, ok: boolean) { this.mpMsg = { text, t: 4, ok }; }

  openMulti() {
    this.scene = "mpmenu";
    this.mpJoin = false;
    this.mpBusy = false;
    this.mpMsg.t = 0;
    this.armed = "";
    this.nameField.value = this.mpSave.name;
    setTimeout(() => { if (this.scene === "mpmenu" && !this.mpJoin) this.nameField.focus(); }, 120);
  }

  mpBack() {
    this.scene = "title";
    this.menu = "main";
    this.mpJoin = false;
  }

  mpOpenJoin() {
    this.mpJoin = true;
    this.mpMsg.t = 0;
    setTimeout(() => this.codeField.focus(), 120);
  }

  private myName() {
    const n = this.nameField.value.replace(/\s+/g, " ").trim().slice(0, 8) || "모험가";
    this.nameField.value = n;
    this.mpSave.name = n;
    this.saveMp();
    return n;
  }

  private enterLobby(m: Multi) {
    this.mp = m;
    this.mpResult = null;
    this.mpJoin = false;
    this.scene = "lobby";
    this.mpMsg = { text: "", t: 0, ok: true };
    this.snd.init();
    this.snd.play("bell");
  }

  async mpCreate() {
    if (this.mpBusy || this.scene !== "mpmenu") return;
    const name = this.myName();
    this.mpBusy = true;
    this.mpMsg.t = 0;
    const m = new Multi(this);
    try {
      await m.create(name);
      if (this.scene !== "mpmenu") { m.leave(); return; }
      this.enterLobby(m);
    } catch (e) {
      m.leave();
      this.mpMsg = { text: WHY_TEXT[e instanceof NetError ? e.why : "service"], t: 9, ok: false };
    } finally {
      this.mpBusy = false;
    }
  }

  async mpJoinNow() {
    if (this.mpBusy || this.scene !== "mpmenu") return;
    const code = cleanCode(this.codeField.value);
    if (code.length < CODE_LEN) { this.mpMsg = { text: `방 코드는 ${CODE_LEN}글자예요. 친구에게 다시 물어봐 주세요`, t: 5, ok: false }; return; }
    const name = this.myName();
    this.mpBusy = true;
    this.mpMsg.t = 0;
    const m = new Multi(this);
    try {
      await m.join(code, name);
      if (this.scene !== "mpmenu") { m.leave(); return; }
      this.enterLobby(m);
    } catch (e) {
      m.leave();
      this.mpMsg = { text: WHY_TEXT[e instanceof NetError ? e.why : "service"], t: 9, ok: false };
    } finally {
      this.mpBusy = false;
    }
  }

  mpCopy() {
    const code = this.mp?.code;
    if (!code) return;
    const done = () => this.mpNote("방 코드를 복사했어요. 친구에게 보내 주세요", true);
    const fail = () => this.mpNote(`방 코드는 ${code} 예요. 친구에게 알려 주세요`, true);
    try { navigator.clipboard.writeText(code).then(done, fail); } catch { fail(); }
  }

  // 멀티플레이에서 나와 입구 화면으로 돌아가요(연결은 부른 쪽에서 닫아요).
  private leaveMulti() {
    this.mp = null;
    this.world.endMulti();
    this.leaveAsk = false;
    this.mpResult = null;
    this.runActive = false;
    this.clear = null;
    this.story = null;
    this.snd.stopMusic();
    this.fx.clear();
    this.scene = "mpmenu";
    this.mpJoin = false;
    this.mpBusy = false;
    this.nameField.value = this.mpSave.name;
  }

  mpLeave() {
    this.mp?.leave();
    this.leaveMulti();
    this.mpMsg.t = 0;
  }

  mpLost(text: string) {
    this.leaveMulti();
    this.mpMsg = { text, t: 12, ok: false };
  }

  mpToLobby() {
    if (this.lockT > 0) return;
    const m = this.mp;
    if (!m) { this.scene = "mpmenu"; return; }
    if (this.mpResult?.wait) return;
    m.finished();
    this.world.duel = null;
    this.world.clearNet();
    this.mpResult = null;
    this.fx.clear();
    this.scene = "lobby";
  }

  // 방장이 시작을 눌렀거나, 손님이 시작 소식을 받았을 때 불러요.
  startMulti(m: Multi) {
    if (this.loading) return;
    this.snd.init();
    const w = this.world;
    this.mp = m;
    this.leaveAsk = false;
    this.mpResult = null;
    this.mpCash = 0;
    this.mpNew = false;
    const floor = clamp(Math.round(Number(this.q.get("floor") || 1)) || 1, 1, MAX_FLOOR);
    const fair = m.mode !== "coop";
    w.sword = swordById(fair ? "wood" : this.inv.sword);
    w.perks = fair ? {} : { ...this.inv.perks };
    w.makerShield = !fair && !!this.inv.dev && !!this.inv.mshield;
    w.reset(Number(this.q.get("t") || 0), floor);
    if (m.mode === "duel") w.setupDuel(m.role, m.slot, m.players);
    else if (m.mode === "coop") w.setupMulti(m.role, m.slot, m.players);
    this.syncVendors();
    if (m.mode === "race") w.canWitch = w.canSmith = false;
    if (this.inv.dev && !fair) this.fillMats();
    if (this.q.has("god") && m.mode !== "duel") w.hero.maxHp = w.hero.hp = 99999;
    this.codeOpen = false;
    this.begin();
    this.runActive = false;
    if (m.mode === "duel") w.duelRound(1, {}, w.duel!.order);
  }

  // 모두가 '다음 층 준비'를 눌렀을 때 같이 올라가요.
  mpNext() {
    if (this.scene !== "clear" || !this.mp) return;
    this.begin();
    this.runActive = false;
  }

  private mpMark(floor: number, won: boolean) {
    if (this.cheat) return;
    const s = this.mpSave;
    if (this.mp?.mode === "race") {
      if (floor > s.race) { s.race = floor; this.mpNew = floor > 1; }
    } else {
      if (floor > s.coop) { s.coop = floor; this.mpNew = floor > 1; }
      if (won) s.coopWins++;
    }
    this.saveMp();
  }

  private coopResult(won: boolean, time: number): MpResult {
    const w = this.world;
    const m = this.mp!;
    const list = [{ slot: m.slot, name: w.meName, lvl: w.hero.lvl, kills: w.hero.kills, me: true }];
    for (const a of w.allies) list.push({ slot: a.slot, name: a.name, lvl: a.lvl, kills: a.kills, me: false });
    list.sort((a, b) => b.kills - a.kills);
    return {
      won,
      title: won ? "탑을 정복했어요!" : "모두 쓰러졌어요…",
      sub: won ? `모두 함께 ${MAX_FLOOR}층을 깼어요` : `${w.floor}층에서 ${fmtTime(time)} 동안 함께 버텼어요`,
      cols: ["레벨", "처치"],
      rows: list.map((r, i) => ({ slot: r.slot, name: r.name, me: r.me, rank: i === 0 && r.kills > 0 ? "MVP" : "", vals: [`Lv.${r.lvl}`, `${r.kills}마리`] })),
      cash: this.mpCash,
      note: `내 협동 최고 기록  ${this.mpSave.coop}층${this.mpNew ? "  ·  새 기록!" : ""}${this.mpSave.coopWins ? `  ·  탑 정복 ${this.mpSave.coopWins}번` : ""}`,
    };
  }

  private finishMulti() {
    const w = this.world;
    const m = this.mp;
    if (!m) return;
    const won = w.state === "won";
    const time = Math.min(w.time, WIN_TIME);
    this.mpMark(w.floor, won);
    this.pay(Math.floor(w.floorCash), Math.floor(time / 10), won ? w.floor * 20 + 300 : 0);
    this.mpCash += this.gain.total;
    m.finished();
    this.snd.stopMusic();
    this.mpResult = this.coopResult(won, time);
    this.lockT = 0.8;
    if (won) this.playStory("ending", "mpend");
    else this.scene = "mpend";
  }

  // 경쟁: 내 판이 끝났어요(쓰러졌거나 10층을 깼어요). 다른 사람들이 끝날 때까지 순위표를 보며 기다려요.
  private finishRaceRun() {
    const w = this.world;
    const m = this.mp;
    if (!m) return;
    const won = w.state === "won";
    const time = Math.min(w.time, WIN_TIME);
    this.mpMark(w.floor, won);
    this.pay(Math.floor(w.floorCash), Math.floor(time / 10), won ? w.floor * 20 + 300 : 0);
    this.mpCash += this.gain.total;
    this.snd.stopMusic();
    m.raceEnd(won ? 2 : 1);
    this.mpResult = this.raceResult(false);
    this.lockT = 0.8;
    this.scene = "mpend";
  }

  // 경쟁이 모두 끝났어요: 최종 순위표를 보여 줘요.
  finishRace() {
    const m = this.mp;
    if (!m) return;
    m.finished();
    const rows = m.raceView();
    const first = rows[0];
    if (!this.cheat && first && first.slot === m.slot && first.st !== 3 && rows.length > 1) { this.mpSave.raceWins++; this.saveMp(); }
    this.mpResult = this.raceResult(true);
    if (this.scene !== "mpend") {
      this.snd.stopMusic();
      this.lockT = 0.8;
      this.scene = "mpend";
    }
  }

  raceResult(done: boolean): MpResult {
    const m = this.mp!;
    const rows = m.raceView();
    const mine = rows.find((r) => r.slot === m.slot);
    const rank = Math.max(0, rows.filter((r) => r.st !== 3).findIndex((r) => r.slot === m.slot)) + 1;
    const place = (r: RaceRow) => (r.st === 2 ? "정복" : `${r.floor}층`);
    const reach = (r: RaceRow) => (r.st === 2 ? "탑 꼭대기까지" : `${r.floor}층까지`);
    const fallen = mine?.st === 1;
    let title = "";
    let sub = "";
    if (!done) {
      title = mine?.st === 2 ? "탑을 정복했어요!" : "쓰러졌어요…";
      sub = "다른 사람들이 끝날 때까지 기다려요  ·  순위는 계속 바뀌어요";
    } else if (rows.length < 2) {
      title = mine?.st === 2 ? "탑을 정복했어요!" : "쓰러졌어요…";
      sub = mine ? `${reach(mine)} 올랐어요` : "";
    } else {
      title = rank === 1 ? "경쟁에서 이겼어요!" : `${rank}위예요`;
      sub = rank === 1 ? `${mine ? reach(mine) : ""} 가장 높이 올랐어요` : `${m.nameOf(rows[0].slot)}님이 ${reach(rows[0])} 가장 높이 올랐어요`;
    }
    return {
      won: done ? rank === 1 && rows.length > 1 : mine?.st === 2,
      title,
      sub,
      cols: ["도달", "버틴 시간", "처치"],
      rows: rows.map((r, i) => ({
        slot: r.slot,
        name: m.nameOf(r.slot),
        me: r.slot === m.slot,
        rank: r.st === 3 ? "나감" : r.st === 0 ? `${i + 1}위…` : `${i + 1}위`,
        tag: r.st === 0 ? "아직 오르는 중" : r.st === 3 ? "방을 나갔어요" : undefined,
        vals: [place(r), r.st === 3 ? "-" : fmtTime(r.time), `${r.kills}마리`],
      })),
      cash: this.mpCash,
      note: (fallen || mine?.st === 2 || done) && this.mpSave.race > 0 ? `내 경쟁 최고 기록  ${this.mpSave.race}층${this.mpNew ? "  ·  새 기록!" : ""}${this.mpSave.raceWins ? `  ·  경쟁 우승 ${this.mpSave.raceWins}번` : ""}` : "",
      wait: !done,
    };
  }

  // 대전: 우승자가 정해졌어요.
  finishDuel(wins: Record<number, number>) {
    const w = this.world;
    const m = this.mp;
    if (!m) return;
    m.finished();
    this.snd.stopMusic();
    const list = [{ slot: m.slot, name: w.meName, hits: w.hero.kills }, ...w.allies.map((a) => ({ slot: a.slot, name: a.name, hits: a.kills }))]
      .map((r) => ({ ...r, w: wins[r.slot] || 0 }))
      .sort((a, b) => b.w - a.w || b.hits - a.hits || a.slot - b.slot);
    const champ = list[0] && list[0].w > 0 ? list[0] : null;
    const won = !!champ && champ.slot === m.slot;
    if (!this.cheat) {
      this.mpSave.duelPlayed++;
      if (won) this.mpSave.duelWins++;
      this.saveMp();
    }
    this.mpResult = {
      won,
      title: won ? "대전에서 우승했어요!" : champ ? `${champ.name}님이 우승했어요` : "승부가 나지 않았어요",
      sub: list.length < 2 ? "다른 사람들이 모두 나갔어요" : `먼저 ${DUEL_WINS}판을 이기면 우승이에요`,
      cols: ["승리", "적중"],
      rows: list.map((r, i) => ({ slot: r.slot, name: r.name, me: r.slot === m.slot, rank: `${i + 1}위`, vals: [`${r.w}판`, `${r.hits}번`] })),
      cash: 0,
      note: `내 대전 기록  ${this.mpSave.duelWins}승 / ${this.mpSave.duelPlayed}번`,
    };
    this.lockT = 0.8;
    this.scene = "mpend";
  }

  // 같이 하는 판은 카드·상인·가방을 열어도 시간이 흘러요. 연 사람만 그 자리에 멈추고 무적이에요.
  private holdStep(dt: number) {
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

  toggleFull() {
    const fail = () => {
      const text = "이 화면에서는 전체화면을 켤 수 없어요";
      this.fullMsg = { text, t: 3 };
      if (this.scene === "play") this.world.say(text, C.pink);
    };
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      else if (!document.fullscreenEnabled) fail();
      else (this.canvas.parentElement || this.canvas).requestFullscreen().catch(fail);
    } catch {
      fail();
    }
  }

  private pad() {
    const p = navigator.getGamepads?.()[0];
    if (!p) return { x: 0, y: 0, dash: false, slash: false, gather: false, rocket: false, spin: false, jump: false, beam: false, aim: false, ax: 0, ay: 0 };
    const dz = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
    const prev = this.padPrev;
    const now = p.buttons.map((b) => b.pressed);
    const edge = (i: number) => now[i] && !prev[i];
    this.padPrev = now;
    if (edge(9) || edge(8)) {
      if (this.scene === "play") this.pause(); else if (this.scene === "pause") this.resume();
    }
    if (this.scene === "play") {
      if (this.world.cine) { if (edge(0) || edge(1)) this.skipCine(); }
      else {
        if (edge(1)) this.world.input.parry = true;
        if (edge(3)) this.world.input.gather = true;
        if (edge(4)) this.world.input.potion = true;
        if (edge(6)) this.world.input.bomb = true;
      }
    }
    if (this.scene === "levelup" && edge(3)) this.reroll();
    if (edge(0)) {
      if (this.scene === "title") { if (this.menu === "main") this.openStart(); else if (this.run) this.continueRun(); else this.newRun(); }
      else if (this.scene === "story") this.storyNext();
      else if (this.scene === "lobby") this.mp?.start();
      else if (this.lockT > 0) { /* 막 나온 화면에서는 잠깐 입력을 받지 않아요 */ }
      else if (this.scene === "mpend") this.mpToLobby();
      else if (this.scene === "over" || this.scene === "win") this.startRun();
      else if (this.scene === "clear") this.nextFloorGo();
      else if (this.scene === "levelup") this.pickCard(this.sel);
      else if (this.scene === "market") this.buyOffer(this.sel);
    }
    if (edge(1)) {
      if (this.scene === "title" && this.menu === "start") this.back();
      else if (this.scene === "settings") { if (this.codeOpen) this.closeCode(); else this.closeSettings(); }
      else if (this.scene === "market") this.closeMarket();
      else if (this.scene === "inv") this.closeInv();
      else if (this.scene === "story") this.endStory();
    }
    if (this.scene === "levelup" && (edge(14) || edge(15))) this.sel = (this.sel + (edge(14) ? 2 : 1)) % 3;
    if (this.scene === "market" && (edge(14) || edge(15))) this.sel = clamp(this.sel + (edge(14) ? -1 : 1), 0, Math.max(0, (this.world.vendor?.offers.length ?? 1) - 1));
    if (this.scene === "inv" && (edge(4) || edge(5))) this.setInvTab(edge(4) ? -1 : 1);
    const rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
    const hero = this.world.hero;
    return { slash: !!now[2], gather: !!now[3], rocket: !!now[2], spin: !!now[1], jump: !!now[11], beam: !!now[10], aim: Math.hypot(rx, ry) > 0.4, ax: hero.x + rx * 200, ay: hero.y + ry * 200, x: dz(p.axes[0] || 0) + (now[15] ? 1 : 0) - (now[14] ? 1 : 0), y: dz(p.axes[1] || 0) + (now[13] ? 1 : 0) - (now[12] ? 1 : 0), dash: !!(now[0] || now[5] || now[7]) };
  }

  private frame(now: number) {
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
      w.input.dash = k.has("Space") || k.has("ShiftLeft") || k.has("ShiftRight") || pad.dash;
      w.input.slash = this.mouseL || k.has("KeyJ") || pad.slash;
      const kf = k.has("KeyW") || k.has("ArrowUp"), kb = k.has("KeyS") || k.has("ArrowDown");
      const kl = k.has("KeyA") || k.has("ArrowLeft"), kr = k.has("KeyD") || k.has("ArrowRight");
      w.input.fwd = kf || pad.y < -0.45 || pad.rocket;
      w.input.back = kb || pad.y > 0.45 || pad.rocket;
      w.input.left = kl || pad.x < -0.45 || pad.spin;
      w.input.right = kr || pad.x > 0.45 || pad.spin;
      w.input.art1 = this.mouseL || k.has("KeyJ") || pad.jump;
      w.input.art2 = this.mouseR || k.has("KeyQ") || pad.beam;
      w.input.gatherHold = k.has("KeyE") || pad.gather;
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

  private record(floor: number, time: number, kills: number) {
    if (this.cheat) return;
    const b = this.best;
    if (floor > b.floor || (floor === b.floor && (time > b.time || (time === b.time && kills > b.kills)))) {
      this.newBest = floor > 1 || time > 5;
      this.best = { floor, time, kills };
      this.save();
    }
  }

  private pay(cash: number, time: number, bonus: number) {
    const parts = this.cheat ? { cash: 0, time: 0, bonus: 0 } : { cash, time, bonus };
    const total = parts.cash + parts.time + parts.bonus;
    this.gain = { ...parts, total };
    this.inv.bank += total;
    this.save();
  }

  private finishFloor() {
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

  private finish() {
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
}
