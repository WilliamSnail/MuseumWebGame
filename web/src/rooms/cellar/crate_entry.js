// 地下收藏庫（決定 0207）的入口。畫面和 three.js 進去才下載。
import { ADDONS, HIDE_CHROME, P, PANELS, SCREENS, go, lossFlow, setCellarSnd } from "../../core/ui_core.js";
import { UI, btn, h, note } from "../../core/ui_dom.js";
import { isFree } from "../../../../shared/core/logic.js";
import { fixParty } from "../../../../shared/social/party.js";
import { NET } from "../../core/net_firebase.js";
import { isOldBuild, reloadApp } from "../../core/ui_update.js";
import { closeBoards } from "../../panels/ui_board.js";
import { PARTY_HOOKS } from "../../panels/ui_party.js";
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { leftHats, readRun } from "./crate_keep.js";
import { claimMyLikes } from "../ui_trace.js";

const leaveCrate = () => go("lobby", {}, { action: false });
HIDE_CHROME.push("crate"); // 頁首和下面的大選單收起來，地圖的格子才夠大
// 大廳的「邀旅客壹起下地下」：到入口，直接打開「找誰壹起下去」。舊的準備區（ui_coop.js）已經收掉，不能再從那裡開（12-22 抓到還開得到舊的）
ADDONS.coopWithNpc = () => { UI.crateShow = "ask"; go("crate", {}, { action: false }); return null; };
let live = null; // 背景資料回來會整頁重畫（render）：玩到壹半的那個搬過去接著用，不能重開
SCREENS.crate = (root, params = {}) => {
  root.classList.add("crate-screen"); if (live) { root.append(live.box); return; }
  claimMyLikes().catch(() => {}); // 有館友讚了我的牌子：領靈感
  const me = live = { box: h("div", { class: "crate-box" }, h("p", { class: "crate-wait" }, "點燈中…")), close: null, left: false }; root.append(me.box);
  const pid = UI.cratePid; UI.cratePid = null; UI.cleanup.push(() => { me.left = true; if (live === me) live = null; setCellarSnd(null, "room"); if (me.close) me.close(); });
  import("./crate_ui.js").then(m => { if (me.left) return null; me.box.replaceChildren(); return m.mountCrate(me.box, { trial: false, pid, at: params.floor ? params : null, onExit: leaveCrate }); }).then(f => { if (!f) return; me.close = f.close; me.join = f.join; me.pid = f.pid; if (me.next) f.join(me.next); if (me.left) f.close(); })
    .catch(async err => { console.error(err); const old = await isOldBuild(); if (me.left) return; const back = btn("回去", leaveCrate, old ? "ghost" : undefined);
      me.box.replaceChildren(h("p", { class: "crate-wait" }, old ? "館裡剛更新過，重新整理就進得去。存檔不會不見。" : "地下收藏庫打不開。檢查壹下網路，再試壹次。", old ? btn("重新整理", reloadApp, "primary") : btn("再試壹次", () => go("crate", params, { action: false }), "primary"), back)); });
};
// ---------- 壹起下去（翊文 12-22）：答應邀請、有人加入、重新整理回來，都進同壹頁 ----------
const joinCrate = pid => { if (live && UI.screen === "crate") { if (live.join) live.join(pid); else live.next = pid; return; } UI.cratePid = pid; go("crate", {}, { action: false }); };
PARTY_HOOKS.board = { open: joinCrate, isOpen: pid => !!(live && live.pid && live.pid() === pid), say(m) { if (m.joined && document.querySelector(".crate-scene")) note(`${m.joined} 加入了。`, "good"); if (m.left) note(m.why === "offline" ? `${m.left} 斷線了，離開了隊伍。` : `${m.left} 離開了隊伍。`); } };
// 一個人走到一半的（crate_keep.js）：回到館裡說一聲，不直接打開
let hinted = false; const keptHint = () => {
  if (hinted || UI.screen === "crate" || !P || !readRun() || !ADDONS.noticeCard) return; hinted = true; const T = BD_TEXT.keep;
  ADDONS.noticeCard({ wait: true, who: "地下收藏庫：", text: T.hint, actions: [{ label: T.hintGo, primary: true, run: () => { closeBoards(); go("crate", {}, { action: false }); } }, { label: T.later }] });
};
// 走完、還沒按「回到地面」就關掉網頁的：理智現在扣（crateOwe）
const oweNow = async () => { if (!P || !P.cellar || !P.cellar.owe) return false; const m = await import("../../../../shared/cellar/pay.js").catch(() => null); if (!m) return false; /* 用到才下載，第一頁不變大；沒載到就下次進來再扣，不要卡住後面的簽到（12-24） */ const w = m.crateOwe(P); if (!w) return false; note(BD_TEXT.owe); return (await lossFlow(w.n, w.src)).zero; };
PANELS.coopResume = async () => { if (await oweNow()) return true; if (await backToParty()) return true; keptHint(); return false; };
async function backToParty() {
  if (!UI.net || !NET.me || !P || isFree(P)) return false;
  const pid = await NET.read(`partyOf/${NET.me.id}`), p = typeof pid === "string" && pid ? fixParty(await NET.read(`parties/${pid}`)) : null, on = !!p && p.kind === "board" && !!p.members[NET.me.id];
  if (P.cellar && P.cellar.down && P.cellar.down.length) { const m = await import("../../../../shared/cellar/pay.js").catch(() => null); if (m) leftHats(m.crateLeft(P, on && p.phase !== "lobby" ? pid : "")); } // 網頁關著的時候隊伍散了：用過的帽子照磨，放掉
  if (!on) return false;
  if (p.phase === "lobby" && Object.keys(p.members).length + Object.keys(p.npcs).length < 2) { NET.call("partyAction", { pid, act: "leave" }).catch(() => {}); return false; } // 只剩自己、還沒開始：不用接回去
  joinCrate(pid); return true;
}
