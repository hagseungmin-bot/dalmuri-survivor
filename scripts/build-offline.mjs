// 인터넷·서버 없이 더블클릭으로 열리는 단일 HTML 파일을 만든다. (npm run build:offline)
import { build } from "vite";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const tmp = "/tmp/dalmuri-offline";
const target = ".baze-files/outputs/dalmuri-survivor.html";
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

// 파일 탭용 사본과, 앱 화면 아래 "내 PC에 내려받기" 링크가 내려주는 사본
mkdirSync(".baze-files/outputs", { recursive: true });
mkdirSync("public", { recursive: true });
writeFileSync(target, html);
writeFileSync("public/dalmuri-survivor.html", html);
console.log(`${target}  ${(statSync(target).size / 1024).toFixed(0)} KB (public/ 에도 복사)`);
