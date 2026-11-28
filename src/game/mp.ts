import type { DataConnection } from "peerjs";
import type { Game } from "./index";
import { MAX_PLAYERS, NET_VER, Net, NetError, WHY_TEXT, type Msg, type NetWhy } from "./net";
import { C, clamp } from "./util";
import { DUEL_WINS, MAX_FLOOR, WIN_TIME } from "./world";

export type Mode = "coop" | "race" | "duel";
export interface Player { slot: number; name: string }

// 각자 올라 경쟁: 한 사람의 지금 모습이에요. st 0 오르는 중, 1 쓰러짐, 2 정복, 3 나감.
export interface RaceRow { slot: number; floor: number; time: number; st: number; lvl: number; kills: number }
export const raceScore = (r: RaceRow) => (r.st === 2 ? MAX_FLOOR + 1 : r.floor) * 1000 + Math.min(999, Math.floor(r.time));
export const raceSort = (rows: RaceRow[]) =>
  [...rows].sort((a, b) => (a.st === 3 ? 1 : 0) - (b.st === 3 ? 1 : 0) || raceScore(b) - raceScore(a) || b.kills - a.kills || a.slot - b.slot);

// 판이 끝난 뒤 보여 주는 결과표예요.
export interface MpResult {
  won: boolean;
  title: string;
  sub: string;
  cols: string[];
  rows: { slot: number; name: string; me: boolean; rank?: string; tag?: string; vals: string[] }[];
  cash: number;
  note: string;
  wait?: boolean;
}

export const MODES: { id: Mode; name: string; short: string; lines: string[] }[] = [
  {
    id: "coop", name: "협동 탑 오르기", short: "함께 10층까지",
    lines: ["같은 탑, 같은 몬스터와 보스를 함께 상대해요", "몬스터를 잡으면 근처 모두가 보상을 받아요", "쓰러지면 20초 뒤 동료 곁에서 일어나요", "모두 한꺼번에 쓰러지면 끝이에요"],
  },
  {
    id: "race", name: "각자 올라 경쟁", short: "누가 더 높이 가나",
    lines: ["모두 나무검으로 1층부터 각자 따로 올라요", "구석에 모두의 층·생존 순위가 실시간으로 떠요", "더 높은 층까지 간 사람이 이기고", "같은 층이면 더 오래 버틴 사람이 이겨요"],
  },
  {
    id: "duel", name: "서로 대전", short: "마지막 한 명이 이겨요",
    lines: ["몬스터 없는 경기장에서 칼·패링·대시로 싸워요", "마지막 한 명이 남으면 한 판 승리", "먼저 2판을 이기면 우승이에요", "오래 끌면 경기장이 좁아져요"],
  },
];

// 이 판 묶음에서 쓸 수 있는 방식이에요.
export const READY: Record<Mode, boolean> = { coop: true, race: true, duel: true };

const STEP = 0.05;
const DEAD_MS = 15000;

export class Multi {
  net = new Net();
  role: "host" | "guest" = "host";
  slot = 0;
  code = "";
  mode: Mode = "coop";
  players: Player[] = [];
  private names = new Map<number, string>();
  live = false;
  gone = false;
  ready = new Set<number>();
  race = new Map<number, RaceRow>();
  raceDone = false;
  myEnd = 0;
  private raceT = 0;
  private raceDirty = false;
  private dWins: Record<number, number> = {};
  private dRd = 1;
  private dWait = 0;
  private dMatchOver = false;
  private dOver = false;
  private G: Game;
  private acc = 0;
  private ping = 0;
  private known = new Map<number, Set<number>>();
  private joinWait: { ok: () => void; no: (e: NetError) => void } | null = null;

  constructor(G: Game) {
    this.G = G;
  }

  async create(name: string) {
    this.role = "host";
    this.slot = 0;
    this.net.onMsg = (slot, m, c) => this.hostMsg(slot, m, c);
    this.net.onGone = (slot) => this.hostGone(slot);
    this.code = await this.net.host();
    this.setPlayers([{ slot: 0, name }]);
  }

