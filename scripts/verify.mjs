#!/usr/bin/env node
// 정리 전후 비교용 점검 도구예요. 같은 조건(고정된 난수·시계·프레임)으로 게임을 돌려
// 상태·그림·소리·화면 픽셀의 해시를 기록해 두고, 코드를 고친 뒤 다시 돌려 같은지 견줘요.
//
//   npm run verify                 기록해 둔 결과와 견줘요 (다르면 어디서부터 다른지 알려 줘요)
//   npm run verify:record          지금 결과를 새 기준으로 기록해요 (일부러 동작을 바꾼 뒤에만)
//   node scripts/verify.mjs --only car,duel   이름에 들어 있는 것만
//   node scripts/verify.mjs --twice           같은 코드로 두 번 돌려 서로 같은지(도구가 흔들리지 않는지)
//   node scripts/verify.mjs --verbose         지점마다 장면·층·체력 같은 요약을 보여 줘요
//   node scripts/verify.mjs --shots           이름 붙은 지점의 화면을 /tmp/verify/shots 에 저장해요
//   node scripts/verify.mjs --dump 이름@프레임  그 순간의 상태를 /tmp/verify/dump 에 글로 저장해요
//   node scripts/verify.mjs --list            시나리오 목록
// 개발 서버(5173)가 켜져 있어야 해요. 자세한 설명: docs/점검-도구.md
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, "verify");
const BASELINE = path.join(dir, "baseline.json");
const OUT = "/tmp/verify";
process.env.PLAYWRIGHT_BROWSERS_PATH ||= "/opt/pw-browsers";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_DIR || "/usr/local/lib/node_modules/playwright");

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt("url", "http://localhost:5173");
const only = opt("only", "").split(",").filter(Boolean);
const jobs = Math.max(1, Number(opt("jobs", "2")) || 1);
const dumpArg = opt("dump", "");

const { scenarios } = await import(pathToFileURL(path.join(dir, "scenarios.mjs")).href);
const pageJs = fs.readFileSync(path.join(dir, "page.js"), "utf8");
const fakePeerJs = fs.readFileSync(path.join(dir, "fakepeer.js"), "utf8");

if (flag("list")) {
  for (const s of scenarios) console.log(`${s.name.padEnd(22)} ${s.about || ""}`);
  process.exit(0);
}

let picked = scenarios.filter((s) => !only.length || only.some((o) => s.name.includes(o)));
if (dumpArg) {
  const [n] = dumpArg.split("@");
  picked = scenarios.filter((s) => s.name === n);
}
if (!picked.length) { console.error("맞는 시나리오가 없어요. --list 로 이름을 확인하세요."); process.exit(2); }

const fmt = (r) => [r.n, r.l, r.sc, r.s.map((x) => x.join(".")).join("+"), r.d, r.a, r.p.join("+")].join("|");

