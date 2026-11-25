import { loadHero } from "./art";
import { Sound } from "./audio";
import { Fx } from "./fx";
import { Renderer } from "./render";
import { drawSettings, drawTitle } from "./menu";
import { swordById, type Save } from "./shop";
import { drawCine, drawEnd, drawHud, drawLevelUp, drawPause } from "./ui";
import { C, H, W, clamp } from "./util";
import { WIN_TIME, World, isRunSave, type RunSave } from "./world";

type Scene = "title" | "settings" | "play" | "levelup" | "pause" | "over" | "win";
const SAVE = "dalmuri-save-v1";
const RUN = "dalmuri-run-v1";

export interface RunInfo { time: number; lvl: number; sword: string }
export interface GameOptions { downloadUrl?: string }

export class Game {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  fx = new Fx();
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
  settings = { music: 0.5, sfx: 0.7, quality: 2, rumble: true };
  mouseL = false;
  rerollFail = 0;
  best = { time: 0, kills: 0 };
  inv: Save = { bank: 0, swords: ["wood"], sword: "wood", perks: {} };
  menu: "main" | "start" = "main";
  settingsFrom: "title" | "pause" = "title";
  run: RunInfo | null = null;
  runActive = false;
  pauseSaved = false;
  notice = { text: "", t: 0 };
  armed = "";
  downloadUrl?: string;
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