  async join(code: string, name: string) {
    this.role = "guest";
    this.net.onMsg = (_slot, m) => this.guestMsg(m);
    this.net.onGone = () => this.lost("방장과의 연결이 끊겼어요");
    await this.net.join(code);
    this.code = code;
    await new Promise<void>((ok, no) => {
      const timer = setTimeout(() => no(new NetError("timeout")), 10000);
      this.joinWait = {
        ok: () => { clearTimeout(timer); ok(); },
        no: (e) => { clearTimeout(timer); no(e); },
      };
      this.net.send(0, { t: "hi", name, ver: NET_VER });
    });
  }

  leave() {
    if (this.gone) return;
    this.gone = true;
    this.live = false;
    if (this.role === "guest") this.net.send(0, { t: "bye" });
    this.net.close();
  }

  private lost(text: string) {
    if (this.gone) return;
    this.gone = true;
    this.live = false;
    this.net.close();
    this.G.mpLost(text);
  }

  get me() { return this.players.find((p) => p.slot === this.slot); }

  // 방을 나간 사람도 결과표에는 이름이 남도록 이름을 기억해 둬요.
  private setPlayers(list: Player[]) {
    for (const p of list) this.names.set(p.slot, p.name);
    this.players = list;
  }

  nameOf(slot: number) { return this.players.find((p) => p.slot === slot)?.name ?? this.names.get(slot) ?? "누군가"; }

  setMode(mode: Mode) {
    if (this.role !== "host" || this.live || !READY[mode]) return;
    this.mode = mode;
    this.syncLobby();
  }

  private syncLobby() {
    this.net.sendAll({ t: "lobby", pl: this.players, mode: this.mode });
  }

  // 방장이 시작을 눌러요.
  start() {
    if (this.role !== "host" || this.live) return;
    if (this.mode === "duel" && this.players.length < 2) { this.G.mpNote("대전은 2명 이상 모여야 시작할 수 있어요", false); return; }
    this.live = true;
    this.ready.clear();
    this.known.clear();
    this.resetMode();
    this.net.sendAll({ t: "go", mode: this.mode, pl: this.players });
    this.G.startMulti(this);
  }

  // 새 판이 시작될 때 방식별 진행 상태를 비워요.
  private resetMode() {
    this.race.clear();
    this.raceDone = false;
    this.myEnd = 0;
    this.raceT = 0;
    this.raceDirty = false;
    this.dWins = {};
    this.dRd = 1;
    this.dWait = 0;
    this.dMatchOver = false;
    this.dOver = false;
    this.acc = 0;
    if (this.mode === "race") for (const p of this.players) this.race.set(p.slot, { slot: p.slot, floor: 1, time: 0, st: 0, lvl: 1, kills: 0 });
  }

  // 판이 끝나면 대기실로 돌아가요(연결은 그대로 둬요).
  finished() {
    this.live = false;
    this.ready.clear();
    this.acc = 0;
  }

  private hostMsg(slot: number, m: Msg, c: DataConnection) {
    const G = this.G;
    if (slot < 0) {
      if (m.t !== "hi") return;
      const why: NetWhy | "" = this.live ? "started" : m.ver !== NET_VER ? "ver" : this.players.length >= MAX_PLAYERS ? "full" : "";
      if (why) {
        try { c.send(JSON.stringify({ t: "no", why })); } catch { /* ignore */ }
        this.net.closeLater(c);
        return;
      }
      let s = 1;
      while (this.players.some((p) => p.slot === s)) s++;
      const base = String(m.name || "손님").trim().slice(0, 8) || "손님";
      let name = base;
      for (let k = 2; k < 10 && this.players.some((p) => p.name === name); k++) name = base.slice(0, 7) + k;
      this.net.assign(s, c);
      this.players.push({ slot: s, name });
      this.names.set(s, name);
      this.net.send(s, { t: "ok", slot: s, name });
      this.syncLobby();
      G.mpNote(`${name}님이 들어왔어요`, true);
      return;
    }
    const w = G.world;
    switch (m.t) {
      case "p":
        if (!this.live) break;
        w.setAlly(slot, m.m);
        if (this.mode === "duel") {
          if (m.v && m.v.length) w.addViz(slot, m.v, true);
          if (Array.isArray(m.dv)) for (const ev of m.dv) this.routeDv(slot, ev);
        } else if (this.mode === "coop" && w.state === "play") {
          w.applyHits(m.h || [], m.st || []);
          for (const r of (m.rq || []) as number[][]) w.spawnPack(r[0], r[1]);
          if (m.v && m.v.length) w.addViz(slot, m.v, true);
        }
        break;
      case "rs":
        if (this.live && this.mode === "race") this.raceIn(slot, m.r);
        break;
      case "rdy":
        this.ready.add(slot);
        this.checkNext();
        break;
      case "bye":
        this.dropGuest(slot);
        break;
    }
  }

