// Vite 設定：web/ 是網頁，shared/ 是瀏覽器和伺服器共用的規則。
import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { NUM } from "./shared/core/config.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const { version } = JSON.parse(readFileSync(new URL("./version.json", import.meta.url), "utf8"));

// shared/game/notices_data.js 不進 git：dev、build 開始前先由 content/notices/*.json 產生（沒變就不寫，很快）
const buildNotices = () => createRequire(import.meta.url)("./tools/content/notice/notices_build.cjs").write();
// 沒人用就自己關、說得出是哪個資料夾開的（tools/dev/web_idle.cjs）
const { webIdlePlugin } = createRequire(import.meta.url)("./tools/dev/web_idle.cjs");
// 畫地圖的頁 #sceneedit 讀檔、存檔（只有開發伺服器有）
const { mapEditPlugin } = createRequire(import.meta.url)("./tools/content/scene/map_edit.cjs");
const noticesPlugin = { name: "notices-data", buildStart() { buildNotices(); }, configureServer() { buildNotices(); } };
// 網頁的記號：開著的舊網頁拿 index.html 來看，比自己的大就壹定要重新整理（shared/core/need.js）
const needPlugin = { name: "page-need", transformIndexHtml: html => html.replace("<title>", `<meta name="need" content="${NUM.need}">\n<title>`) };

export default defineConfig({
  plugins: [noticesPlugin, needPlugin, webIdlePlugin(here), mapEditPlugin(here)],
  root: "web",
  // 套件的暫存放在自己的資料夾。預設在 node_modules/.vite，可是工作副本的 node_modules 都連到 main 同一份：
  //   vite 開起來看到「不是這個資料夾做的」就整個刪掉重做，別人正在開的頁面就會少檔、整頁白（12-24 量到 1.3 秒）
  cacheDir: here + ".vite",
  // 設定頁顯示的版本號（version.json，用 npm run version:bump 換）
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: [here] }, // web/ 要讀得到上一層的 shared/
  },
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
});
