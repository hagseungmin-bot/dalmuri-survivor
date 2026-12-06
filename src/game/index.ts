// Game 은 화면·입력·저장·멀티플레이 방을 이끄는 덩어리예요.
// 여기에는 칸(필드)·생성자·공용 도우미만 있고, 메서드는 주제별 game_*.ts 로 나뉘어 있어요.
// 어디에 무엇이 있는지는 docs/코드-지도.md 를 봐요.

import { loadHero } from "./art";
import { Sound } from "./audio";
import { emptyMats, type MatId, type Mats, type Recipe } from "./craft";
import { Field } from "./field";
import { Fx } from "./fx";
import { isFull, unwatchFull, watchFull } from "./fullscreen";
import type { MpResult, Multi } from "./mp";
import { CODE_LEN } from "./net";
import { preloadPortrait } from "./portrait";
import { Renderer } from "./render";
import { gadgetById, type Save } from "./shop";
import type { ClearInfo, StoryState } from "./story";
import type { Lighting } from "./lights";
import { W, mixin } from "./util";
import { World } from "./world";
import { MPSAVE, SAVE, newMpSave, type MpSave, type RunInfo, type Scene } from "./game_rules";
import * as flow from "./game_flow";
import * as menu from "./game_menu";
import * as market from "./game_market";
import * as settings from "./game_settings";
import * as room from "./game_room";
import * as mpend from "./game_mpend";
import * as input from "./game_input";
import * as loop from "./game_loop";

export * from "./game_rules";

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
  tapN = 0;
  manualOpen = false;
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
  litSum = 0;
  litN = 0;
  litSlow = 0;
  S = 1;
  t = 0;
  last = 0;
  perfSum = 0;
  perfN = 0;
  perfSlow = 0;
  saveT = 0;
  armedT = 0;
  raf = 0;
  padPrev: boolean[] = [];
  off: (() => void)[] = [];
  q = new URLSearchParams(location.search);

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
      else if (e.button === 0) { this.mouseL = true; this.tapN++; }
      else if (e.button === 2) { this.world.input.parry = true; this.mouseR = true; }
    });
    on(window, "pointerup", () => { this.mouseL = false; this.mouseR = false; });
    on(canvas, "contextmenu", (e: Event) => e.preventDefault());
    this.world.rumble = (p, ms) => this.rumble(p, ms);
    const ro = new ResizeObserver(() => this.fit());
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    this.off.push(() => ro.disconnect());
    watchFull(this, () => this.fit());
    this.fit();
    if (this.q.has("debug")) (window as unknown as { __game: Game }).__game = this;

    Promise.all([loadHero(), preloadPortrait()]).then(([hero]) => {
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
    unwatchFull(this);
    this.snd.stopMusic();
  }

  fit() {
    const p = this.canvas.parentElement;
    if (!p) return;
    const foot = p.querySelector<HTMLElement>("[data-foot]");
    if (foot) foot.style.display = isFull() ? "none" : "";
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

  get cheat() {
    const q = this.q;
    return this.litRun || q.has("god") || q.has("sword") || q.has("floor") || Number(q.get("t") || 0) > 0 || q.get("w") === "all";
  }

  isArmed(id: string) { return this.armed === id && this.armedT > 0; }

  confirm(id: string) {
    if (this.isArmed(id)) { this.armed = ""; this.armedT = 0; return true; }
    this.armed = id;
    this.armedT = 4;
    return false;
  }

  say(text: string) { this.notice = { text, t: 3 }; }
}

// Game 의 메서드는 주제별 파일에 나뉘어 있어요(docs/코드-지도.md). 새 파일을 만들면 아래 두 곳에 같이 적어요.
type FlowPart = typeof flow;
type MenuPart = typeof menu;
type MarketPart = typeof market;
type SettingsPart = typeof settings;
type RoomPart = typeof room;
type MpEndPart = typeof mpend;
type InputPart = typeof input;
type LoopPart = typeof loop;
export interface Game extends FlowPart, MenuPart, MarketPart, SettingsPart, RoomPart, MpEndPart, InputPart, LoopPart {}
mixin(Game, flow, menu, market, settings, room, mpend, input, loop);
