// 저장과 설정이에요: 최고 층·설정·하던 판 저장, 소리 크기·화질·진동·빛 효과·전체화면 바꾸기.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { C, clamp } from "./util";
import { isRunSave } from "./world";
import { RUN, SAVE, type RunInfo } from "./game_rules";
import type { Game } from "./index";

export function save(this: Game) {
  try { localStorage.setItem(SAVE, JSON.stringify({ settings: this.settings, best: this.best, inv: this.inv, seenIntro: this.seenIntro })); } catch { /* ignore */ }
}

export function peekRun(this: Game): RunInfo | null {
  try {
    const raw = localStorage.getItem(RUN);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!isRunSave(s)) { localStorage.removeItem(RUN); return null; }
    return { time: s.time, lvl: s.hero.lvl, sword: s.sword, floor: s.floor ?? 1 };
  } catch { return null; }
}

export function saveRun(this: Game) {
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

export function dropRun(this: Game) {
  try { localStorage.removeItem(RUN); } catch { /* ignore */ }
  this.run = null;
}

export function setVol(this: Game, kind: "music" | "sfx", d: number) {
  const v = Math.round(clamp(this.settings[kind] + d, 0, 1) * 10) / 10;
  this.settings[kind] = v;
  if (kind === "music") this.snd.musVol = v; else this.snd.sfxVol = v;
  this.snd.apply();
  this.save();
}

export function setQuality(this: Game, d: number) {
  this.settings.quality = clamp(this.settings.quality + d, 0, 2);
  this.litQ = this.settings.quality;
  if (this.renderer) this.renderer.quality = this.settings.quality;
  this.fx.density = this.ufx.density = [0.4, 0.75, 1][this.settings.quality];
  this.fit();
  this.save();
}

export function rumble(this: Game, power: number, ms: number) {
  if (!this.settings.rumble) return;
  type Pad = Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } };
  const p = navigator.getGamepads?.()[0] as Pad | null | undefined;
  p?.vibrationActuator?.playEffect?.("dual-rumble", { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, power * 0.8), strongMagnitude: Math.min(1, power) })?.catch?.(() => {});
}

export function toggleRumble(this: Game) {
  this.settings.rumble = !this.settings.rumble;
  this.save();
  if (this.settings.rumble) this.rumble(0.6, 200);
}

export function toggleMute(this: Game) {
  this.snd.muted = !this.snd.muted;
  this.snd.apply();
}

// 빛의 한 판 설정: 빛 효과 켜고 끄기, 빛 보기 방식 바꾸기
export function toggleLit(this: Game) {
  if (!this.litRun || !this.light?.ok) return;
  this.litOn = !this.litOn;
  this.litSum = this.litN = this.litSlow = 0;
}

export function cycleLitView(this: Game) {
  if (!this.litRun || !this.light || !this.litOn) return;
  this.light.view = (this.light.view + 1) % 4;
}

export function toggleFull(this: Game) {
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
