const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// 자동차 소리를 만들 때 매 순간 알려 주는 값이에요.
export interface Drive { sp: number; gas: number; slide: number; brake: number; dt: number; boost?: number; charge?: number }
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

// 달릴 때 나오는 신나는 곡: Am - G - F - E, 한 마디 16칸
const DRIVE_CHORDS = [
  { bass: 33, tones: [57, 60, 64] },
  { bass: 31, tones: [55, 59, 62] },
  { bass: 29, tones: [53, 57, 60] },
  { bass: 28, tones: [52, 56, 59] },
];
// 칸 번호 → [화음 몇 번째 음, 옥타브 올림]
const HOOK: Record<number, [number, number]> = { 0: [2, 12], 3: [1, 24], 6: [2, 24], 8: [0, 24], 10: [2, 24], 12: [1, 24], 14: [0, 24] };

// Am - F - C - G, 16 steps per bar
const CHORDS = [
  { bass: 33, tones: [57, 60, 64] },
  { bass: 29, tones: [57, 60, 65] },
  { bass: 36, tones: [55, 60, 64] },
  { bass: 31, tones: [55, 59, 62] },
];

// 잔향 장치는 소리 객체 안에 두지 않고 여기 둬요(점검 도구가 객체의 모양까지 비교해서, 필드를 늘리면 모든 화면이 달라진 것으로 보여요).
const halls = new WeakMap<AudioContext, ConvolverNode>();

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
  private drive = false;
  private driveWant = false;
  private gasPrev = 0;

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

  // 넓은 홀처럼 울리게 하는 잔향이에요. 처음 쓸 때 한 번만 만들고, 소리가 사라질수록 어두워져요.
  private hall() {
    const ctx = this.ctx!;
    const have = halls.get(ctx);
    if (have) return have;
    const n = Math.floor(ctx.sampleRate * 1.9);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.45 * k);
        d[i] = lp * Math.pow(1 - k, 3);
      }
    }
    const cv = ctx.createConvolver();
    cv.buffer = ir;
    cv.connect(this.sfx);
    halls.set(ctx, cv);
    return cv;
  }

  // 마법진이 깨어나는 소리: 맑은 종소리가 차례로 올라가고 홀처럼 울려요. 큰 쪽(패시브를 살 때, 약 3초)은 0.55초에
  // 모이던 소리가 낮은 울림과 함께 확 켜져요(화면에서 마법진이 켜지는 때와 같아요).
  private rune(big: boolean) {
    const ctx = this.ctx!;
    const T = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = big ? 0.7 : 0.6;
    const send = ctx.createGain();
    send.gain.value = 0.5;
    bus.connect(this.sfx);
    bus.connect(send).connect(this.hall());
    // 천천히 커지고 길게 사라지는 소리예요. to 가 있으면 그 높이로 미끄러져 가요.
    const pad = (f: number, at: number, dur: number, vol: number, type: OscillatorType, to = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, T + at);
      if (to) o.frequency.exponentialRampToValueAtTime(to, T + at + dur * 0.5);
      g.gain.setValueAtTime(0.0001, T + at);
      g.gain.exponentialRampToValueAtTime(vol, T + at + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, T + at + dur);
      o.connect(g).connect(bus);
      o.start(T + at);
      o.stop(T + at + dur + 0.05);
    };
    const bell = (f: number, at: number, vol: number, dur: number) => {
      this.tone(f, dur, "sine", vol, 0, at, bus);
      this.tone(f * 2.01, dur * 0.55, "sine", vol * 0.3, 0, at, bus);
    };
    if (!big) {
      this.noise(1, 0.07, 500, 5200, "bandpass", 0, bus);
      pad(147, 0, 1.6, 0.13, "sine");
      pad(220, 0.05, 1.5, 0.07, "sine");
      [587, 740, 880, 1175, 1480].forEach((f, i) => bell(f, 0.12 + i * 0.09, 0.085, 1.1));
      return;
    }
    this.tone(1568, 0.12, "triangle", 0.08, 0, 0, bus);
    this.tone(2093, 0.16, "triangle", 0.06, 0, 0.05, bus);
    this.noise(0.55, 0.15, 300, 4200, "bandpass", 0.05, bus);
    pad(98, 0.05, 1.1, 0.22, "sine", 196);
    pad(147, 0.1, 1, 0.1, "sine", 294);
    this.tone(82, 1.1, "sine", 0.42, 41, 0.55, bus);
    this.noise(0.5, 0.3, 2600, 160, "lowpass", 0.55, bus);
    [294, 440, 587, 740, 1175].forEach((f, i) => bell(f, 0.55 + i * 0.012, 0.11 - i * 0.012, 2));
    [1175, 1319, 1480, 1760, 2093, 2349].forEach((f, i) => bell(f, 0.85 + i * 0.1, 0.06, 0.9));
    pad(587, 0.6, 2.4, 0.09, "triangle");
    pad(591, 0.6, 2.4, 0.07, "triangle");
  }

  // 시동음(약 3초): 열쇠를 돌리고 시동 모터가 돌다가(0.54초), 걸리는 순간 낮은 울림이 가슴을 치고 엔진이 치솟았다 가라앉아요.
  // 그 위로 넓은 화음이 부풀고 맑은 종소리가 번지며 홀처럼 울려요. 걸리는 순간은 ignTick 이 화면을 울리는 때와 같아요.
  private ignite() {
    const ctx = this.ctx!;
    const T = ctx.currentTime + 0.54;
    const bus = ctx.createGain();
    bus.gain.value = 0.55;
    const send = ctx.createGain();
    send.gain.value = 0.38;
    bus.connect(this.sfx);
    bus.connect(send).connect(this.hall());
    // 걸리는 순간(T)부터 (시간, 비율) 점을 따라 세기가 변하는 마디예요.
    const env = (vol: number, pts: [number, number][]) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, T);
      for (const [dt, k] of pts) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * k), T + dt);
      return g;
    };
    // 높이가 (시간, 배수) 점을 따라 움직이는 소리 하나예요.
    const voice = (type: OscillatorType, f: number, path: [number, number][], cents: number, to: AudioNode) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.detune.value = cents;
      o.frequency.setValueAtTime(f * path[0][1], T);
      for (const [dt, k] of path.slice(1)) o.frequency.exponentialRampToValueAtTime(f * k, T + dt);
      o.connect(to);
      o.start(T);
      o.stop(T + 2.7);
    };
    const filter = (type: BiquadFilterType, q: number, pts: [number, number][]) => {
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.Q.value = q;
      fl.frequency.setValueAtTime(pts[0][1], T);
      for (const [dt, hz] of pts.slice(1)) fl.frequency.exponentialRampToValueAtTime(hz, T + dt);
      return fl;
    };

    // 시동 모터: 열쇠 딸깍, 다섯 번 덜덜덜
    this.noise(0.03, 0.2, 1800, 700, "bandpass");
    for (let i = 0; i < 5; i++) this.tone(58 + i * 3 + (i % 2) * 6, 0.1, "sawtooth", 0.17, 44, 0.02 + i * 0.105);
    this.noise(0.54, 0.07, 900, 400, "bandpass");

    // 걸리는 순간: 가슴을 치는 울림과 터지는 소리
    this.tone(84, 1.2, "sine", 0.6, 38, 0.54, bus);
    this.tone(130, 0.45, "sine", 0.4, 52, 0.54, bus);
    this.noise(0.16, 0.9, 3000, 400, "bandpass", 0.54, bus);
    this.noise(0.5, 0.6, 1400, 120, "lowpass", 0.54, bus);

    // 엔진: 회전이 치솟았다가(0.5초) 가라앉아요. 필터로 열고 닫고, 일그러뜨려 굵게 만들고, 점화 맥박을 줘요.
    const grit = ctx.createWaveShaper();
    const curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) curve[i] = Math.tanh(2.4 * (i / 255.5 - 1));
    grit.curve = curve;
    const am = ctx.createGain();
    am.gain.value = 0.7;
    const pulse = ctx.createOscillator();
    pulse.frequency.setValueAtTime(26, T);
    pulse.frequency.exponentialRampToValueAtTime(11, T + 2);
    const pulseG = ctx.createGain();
    pulseG.gain.value = 0.26;
    pulse.connect(pulseG).connect(am.gain);
    pulse.start(T);
    pulse.stop(T + 2.7);
    const body = ctx.createGain();
    body.gain.value = 0.3;
    const open = filter("lowpass", 3.5, [[0, 380], [0.12, 1500], [0.5, 2300], [2, 500]]);
    const swell = env(0.9, [[0.05, 1], [0.55, 1], [1.3, 0.35], [2.3, 0.0001]]);
    body.connect(open).connect(grit).connect(filter("lowpass", 0.7, [[0, 3000]])).connect(am).connect(swell).connect(bus);
    // 엔진 높이: 42Hz 에서 걸리고 → 110Hz(화음의 A)까지 치솟았다가 → 55Hz 로 가라앉아요.
    const rev: [number, number][] = [[0, 1], [0.1, 1.9], [0.55, 2.62], [1.9, 1.31]];
    for (const c of [-13, -4, 5, 14]) voice("sawtooth", 42, rev, c, body);

    // 배기구에서 뿜는 바람
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuf;
    air.loop = true;
    air.connect(filter("bandpass", 1.1, [[0, 180], [0.55, 2600], [1.5, 800]])).connect(env(0.3, [[0.1, 1], [0.55, 0.9], [1.5, 0.0001]])).connect(bus);
    air.start(T, Math.random() * 0.5);
    air.stop(T + 1.6);

    // 화음: A 음 위에 열린 5도를 쌓은 넓은 소리가 부풀었다가 사라져요(달릴 때 나오는 곡과 같은 가단조 으뜸음이에요).
    const horn = filter("lowpass", 1.2, [[0, 500], [0.35, 2600], [1.9, 700]]);
    horn.connect(env(0.22, [[0.14, 1], [0.6, 0.9], [1.2, 0.4], [2, 0.0001]])).connect(bus);
    [110, 164.8, 220, 329.6, 440].forEach((f, i) => {
      const pan = ctx.createStereoPanner();
      pan.pan.value = i % 2 ? 0.4 : -0.4;
      pan.connect(horn);
      const g = ctx.createGain();
      g.gain.value = 0.16;
      g.connect(pan);
      voice("sawtooth", f, [[0, 0.94], [0.1, 1]], i % 2 ? 7 : -7, g);
    });

    // 맑은 종소리가 번져요
    [1318.5, 1760, 2637, 3520].forEach((f, i) => this.tone(f, 1.5 - 0.15 * i, "sine", [0.07, 0.06, 0.04, 0.03][i], 0, 0.56 + 0.05 * i, bus));

    // 회전이 가라앉으며 터지는 소리
    [0.95, 1.12, 1.36].forEach((d, i) => {
      this.noise(0.08, 0.26, 1400, 200, "bandpass", 0.54 + d, bus);
      this.tone(155 - 8 * i, 0.08, "square", 0.1, 60, 0.54 + d, bus);
    });
  }

  play(name: string, pitch = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const gap: Record<string, number> = { hit: 0.045, kill: 0.04, shot: 0.05, gem: 0.03, blade: 0.08, zap: 0.08, thump: 0.05, clank: 0.1, launch: 0.06, splat: 0.04, strike: 0.05, pop: 0.05, tap: 0.035, ignite: 1.5, runeLook: 1, runeBuy: 0.6, runeTick: 0.07 };
    if (gap[name] && now - (this.last[name] ?? -9) < gap[name]) return;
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
      case "ignite": this.ignite(); break;
      case "runeLook": this.rune(false); break;
      case "runeBuy": this.rune(true); break;
      case "runeTick": this.tone(1760 * pitch, 0.2, "sine", 0.05); this.tone(2637 * pitch, 0.26, "sine", 0.03, 0, 0.035); break;
      case "boost":
        this.noise(0.7, 0.34, 500, 6500, "bandpass");
        this.tone(120 * (1 + 0.15 * pitch), 0.55, "sawtooth", 0.2, 520 + 160 * pitch);
        this.tone(70, 0.4, "sine", 0.5, 38);
        this.noise(0.12, 0.3, 3000, 900, "bandpass", 0.02);
        break;
      case "tap":
        this.tone(130 + 140 * pitch, 0.08, "sawtooth", 0.09, 300 + 320 * pitch);
        this.noise(0.07, 0.13, 1600, 5200, "bandpass");
        break;
      case "chargeLv": {
        const f = 520 * (1 + 0.35 * pitch);
        this.tone(f, 0.12, "square", 0.08, f * 2);
        this.tone(f * 2, 0.22, "triangle", 0.08, 0, 0.06);
        this.noise(0.08, 0.18, 5000, 1500, "bandpass");
        break;
      }
      case "rocket": {
        const k = 0.7 + 0.15 * pitch;
        this.noise(0.5 + 0.2 * pitch, 0.4 * k, 450, 7500, "bandpass");
        this.tone(80, 0.8, "sawtooth", 0.22 * k, 760 + 180 * pitch);
        this.tone(64, 0.65, "sine", 0.62 * k, 28);
        this.noise(0.14, 0.4, 4200, 700, "bandpass");
        this.tone(1800, 0.1, "square", 0.06, 300, 0.01);
        break;
      }
      case "wave": {
        const k = 0.7 + 0.15 * pitch;
        this.tone(150, 0.75, "sine", 0.62 * k, 32);
        this.noise(0.6, 0.45 * k, 2000, 140, "lowpass");
        this.tone(320, 0.32, "square", 0.1, 60);
        this.tone(1300, 0.45, "triangle", 0.09, 260, 0.03);
        break;
      }
      case "jump":
        this.tone(170, 0.28, "sine", 0.3, 560);
        this.noise(0.22, 0.2, 400, 2600, "bandpass");
        this.tone(900 + 160 * pitch, 0.08, "triangle", 0.07, 1500, 0.2);
        break;
      case "slam": {
        const k = 0.7 + 0.15 * pitch;
        this.tone(115, 0.55, "sine", 0.72 * k, 26);
        this.noise(0.4, 0.5 * k, 1000, 110, "lowpass");
        this.noise(0.12, 0.3, 2800, 600, "bandpass");
        this.tone(260, 0.2, "square", 0.08, 70);
        break;
      }
      case "beam": {
        const k = 0.7 + 0.15 * pitch;
        this.noise(0.55, 0.34 * k, 6500, 1100, "bandpass");
        this.tone(1900, 0.55, "sawtooth", 0.12 * k, 280);
        this.tone(880, 0.45, "sine", 0.12, 440);
        this.tone(70, 0.4, "sine", 0.4, 40);
        break;
      }
      case "pop": this.noise(0.08, 0.3, 1400, 200, "bandpass"); this.tone(160 * pitch, 0.09, "square", 0.12, 60); break;
      case "launch": this.noise(0.4, 0.2, 400, 3200, "bandpass"); this.tone(280, 0.3, "sine", 0.18, 900); break;
      case "splat": this.tone(230, 0.2, "sine", 0.34, 70); this.noise(0.14, 0.26, 900, 180, "lowpass"); this.tone(620, 0.1, "sine", 0.1, 200, 0.03); break;
      case "strike": this.noise(0.05, 0.34, 4200, 1500, "bandpass"); this.tone(1000 * pitch, 0.08, "square", 0.08, 340); this.tone(190, 0.1, "sine", 0.2, 80); break;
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
    const ch = d.charge ?? 0;
    let want = d.gas > 0.05 ? base + 0.12 * d.gas * (1 - ratio) : 0.12 + 0.6 * (base - 0.2);
    if (ch > 0.02) want = Math.max(want, 0.5 + 0.5 * ch);
    e.rpm += (want - e.rpm) * Math.min(1, d.dt * (want > e.rpm ? 9 : 5));
    const bst = d.boost ?? 0;
    const f = (52 + e.rpm * 150) * (1 + 0.1 * bst);
    if (this.gasPrev > 0.6 && d.gas < 0.2 && sp > 0.5) {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        this.noise(0.08, 0.26, 1400, 200, "bandpass", i * 0.07 + Math.random() * 0.03);
        this.tone(150 + Math.random() * 40, 0.08, "square", 0.1, 60, i * 0.07);
      }
    }
    this.gasPrev = d.gas;
    e.o[0].frequency.setTargetAtTime(f, t, 0.03);
    e.o[1].frequency.setTargetAtTime(f * 0.5, t, 0.03);
    e.o[2].frequency.setTargetAtTime(f * 2.01, t, 0.03);
    e.lp.frequency.setTargetAtTime(330 + e.rpm * 1500 + d.gas * 700, t, 0.04);
    e.lfo.frequency.setTargetAtTime(6 + e.rpm * 26 + 14 * ch, t, 0.05);
    e.lfoG.gain.setTargetAtTime(0.32 * (1 - e.rpm * 0.8) + 0.28 * ch, t, 0.05);
    e.g.gain.setTargetAtTime(0.05 + 0.055 * d.gas + 0.035 * e.rpm + 0.04 * bst + 0.06 * ch, t, 0.05);
    e.sg.gain.setTargetAtTime(d.slide * 0.11, t, 0.04);
    e.sqf.frequency.setTargetAtTime(1500 + 1400 * d.slide + 500 * Math.sin(performance.now() * 0.013), t, 0.05);
    e.wg.gain.setTargetAtTime(Math.pow(Math.min(1, sp), 1.5) * 0.09 + 0.09 * bst, t, 0.1);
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

  // 차를 타면 다음 마디부터 신나는 곡으로 바뀌고, 내리면 원래 곡으로 돌아와요.
  setDrive(on: boolean) {
    this.driveWant = on;
  }

  private schedule() {
    const ctx = this.ctx!;
    while (this.next < ctx.currentTime + 0.25) {
      if (this.step % 16 === 0) this.drive = this.driveWant;
      const len = this.drive ? 60 / 148 / 4 : 60 / (116 + this.intensity * 6) / 4;
      if (this.drive) this.driveNote(this.step, this.next - ctx.currentTime);
      else this.note(this.step, this.next - ctx.currentTime);
      this.next += len;
      this.step++;
    }
  }

  private driveNote(s: number, d: number) {
    const ch = DRIVE_CHORDS[Math.floor(s / 16) % 4];
    const i = s % 16;
    const dest = this.mus;
    if (i === 0) {
      for (const n of ch.tones) {
        this.tone(mtof(n), 1.6, "sawtooth", 0.026, 0, d, dest);
        this.tone(mtof(n) * 1.006, 1.6, "sawtooth", 0.026, 0, d, dest);
      }
    }
    if (i % 4 === 0) this.tone(150, 0.14, "sine", 0.55, 45, d, dest);
    if (i === 4 || i === 12) {
      this.noise(0.14, 0.26, 1900, 1100, "bandpass", d, dest);
      this.tone(210, 0.09, "triangle", 0.16, 120, d, dest);
    }
    if (i % 4 === 2) this.noise(0.09, 0.1, 7500, 0, "highpass", d, dest);
    else this.noise(0.03, 0.045, 8500, 0, "highpass", d, dest);
    if (i % 2 === 0) {
      const oct = [0, 0, 12, 0, 0, 12, 0, 12][(i / 2) % 8];
      this.tone(mtof(ch.bass + oct), 0.13, "sawtooth", 0.1, 0, d, dest);
      this.tone(mtof(ch.bass + oct), 0.13, "triangle", 0.26, 0, d, dest);
    }
    const arp = [0, 1, 2, 1][i % 4];
    this.tone(mtof(ch.tones[arp] + 12), 0.1, "square", 0.028, 0, d, dest);
    const hk = HOOK[i];
    if (hk) {
      this.tone(mtof(ch.tones[hk[0]] + hk[1]), 0.2, "sawtooth", 0.05, 0, d, dest);
      this.tone(mtof(ch.tones[hk[0]] + hk[1]), 0.2, "triangle", 0.1, 0, d, dest);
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
