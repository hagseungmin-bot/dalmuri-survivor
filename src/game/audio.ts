const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// 자동차 소리를 만들 때 매 순간 알려 주는 값이에요.
export interface Drive { sp: number; gas: number; slide: number; brake: number; dt: number }
interface Eng {
  src: (OscillatorNode | AudioBufferSourceNode)[];
  nodes: AudioNode[];
  o: OscillatorNode[];
  lp: BiquadFilterNode; g: GainNode;
  lfo: OscillatorNode; lfoG: GainNode;
  sg: GainNode; sqf: BiquadFilterNode;
  wg: GainNode; wf: BiquadFilterNode;
  rpm: number; live: number; off: number; wd: number;
}
// 기어 다섯 단: 속도(0~1)가 이 구간을 지날 때마다 엔진 회전이 올랐다 내려가요.
const GEARS = [0, 0.18, 0.37, 0.57, 0.78, 1.5];

// Am - F - C - G, 16 steps per bar
const CHORDS = [
  { bass: 33, tones: [57, 60, 64] },
  { bass: 29, tones: [57, 60, 65] },
  { bass: 36, tones: [55, 60, 64] },
  { bass: 31, tones: [55, 59, 62] },
];

export class Sound {
  ctx: AudioContext | null = null;
  sfx!: GainNode;
  mus!: GainNode;
  noiseBuf!: AudioBuffer;
  sfxVol = 0.7;
  musVol = 0.5;
  muted = false;
  intensity = 0;
  private last: Record<string, number> = {};
  private eng: Eng | null = null;
  private timer = 0;
  private next = 0;
  private step = 0;
  private playing = false;

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.mus = ctx.createGain();
    this.sfx.connect(comp);
    this.mus.connect(comp);
    this.apply();
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  apply() {
    if (!this.ctx) return;
    this.sfx.gain.value = this.muted ? 0 : this.sfxVol * 0.9;
    this.mus.gain.value = this.muted ? 0 : this.musVol * 0.5;
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, to = 0, delay = 0, dest?: AudioNode) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, f0: number, f1 = 0, type: BiquadFilterType = "lowpass", delay = 0, dest?: AudioNode) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f0, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(dest || this.sfx);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  play(name: string, pitch = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const gap: Record<string, number> = { hit: 0.045, kill: 0.04, shot: 0.05, gem: 0.03, blade: 0.08, zap: 0.08, thump: 0.05, clank: 0.1 };
    if (gap[name] && now - (this.last[name] || 0) < gap[name]) return;
    this.last[name] = now;
    switch (name) {
      case "shot": this.tone(900 * pitch, 0.12, "triangle", 0.12, 260); break;
      case "hit": this.noise(0.05, 0.22, 3000, 800, "bandpass"); break;
      case "kill": this.tone(520 * pitch, 0.12, "square", 0.07, 130); this.noise(0.1, 0.16, 2200, 400); break;
      case "gem": this.tone(880 * pitch, 0.1, "sine", 0.1); this.tone(1320 * pitch, 0.12, "sine", 0.07, 0, 0.04); break;
      case "level":
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.16, 0, i * 0.07));
        break;
      case "hurt": this.tone(150, 0.3, "sawtooth", 0.2, 45); this.noise(0.25, 0.3, 1500, 200); break;
      case "dash": this.noise(0.28, 0.25, 600, 6000, "bandpass"); break;
      case "zap": this.tone(1800, 0.2, "sawtooth", 0.1, 120); this.noise(0.18, 0.25, 6000, 1000, "highpass"); break;
      case "blade": this.tone(1400 * pitch, 0.06, "sine", 0.05); break;
      case "boom": this.tone(110, 0.5, "sine", 0.4, 30); this.noise(0.5, 0.4, 1200, 80); break;
      case "nova": this.tone(300, 0.6, "sine", 0.2, 900); this.noise(0.5, 0.2, 800, 5000, "bandpass"); break;
      case "warn": for (let i = 0; i < 3; i++) this.tone(i % 2 ? 440 : 330, 0.3, "sawtooth", 0.12, 0, i * 0.32); break;
      case "heal": this.tone(660, 0.2, "sine", 0.14); this.tone(990, 0.3, "sine", 0.14, 0, 0.1); break;
      case "over": [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.6, "triangle", 0.2, 0, i * 0.3)); break;
      case "win": [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.18, 0, i * 0.12)); break;
      case "click": this.tone(700, 0.05, "square", 0.06); break;
      case "card": this.tone(600, 0.1, "triangle", 0.1, 1200); break;
      case "break": this.noise(0.38, 0.32, 3600, 300, "bandpass"); this.tone(240, 0.32, "sawtooth", 0.16, 60); this.tone(1700, 0.1, "square", 0.05, 420, 0.02); break;
      case "bell": this.tone(1318, 0.9, "sine", 0.12); this.tone(1976, 0.9, "sine", 0.06); this.tone(1568, 1, "sine", 0.08, 0, 0.18); break;
      case "door": this.tone(170, 0.14, "square", 0.1, 80); this.noise(0.07, 0.22, 2200, 500, "bandpass"); this.tone(1100, 0.035, "square", 0.05, 0, 0.11); break;
      case "ignite":
        for (let i = 0; i < 3; i++) this.tone(64 + i * 7, 0.1, "sawtooth", 0.11, 48, 0.12 + i * 0.11);
        this.tone(52, 0.5, "sawtooth", 0.13, 100, 0.46);
        this.noise(0.4, 0.1, 500, 200, "lowpass", 0.46);
        break;
      case "thump": this.tone(135 * pitch, 0.2, "sine", 0.42, 42); this.noise(0.14, 0.34, 1100 * pitch, 160); break;
      case "clank": this.noise(0.2, 0.3, 2800, 700, "bandpass"); this.tone(320, 0.22, "square", 0.08, 120); this.tone(1900, 0.07, "triangle", 0.05, 600); this.tone(120, 0.18, "sine", 0.3, 50); break;
      case "craft": this.tone(520, 0.08, "square", 0.06, 0, 0); this.tone(780, 0.1, "triangle", 0.1, 1040, 0.07); this.noise(0.08, 0.12, 4000, 1500, "bandpass", 0.02); break;
    }
  }

  // 자동차를 타고 있는 동안 매 프레임 불러요. null 이면 시동을 꺼요.
  engine(d: Drive | null) {
    const ctx = this.ctx;
    if (!ctx) return;
    let e = this.eng;
    if (!d || this.muted) {
      if (e) this.engineOff(e);
      return;
    }
    if (!e) e = this.eng = this.engineOn();
    e.live = performance.now();
    e.off = 0;
    const t = ctx.currentTime;
    const sp = Math.max(0, Math.min(1.3, d.sp));
    let gi = 0;
    while (gi < GEARS.length - 2 && sp >= GEARS[gi + 1]) gi++;
    const ratio = (sp - GEARS[gi]) / (GEARS[gi + 1] - GEARS[gi]);
    const base = 0.2 + 0.78 * Math.min(1, ratio);
    const want = d.gas > 0.05 ? base + 0.12 * d.gas * (1 - ratio) : 0.12 + 0.6 * (base - 0.2);
    e.rpm += (want - e.rpm) * Math.min(1, d.dt * (want > e.rpm ? 9 : 5));
    const f = 52 + e.rpm * 150;
    e.o[0].frequency.setTargetAtTime(f, t, 0.03);
    e.o[1].frequency.setTargetAtTime(f * 0.5, t, 0.03);
    e.o[2].frequency.setTargetAtTime(f * 2.01, t, 0.03);
    e.lp.frequency.setTargetAtTime(330 + e.rpm * 1500 + d.gas * 700, t, 0.04);
    e.lfo.frequency.setTargetAtTime(6 + e.rpm * 26, t, 0.05);
    e.lfoG.gain.setTargetAtTime(0.32 * (1 - e.rpm * 0.8), t, 0.05);
    e.g.gain.setTargetAtTime(0.05 + 0.055 * d.gas + 0.035 * e.rpm, t, 0.05);
    e.sg.gain.setTargetAtTime(d.slide * 0.11, t, 0.04);
    e.sqf.frequency.setTargetAtTime(1500 + 1400 * d.slide + 500 * Math.sin(performance.now() * 0.013), t, 0.05);
    e.wg.gain.setTargetAtTime(Math.pow(Math.min(1, sp), 1.5) * 0.09, t, 0.1);
    e.wf.frequency.setTargetAtTime(350 + sp * 1900, t, 0.1);
  }

  private engineOn(): Eng {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src: Eng["src"] = [];
    const nodes: AudioNode[] = [];
    const node = <T extends AudioNode>(n: T) => { nodes.push(n); return n; };
    const g = node(ctx.createGain());
    g.gain.value = 0.0001;
    g.connect(this.sfx);
    const am = node(ctx.createGain());
    am.connect(g);
    const lp = node(ctx.createBiquadFilter());
    lp.type = "lowpass";
    lp.Q.value = 2.2;
    lp.frequency.value = 400;
    lp.connect(am);
    const o = (
      [["sawtooth", 0.5], ["square", 0.34], ["sawtooth", 0.16]] as const
    ).map(([type, v]) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = 60;
      const og = node(ctx.createGain());
      og.gain.value = v;
      osc.connect(og).connect(lp);
      osc.start(t);
      src.push(osc);
      return osc;
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 10;
    const lfoG = node(ctx.createGain());
    lfoG.gain.value = 0.3;
    lfo.connect(lfoG).connect(am.gain);
    lfo.start(t);
    src.push(lfo);
    const hiss = (type: BiquadFilterType, f: number, q: number) => {
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      const fl = node(ctx.createBiquadFilter());
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const gg = node(ctx.createGain());
      gg.gain.value = 0.0001;
      s.connect(fl).connect(gg).connect(this.sfx);
      s.start(t, Math.random() * 0.5);
      src.push(s);
      return { fl, gg };
    };
    const sq = hiss("bandpass", 1800, 7);
    const wd = hiss("lowpass", 500, 0.7);
    const e: Eng = {
      src, nodes: [...nodes, g], o, lp, g, lfo, lfoG, sg: sq.gg, sqf: sq.fl, wg: wd.gg, wf: wd.fl,
      rpm: 0.1, live: performance.now(), off: 0, wd: 0,
    };
    e.wd = window.setInterval(() => { if (performance.now() - e.live > 350) this.engineOff(e); }, 200);
    return e;
  }

  private engineOff(e: Eng) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = performance.now();
    if (e.off) {
      if (now - e.off > 600) this.engineKill(e);
      return;
    }
    e.off = now;
    const t = ctx.currentTime;
    for (const p of [e.g.gain, e.sg.gain, e.wg.gain]) {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(0.0001, t, 0.07);
    }
  }

  private engineKill(e: Eng) {
    window.clearInterval(e.wd);
    const ctx = this.ctx;
    if (this.eng === e) this.eng = null;
    if (!ctx) return;
    for (const s of e.src) {
      try { s.stop(); } catch { /* 이미 멈췄어요 */ }
    }
    for (const n of e.nodes) n.disconnect();
  }

  startMusic() {
    if (!this.ctx || this.playing) return;
    this.playing = true;
    this.next = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  stopMusic() {
    this.playing = false;
    window.clearInterval(this.timer);
  }

  private schedule() {
    const ctx = this.ctx!;
    const len = 60 / (116 + this.intensity * 6) / 4;
    while (this.next < ctx.currentTime + 0.25) {
      this.note(this.step, this.next - ctx.currentTime);
      this.next += len;
      this.step++;
    }
  }

  private note(s: number, d: number) {
    const bar = Math.floor(s / 16) % 4;
    const i = s % 16;
    const ch = CHORDS[bar];
    const dest = this.mus;
    if (i === 0) {
      for (const n of ch.tones) {
        this.tone(mtof(n - 12), 1.9, "sawtooth", 0.03, 0, d, dest);
        this.tone(mtof(n - 12) * 1.005, 1.9, "sawtooth", 0.03, 0, d, dest);
      }
    }
    if (i % 2 === 0 && [0, 3, 6, 10, 12].includes(i)) this.tone(mtof(ch.bass), 0.22, "triangle", 0.34, 0, d, dest);
    const arp = [0, 1, 2, 1, 2, 1, 0, 1][i % 8];
    if (i % 2 === 0 || this.intensity > 0) {
      this.tone(mtof(ch.tones[arp] + 12), 0.14, "triangle", 0.1, 0, d, dest);
      if (this.intensity > 1 && i % 4 === 2) this.tone(mtof(ch.tones[2] + 24), 0.1, "square", 0.025, 0, d, dest);
    }
    if (this.intensity > 0) {
      if (i % 4 === 0) this.tone(130, 0.16, "sine", 0.5, 42, d, dest);
      if (i % 8 === 4) this.noise(0.14, 0.18, 1800, 900, "bandpass", d, dest);
      if (i % 2 === 1) this.noise(0.04, 0.07, 7000, 0, "highpass", d, dest);
    }
  }
}
