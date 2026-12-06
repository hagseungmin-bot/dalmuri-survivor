// 점검 도구의 브라우저 쪽이에요 (scripts/verify.mjs 가 페이지가 열리기 전에 넣어요).
// 난수·시계·프레임을 우리가 쥐고 게임을 같은 조건으로 돌린 뒤, 상태·그림·소리·화면 픽셀을 해시로 남겨요.
(() => {
  if (window.__vs) return;
  const VS = (window.__vs = {});
  const STEP = 1000 / 60;
  const EPOCH = 1700000000000;
  const W = 1280;
  const H = 720;
  let frameNo = 0;
  let seed = 1;

  // ── 난수·시계·프레임 ──────────────────────────────────────
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const clock = () => 1000 + frameNo * STEP;
  VS.realNow = performance.now.bind(performance);
  performance.now = clock;
  Date.now = () => EPOCH + clock();
  const realST = window.setTimeout.bind(window);
  const rafQ = new Map();
  let rafId = 0;
  window.requestAnimationFrame = (cb) => { rafQ.set(++rafId, cb); return rafId; };
  window.cancelAnimationFrame = (id) => { rafQ.delete(id); };
  // 게임이 거는 타이머(setTimeout)는 setup 이후부터 가상 시계로 돌려요 (프레임이 흐를 때만 가요).
  const vTimers = [];
  let vTid = 0;
  const virtualTimers = () => {
    window.setTimeout = (fn, ms = 0, ...a) => { const id = ++vTid; vTimers.push({ id, at: clock() + Math.max(0, Number(ms) || 0), fn, a }); return id; };
    window.clearTimeout = (id) => { const i = vTimers.findIndex((t) => t.id === id); if (i >= 0) vTimers.splice(i, 1); };
    window.setInterval = (fn, ms = 0, ...a) => { const id = ++vTid; vTimers.push({ id, at: clock() + Math.max(1, Number(ms) || 0), every: Math.max(1, Number(ms) || 0), fn, a }); return id; };
    window.clearInterval = window.clearTimeout;
  };
  const runTimers = () => {
    const now = clock();
    for (;;) {
      let k = -1;
      for (let i = 0; i < vTimers.length; i++) if (vTimers[i].at <= now && (k < 0 || vTimers[i].at < vTimers[k].at || (vTimers[i].at === vTimers[k].at && vTimers[i].id < vTimers[k].id))) k = i;
      if (k < 0) return;
      const t = vTimers[k];
      if (t.every) t.at += t.every; else vTimers.splice(k, 1);
      try { t.fn(...t.a); } catch (e) { if (VS.errors.length < 8) VS.errors.push(`타이머: ${String((e && e.stack) || e).split("\n").slice(0, 2).join(" / ")}`); }
    }
  };
  window.AudioContext = undefined;
  window.webkitAudioContext = undefined;
  window.addEventListener("blur", (e) => e.stopImmediatePropagation(), true);
  // 브라우저는 화면이 뜰 때 가끔 스스로 (0,0)에 마우스 이동을 보내요(컴퓨터가 바쁠수록 자주). 점검이 보내는 이벤트는
  // 전부 가짜(isTrusted 가 false)라서 진짜는 막아요. 안 막으면 마우스 위치가 -1 이 아니라 0 이 되어 결과가 흔들려요.
  for (const t of ["pointermove", "pointerdown", "pointerup", "mousemove", "mousedown", "mouseup"]) {
    window.addEventListener(t, (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
  }

  const NativeImage = window.Image;
  const imgs = new Set();
  window.Image = function (w, h) { const im = new NativeImage(w, h); imgs.add(im); return im; };
  window.Image.prototype = NativeImage.prototype;

  VS.pad = null;
  Object.defineProperty(navigator, "getGamepads", { value: () => [VS.pad], configurable: true });
  const mkPad = () => ({
    connected: true, id: "verify-pad", index: 0, mapping: "standard", timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    axes: [0, 0, 0, 0],
  });

  // ── 해시 ─────────────────────────────────────────────────
  const f64 = new Float64Array(1);
  const u32 = new Uint32Array(f64.buffer);
  class Hash {
    constructor() { this.a = 0x811c9dc5 | 0; this.b = 0x1b873593 | 0; }
    u(v) { v |= 0; this.a = Math.imul(this.a ^ v, 0x01000193); this.b = (Math.imul(this.b + v, 0x85ebca6b) ^ (this.b >>> 15)) | 0; }
    n(x) { f64[0] = x; this.u(u32[0]); this.u(u32[1]); }
    s(s) { this.u(s.length); for (let i = 0; i < s.length; i++) this.u(s.charCodeAt(i)); }
    hex() { return ((this.a >>> 0).toString(16).padStart(8, "0") + (this.b >>> 0).toString(16).padStart(8, "0")).slice(0, 12); }
    reset() { this.a = 0x811c9dc5 | 0; this.b = 0x1b873593 | 0; }
  }

  const SKIP = Symbol.for("verify.skip");
  const HOST = /^(WebGL|Audio|Gain|Oscillator|Biquad|Dynamics|Analyser|Canvas|ImageBitmap|ImageData|Gamepad|Resize|Mutation|Intersection|Storage|CSS|URLSearch)/;
  function skipObj(v) {
    if (v === window || v === document || v instanceof Node || v instanceof Event || v instanceof Promise) return true;
    if (v instanceof WeakMap || v instanceof WeakSet) return true;
    if (v[SKIP] === true) return true;
    const c = v.constructor;
    return !!(c && c.name && HOST.test(c.name));
  }

  function walk(h, v, seen, skipKeys) {
    const t = typeof v;
    if (t === "number") { h.u(1); h.n(v); return; }
    if (t === "string") { h.u(2); h.s(v); return; }
    if (t === "boolean") { h.u(v ? 3 : 4); return; }
    if (v === null) { h.u(5); return; }
    if (t === "undefined") { h.u(6); return; }
    if (t === "function") { h.u(7); return; }
    if (t !== "object") { h.u(8); h.s(String(v)); return; }
    if (skipObj(v)) { h.u(9); return; }
    const id = seen.get(v);
    if (id !== undefined) { h.u(10); h.u(id); return; }
    seen.set(v, seen.size);
    if (ArrayBuffer.isView(v)) { h.u(11); h.u(v.length); for (let i = 0; i < v.length; i++) h.n(v[i]); }
    else if (Array.isArray(v)) { h.u(12); h.u(v.length); for (let i = 0; i < v.length; i++) walk(h, v[i], seen); }
    else if (v instanceof Map) { h.u(13); h.u(v.size); for (const [k, x] of v) { walk(h, k, seen); walk(h, x, seen); } }
    else if (v instanceof Set) { h.u(14); h.u(v.size); for (const x of v) walk(h, x, seen); }
    else if (v instanceof Date) { h.u(15); h.n(v.getTime()); }
    else {
      h.u(16);
      for (const k of Object.keys(v).sort()) {
        if (skipKeys && skipKeys.has(k)) continue;
        h.s(k);
        walk(h, v[k], seen);
      }
    }
  }
  const hashOf = (root, skipKeys) => { const h = new Hash(); walk(h, root, new Map(), skipKeys); return h.hex(); };
  VS.hashOf = hashOf;

  // 사람이 읽을 수 있는 덤프예요 (--dump). 배열은 앞쪽 몇 개만, 숫자는 그대로 보여 줘요.
  VS.dump = (root, skipKeys, depth = 6) => {
    const seen = new Set();
    const go = (v, d) => {
      if (typeof v === "function") return "ƒ";
      if (v === null || typeof v !== "object") return v;
      if (skipObj(v)) return "‹host›";
      if (seen.has(v)) return "‹ref›";
      seen.add(v);
      if (d <= 0) return "…";
      if (ArrayBuffer.isView(v)) return `‹${v.constructor.name}[${v.length}]›`;
      if (Array.isArray(v)) return v.length > 40 ? [...v.slice(0, 40).map((x) => go(x, d - 1)), `…(${v.length})`] : v.map((x) => go(x, d - 1));
      if (v instanceof Map) return { "‹Map›": [...v].slice(0, 40).map(([k, x]) => [go(k, d - 1), go(x, d - 1)]) };
      if (v instanceof Set) return { "‹Set›": [...v].slice(0, 40).map((x) => go(x, d - 1)) };
      const o = {};
      for (const k of Object.keys(v).sort()) if (!(skipKeys && skipKeys.has(k) && d === depth)) o[k] = go(v[k], d - 1);
      return o;
    };
    return go(root, depth);
  };

  // ── 그림(2D 캔버스 호출) 해시 ──────────────────────────────
  const D = new Hash();
  const rawGetImageData = CanvasRenderingContext2D.prototype.getImageData;
  function mixArg(h, v) {
    switch (typeof v) {
      case "number": h.u(1); h.n(v); return;
      case "string": h.u(2); h.s(v); return;
      case "boolean": h.u(v ? 3 : 4); return;
      case "undefined": h.u(6); return;
      case "object":
        if (v === null) { h.u(5); return; }
        if (v instanceof HTMLCanvasElement || v instanceof HTMLImageElement) { h.u(20); h.u(v.width); h.u(v.height); return; }
        if (Array.isArray(v) || ArrayBuffer.isView(v)) { h.u(21); h.u(v.length); for (let i = 0; i < v.length; i++) mixArg(h, v[i]); return; }
        if (v instanceof CanvasGradient) { h.u(22); return; }
        if (v instanceof CanvasPattern) { h.u(23); return; }
        if (v instanceof ImageData) { h.u(24); h.u(v.width); h.u(v.height); return; }
        h.u(25);
        return;
      default: h.u(26);
    }
  }
  if (!window.__vsNoDraw) (() => {
    const proto = CanvasRenderingContext2D.prototype;
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === "constructor" || name === "canvas" || name === "getContextAttributes" || name === "isContextLost") continue;
      const d = Object.getOwnPropertyDescriptor(proto, name);
      if (typeof d.value === "function") {
        const orig = d.value;
        proto[name] = function (...a) {
          D.s(name);
          for (let i = 0; i < a.length; i++) mixArg(D, a[i]);
          return orig.apply(this, a);
        };
      } else if (d.set) {
        Object.defineProperty(proto, name, {
          configurable: true, enumerable: d.enumerable, get: d.get,
          set(v) { D.s("=" + name); mixArg(D, v); d.set.call(this, v); },
        });
      }
    }
    const stop = CanvasGradient.prototype.addColorStop;
    CanvasGradient.prototype.addColorStop = function (o, c) { D.s("stop"); D.n(o); D.s(c); return stop.call(this, o, c); };
  })();

  // ── 소리 호출 해시 (오디오 장치는 없애 두었으니 '무엇을 언제 울리려 했나'만 남겨요) ──
  const S = new Hash();
  function hookSound(snd) {
    const proto = Object.getPrototypeOf(snd);
    if (proto.__vsHooked) return;
    proto.__vsHooked = true;
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === "constructor") continue;
      const d = Object.getOwnPropertyDescriptor(proto, name);
      if (typeof d.value !== "function") continue;
      const orig = d.value;
      proto[name] = function (...a) {
        S.s(name);
        for (let i = 0; i < a.length; i++) mixArg(S, a[i]);
        return orig.apply(this, a);
      };
    }
  }

  // ── 화면 픽셀 해시 ────────────────────────────────────────
  function pixHash(canvas) {
    const ctx = canvas.getContext("2d");
    const d = rawGetImageData.call(ctx, 0, 0, canvas.width, canvas.height);
    const a = new Uint32Array(d.data.buffer);
    let h1 = 0x811c9dc5 | 0;
    let h2 = 0x1b873593 | 0;
    for (let i = 0; i < a.length; i++) {
      const v = a[i];
      h1 = Math.imul(h1 ^ v, 0x01000193);
      h2 = (Math.imul(h2 + v, 0x85ebca6b) ^ (h2 >>> 15)) | 0;
    }
    return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
  }

  // ── 입력 ─────────────────────────────────────────────────
  const KEYCHAR = { Space: " ", ShiftLeft: "Shift", ShiftRight: "Shift", NumpadEnter: "Enter" };
  const keyChar = (code) => {
    if (KEYCHAR[code]) return KEYCHAR[code];
    let m = /^Digit(\d)$/.exec(code);
    if (m) return m[1];
    m = /^Key([A-Z])$/.exec(code);
    if (m) return m[1].toLowerCase();
    return code;
  };
  const pt = (g, lx, ly) => {
    const r = g.canvas.getBoundingClientRect();
    return { clientX: r.left + (lx / W) * r.width, clientY: r.top + (ly / H) * r.height };
  };
  let direct = false;
  const keyDown = (g, code, shift) => {
    if (direct) g.onKey({ code, key: keyChar(code), repeat: false, ctrlKey: false, metaKey: false, shiftKey: !!shift, target: null, preventDefault() {} });
    else window.dispatchEvent(new KeyboardEvent("keydown", { code, key: keyChar(code), shiftKey: !!shift, bubbles: true, cancelable: true }));
  };
  const keyUp = (g, code) => {
    if (direct) g.keys.delete(code);
    else window.dispatchEvent(new KeyboardEvent("keyup", { code, key: keyChar(code), bubbles: true }));
  };
  const mouseMove = (g, lx, ly) => g.canvas.dispatchEvent(new PointerEvent("pointermove", { ...pt(g, lx, ly), bubbles: true, pointerId: 1, pointerType: "mouse", button: -1 }));
  const mouseDown = (g, b, shift) => {
    g.canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: g.mx >= 0 ? pt(g, g.mx, g.my).clientX : 0, clientY: g.mx >= 0 ? pt(g, g.mx, g.my).clientY : 0, bubbles: true, pointerId: 1, pointerType: "mouse", button: b, buttons: b === 0 ? 1 : 2, shiftKey: !!shift }));
  };
  const mouseUp = (g, b) => {
    if (direct) { if (b === 0) g.mouseL = false; else g.mouseR = false; }
    else window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "mouse", button: b }));
  };

  // ── 프레임 진행 ───────────────────────────────────────────
  const mc = new MessageChannel();
  const flush = () => new Promise((res) => { mc.port1.onmessage = () => res(); mc.port2.postMessage(0); });
  async function settleImages() {
    for (let k = 0; k < 5; k++) {
      const wait = [...imgs].filter((im) => !im.complete);
      if (!wait.length) return;
      await Promise.all(wait.map((im) => new Promise((r) => { im.addEventListener("load", r); im.addEventListener("error", r); })));
    }
  }
  const pendingImg = () => { for (const im of imgs) if (!im.complete) return true; return false; };
  VS.games = [];
  VS.errors = [];

  function summary(g) {
    const w = g.world;
    const h = w.hero;
    try {
      const c = w.car;
      const car = c ? ` car=${Math.round(Math.hypot(c.vx, c.vy))}/${c.occ ? "in" : "out"}/${Math.round(c.hp)}/${c.art || "-"}` : "";
      const mp = w.mp ? ` MP=${w.mp}/${g.mp ? g.mp.mode : "-"}/allies${w.allies.length}/down${Math.ceil(w.down)}${w.duel ? "/duel-" + w.duel.ph + w.duel.rd : ""}` : "";
      return `scene=${g.scene}${mp}${g.litRun ? (g.litOn ? " LIT" : " lit-off") : ""} floor=${w.floor} t=${(w.time || 0).toFixed(1)} state=${w.state}${w.cine ? " CINE" : ""}${w.vendor ? " vendor=" + w.vendor.kind : ""} hp=${Math.round(h.hp)}/${Math.round(h.maxHp)} lvl=${h.lvl} kills=${h.kills} en=${w.enemies.length} cash=${Math.round(g.inv.bank)} bag=${Object.values(w.bag.mats).join("/")}+${w.bag.potion}p${w.bag.bomb}b+${w.bag.shield}${Math.round(w.bag.dur)}${car}`;
    } catch { return `scene=${g.scene}`; }
  }

  VS.setup = async (spec) => {
    for (let i = 0; i < 400 && !(window.__game && !window.__game.loading); i++) await new Promise((r) => realST(r, 25));
    if (!window.__game || window.__game.loading) throw new Error("게임이 준비되지 않았어요");
    await document.fonts.ready;
    await new Promise((r) => realST(r, 150));
    await settleImages();
    virtualTimers();
    VS.games = [window.__game];
    hookSound(window.__game.snd);
    direct = !!spec.direct;
    seed = spec.seed || 1;
    VS.f0 = frameNo;
    D.reset();
    S.reset();
  };

  VS.spawn = async () => {
    const { Game } = await import("/src/game/index.ts");
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-10000px;top:0;width:640px;height:360px";
    const cv = document.createElement("canvas");
    host.appendChild(cv);
    document.body.appendChild(host);
    const g = new Game(cv);
    for (let i = 0; i < 400 && g.loading; i++) await new Promise((r) => realST(r, 25));
    await settleImages();
    hookSound(g.snd);
    VS.games.push(g);
    return g;
  };

  VS.tickOnce = () => tickOnce();
  VS.pixHash = pixHash;
  const tickOnce = () => {
    frameNo++;
    D.u(0xf00d);
    runTimers();
    const q = [...rafQ];
    rafQ.clear();
    const now = clock();
    for (const [, cb] of q) {
      try { cb(now); } catch (e) { if (VS.errors.length < 8) VS.errors.push(`프레임 ${frameNo - VS.f0}: ${String((e && e.stack) || e).split("\n").slice(0, 3).join(" / ")}`); }
    }
    if (VS.net) VS.net.pump();
  };

  VS.run = async (spec) => {
    const out = { cps: [], log: [], warn: [], shots: [] };
    const every = spec.every || 60;
    let sinceCp = 0;
    VS.errors = [];
    const gAt = (i) => VS.games[i || 0];
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

    const checkpoint = (label) => {
      const gs = VS.games;
      const rec = { n: frameNo - VS.f0, l: label, sc: gs.map((g) => g.scene).join(","), s: [], p: [] };
      for (const g of gs) {
        const w = g.world;
        rec.s.push([hashOf(w, new Set(["fx", "snd"])), hashOf([w.fx, g.ufx]), hashOf(g, new Set(["world", "fx", "ufx"]))]);
        rec.p.push(pixHash(g.canvas));
      }
      rec.d = D.hex();
      rec.a = S.hex();
      D.reset();
      S.reset();
      out.cps.push(rec);
      if (spec.verbose) out.log.push(`f=${rec.n} ${label} ${gs.map(summary).join("  |  ")}`);
      if (spec.shots && label !== "a") out.shots.push({ n: rec.n, l: label, png: gs.map((g) => g.canvas.toDataURL("image/png")) });
      sinceCp = 0;
    };

    const advance = async (n) => {
      for (let i = 0; i < n; i++) {
        if (pendingImg()) await settleImages();
        tickOnce();
        await flush();
        if (spec.dumpAt !== undefined && frameNo - VS.f0 === spec.dumpAt) {
          out.dumps = VS.games.map((g) => ({ world: VS.dump(g.world, new Set(["fx", "snd"])), fx: VS.dump([g.world.fx, g.ufx]), game: VS.dump(g, new Set(["world", "fx", "ufx"])) }));
        }
        if (spec.progress && (frameNo - VS.f0) % spec.progress === 0) console.log(`[vs] frame ${frameNo - VS.f0} real=${Math.round(VS.realNow())}`);
        if (++sinceCp >= every) checkpoint("a");
      }
    };

    const exec = async (st) => {
      const g = gAt(st.who);
      if (st.w) await advance(st.w);
      if (st.pr) { keyDown(g, st.pr, st.shift); await advance(1); keyUp(g, st.pr); await advance(1); }
      if (st.dn) keyDown(g, st.dn);
      if (st.up) keyUp(g, st.up);
      if (st.hold) {
        for (const k of st.hold) keyDown(g, k);
        await advance(st.f);
        for (const k of st.hold) keyUp(g, k);
      }
      if (st.mv) mouseMove(g, st.mv[0], st.mv[1]);
      if (st.md !== undefined) mouseDown(g, st.md, st.shift);
      if (st.mu !== undefined) mouseUp(g, st.mu);
      if (st.ck) {
        mouseMove(g, st.ck[0], st.ck[1]);
        mouseDown(g, st.b || 0, st.shift);
        await advance(1);
        mouseUp(g, st.b || 0);
        await advance(1);
      }
      if (st.hd) {
        const b = st.b || 0;
        mouseMove(g, st.hd[0], st.hd[1]);
        mouseDown(g, b);
        await advance(st.f);
        mouseUp(g, b);
      }
      if (st.pad) {
        if (!VS.pad) VS.pad = mkPad();
        if (st.pad === "off") VS.pad = null;
        else {
          for (const k of Object.keys(st.pad.b || {})) VS.pad.buttons[k].pressed = !!st.pad.b[k];
          if (st.pad.a) VS.pad.axes = st.pad.a.slice();
        }
      }
      if (st.ev) {
        try { await new AsyncFunction("g", "w", "VS", "gs", st.ev)(g, g.world, VS, VS.games); }
        catch (e) { out.warn.push(`ev 실패 (프레임 ${frameNo - VS.f0}): ${e && e.message}  ← ${st.ev.slice(0, 80)}`); }
      }
      if (st.ex) {
        let ok = false;
        try { ok = !!new Function("g", "w", "VS", "gs", `return (${st.ex});`)(g, g.world, VS, VS.games); } catch { ok = false; }
        if (!ok) out.warn.push(`기대와 다름 (프레임 ${frameNo - VS.f0}): ${st.msg || st.ex}`);
      }
      if (st.until) {
        const test = new Function("g", "w", "VS", "gs", `return (${st.until});`);
        let n = 0;
        const max = st.max || 600;
        while (n < max && !test(g, g.world, VS, VS.games)) { await advance(1); n++; }
        if (n >= max) out.warn.push(`until 시간 초과 (프레임 ${frameNo - VS.f0}): ${st.until}`);
      }
      if (st.rep) for (let i = 0; i < st.rep; i++) for (const s of st.do) await exec(s);
      if (st.lp) {
        const test = new Function("g", "w", "VS", "gs", `return (${st.lp});`);
        let n = 0;
        const max = st.max || 30;
        while (n < max && !test(g, g.world, VS, VS.games)) { for (const s of st.do) await exec(s); n++; }
        if (n >= max) out.warn.push(`lp 횟수 초과 (프레임 ${frameNo - VS.f0}): ${st.lp}`);
      }
      if (st.cp) checkpoint(st.cp);
    };

    await settleImages();
    D.reset();
    S.reset();
    for (const st of spec.steps) await exec(st);
    checkpoint("end");
    out.frames = frameNo - VS.f0;
    out.errors = VS.errors.slice();
    return out;
  };
})();
