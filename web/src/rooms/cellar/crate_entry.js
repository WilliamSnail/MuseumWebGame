// 地下重造（決定 0207）的入口。還在做，藏在開關後面：網址加 ?crate 打開試玩（記在這台裝置，?crate=off 關掉），或 NUM.ui.crate 改成 true 給全部的人。
//   打開以後，地下收藏庫首頁最上面多壹顆「新的地下（試玩）」。畫面和 three.js 進去才下載。試玩不寫存檔。
import { NUM } from "../../../../shared/core/config.js";
import { ADDONS, HIDE_CHROME, SCREENS, go, setCellarSnd } from "../../core/ui_core.js";
import { UI, btn, h } from "../../core/ui_dom.js";

const KEY = "pm4_crate";
try { const q = new URLSearchParams(location.search); if (q.has("crate")) { if (q.get("crate") === "off") localStorage.removeItem(KEY); else localStorage.setItem(KEY, "1"); } } catch (e) { /* 沒有 localStorage 就只看 NUM */ }
const open = () => { try { return !!(NUM.ui && NUM.ui.crate) || localStorage.getItem(KEY) === "1"; } catch (e) { return !!(NUM.ui && NUM.ui.crate); } };
HIDE_CHROME.push("crate"); // 頁首和下面的大選單收起來，地圖的格子才夠大
ADDONS.crateOpen = open; // 手作坊的說明先換成新的地下（ui_rooms_main.js 的 cellarFxBox）
ADDONS.crateTry = () => (open() ? btn("新的地下（試玩）", () => go("crate", {}, { action: false }), "primary big crate-try") : null);
let live = null; // 背景資料回來會整頁重畫（render）：玩到壹半的那個搬過去接著用，不能重開
SCREENS.crate = root => {
  root.classList.add("crate-screen"); if (live) { root.append(live.box); return; }
  const me = live = { box: h("div", { class: "crate-box" }, h("p", { class: "crate-wait" }, "點燈中…")), close: null, left: false }; root.append(me.box);
  UI.cleanup.push(() => { me.left = true; if (live === me) live = null; setCellarSnd(null, "room"); if (me.close) me.close(); });
  import("./crate_ui.js").then(m => { if (me.left) return null; me.box.replaceChildren(); return m.mountCrate(me.box, { trial: true, onExit: () => go("cellar", {}, { action: false }) }); }).then(f => { me.close = f; if (me.left && f) f(); })
    .catch(err => { console.error(err); if (!me.left) me.box.replaceChildren(h("p", { class: "crate-wait" }, "這台打不開新的地下。", btn("回去", () => go("cellar", {}, { action: false })))); });
};