  private hostGone(slot: number) {
    this.dropGuest(slot);
  }

  private dropGuest(slot: number) {
    const p = this.players.find((o) => o.slot === slot);
    this.net.kick(slot);
    if (!p) return;
    this.players = this.players.filter((o) => o.slot !== slot);
    this.ready.delete(slot);
    this.known.delete(slot);
    const w = this.G.world;
    if (this.live) {
      if (this.mode === "race") {
        const r = this.race.get(slot);
        if (r && r.st === 0) { r.st = 3; this.raceDirty = true; }
      } else {
        w.allies = w.allies.filter((a) => a.slot !== slot);
        if (this.mode === "coop") w.coop = Math.max(1, this.players.length);
        if (w.mp === "host" && w.state === "play") w.shout(`${p.name}님이 나갔어요`, C.pink);
      }
      this.syncLobby();
      this.checkNext();
    } else {
      this.syncLobby();
      this.G.mpNote(`${p.name}님이 나갔어요`, false);
    }
  }

  private guestMsg(m: Msg) {
    const G = this.G;
    const w = G.world;
    switch (m.t) {
      case "ok":
        this.slot = m.slot;
        this.joinWait?.ok();
        this.joinWait = null;
        break;
      case "no":
        this.joinWait?.no(new NetError((m.why as NetWhy) in WHY_TEXT ? (m.why as NetWhy) : "closed"));
        this.joinWait = null;
        break;
      case "lobby":
        this.setPlayers(m.pl);
        this.mode = m.mode;
        if (this.live && w.mp === "guest") {
          w.allies = w.allies.filter((a) => this.players.some((p) => p.slot === a.slot));
          w.coop = Math.max(1, this.players.length);
        }
        break;
      case "go":
        if (this.live) break;
        this.setPlayers(m.pl);
        this.mode = m.mode;
        this.live = true;
        this.ready.clear();
        this.resetMode();
        G.startMulti(this);
        break;
      case "s":
        if (this.live && w.mp === "guest") w.applySnap(m);
        break;
      case "ev":
        if (this.live && w.mp === "guest") for (const ev of m.l) w.applyEv(ev);
        break;
      case "rd":
        this.ready = new Set(m.s as number[]);
        break;
      case "next":
        this.ready.clear();
        G.mpNext();
        break;
      case "dv":
        if (this.live && w.duel && typeof m.f === "number" && Array.isArray(m.e)) w.duelEvent(m.f, m.e);
        break;
      case "dres":
        if (this.live && this.mode === "duel") { this.dOver = true; G.finishDuel(m.wins || {}); }
        break;
      case "rk":
        if (this.live && this.mode === "race") this.raceSet(m.rows);
        break;
      case "rend":
        if (this.live && this.mode === "race" && !this.raceDone) {
          this.raceSet(m.rows);
          this.raceDone = true;
          G.finishRace();
        }
        break;
    }
  }

  // 다음 층으로 올라갈 준비를 눌러요. 모두 누르면 같이 넘어가요.
  pressNext() {
    if (this.ready.has(this.slot)) return;
    this.ready.add(this.slot);
    if (this.role === "host") this.checkNext();
    else this.net.send(0, { t: "rdy" });
  }

  private checkNext() {
    if (this.role !== "host" || !this.live || this.mode !== "coop") return;
    this.net.sendAll({ t: "rd", s: [...this.ready] });
    if (this.G.scene === "clear" && this.players.every((p) => this.ready.has(p.slot))) {
      this.ready.clear();
      this.net.sendAll({ t: "next" });
      this.G.mpNext();
    }
  }

  readyInfo() {
    return { me: this.ready.has(this.slot), n: this.players.filter((p) => this.ready.has(p.slot)).length, total: this.players.length };
  }

