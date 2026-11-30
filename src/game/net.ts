import Peer, { type DataConnection } from "peerjs";

// 게임 버전이 같아야 같은 방에 들어올 수 있어요.
export const NET_VER = 8;
export const GAME_VER = "12.0";
export const MAX_PLAYERS = 4;
export const CODE_LEN = 5;
const PREFIX = "dalmuri-room-";
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Msg = { t: string; [k: string]: any };

export const newCode = () => Array.from({ length: CODE_LEN }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join("");
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z2-9]/g, "").replace(/[IO]/g, "").slice(0, CODE_LEN);

export type NetWhy = "nopeer" | "service" | "timeout" | "closed" | "full" | "ver" | "started";
export class NetError extends Error {
  why: NetWhy;
  constructor(why: NetWhy) {
    super(why);
    this.why = why;
  }
}

export const WHY_TEXT: Record<NetWhy, string> = {
  nopeer: "그 코드의 방을 찾지 못했어요. 코드를 다시 확인해 주세요",
  service: "연결 서비스에 닿지 못했어요. 인터넷을 확인하고 잠시 뒤에 다시 해 주세요",
  timeout: "연결이 너무 오래 걸려요. 인터넷이 괜찮은지 확인하고 다시 해 주세요",
  closed: "연결이 끊겼어요",
  full: "방이 가득 찼어요 (최대 4명)",
  ver: `게임 버전이 달라요 (내 파일은 v${GAME_VER}). 방장과 같은 버전의 파일을 써 주세요`,
  started: "이미 게임이 시작된 방이에요. 시작한 뒤에는 들어올 수 없어요",
};

// 방장은 코드로 방을 열고, 손님은 그 코드로 들어가요. 연결은 무료 공개 연결 서비스(PeerJS)로 이어요.
export class Net {
  role: "host" | "guest" | "" = "";
  code = "";
  closed = false;
  seen = new Map<number, number>();
  onMsg: (slot: number, m: Msg, c: DataConnection) => void = () => {};
  onGone: (slot: number) => void = () => {};
  onIncoming: (c: DataConnection) => void = () => {};
  private peer: Peer | null = null;
  private conns = new Map<number, DataConnection>();
  private slotOf = new Map<DataConnection, number>();

  host(): Promise<string> {
    return new Promise((resolve, reject) => {
      let tries = 0;
      const attempt = () => {
        if (++tries > 8) { reject(new NetError("service")); return; }
        const code = newCode();
        let done = false;
        let p: Peer;
        try { p = new Peer(PREFIX + code); } catch { reject(new NetError("service")); return; }
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          try { p.destroy(); } catch { /* ignore */ }
          reject(new NetError("timeout"));
        }, 12000);
        p.on("open", () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          this.peer = p;
          this.role = "host";
          this.code = code;
          p.on("connection", (c) => c.on("open", () => { this.hook(c); this.onIncoming(c); }));
          p.on("disconnected", () => { if (!this.closed) { try { p.reconnect(); } catch { /* ignore */ } } });
          p.on("error", () => { /* 열린 뒤의 작은 오류는 무시해요 */ });
          resolve(code);
        });
        p.on("error", (e) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try { p.destroy(); } catch { /* ignore */ }
          if (e.type === "unavailable-id") attempt();
          else reject(new NetError("service"));
        });
      };
      attempt();
    });
  }

  join(code: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let done = false;
      let p: Peer;
      const timer = setTimeout(() => fail("timeout"), 15000);
      const fail = (why: NetWhy) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { p.destroy(); } catch { /* ignore */ }
        this.peer = null;
        reject(new NetError(why));
      };
      try { p = new Peer(`${PREFIX}g${Math.random().toString(36).slice(2, 10)}`); } catch { fail("service"); return; }
      this.peer = p;
      p.on("error", (e) => {
        if (done) return;
        fail(e.type === "peer-unavailable" ? "nopeer" : "service");
      });
      p.on("open", () => {
        const c = p.connect(PREFIX + code, { serialization: "raw", reliable: true });
        c.on("open", () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          this.role = "guest";
          this.code = code;
          this.hook(c);
          this.assign(0, c);
          resolve();
        });
        c.on("error", () => fail("service"));
        c.on("close", () => fail("closed"));
      });
    });
  }

  private hook(c: DataConnection) {
    this.slotOf.set(c, -1);
    c.on("data", (d) => {
      let m: Msg;
      try { m = JSON.parse(typeof d === "string" ? d : new TextDecoder().decode(d as ArrayBuffer)); } catch { return; }
      if (!m || typeof m.t !== "string") return;
      const slot = this.slotOf.get(c) ?? -1;
      if (slot >= 0) this.seen.set(slot, performance.now());
      this.onMsg(slot, m, c);
    });
    c.on("close", () => this.lost(c));
    c.on("error", () => this.lost(c));
  }

  private lost(c: DataConnection) {
    const slot = this.slotOf.get(c);
    this.slotOf.delete(c);
    if (slot === undefined || slot < 0) return;
    if (this.conns.get(slot) !== c) return;
    this.conns.delete(slot);
    this.seen.delete(slot);
    if (!this.closed) this.onGone(slot);
  }

  assign(slot: number, c: DataConnection) {
    this.slotOf.set(c, slot);
    this.conns.set(slot, c);
    this.seen.set(slot, performance.now());
  }

  has(slot: number) { return this.conns.has(slot); }

  slots() { return [...this.conns.keys()]; }

  send(slot: number, m: Msg) {
    const c = this.conns.get(slot);
    if (!c || !c.open) return false;
    try { c.send(JSON.stringify(m)); return true; } catch { return false; }
  }

  sendAll(m: Msg, except = -1) {
    const s = JSON.stringify(m);
    for (const [slot, c] of this.conns) {
      if (slot === except || !c.open) continue;
      try { c.send(s); } catch { /* ignore */ }
    }
  }

  // 보내는 줄이 밀려 있으면 새 소식을 건너뛰어요.
  backlog(slot: number) {
    const c = this.conns.get(slot) as (DataConnection & { dataChannel?: RTCDataChannel }) | undefined;
    return c?.dataChannel?.bufferedAmount ?? 0;
  }

  kick(slot: number) {
    const c = this.conns.get(slot);
    this.conns.delete(slot);
    this.seen.delete(slot);
    if (c) { this.slotOf.delete(c); setTimeout(() => { try { c.close(); } catch { /* ignore */ } }, 250); }
  }

  closeLater(c: DataConnection) {
    this.slotOf.delete(c);
    setTimeout(() => { try { c.close(); } catch { /* ignore */ } }, 400);
  }

  close() {
    this.closed = true;
    for (const c of this.conns.values()) { try { c.close(); } catch { /* ignore */ } }
    this.conns.clear();
    this.seen.clear();
    try { this.peer?.destroy(); } catch { /* ignore */ }
    this.peer = null;
  }
}
