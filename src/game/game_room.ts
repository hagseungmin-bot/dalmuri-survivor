// 멀티플레이 방이에요: 방 만들기·코드로 들어가기·나가기·연결이 끊김·시작·다음 판.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import { Multi } from "./mp";
import { CODE_LEN, NetError, WHY_TEXT, cleanCode } from "./net";
import { swordById } from "./shop";
import { clamp } from "./util";
import { MAX_FLOOR } from "./world";
import { MPSAVE } from "./game_rules";
import type { Game } from "./index";

export function saveMp(this: Game) {
  try { localStorage.setItem(MPSAVE, JSON.stringify(this.mpSave)); } catch { /* ignore */ }
}

export function mpNote(this: Game, text: string, ok: boolean) { this.mpMsg = { text, t: 4, ok }; }

export function openMulti(this: Game) {
  this.scene = "mpmenu";
  this.mpJoin = false;
  this.mpBusy = false;
  this.mpMsg.t = 0;
  this.armed = "";
  this.nameField.value = this.mpSave.name;
  setTimeout(() => { if (this.scene === "mpmenu" && !this.mpJoin) this.nameField.focus(); }, 120);
}

export function mpBack(this: Game) {
  this.scene = "title";
  this.menu = "main";
  this.mpJoin = false;
}

export function mpOpenJoin(this: Game) {
  this.mpJoin = true;
  this.mpMsg.t = 0;
  setTimeout(() => this.codeField.focus(), 120);
}

export function myName(this: Game) {
  const n = this.nameField.value.replace(/\s+/g, " ").trim().slice(0, 8) || "모험가";
  this.nameField.value = n;
  this.mpSave.name = n;
  this.saveMp();
  return n;
}

export function enterLobby(this: Game, m: Multi) {
  this.mp = m;
  this.mpResult = null;
  this.mpJoin = false;
  this.scene = "lobby";
  this.mpMsg = { text: "", t: 0, ok: true };
  this.snd.init();
  this.snd.play("bell");
}

export async function mpCreate(this: Game) {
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

export async function mpJoinNow(this: Game) {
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

export function mpCopy(this: Game) {
  const code = this.mp?.code;
  if (!code) return;
  const done = () => this.mpNote("방 코드를 복사했어요. 친구에게 보내 주세요", true);
  const fail = () => this.mpNote(`방 코드는 ${code} 예요. 친구에게 알려 주세요`, true);
  try { navigator.clipboard.writeText(code).then(done, fail); } catch { fail(); }
}

// 멀티플레이에서 나와 입구 화면으로 돌아가요(연결은 부른 쪽에서 닫아요).
export function leaveMulti(this: Game) {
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

export function mpLeave(this: Game) {
  this.mp?.leave();
  this.leaveMulti();
  this.mpMsg.t = 0;
}

export function mpLost(this: Game, text: string) {
  this.leaveMulti();
  this.mpMsg = { text, t: 12, ok: false };
}

export function mpToLobby(this: Game) {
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
export function startMulti(this: Game, m: Multi) {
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
export function mpNext(this: Game) {
  if (this.scene !== "clear" || !this.mp) return;
  this.begin();
  this.runActive = false;
}
