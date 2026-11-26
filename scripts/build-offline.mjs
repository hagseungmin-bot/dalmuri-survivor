// 윈도우 실행 파일(exe)이 불러올 단일 HTML 파일을 desktop/game.html 로 만든다. (npm run build:offline)
// 저장소에는 올리지 않는 중간 파일이고, 브라우저용으로 내려받게 하지 않는다.
import { build } from "vite";
import { readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = join(tmpdir(), "dalmuri-offline");
const target = "desktop/game.html";
rmSync(tmp, { recursive: true, force: true });

await build({
  configFile: false,
  logLevel: "warn",
  base: "./",
  build: {
    outDir: tmp,
    emptyOutDir: true,
    assetsInlineLimit: 1e9,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { input: "offline.html", output: { inlineDynamicImports: true } },
  },
});

let html = readFileSync(join(tmp, "offline.html"), "utf8");
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, src) => {
  const js = readFileSync(join(tmp, src.replace(/^\.?\//, "")), "utf8").replace(/<\/script/gi, "<\\/script");
  return `<script type="module">${js}</script>`;
});
if (/<script[^>]*\ssrc=|<link[^>]*rel="(stylesheet|modulepreload)"/.test(html)) throw new Error("외부 파일 참조가 남아 있어요");

writeFileSync(target, html);
console.log(`${target}  ${(statSync(target).size / 1024).toFixed(0)} KB`);
