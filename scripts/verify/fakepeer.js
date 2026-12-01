// 점검 도구용 가짜 PeerJS예요. 한 페이지 안의 두 게임을 메모리로 이어 줘요.
// 모든 소식(열림·연결·데이터·끊김)을 대기줄에 넣었다가 프레임이 끝날 때 한 번에 전해서 늘 같은 순서로 가요.
const reg = new Map();
let queue = [];
const defer = (fn) => queue.push(fn);

const pump = () => {
  const run = queue;
  queue = [];
  for (const fn of run) fn();
};
if (window.__vs) window.__vs.net = { pump, reset() { reg.clear(); queue = []; } };

class Emitter {
  constructor() { this.h = {}; }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); return this; }
  emit(ev, ...a) { for (const f of [...(this.h[ev] || [])]) f(...a); }
}

class Conn extends Emitter {
  constructor(peer, remoteId) {
    super();
    this.peer = peer;
    this.peerId = remoteId;
    this.open = false;
    this.remote = null;
  }
  send(d) {
    const r = this.remote;
    if (!this.open || !r) return;
    defer(() => { if (r.open) r.emit("data", d); });
  }
  close() {
    if (!this.open) return;
    this.open = false;
    const r = this.remote;
    defer(() => this.emit("close"));
    defer(() => { if (r && r.open) { r.open = false; r.emit("close"); } });
  }
}

export default class Peer extends Emitter {
  constructor(id) {
    super();
    this.id = id;
    this.destroyed = false;
    this.conns = new Set();
    defer(() => {
      if (this.destroyed) return;
      if (reg.has(id)) { this.emit("error", { type: "unavailable-id" }); return; }
      reg.set(id, this);
      this.emit("open", id);
    });
  }
  connect(id) {
    const c = new Conn(this, id);
    defer(() => {
      const target = reg.get(id);
      if (this.destroyed || !target || target.destroyed) { this.emit("error", { type: "peer-unavailable" }); return; }
      const remote = new Conn(target, this.id);
      c.remote = remote;
      remote.remote = c;
      this.conns.add(c);
      target.conns.add(remote);
      target.emit("connection", remote);
      defer(() => { remote.open = true; c.open = true; remote.emit("open"); c.emit("open"); });
    });
    return c;
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (reg.get(this.id) === this) reg.delete(this.id);
    for (const c of this.conns) c.close();
    this.conns.clear();
  }
  reconnect() {}
}
