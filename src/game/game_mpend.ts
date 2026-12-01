// 멀티플레이 결과예요: 협동·경쟁·대전이 끝났을 때의 정리와 기록.
// 이 파일의 함수는 `this: Game` 를 받아 Game 의 메서드로 붙어요(index.ts 맨 아래). 밖에서는 예전과 똑같이 메서드처럼 불러요.

import type { MpResult, RaceRow } from "./mp";
import { fmtTime } from "./util";
import { DUEL_WINS, MAX_FLOOR, WIN_TIME } from "./world";
import type { Game } from "./index";

export function mpMark(this: Game, floor: number, won: boolean) {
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

export function coopResult(this: Game, won: boolean, time: number): MpResult {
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

export function finishMulti(this: Game) {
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
export function finishRaceRun(this: Game) {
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
export function finishRace(this: Game) {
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

export function raceResult(this: Game, done: boolean): MpResult {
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
export function finishDuel(this: Game, wins: Record<number, number>) {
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