async function runOne(browser, sc, extra = {}) {
  // 화면이 작을수록 그리기가 빨라요(게임 규칙은 화면 크기와 상관없어요). 640x360 캔버스가 나오는 크기예요.
  const ctx = await browser.newContext({ viewport: { width: 640, height: 392 }, deviceScaleFactor: 1 });
  const t0 = Date.now();
  const errors = [];
  try {
    await ctx.addInitScript({ content: pageJs });
    if (sc.storage) {
      await ctx.addInitScript({ content: `try { const o = ${JSON.stringify(sc.storage)}; for (const k of Object.keys(o)) localStorage.setItem(k, o[k]); } catch {}` });
    }
    if (sc.mp) await ctx.route("**/node_modules/.vite/deps/peerjs.js*", (route) => route.fulfill({ contentType: "text/javascript", body: fakePeerJs }));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`페이지 오류: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => {
      const t = m.text();
      if (t.startsWith("[vs]")) { console.log(`   ${t}`); return; }
      if (m.type() === "error" && !/Failed to load resource|net::ERR|fonts\.(googleapis|gstatic)|cdn\.jsdelivr/.test(t)) errors.push(`콘솔 오류: ${t.slice(0, 200)}`);
    });
    await page.goto(BASE + sc.url, { waitUntil: "load", timeout: 30000 });
    const spec = { ...sc, ...extra };
    await page.evaluate((s) => window.__vs.setup(s), { direct: !!sc.direct, seed: sc.seed || 1 });
    const res = await page.evaluate((s) => window.__vs.run(s), { steps: sc.steps, every: sc.every || 60, verbose: !!spec.verbose, progress: spec.progress || 0, shots: !!spec.shots, dumpAt: spec.dumpAt, direct: !!sc.direct });
    return { ...res, pageErrors: errors, sec: (Date.now() - t0) / 1000 };
  } catch (e) {
    return { cps: [], log: [], warn: [], shots: [], errors: [String(e.message || e).split("\n")[0]], pageErrors: errors, sec: (Date.now() - t0) / 1000, failed: true };
  } finally {
    await ctx.close();
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

function diffCp(a, b) {
  const [an, al, as, asd, ad, aa, ap] = a.split("|");
  const [, , bs, bsd, bd, ba, bp] = b.split("|");
  const why = [];
  if (as !== bs) why.push(`장면(${as}→${bs})`);
  if (asd !== bsd) {
    const x = asd.split("+"), y = bsd.split("+");
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const xs = (x[i] || "").split("."), ys = (y[i] || "").split(".");
      const names = ["월드", "이펙트", "화면 상태"];
      names.forEach((nm, k) => { if (xs[k] !== ys[k]) why.push(`상태:${nm}${x.length > 1 ? `(#${i + 1})` : ""}`); });
    }
  }
  if (ad !== bd) why.push("그림 호출");
  if (aa !== ba) why.push("소리 호출");
  if (ap !== bp) why.push(ad === bd && asd === bsd ? "화면 픽셀만(환경 영향일 수 있어요)" : "화면 픽셀");
  return `프레임 ${an} '${al}'(${as}): ${why.join(", ")}`;
}

function compare(name, now, base) {
  if (!base) return { ok: false, msg: "기준이 없어요 (npm run verify:record)" };
  const a = now.cps.map(fmt);
  const b = base.cps;
  if (a.length !== b.length) return { ok: false, msg: `지점 수가 달라요 (${b.length}→${a.length})` };
  const bad = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) bad.push(i);
  if (!bad.length) return { ok: true, msg: `${a.length}개 지점 모두 같아요` };
  return { ok: false, msg: `${bad.length}/${a.length}개 지점이 달라요. 처음: ${diffCp(b[bad[0]], a[bad[0]])}` };
}

const browser = await chromium.launch({ args: ["--no-sandbox"] });
let bad = 0;
const t00 = Date.now();
try {
  const baseAll = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : { format: 1, scenarios: {} };
  const extra = { verbose: flag("verbose"), shots: flag("shots"), progress: Number(opt("progress", "0")) || 0 };
  if (dumpArg) extra.dumpAt = Number(dumpArg.split("@")[1]);
  const results = await pool(picked, jobs, async (sc) => {
    const r = await runOne(browser, sc, extra);
    if (flag("twice") && !r.failed) r.again = await runOne(browser, sc, extra);
    return r;
  });
  const record = flag("record");
  for (let i = 0; i < picked.length; i++) {
    const sc = picked[i];
    const r = results[i];
    const problems = [...(r.errors || []), ...(r.pageErrors || []), ...(r.warn || [])];
    if (flag("verbose")) for (const l of r.log) console.log(`   ${l}`);
    let line;
    let ok = true;
    if (r.failed) { ok = false; line = `실행 실패: ${r.errors[0]}`; }
    else if (flag("twice")) {
      const x = r.cps.map(fmt), y = r.again.cps.map(fmt);
      const diff = x.length !== y.length ? [0] : x.map((v, k) => (v === y[k] ? -1 : k)).filter((k) => k >= 0);
      ok = diff.length === 0;
      line = ok ? `두 번 돌려도 같아요 (${x.length}개 지점)` : `두 번 돌린 결과가 달라요! ${diff.length}개 지점, 처음: ${diffCp(x[diff[0]], y[diff[0]])}`;
    } else if (record) {
      ok = problems.length === 0;
      line = ok ? `기록했어요 (${r.cps.length}개 지점, ${r.frames}프레임)` : "문제가 있어서 기록하지 않았어요";
      if (ok) baseAll.scenarios[sc.name] = { frames: r.frames, cps: r.cps.map(fmt) };
    } else if (dumpArg) {
      fs.mkdirSync(path.join(OUT, "dump"), { recursive: true });
      const f = path.join(OUT, "dump", `${sc.name}@${extra.dumpAt}.json`);
      fs.writeFileSync(f, JSON.stringify(r.dumps || null, null, 1));
      line = `상태를 ${f} 에 저장했어요`;
    } else {
      const c = compare(sc.name, r, baseAll.scenarios[sc.name]);
      ok = c.ok;
      line = c.msg;
    }
    if (problems.length) ok = false;
    if (!ok) bad++;
    console.log(`${ok ? "✓" : "✗"} ${sc.name.padEnd(20)} ${line}  (${r.sec.toFixed(1)}초)`);
    for (const p of problems.slice(0, 6)) console.log(`     ! ${p}`);
    if (flag("shots") && r.shots) {
      const d = path.join(OUT, "shots", sc.name);
      fs.mkdirSync(d, { recursive: true });
      r.shots.forEach((s, k) => s.png.forEach((p, gi) => fs.writeFileSync(path.join(d, `${String(k).padStart(2, "0")}-f${s.n}-${s.l}${s.png.length > 1 ? `-p${gi + 1}` : ""}.png`), Buffer.from(p.split(",")[1], "base64"))));
    }
  }
  if (flag("record") && bad === 0) {
    fs.writeFileSync(BASELINE, JSON.stringify(baseAll, null, 1) + "\n");
    console.log(`\n기준을 ${path.relative(process.cwd(), BASELINE)} 에 저장했어요 (시나리오 ${Object.keys(baseAll.scenarios).length}개).`);
  }
} finally {
  await browser.close();
}
console.log(`\n${bad ? `✗ ${picked.length}개 중 ${bad}개가 달라요` : `✓ ${picked.length}개 모두 같아요`}  (총 ${((Date.now() - t00) / 1000).toFixed(0)}초)`);
process.exit(bad ? 1 : 0);
