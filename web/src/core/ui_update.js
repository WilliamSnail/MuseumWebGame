// ================================================================
//  有新版本的提示（翊文 11-10：館友證的新頁籤「我怎麼沒看到」→「好，加提示」）
//  合併就會自動部署，可是還開著的網頁跑的是舊程式，要重新整理才會換。
//  網頁剛打開、切回這個分頁、電腦睡醒、每隔幾分鐘，去拿壹次 index.html（firebase.json 設了 no-cache；什麼時候問在 update_watch.js），
//  看裡面的程式檔名（/assets/index-xxxx.js）跟現在跑的是不是同壹個。不壹樣就在畫面上方跳壹條「館裡更新了」。
//  判斷在 shared/game/notices.js 的 buildScript、buildChanged；這裡只負責去拿和演出來。
//  開發時（npm run dev）程式是 /src/main.js，沒有檔名可以比，不檢查。
//  舊網頁壹定要重新整理（12-24）：index.html 或存檔上的記號比自己的大（shared/core/need.js），就蓋住整個畫面。
//    蓋之前先存檔，沒存上去會寫在卡上，也壹直再試。重新整理過拿到的還是舊的，就多壹顆「先進去」，不會把人關在外面（need_gate.js）。
//  介面文字照第 1 代用「壹」。
// ================================================================
import { NUM } from "../../../shared/core/config.js"; import { needOf, pageNeed } from "../../../shared/core/need.js"; import { buildChanged, buildScript } from "../../../shared/game/notices.js";
import { NET } from "./net_firebase.js";
import { needCard, reloadMemo, saveTooNew } from "./need_gate.js"; import { persist } from "./ui_core.js"; import { UI, h } from "./ui_dom.js"; import { TICK, updateWatch } from "./update_watch.js";

const LATER = 30 * 60 * 1000; // 按「等壹下」之後多久再提醒

const mine = buildScript([...document.scripts].map(s => s.getAttribute("src") || "").join("\n"));
let snoozeUntil = 0, bar = null;

async function site() { try { const r = await fetch("/index.html", { cache: "no-store" }); return r.ok ? await r.text() : null; } catch (e) { return null; } } // null：沒問到，等壹下再試
async function ask() { const t = await site(); return t === null ? null : pageNeed(t) > NUM.need ? "must" : buildChanged(t, mine); }

// 現在跑的是不是舊版。進到某個廳才下載的檔（地下收藏庫）抓不到時問這個：上線以後舊檔名就不在了，不是這台電腦的問題（翊文 12-22 遇到）
export async function isOldBuild() { return !!mine && buildChanged(await site(), mine); }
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

// ---------- 舊網頁壹定要重新整理 ----------
const memo = reloadMemo(() => sessionStorage, NUM.need);
let cover = null, passUntil = 0, coming = false, inside = []; // inside：等這張卡的人（正在讀存檔的那幾處），按「先進去」才往下走
const left = () => (!UI.net ? "none" : UI.needHold ? "other" : NET.unsaved ? "yes" : "no");
async function saveNow(ms) { persist(); if (UI.net && NET.flush) await Promise.race([NET.flush().catch(() => {}), new Promise(r => setTimeout(r, ms))]); }
async function must() {
  if (cover || coming || Date.now() < passUntil) return;
  coming = true; try { await saveNow(3000); } catch (e) { /* 存不了也要蓋，卡上會說 */ } coming = false; openCover();
}
function openCover() {
  if (cover) return;
  if (bar) { bar.remove(); bar = null; }
  const again = memo.again(), off = [...document.body.children].filter(x => !x.inert), title = h("b", { id: "need-t" }), why = h("p"), save = h("p", { class: "need-save", role: "status" });
  const go = h("button", { type: "button", class: "btn primary", onClick: async () => {
    const warned = left() === "yes"; go.disabled = true;
    if (/yes|no$/.test(left())) { await saveNow(3000); draw(); if (left() === "yes" && !warned) { go.disabled = false; return; } } // 按下去才發現沒存到：先說，再按壹次才走
    memo.mark();
    if (!again) { location.reload(); return; }
    const u = new URL(location.href); u.searchParams.set("fresh", Date.now().toString(36)); location.replace(u); // 還是舊的：換個網址，不拿中間留著的那壹份
  } });
  const card = needCard({ again }), skip = card.skip && h("button", { type: "button", class: "btn ghost", onClick: pass }, card.skip);
  const draw = () => { const c = needCard({ again, left: left() }); title.textContent = c.title; why.textContent = c.why; save.textContent = c.save; save.classList.toggle("bad", c.bad); go.textContent = c.go; };
  cover = h("div", { class: "need-cover", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "need-t" }, h("div", null, title, why, save, h("div", { class: "need-btns" }, go, skip || null)));
  const timer = setInterval(async () => { if (left() === "yes") await saveNow(3000); if (cover) draw(); }, 4000);
  cover.off = () => { clearInterval(timer); off.forEach(x => { x.inert = false; }); };
  off.forEach(x => { x.inert = true; }); draw(); document.body.append(cover); go.focus();
}
function pass() { passUntil = Date.now() + LATER; cover.off(); cover.remove(); cover = null; inside.splice(0).forEach(f => f()); }
// 從伺服器讀到存檔、換上去之前叫（ui_login.js）。存檔是新網頁存的、館裡也真的有更新的網頁：蓋住，不往下走。手上沒送出去的那份不能送，會蓋掉新的
export async function needGate(save) {
  if (needOf(save) <= NUM.need || Date.now() < passUntil) return;
  UI.needHold = (UI.needHold || 0) + 1; NET.dropPending();
  try {
    if (!(await saveTooNew(save, NUM.need, async () => { const t = await site(); return t === null ? null : pageNeed(t); }))) return;
    openCover(); await new Promise(r => { inside.push(r); });
  } finally { UI.needHold--; }
}
memo.again(); // 換到新的了：把「按過」的記錄清掉
if (/[?&]fresh=/.test(location.search)) { const u = new URL(location.href); u.searchParams.delete("fresh"); history.replaceState(history.state, "", u); }

if (mine) {
  const w = updateWatch({ ask, found: r => (r === "must" ? must() : show()) }), seen = f => () => { if (!cover && document.visibilityState === "visible") f(); }; // 沒在看的分頁不問，切回來那壹下就會問
  w.start();
  setInterval(seen(w.tick), TICK);
  document.addEventListener("visibilitychange", seen(w.poke));
  for (const ev of ["focus", "online", "pageshow"]) window.addEventListener(ev, seen(w.poke));
  // 後來才載的檔（立體的牌桌、地下…）沒載到：多半是剛部署完，舊檔名不在了。不管上次什麼時候問過，現在就問（12-24）。各處自己的處理照舊
  window.addEventListener("vite:preloadError", seen(w.start));
}
