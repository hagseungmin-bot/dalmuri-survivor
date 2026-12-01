// 메뉴에서 여는 것들이에요: 설정창·개발자 코드·이야기 보기·가젯 사기와 켜고 끄기.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { MAT_IDS, MAT_MAX, cleanBag } from "./craft";
import { DEV_CASH, MAKER_SWORD, applyAllCode, gadgetById, type GadgetId } from "./shop";
import { STORY, slideReveal, type StoryKind, type StoryState } from "./story";
import { isRunSave, type RunSave } from "./world";
import { RUN } from "./game_rules";
import type { Game } from "./index";

export function openSettings(this: Game, from: "title" | "pause") {
  this.settingsFrom = from;
  this.scene = "settings";
  this.manualOpen = false;
  this.armed = "";
  if (from === "title") this.fx.clear();
}

export function closeSettings(this: Game) {
  this.scene = this.settingsFrom === "pause" ? "pause" : "title";
  this.armed = "";
  this.codeOpen = false;
  this.manualOpen = false;
}

export function replayStory(this: Game) { this.playStory("intro", "settings"); }

export function openCode(this: Game) {
  this.codeOpen = true;
  this.codeText = "";
  this.codeMsg.t = 0;
}

export function closeCode(this: Game) { this.codeOpen = false; }

export function submitCode(this: Game) {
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

export function codeKey(this: Game, e: KeyboardEvent) {
  const c = e.code;
  if (c === "Escape") this.closeCode();
  else if (c === "Enter" || c === "NumpadEnter") { if (!e.repeat) this.submitCode(); }
  else if (c === "Backspace") { e.preventDefault(); this.codeText = this.codeText.slice(0, -1); this.codeMsg.t = 0; }
  else if (!e.repeat && !e.ctrlKey && !e.metaKey && /^[0-9A-Za-z]$/.test(e.key) && this.codeText.length < 12) { this.codeText += e.key.toUpperCase(); this.codeMsg.t = 0; }
}

export function fillMats(this: Game) {
  for (const m of MAT_IDS) this.world.bag.mats[m] = MAT_MAX;
}

export function patchRun(this: Game, edit: (s: RunSave) => void) {
  try {
    const p = JSON.parse(localStorage.getItem(RUN) || "null");
    if (!isRunSave(p)) return;
    edit(p);
    localStorage.setItem(RUN, JSON.stringify(p));
  } catch { /* 저장이 없거나 깨졌으면 그대로 둬요 */ }
}

export function syncVendors(this: Game) {
  const w = this.world;
  w.canWitch = true;
  w.canSmith = true;
}

export function playStory(this: Game, kind: StoryKind, after: StoryState["after"]) {
  this.story = { kind, i: 0, t: 0, after };
  this.scene = "story";
  this.armed = "";
  this.snd.init();
  this.ufx.clear();
}

export function storyNext(this: Game) {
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

export function endStory(this: Game) {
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

export function owns(this: Game, id: string) { return this.inv.buys.includes(id); }

export function gadgetOn(this: Game, id: GadgetId) { return this.settings[id] && this.owns(id); }

export function buyGadget(this: Game, id: GadgetId) {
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

export function toggleGadget(this: Game, id: GadgetId) {
  if (!this.owns(id)) return;
  this.settings[id] = !this.settings[id];
  this.gadgetMsg.t = 0;
  this.save();
  this.snd.play("click");
}
