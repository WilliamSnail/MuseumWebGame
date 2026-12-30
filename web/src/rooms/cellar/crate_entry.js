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
import { glAgain, whyNot } from "../../fx/gl_ok.js";
import { leftHats, readRun } from "./crate_keep.js";
import { claimMyLikes } from "../ui_trace.js";

// 打不開的原因分三種說（12-25：以前全部說成網路，立體畫面開不起來的人去查網路也沒有用）
let tries = 0; // 連續第幾次打不開
const SHUT = {
  file: ["地下收藏庫打不開。檢查壹下網路，再試壹次。", "還是打不開。網路通了以後，重新整理就進得去。存檔不會不見。"],
  gl: ["這台裝置這次畫不出地下的畫面，不是網路的問題。再試壹次。", "還是畫不出來。可以先用平面的畫面下去，玩法壹樣。"],
  other: ["地下收藏庫打不開，不是網路的問題。再試壹次。", "還是打不開。重新整理看看，存檔不會不見。"],
};
async function shut(me, err, params, pid) {
  console.error(err); const old = await isOldBuild(); if (me.left) return; const why = whyNot(err), more = tries++ > 0, load = old || (more && why !== "gl");
  const again = () => { if (why === "gl") glAgain(more); if (pid) UI.cratePid = pid; go("crate", params, { action: false }); }; // 平面的：規則和按鈕都壹樣（board_flat.js）
  me.box.replaceChildren(h("p", { class: "crate-wait" }, h("span", null, (old ? "館裡剛更新過，重新整理就進得去。存檔不會不見。" : SHUT[why][more ? 1 : 0]).match(/[^。]+。/g).map(s => h("span", { style: { display: "inline-block" } }, s))), // 壹句壹段，換行不會斷在詞的中間
    load ? btn("重新整理", reloadApp, "primary") : btn(more ? "用平面的下去" : "再試壹次", again, "primary"), btn("回去", leaveCrate, old ? "ghost" : undefined)));
}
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
  import("./crate_ui.js").then(m => { if (me.left) return null; me.box.replaceChildren(); return m.mountCrate(me.box, { trial: false, pid, at: params.floor ? params : null, onExit: leaveCrate, onFail: err => shut(me, err, params, me.pid ? me.pid() : null) }); }).then(f => { if (!f) return; tries = 0; me.close = f.close; me.join = f.join; me.pid = f.pid; if (me.next) f.join(me.next); if (me.left) f.close(); })
    .catch(err => shut(me, err, params, pid));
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
