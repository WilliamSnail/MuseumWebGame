// 新的地下收藏庫（決定 0207，12-22 打開）的入口：NUM.ui.crate 是 true 就給全部的人，改回 false 就退回舊的（紀錄不會不見）。畫面和 three.js 進去才下載。
//   開關沒開的時候，網址加 ?crate 可以試玩（記在這台裝置，?crate=off 關掉），試玩不寫存檔。
import { NUM } from "../../../../shared/core/config.js";
import { ADDONS, HIDE_CHROME, P, PANELS, SCREENS, go, setCellarSnd } from "../../core/ui_core.js";
import { UI, btn, h, note } from "../../core/ui_dom.js";
import { isFree } from "../../../../shared/core/logic.js";
import { fixParty } from "../../../../shared/social/party.js";
import { NET } from "../../core/net_firebase.js";
import { isOldBuild, reloadApp } from "../../core/ui_update.js";
import { PARTY_HOOKS } from "../../panels/ui_party.js";
import { claimMyLikes } from "../ui_trace.js";

const KEY = "pm4_crate";
let straight = false; // 這次是從 ?crate 的網址進來的：按「地下」直接到新的（翊文 12-22 在電腦上看到的還是舊的：「桌面的介面還沒改嗎?」）
try { const q = new URLSearchParams(location.search); if (q.has("crate")) { if (q.get("crate") === "off") localStorage.removeItem(KEY); else { localStorage.setItem(KEY, "1"); straight = true; } } } catch (e) { /* 沒有 localStorage 就只看 NUM */ }
const open = () => { try { return !!(NUM.ui && NUM.ui.crate) || localStorage.getItem(KEY) === "1"; } catch (e) { return !!(NUM.ui && NUM.ui.crate); } };
const leaveCrate = () => go(NUM.ui && NUM.ui.crate ? "lobby" : "cellar", {}, { action: false }); // 正式打開以後，舊的頁面只剩卡片房間
HIDE_CHROME.push("crate"); // 頁首和下面的大選單收起來，地圖的格子才夠大
// 大廳的「邀旅客壹起下地下」：到入口，直接打開「找誰壹起下去」。舊的準備區（ui_coop.js）已經收掉，不能再從那裡開（12-22 抓到還開得到舊的）
const oldNpc = ADDONS.coopWithNpc; ADDONS.coopWithNpc = () => { if (!open()) return oldNpc ? oldNpc() : null; UI.crateShow = "ask"; go("crate", {}, { action: false }); return null; };
ADDONS.crateOpen = open; // 手作坊的說明先換成新的地下（workshop/workshop_parts.js 的 cellarFxBox）
// @retired-ok crateTry 開關關掉的時候，舊的首頁要放試玩的入口
ADDONS.crateTry = () => { if (straight && open()) { straight = false; setTimeout(() => { if (UI.screen === "cellar") go("crate", {}, { action: false }); }, 0); } return open() ? btn("新的地下收藏庫（試玩）", () => go("crate", {}, { action: false }), "primary big crate-try") : null; }; // 只帶壹次：從新的出來以後，看得到舊的
let live = null; // 背景資料回來會整頁重畫（render）：玩到壹半的那個搬過去接著用，不能重開
SCREENS.crate = (root, params = {}) => {
  root.classList.add("crate-screen"); if (live) { root.append(live.box); return; }
  claimMyLikes().catch(() => {}); // 有館友讚了我的牌子：領靈感
  const me = live = { box: h("div", { class: "crate-box" }, h("p", { class: "crate-wait" }, "點燈中…")), close: null, left: false }; root.append(me.box);
  const pid = UI.cratePid; UI.cratePid = null; UI.cleanup.push(() => { me.left = true; if (live === me) live = null; setCellarSnd(null, "room"); if (me.close) me.close(); });
  import("./crate_ui.js").then(m => { if (me.left) return null; me.box.replaceChildren(); return m.mountCrate(me.box, { trial: !(NUM.ui && NUM.ui.crate), pid, at: params.floor ? params : null, onExit: leaveCrate }); }).then(f => { if (!f) return; me.close = f.close; me.join = f.join; me.pid = f.pid; if (me.next) f.join(me.next); if (me.left) f.close(); })
    .catch(async err => { console.error(err); const old = await isOldBuild(); if (me.left) return; const back = btn("回去", leaveCrate, old ? "ghost" : undefined);
      me.box.replaceChildren(h("p", { class: "crate-wait" }, old ? "館裡剛更新過，重新整理就進得去。存檔不會不見。" : "地下收藏庫打不開。檢查壹下網路，再試壹次。", old ? btn("重新整理", reloadApp, "primary") : btn("再試壹次", () => go("crate", params, { action: false }), "primary"), back)); });
};
// ---------- 壹起下去（翊文 12-22）：答應邀請、有人加入、重新整理回來，都進同壹頁 ----------
// 收到邀請的人不用開關也進得來：邀他的人開了就好
const joinCrate = pid => { if (live && UI.screen === "crate") { if (live.join) live.join(pid); else live.next = pid; return; } UI.cratePid = pid; go("crate", {}, { action: false }); };
PARTY_HOOKS.board = { open: joinCrate, isOpen: pid => !!(live && live.pid && live.pid() === pid), say(m) { if (m.joined && document.querySelector(".crate-scene")) note(`${m.joined} 加入了。`, "good"); if (m.left) note(m.why === "offline" ? `${m.left} 斷線了，離開了隊伍。` : `${m.left} 離開了隊伍。`); } };
const before = PANELS.coopResume;
PANELS.coopResume = async () => {
  if (before && await before()) return true; if (!UI.net || !NET.me || !P || isFree(P)) return false;
  const pid = await NET.read(`partyOf/${NET.me.id}`), p = typeof pid === "string" && pid ? fixParty(await NET.read(`parties/${pid}`)) : null; if (!p || p.kind !== "board" || !p.members[NET.me.id]) return false;
  if (p.phase === "lobby" && Object.keys(p.members).length + Object.keys(p.npcs).length < 2) { NET.call("partyAction", { pid, act: "leave" }).catch(() => {}); return false; } // 只剩自己、還沒開始：不用接回去
  joinCrate(pid); return true;
};