  constructor(canvas: HTMLCanvasElement, opts: GameOptions = {}) {
    this.canvas = canvas;
    this.downloadUrl = opts.downloadUrl;
    this.g = canvas.getContext("2d", { alpha: false })!;
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) || "{}");
      Object.assign(this.settings, s.settings);
      Object.assign(this.best, s.best);
      if (s.inv) Object.assign(this.inv, s.inv);
      if (!this.inv.swords.includes("wood")) this.inv.swords.unshift("wood");
      if (!this.inv.swords.includes(this.inv.sword)) this.inv.sword = "wood";
    } catch { /* ignore broken save */ }
    this.run = this.peekRun();
    this.snd.musVol = this.settings.music;
    this.snd.sfxVol = this.settings.sfx;
    this.fx.density = [0.4, 0.75, 1][this.settings.quality];

    const on = (t: Window | HTMLElement | Document, ev: string, fn: (e: never) => void) => {
      t.addEventListener(ev, fn as EventListener);
      this.off.push(() => t.removeEventListener(ev, fn as EventListener));
    };
    on(window, "keydown", (e: KeyboardEvent) => this.onKey(e));
    on(window, "keyup", (e: KeyboardEvent) => this.keys.delete(e.code));
    on(window, "blur", () => { this.keys.clear(); this.mouseL = false; if (this.scene === "play") this.pause(); });
    on(window, "resize", () => this.fit());
    on(window, "pagehide", () => this.saveRun());
    on(document, "visibilitychange", () => { if (document.hidden) this.saveRun(); });
    on(canvas, "pointermove", (e: PointerEvent) => this.pointer(e));
    on(canvas, "pointerdown", (e: PointerEvent) => {
      this.pointer(e);
      if (e.button === 0) this.clicked = true;
      this.snd.init();
      if (this.scene !== "play") return;
      if (this.world.cine) this.skipCine();
      else if (e.button === 0) this.mouseL = true;
      else if (e.button === 2) this.world.input.parry = true;
    });
    on(window, "pointerup", () => { this.mouseL = false; });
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
      if (this.q.has("autostart")) this.startRun();
    });
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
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
    try { localStorage.setItem(SAVE, JSON.stringify({ settings: this.settings, best: this.best, inv: this.inv })); } catch { /* ignore */ }
  }

  private peekRun(): RunInfo | null {
    try {
      const raw = localStorage.getItem(RUN);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!isRunSave(s)) { localStorage.removeItem(RUN); return null; }
      return { time: s.time, lvl: s.hero.lvl, sword: s.sword };
    } catch { return null; }
  }

  saveRun() {
    const w = this.world;
    if (!this.runActive || w.state !== "play") return false;
    try {
      const snap = w.serialize();
      localStorage.setItem(RUN, JSON.stringify(snap, (_k, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));
      this.run = { time: snap.time, lvl: snap.hero.lvl, sword: snap.sword };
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
    if (this.renderer) this.renderer.quality = this.settings.quality;
    this.fx.density = [0.4, 0.75, 1][this.settings.quality];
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

  rumble(power: number, ms: number) {
    if (!this.settings.rumble) return;
    type Pad = Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } };
    const p = navigator.getGamepads?.()[0] as Pad | null | undefined;
    p?.vibrationActuator?.playEffect?.("dual-rumble", { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, power * 0.8), strongMagnitude: Math.min(1, power) })?.catch?.(() => {});
  }

  reroll() {
    if (this.world.swordPick) return;
    if (this.world.reroll()) this.sel = 0;
    else { this.snd.play("click"); this.rerollFail = 1.4; }
  }

  skipSword() {
    this.world.skipSword();
    if (this.world.pending <= 0) this.scene = "play";
    this.sel = 0;
  }

  skipCine() {
    const c = this.world.cine;
    if (c && c.t > 0.8) c.t = c.dur;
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
    this.saveT = 0;
    this.fx.clear();
    this.snd.stopMusic();
    this.snd.intensity = 0;
    this.snd.startMusic();
  }

  startRun() {
    if (this.loading) return;
    this.snd.init();
    const w = this.world;
    w.sword = swordById(this.q.get("sword") || "wood");
    w.perks = {};
    w.reset(Number(this.q.get("t") || 0));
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
    w.perks = {};
    try {
      w.restore(s);
    } catch {
      w.reset();
      this.dropRun();
      this.say("저장된 판을 불러오지 못했어요");
      return;
    }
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
    this.startRun();
  }

  restart() {
    if (this.confirm("restart")) this.startRun();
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
  }

  toggleRumble() {
    this.settings.rumble = !this.settings.rumble;
    this.save();
    if (this.settings.rumble) this.rumble(0.6, 200);
  }

  toggleMute() {
    this.snd.muted = !this.snd.muted;
    this.snd.apply();
  }

  download() {
    if (!this.downloadUrl) return;
    const a = document.createElement("a");
    a.href = this.downloadUrl;
    a.download = "dalmuri-survivor.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  toTitle() {
    this.saveRun();
    this.runActive = false;
    this.scene = "title";
    this.menu = "main";
    this.armed = "";
    this.snd.stopMusic();
    this.fx.clear();
  }

  pause() {
    if (this.scene !== "play" || this.world.state !== "play") return;
    this.scene = "pause";
    this.armed = "";
    this.pauseSaved = this.saveRun();
  }

  resume() {
    this.scene = "play";
    this.armed = "";
  }

  pickCard(i: number) {
    this.world.choose(i);
    if (this.world.pending <= 0) this.scene = "play";
    this.sel = 0;
  }

  private onKey(e: KeyboardEvent) {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    this.keys.add(e.code);
    if (e.repeat) return;
    this.snd.init();
    const c = e.code;
    if (c === "KeyM") { this.toggleMute(); return; }
    if (c === "KeyF") { this.toggleFull(); return; }
    if (c === "KeyV") {
      this.toggleRumble();
      this.world.say(this.settings.rumble ? "진동 켬" : "진동 끔", C.cyan);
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
      case "play":
        if (this.world.cine) { if (ok || c === "Escape") this.skipCine(); break; }
        if (c === "Escape" || c === "KeyP") this.pause();
        else if (c === "KeyQ" || c === "KeyK") this.world.input.parry = true;
        else if (c === "KeyE") this.world.input.gather = true;
        break;
      case "pause": if (c === "Escape" || c === "KeyP") this.resume(); break;
      case "levelup": {
        const n = ({ Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 } as Record<string, number>)[c];
        if (n !== undefined) this.pickCard(n);
        else if (c === "ArrowLeft" || c === "KeyA") this.sel = (this.sel + 2) % 3;
        else if (c === "ArrowRight" || c === "KeyD") this.sel = (this.sel + 1) % 3;
        else if (c === "KeyR") this.reroll();
        else if (c === "KeyC" && this.world.swordPick) this.skipSword();
        else if (ok) this.pickCard(this.sel);
        break;
      }
      case "over":
      case "win":
        if (ok || c === "KeyR") this.startRun();
        else if (c === "Escape") this.toTitle();
        break;
    }
  }

  toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void (this.canvas.parentElement || this.canvas).requestFullscreen?.();
  }

  private pad() {
    const p = navigator.getGamepads?.()[0];
    if (!p) return { x: 0, y: 0, dash: false, slash: false, aim: false, ax: 0, ay: 0 };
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
      }
    }
    if (this.scene === "levelup" && edge(3)) { if (this.world.swordPick) this.skipSword(); else this.reroll(); }
    if (edge(0)) {
      if (this.scene === "title") { if (this.menu === "main") this.openStart(); else if (this.run) this.continueRun(); else this.newRun(); }
      else if (this.scene === "over" || this.scene === "win") this.startRun();
      else if (this.scene === "levelup") this.pickCard(this.sel);
    }
    if (edge(1)) {
      if (this.scene === "title" && this.menu === "start") this.back();
      else if (this.scene === "settings") this.closeSettings();
    }
    if (this.scene === "levelup" && (edge(14) || edge(15))) this.sel = (this.sel + (edge(14) ? 2 : 1)) % 3;
    const rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
    const hero = this.world.hero;
    return { slash: !!now[2], aim: Math.hypot(rx, ry) > 0.4, ax: hero.x + rx * 200, ay: hero.y + ry * 200, x: dz(p.axes[0] || 0) + (now[15] ? 1 : 0) - (now[14] ? 1 : 0), y: dz(p.axes[1] || 0) + (now[13] ? 1 : 0) - (now[12] ? 1 : 0), dash: !!(now[0] || now[5] || now[7]) };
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

    if (this.scene === "play") {
      this.watchPerf(raw);
      const k = this.keys;
      w.input.x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) + pad.x;
      w.input.y = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) + pad.y;
      w.input.dash = k.has("Space") || k.has("ShiftLeft") || k.has("ShiftRight") || pad.dash;
      w.input.slash = this.mouseL || k.has("KeyJ") || pad.slash;
      if (pad.aim) { w.input.aim = true; w.input.ax = pad.ax; w.input.ay = pad.ay; }
      else if (this.mx >= 0) { w.input.aim = true; w.input.ax = w.cam.x + this.mx - W / 2; w.input.ay = w.cam.y + this.my - H / 2; }
      else w.input.aim = false;
      if (this.rerollFail > 0) this.rerollFail -= dt;
      w.update(dt * (w.slowT > 0 ? 0.45 : 1));
      this.snd.intensity = w.time < 60 ? 0 : w.time < 240 ? 1 : 2;
      if (w.state === "play" && w.pending > 0) {
        this.scene = "levelup";
        this.sel = 0;
        if (!w.choices.length) w.rollChoices();
      }
      if (w.state !== "play") {
        if (this.runActive) { this.runActive = false; this.dropRun(); }
        if (w.endT > 1.8) this.finish();
      } else if (!w.cine && (this.saveT += dt) >= 10) {
        this.saveT = 0;
        this.saveRun();
      }
    } else if (this.scene === "over" || this.scene === "win") {
      this.fx.update(dt);
    } else if (this.scene === "title" || (this.scene === "settings" && this.settingsFrom === "title")) {
      this.fx.update(dt);
    }
    if (this.armedT > 0 && (this.armedT -= dt) <= 0) this.armed = "";
    if (this.notice.t > 0) this.notice.t -= dt;

    if (this.scene === "title" || (this.scene === "settings" && this.settingsFrom === "title")) {
      if (this.scene === "title") drawTitle(this, g, this.t);
      else drawSettings(this, g, this.t);
    } else {
      const shake = this.scene === "pause" || this.scene === "levelup" || this.scene === "settings" ? { x: 0, y: 0 } : this.fx.shakeOffset();
      this.renderer.draw(g, w, shake, this.t);
      this.renderer.postProcess(g, this.canvas, w, this.t);
      if (this.scene === "play") {
        drawHud(this, g, !!w.cine);
        if (w.cine) drawCine(g, w.cine);
      }
      else if (this.scene === "levelup") { if (this.rerollFail > 0) this.rerollFail -= dt; drawHud(this, g, true); drawLevelUp(this, g, this.t); }
      else if (this.scene === "pause") { drawHud(this, g, true); drawPause(this, g); }
      else if (this.scene === "settings") { drawHud(this, g, true); drawSettings(this, g, this.t); }
      else drawEnd(this, g, this.t, this.scene === "win");
    }
    this.canvas.style.cursor = this.cursor;
    this.clicked = false;
  }

  private finish() {
    const w = this.world;
    const time = Math.min(w.time, WIN_TIME);
    const cheat = this.q.has("god") || this.q.has("sword") || Number(this.q.get("t") || 0) > 0 || this.q.get("w") === "all";
    if (!cheat && (time > this.best.time || (time === this.best.time && w.hero.kills > this.best.kills))) {
      this.newBest = time > 5;
      this.best = { time, kills: w.hero.kills };
      this.save();
    }
    this.runActive = false;
    this.snd.stopMusic();
    this.scene = w.state === "won" ? "win" : "over";
  }
}