  // 매 프레임 불러요. 소식을 보내고 연결을 살펴요.
  tick(dt: number) {
    if (this.gone) return;
    const G = this.G;
    const w = G.world;
    const n = this.net;
    const now = performance.now();
    this.ping -= dt;
    if (this.ping <= 0) { this.ping = 2; n.sendAll({ t: "ping" }); }
    if (this.role === "guest") {
      const s = n.seen.get(0);
      if (s !== undefined && now - s > DEAD_MS) { this.lost("방장의 소식이 끊겨서 방이 닫혔어요"); return; }
    } else {
      for (const [slot, s] of [...n.seen]) if (now - s > DEAD_MS) this.dropGuest(slot);
    }
    if (!this.live) return;
    if (this.mode === "race") { this.raceTick(dt); return; }
    if (this.mode === "duel") { this.duelTick(dt); return; }
    if (this.role === "host" && w.evs.length) {
      n.sendAll({ t: "ev", l: w.evs });
      w.evs = [];
    }
    const sc = G.scene;
    if (sc !== "play" && sc !== "bless" && sc !== "levelup" && sc !== "market" && sc !== "inv") return;
    this.acc += dt;
    if (this.acc < STEP) return;
    this.acc = 0;
    if (w.state !== "play") return;
    if (this.role === "host") {
      for (const slot of n.slots()) {
        if (n.backlog(slot) > 120000) continue;
        let k = this.known.get(slot);
        if (!k) this.known.set(slot, (k = new Set()));
        n.send(slot, w.snapFor(slot, k));
      }
    } else {
      n.send(0, { t: "p", m: w.me(), h: w.hits, st: w.stat, rq: w.reqs, v: w.viz });
      w.hits = []; w.stat = []; w.reqs = []; w.viz = [];
    }
  }
  // ── 각자 올라 경쟁 ─────────────────────────────────────────

  // 내 층·시간을 지금 값으로 적어요(끝난 뒤에는 그때 기록 그대로예요).
  private myRow(): RaceRow {
    const w = this.G.world;
    return { slot: this.slot, floor: w.floor, time: Math.min(w.time, WIN_TIME), st: 0, lvl: w.hero.lvl, kills: w.hero.kills };
  }

  // 내 판이 끝났어요: 1 쓰러짐, 2 정복.
  raceEnd(st: number) {
    if (this.myEnd) return;
    this.myEnd = st;
    this.race.set(this.slot, { ...this.myRow(), st, floor: st === 2 ? MAX_FLOOR : this.G.world.floor, time: st === 2 ? WIN_TIME : Math.min(this.G.world.time, WIN_TIME) });
    this.raceDirty = true;
    this.raceT = 0;
  }

  // 지금 순위표예요(나간 사람은 맨 아래).
  raceView(): RaceRow[] {
    return raceSort([...this.race.values()]);
  }

  // 내가 지금 몇 위인지예요(나간 사람은 빼요).
  raceRank() {
    const rows = this.raceView().filter((r) => r.st !== 3);
    return { rank: Math.max(1, rows.findIndex((r) => r.slot === this.slot) + 1), total: Math.max(1, rows.length) };
  }

  private raceRows() {
    return [...this.race.values()].map((r) => [r.slot, r.floor, Math.round(r.time * 10) / 10, r.st, r.lvl, r.kills]);
  }

  private raceSet(rows: unknown) {
    if (!Array.isArray(rows)) return;
    const mine = this.race.get(this.slot);
    const next = new Map<number, RaceRow>();
    for (const r of rows as number[][]) {
      if (!Array.isArray(r) || r.length < 6 || !r.every((v) => Number.isFinite(v))) continue;
      next.set(r[0], { slot: r[0], floor: r[1], time: r[2], st: r[3], lvl: r[4], kills: r[5] });
    }
    if (mine) next.set(this.slot, mine);
    this.race = next;
  }

  private raceIn(slot: number, r: unknown) {
    const old = this.race.get(slot);
    if (!old || old.st !== 0 || !Array.isArray(r) || r.length < 5 || !r.every((v) => Number.isFinite(v))) return;
    const [floor, time, st, lvl, kills] = r as number[];
    this.race.set(slot, { slot, floor: clamp(Math.round(floor), 1, MAX_FLOOR), time: clamp(time, 0, WIN_TIME), st: clamp(Math.round(st), 0, 2), lvl: Math.max(1, Math.round(lvl)), kills: Math.max(0, Math.round(kills)) });
    if (st !== 0) this.raceDirty = true;
  }

