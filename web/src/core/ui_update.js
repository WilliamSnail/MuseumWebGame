// ================================================================
//  有新版本的提示（翊文 11-10：館友證的新頁籤「我怎麼沒看到」→「好，加提示」）
//  合併就會自動部署，可是還開著的網頁跑的是舊程式，要重新整理才會換。
//  網頁剛打開、切回這個分頁、電腦睡醒、每隔幾分鐘，去拿壹次 index.html（firebase.json 設了 no-cache；什麼時候問在 update_watch.js），
//  看裡面的程式檔名（/assets/index-xxxx.js）跟現在跑的是不是同壹個。不壹樣就在畫面上方跳壹條「館裡更新了」。
//  判斷在 shared/game/notices.js 的 buildScript、buildChanged；這裡只負責去拿和演出來。
//  開發時（npm run dev）程式是 /src/main.js，沒有檔名可以比，不檢查。
//  介面文字照第 1 代用「壹」。
// ================================================================
import { buildChanged, buildScript } from "../../../shared/game/notices.js";
import { NET } from "./net_firebase.js";
import { persist } from "./ui_core.js"; import { UI, h } from "./ui_dom.js"; import { TICK, updateWatch } from "./update_watch.js";

const LATER = 30 * 60 * 1000; // 按「等壹下」之後多久再提醒

const mine = buildScript([...document.scripts].map(s => s.getAttribute("src") || "").join("\n"));
let snoozeUntil = 0, bar = null;

async function ask() { const r = await fetch("/index.html", { cache: "no-store" }); return r.ok ? buildChanged(await r.text(), mine) : null; } // null：沒問到，等壹下再試

// 現在跑的是不是舊版。進到某個廳才下載的檔（地下收藏庫）抓不到時問這個：上線以後舊檔名就不在了，不是這台電腦的問題（翊文 12-22 遇到）
export async function isOldBuild() { if (!mine) return false; try { const r = await fetch("/index.html", { cache: "no-store" }); return r.ok && buildChanged(await r.text(), mine); } catch (e) { return false; } }
// 先存：登入的人等伺服器存好（最多等 3 秒），再重新整理
export async function reloadApp(e) {
  if (e && e.currentTarget) e.currentTarget.disabled = true;
  try {
    persist();
    if (UI.net && NET.flush) await Promise.race([NET.flush(), new Promise(r => setTimeout(r, 3000))]);
  } catch (err) { /* 存不了也照樣重新整理：存檔本來就隨時在存 */ }
  location.reload();
}
function show() {
  if (bar || Date.now() < snoozeUntil) return;
  const later = () => { snoozeUntil = Date.now() + LATER; bar.remove(); bar = null; };
  bar = h("div", { class: "upd-bar", role: "status" },
    h("span", null, h("b", null, "館裡更新了。"), "重新整理就能看到新的東西，", h("span", { class: "upd-keep" }, "存檔不會不見。")),
    h("button", { type: "button", class: "btn primary small", onClick: reloadApp }, "重新整理"),
    h("button", { type: "button", class: "btn ghost small", onClick: later }, "等壹下"));
  document.body.append(bar);
}

if (mine) {
  const w = updateWatch({ ask, found: show }), seen = f => () => { if (!bar && document.visibilityState === "visible") f(); }; // 沒在看的分頁不問，切回來那壹下就會問
  w.start();
  setInterval(seen(w.tick), TICK);
  document.addEventListener("visibilitychange", seen(w.poke));
  for (const ev of ["focus", "online", "pageshow"]) window.addEventListener(ev, seen(w.poke));
  // 後來才載的檔（立體的牌桌、地下…）沒載到：多半是剛部署完，舊檔名不在了。不管上次什麼時候問過，現在就問（12-24）。各處自己的處理照舊
  window.addEventListener("vite:preloadError", seen(w.start));
}
