import { loadHero } from "./art";
import { Sound } from "./audio";
import { Fx } from "./fx";
import { Renderer } from "./render";
import { drawSettings, drawShop, drawTitle } from "./menu";
import { PERKS, SWORDS, perkCost, swordById, type Save } from "./shop";
import { drawCine, drawEnd, drawHud, drawLevelUp, drawPause } from "./ui";
import { C, H, W, clamp } from "./util";
import { WIN_TIME, World } from "./world";

type Scene = "title" | "shop" | "settings" | "play" | "levelup" | "pause" | "over" | "win";
const SAVE = "dalmuri-save-v1";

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
  shopTab = 0;
  shopMsg = { text: "", t: 0 };
  gain = 0;
  gainParts = { cash: 0, time: 0, win: 0 };
  S = 1;
  t = 0;
  private last = 0;
  private perfSum = 0;
  private perfN = 0;
  private perfSlow = 0;
  private raf = 0;
  private padPrev: boolean[] = [];
  private off: (() => void)[] = [];
  private q = new URLSearchParams(location.search);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false })!;
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) || "{}");
      Object.assign(this.settings, s.settings);
      Object.assign(this.best, s.best);
      if (s.inv) Object.assign(this.inv, s.inv);
      if (!this.inv.swords.includes("wood")) this.inv.swords.unshift("wood");
      if (!this.inv.swords.includes(this.inv.sword)) this.inv.sword = "wood";
    } catch { /* ignore broken save */ }
    const gift = Number(this.q.get("cash") || 0);
    if (gift > 0) this.inv.bank += gift;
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
    if (this.world.reroll()) this.sel = 0;
    else { this.snd.play("click"); this.rerollFail = 1.4; }
  }

  skipCine() {
    const c = this.world.cine;
    if (c && c.t > 0.8) c.t = c.dur;
  }

  startRun() {
    if (this.loading) return;
    this.snd.init();
    const w = this.world;
    w.sword = swordById(this.q.get("sword") || this.inv.sword);
    w.perks = { ...this.inv.perks };
    w.reset(Number(this.q.get("t") || 0));
    if (this.q.get("w") === "all") w.hero.weapons = { bolt: 3, blades: 3, lightning: 3, meteor: 3, nova: 3 };
    if (this.q.has("god")) { w.hero.maxHp = w.hero.hp = 99999; }
    this.scene = "play";
    this.newBest = false;
    this.snd.stopMusic();
    this.snd.intensity = 0;
    this.snd.startMusic();
  }

  go(scene: "title" | "shop" | "settings") {
    this.scene = scene;
    this.shopMsg.t = 0;
    this.fx.clear();
    if (scene === "title" && this.snd) this.snd.stopMusic();
  }

  toggleRumble() {
    this.settings.rumble = !this.settings.rumble;
    this.save();
    if (this.settings.rumble) this.rumble(0.6, 200);
  }

  private note(text: string) { this.shopMsg = { text, t: 2.2 }; }

  buySword(id: string) {
    const sw = SWORDS.find((x) => x.id === id);
    if (!sw || this.inv.swords.includes(id)) return;
    if (this.inv.bank < sw.price) { this.note("캐시가 모자라요"); return; }
    this.inv.bank -= sw.price;
    this.inv.swords.push(id);
    this.inv.sword = id;
    this.snd.play("card");
    this.note(`${sw.name} 구매 완료! 바로 장착했어요`);
    this.save();
  }

  equip(id: string) {
    if (!this.inv.swords.includes(id)) return;
    this.inv.sword = id;
    this.snd.play("click");
    this.save();
  }

  buyPerk(id: string) {
    const p = PERKS.find((x) => x.id === id);
    if (!p) return;
    const lv = this.inv.perks[id] || 0;
    if (lv >= p.max) return;
    const cost = perkCost(p, lv);
    if (this.inv.bank < cost) { this.note("캐시가 모자라요"); return; }
    this.inv.bank -= cost;
    this.inv.perks[id] = lv + 1;
    this.snd.play("card");
    this.save();
  }

  toTitle() {
    this.scene = "title";
    this.snd.stopMusic();
    this.fx.clear();
  }

  pause() { if (this.scene === "play" && this.world.state === "play") this.scene = "pause"; }
  resume() { this.scene = "play"; }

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
    if (c === "KeyM") { this.snd.muted = !this.snd.muted; this.snd.apply(); return; }
    if (c === "KeyF") { this.toggleFull(); return; }
    if (c === "KeyV") {
      this.settings.rumble = !this.settings.rumble;
      this.save();
      this.world.say(this.settings.rumble ? "진동 켬" : "진동 끔", C.cyan);
      return;
    }
    const ok = c === "Enter" || c === "Space";
    switch (this.scene) {
      case "title": if (ok) this.startRun(); break;
      case "shop":
      case "settings": if (c === "Escape") this.go("title"); break;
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

  private toggleFull() {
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
    if (this.scene === "levelup" && edge(3)) this.reroll();
    if (edge(0)) {
      if (this.scene === "title" || this.scene === "over" || this.scene === "win") this.startRun();
      else if (this.scene === "levelup") this.pickCard(this.sel);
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
      if (w.state !== "play" && w.endT > 1.8) this.finish();
    } else if (this.scene === "over" || this.scene === "win") {
      this.fx.update(dt);
    } else if (this.scene === "title" || this.scene === "shop" || this.scene === "settings") {
      this.fx.update(dt);
      if (this.shopMsg.t > 0) this.shopMsg.t -= dt;
    }

    if (this.scene === "title") drawTitle(this, g, this.t);
    else if (this.scene === "shop") drawShop(this, g, this.t);
    else if (this.scene === "settings") drawSettings(this, g, this.t);
    else {
      const shake = this.scene === "pause" || this.scene === "levelup" ? { x: 0, y: 0 } : this.fx.shakeOffset();
      this.renderer.draw(g, w, shake, this.t);
      this.renderer.postProcess(g, this.canvas, w, this.t);
      if (this.scene === "play") {
        drawHud(this, g, !!w.cine);
        if (w.cine) drawCine(g, w.cine);
      }
      else if (this.scene === "levelup") { if (this.rerollFail > 0) this.rerollFail -= dt; drawHud(this, g, true); drawLevelUp(this, g, this.t); }
      else if (this.scene === "pause") { drawHud(this, g, true); drawPause(this, g); }
      else drawEnd(this, g, this.t, this.scene === "win");
    }
    this.canvas.style.cursor = this.cursor;
    this.clicked = false;
  }

  private finish() {
    const w = this.world;
    const time = Math.min(w.time, WIN_TIME);
    const cheat = this.q.has("god") || this.q.has("sword") || this.q.has("cash") || Number(this.q.get("t") || 0) > 0 || this.q.get("w") === "all";
    if (!cheat && (time > this.best.time || (time === this.best.time && w.hero.kills > this.best.kills))) {
      this.newBest = time > 5;
      this.best = { time, kills: w.hero.kills };
      this.save();
    }
    const won = w.state === "won";
    const parts = { cash: Math.floor(w.hero.cash), time: Math.floor(time / 6), win: won ? 100 : 0 };
    this.gainParts = cheat ? { cash: 0, time: 0, win: 0 } : parts;
    this.gain = this.gainParts.cash + this.gainParts.time + this.gainParts.win;
    this.inv.bank += this.gain;
    this.save();
    this.snd.stopMusic();
    this.scene = won ? "win" : "over";
  }
}
