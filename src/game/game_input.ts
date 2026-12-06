// 입력이에요: 마우스 위치·키보드·게임패드.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { cosmosBack } from "./cosmos";
import { MAT_IDS } from "./craft";
import { riteDismiss } from "./portrait";
import { H, W, clamp } from "./util";
import type { Game } from "./index";

export function pointer(this: Game, e: PointerEvent) {
  const r = this.canvas.getBoundingClientRect();
  this.mx = ((e.clientX - r.left) / r.width) * W;
  this.my = ((e.clientY - r.top) / r.height) * H;
}

export function onKey(this: Game, e: KeyboardEvent) {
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
  const ok = c === "Enter" || c === "Space";
  switch (this.scene) {
    case "title":
      if (this.menu === "main") { if (ok) this.openStart(); }
      else if (c === "Escape") this.back();
      else if (ok) { if (this.run) this.continueRun(); else this.newRun(); }
      else if (c === "KeyN") this.newRun();
      break;
    case "settings": if (c === "Escape") { if (this.manualOpen) this.manualOpen = false; else this.closeSettings(); } break;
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
      else if ((ok || c === "NumpadEnter") && riteDismiss(this)) break;
      else if (c === "Enter" || c === "NumpadEnter") this.buyOffer(this.sel);
      else if (c === "ArrowLeft" || c === "KeyA") this.sel = Math.max(0, this.sel - 1);
      else if (c === "ArrowRight" || c === "KeyD") this.sel = Math.min(n - 1, this.sel + 1);
      else if ((c === "ArrowUp" || c === "KeyW") && this.sel >= 3) this.sel -= 3;
      else if ((c === "ArrowDown" || c === "KeyS") && this.sel + 3 < n) this.sel += 3;
      break;
    }
    case "inv": {
      const mat = /^(Digit|Numpad)[1-4]$/.test(c) ? MAT_IDS[Number(c.slice(-1)) - 1] : null;
      if (c === "Escape" && cosmosBack(this)) break;
      if (c === "Escape" || c === "KeyB") this.closeInv();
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
      else if (c === "KeyF") this.world.input.gather = true;
      else if (c === "Digit1" || c === "Numpad1") this.world.input.potion = true;
      else if (c === "Digit2" || c === "Numpad2") this.world.input.bomb = true;
      else if (c === "KeyB" && !this.world.duel) this.openInv("play");
      break;
    case "pause":
      if (c === "Escape" || c === "KeyP") this.resume();
      else if (c === "KeyB") this.openInv("pause");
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

export function pad(this: Game) {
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
      if (edge(7)) this.tapN++;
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
    else if (this.scene === "market") { if (!riteDismiss(this)) this.buyOffer(this.sel); }
  }
  if (edge(1)) {
    if (this.scene === "title" && this.menu === "start") this.back();
    else if (this.scene === "settings") { if (this.codeOpen) this.closeCode(); else if (this.manualOpen) this.manualOpen = false; else this.closeSettings(); }
    else if (this.scene === "market") this.closeMarket();
    else if (this.scene === "inv") { if (!cosmosBack(this)) this.closeInv(); }
    else if (this.scene === "story") this.endStory();
  }
  if (this.scene === "levelup" && (edge(14) || edge(15))) this.sel = (this.sel + (edge(14) ? 2 : 1)) % 3;
  if (this.scene === "market" && (edge(14) || edge(15))) this.sel = clamp(this.sel + (edge(14) ? -1 : 1), 0, Math.max(0, (this.world.vendor?.offers.length ?? 1) - 1));
  if (this.scene === "inv" && (edge(4) || edge(5))) this.setInvTab(edge(4) ? -1 : 1);
  const rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
  const hero = this.world.hero;
  return { slash: !!now[2], gather: !!now[3], rocket: !!now[2], spin: !!now[1], jump: !!now[11], beam: !!now[10], aim: Math.hypot(rx, ry) > 0.4, ax: hero.x + rx * 200, ay: hero.y + ry * 200, x: dz(p.axes[0] || 0) + (now[15] ? 1 : 0) - (now[14] ? 1 : 0), y: dz(p.axes[1] || 0) + (now[13] ? 1 : 0) - (now[12] ? 1 : 0), dash: !!(now[0] || now[5]) };
}
