import type { DataConnection } from "peerjs";
import type { Game } from "./index";
import { MAX_PLAYERS, NET_VER, Net, NetError, WHY_TEXT, type Msg, type NetWhy } from "./net";
import { C } from "./util";

export type Mode = "coop" | "race" | "duel";
export interface Player { slot: number; name: string }

// 판이 끝난 뒤 보여 주는 결과표예요.
export interface MpResult {
  won: boolean;
  title: string;
  sub: string;
  cols: string[];
  rows: { slot: number; name: string; me: boolean; rank?: string; vals: string[] }[];
  cash: number;
  note: string;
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
export const READY: Record<Mode, boolean> = { coop: true, race: false, duel: false };

const STEP = 0.05;
const DEAD_MS = 15000;

export class Multi {
  net = new Net();
  role: "host" | "guest" = "host";
  slot = 0;
  code = "";
  mode: Mode = "coop";
  players: Player[] = [];
  live = false;
  gone = false;
  ready = new Set<number>();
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
    this.players = [{ slot: 0, name }];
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

  nameOf(slot: number) { return this.players.find((p) => p.slot === slot)?.name ?? "누군가"; }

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
    this.net.sendAll({ t: "go", mode: this.mode, pl: this.players });
    this.G.startMulti(this);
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
      let name = String(m.name || "손님").trim().slice(0, 8) || "손님";
      while (this.players.some((p) => p.name === name)) name = name.slice(0, 7) + (name.length < 8 ? "2" : "");
      this.net.assign(s, c);
      this.players.push({ slot: s, name });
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
        if (w.state === "play") {
          w.applyHits(m.h || [], m.st || []);
          for (const r of (m.rq || []) as number[][]) w.spawnPack(r[0], r[1]);
          if (m.v && m.v.length) w.addViz(slot, m.v, true);
        }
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
      w.allies = w.allies.filter((a) => a.slot !== slot);
      w.coop = Math.max(1, this.players.length);
      if (w.mp === "host" && w.state === "play") w.shout(`${p.name}님이 나갔어요`, C.pink);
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
        this.players = m.pl;
        this.mode = m.mode;
        if (this.live && w.mp === "guest") {
          w.allies = w.allies.filter((a) => this.players.some((p) => p.slot === a.slot));
          w.coop = Math.max(1, this.players.length);
        }
        break;
      case "go":
        if (this.live) break;
        this.players = m.pl;
        this.mode = m.mode;
        this.live = true;
        this.ready.clear();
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
    if (this.role !== "host" || !this.live) return;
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
}
