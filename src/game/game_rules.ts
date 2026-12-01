// Game 이 쓰는 모양(타입)과 저장 이름이에요. 저장 이름과 저장 형식은 바꾸면 기존 저장이 끊겨요.

export type Scene = "title" | "settings" | "market" | "inv" | "story" | "play" | "bless" | "levelup" | "pause" | "clear" | "over" | "win" | "mpmenu" | "lobby" | "mpend";
export const SAVE = "dalmuri-save-v1";
export const RUN = "dalmuri-run-v1";
export const MPSAVE = "dalmuri-mp-v1";

// 멀티플레이 기록은 스토리 저장과 따로, 이 PC에만 보관해요.
export interface MpSave { name: string; coop: number; coopWins: number; race: number; raceWins: number; duelWins: number; duelPlayed: number }
export const newMpSave = (): MpSave => ({ name: "", coop: 0, coopWins: 0, race: 0, raceWins: 0, duelWins: 0, duelPlayed: 0 });

export interface RunInfo { time: number; lvl: number; sword: string; floor: number }