  private raceTick(dt: number) {
    if (!this.myEnd) this.race.set(this.slot, this.myRow());
    this.raceT -= dt;
    if (this.raceT <= 0 || this.raceDirty) {
      this.raceT = 0.5;
      this.raceDirty = false;
      const me = this.race.get(this.slot);
      if (this.role === "host") this.net.sendAll({ t: "rk", rows: this.raceRows() });
      else if (me) this.net.send(0, { t: "rs", r: [me.floor, Math.round(me.time * 10) / 10, me.st, me.lvl, me.kills] });
    }
    if (this.role === "host" && !this.raceDone && this.race.size > 0 && [...this.race.values()].every((r) => r.st !== 0)) {
      this.raceDone = true;
      this.net.sendAll({ t: "rend", rows: this.raceRows() });
      this.G.finishRace();
    }
  }

  // ── 서로 대전 ─────────────────────────────────────────────

  // 맞았거나 패링한 일을 그 칼을 휘두른 사람에게 전해요.
  private routeDv(from: number, ev: unknown) {
    if (!Array.isArray(ev) || typeof ev[1] !== "number") return;
    const target = ev[1];
    if (target === this.slot) this.G.world.duelEvent(from, ev);
    else this.net.send(target, { t: "dv", f: from, e: ev });
  }

  private orderNow() {
    return [this.slot, ...this.G.world.allies.map((a) => a.slot)].sort((a, b) => a - b);
  }

  private duelRoundEnd(win: number) {
    const w = this.G.world;
    if (win >= 0) this.dWins[win] = (this.dWins[win] || 0) + 1;
    this.dMatchOver = this.players.length < 2 || (win >= 0 && this.dWins[win] >= DUEL_WINS);
    w.evs.push({ k: "de", win, wins: { ...this.dWins }, over: this.dMatchOver ? 1 : 0 });
    w.duelEnd(win, this.dWins, this.dMatchOver);
    this.dWait = this.dMatchOver ? 4.4 : 3.6;
  }

  // 방장: 한 판이 끝났는지 보고, 다음 판이나 결과로 넘겨요.
  private duelHost(dt: number) {
    const w = this.G.world;
    const d = w.duel;
    if (!d || this.dOver) return;
    if (d.ph === "fight") {
      const alive = w.duelAlive();
      if (d.ft > 0.4 && alive.length <= 1) this.duelRoundEnd(alive.length ? alive[0] : -1);
    } else if (d.ph === "end" && (this.dWait -= dt) <= 0) {
      if (this.dMatchOver) {
        this.dOver = true;
        this.net.sendAll({ t: "dres", wins: { ...this.dWins } });
        this.G.finishDuel(this.dWins);
        return;
      }
      this.dRd++;
      const order = this.orderNow();
      w.evs.push({ k: "dr", rd: this.dRd, wins: { ...this.dWins }, order });
      w.duelRound(this.dRd, this.dWins, order);
    }
  }

  private duelTick(dt: number) {
    const w = this.G.world;
    const n = this.net;
    if (!w.duel) return;
    if (this.role === "host") {
      if (w.viz.length) { w.evs.push({ k: "v", s: 0, l: w.viz }); w.viz = []; }
      if (w.dev.length) { for (const ev of w.dev) this.routeDv(0, ev); w.dev = []; }
      this.duelHost(dt);
      if (!this.live) return;
      if (w.evs.length) { n.sendAll({ t: "ev", l: w.evs }); w.evs = []; }
      this.acc += dt;
      if (this.acc < STEP) return;
      this.acc = 0;
      for (const slot of n.slots()) {
        if (n.backlog(slot) > 120000) continue;
        let k = this.known.get(slot);
        if (!k) this.known.set(slot, (k = new Set()));
        n.send(slot, w.snapFor(slot, k));
      }
    } else {
      this.acc += dt;
      if (this.acc < STEP && !w.viz.length && !w.dev.length) return;
      this.acc = 0;
      n.send(0, { t: "p", m: w.me(), v: w.viz, dv: w.dev });
      w.viz = [];
      w.dev = [];
    }
  }
}
