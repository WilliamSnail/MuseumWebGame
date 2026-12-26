// ================================================================
//  賭場牌桌頁籤的共用零件（11-21 牌桌重新設計，翊文選方向 C：左邊直排遊戲欄；docs/規劃/賭場/牌桌重新設計.md）
//  只畫畫面，不算規則、不碰伺服器：資料和動作都由呼叫的人傳進來（21 點在 ui_casino.js，轉盤、差壹畫、德州各自壹支檔）。
//  - gameNav：遊戲切換。電腦＝左邊直排（圖示＋字）；手機＝上面壹排大按鈕（圖示＋字、目前那個是金色實心，翊文：「手機版的切換遊戲明顯壹點」）
//  - flyCards／chipFly：立體的牌和籌碼（casino_cards_3d.js、blackjack_table_3d.js）。21 點的桌子在 ui_casino_blackjack.js
//  - gameIntro：每個遊戲第壹次坐下的玩法卡（只跳壹次，記在這個瀏覽器）
//  樣式在 css/rooms/casino/casino_bj.css（前綴 bj-）。
// ================================================================
import { CAS_GAME_INTRO, CAS_TIPS } from "../../../../shared/casino/text.js";
import { miniLayer } from "../../core/ui_core.js"; import { btn, h, icon } from "../../core/ui_dom.js";
import { tipOn } from "../../core/ui_tip.js";
import { noticeCard } from "../../panels/ui_party.js";
import { gpuOk } from "../../fx/gl_ok.js"; import { HOLD_MS, solid3d } from "../../fx/gl_warm.js";

// 21 點的演出步調（毫秒；翊文 11-21：「每壹個步驟太快了，不好反應」）。要調快慢只改這裡。單人（ui_casino.js）和同桌（ui_casino_table.js）共用
export const BJ_PACE = { deal: 350, hit: 350, hole: 800, dealerCard: 700, line: 520, result: 350 };
// 等 ms 毫秒；牌桌被點了（st.skip）就馬上往下（演出中點壹下跳過）。st 換了（關掉賭場）也馬上停
export async function bjPause(st, now, ms) {
  for (let t = 0; t < ms && st.skip !== true; t += 50) { if (now() !== st) return; await new Promise(r => setTimeout(r, Math.min(50, ms - t))); }
}

// 把某壹塊捲進賭場內文看得到的範圍（只捲 .cas-body；extra：下緣要留多少，貼底的下注列／動作列會蓋住壹塊）
export function showInBody(sel, extra = 24) {
  setTimeout(() => {
    const el = document.querySelector(sel), body = el && el.closest(".cas-body");
    if (!body) return;
    const over = el.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom + extra;
    if (over > 0) body.scrollTo({ top: body.scrollTop + over, behavior: "smooth" });
  }, 80);
}

// 選遊戲的圖示（28×28）：21 點＝疊著的牌、德州＝籌碼、轉盤＝輪盤和球、差壹畫＝少壹筆的「正」。沒列到的用原本的 icon
const SIGNS = {
  bj: '<rect x="3" y="6" width="13" height="18" rx="2" transform="rotate(-12 9 15)" opacity=".55"/><path fill-rule="evenodd" d="M14 4h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm4.500 4c-1.500 2-4 3.400-4 5.600 0 2 2.200 2.500 3.400 1.300L17 17.500h3l-.9-2.600c1.200 1.200 3.400.7 3.400-1.300 0-2.200-2.500-3.600-4-5.600z"/>',
  holdem: '<path fill-rule="evenodd" d="M14 2a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm0 5.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM12.600 3.500h2.800v2.600h-2.800zM12.600 21.900h2.800v2.600h-2.800zM3.500 12.600h2.600v2.800H3.500zM21.900 12.600h2.600v2.800h-2.600z"/><path d="M14 9.500c-1.300 1.800-3.400 2.900-3.400 4.700 0 1.700 1.900 2.100 2.900 1.100l-.7 2.200h2.400l-.7-2.200c1 1 2.900.6 2.900-1.100 0-1.800-2.100-2.900-3.400-4.700z"/>',
  wheel: '<g fill="none" stroke="currentColor"><circle cx="14" cy="14" r="11" stroke-width="2.400"/><circle cx="14" cy="14" r="6.500" stroke-width="1.600"/><path stroke-width="1.600" d="M14 3v4.500M14 20.500V25M3 14h4.500M20.500 14H25M6.200 6.200l3.200 3.200M18.600 18.600l3.200 3.200M6.200 21.800l3.200-3.200"/></g><circle cx="14" cy="14" r="2.400"/><circle cx="20.400" cy="7.600" r="2.300"/>',
  race: '<path fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" d="M6 3v22"/><path fill="currentColor" d="M8 5h15v12H8z" opacity=".35"/><path fill="currentColor" d="M8 5h5v4H8zM18 5h5v4h-5zM13 9h5v4h-5zM8 13h5v4H8zM18 13h5v4h-5z"/>',
  miscount: '<path fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" d="M5 5.500h18M14 5.500V23M14 13.500h7M8 12v11"/><path fill="none" stroke="#FFD65A" stroke-width="2.800" stroke-linecap="round" stroke-dasharray=".1 4.500" d="M4 23.500h20"/>',
};
const gameSign = g => { if (!SIGNS[g.id]) return icon(g.ic); const s = h("span", { class: "bj-g-i", "aria-hidden": "true" }); s.innerHTML = `<svg viewBox="0 0 28 28" fill="currentColor">${SIGNS[g.id]}</svg>`; return s; };
// 遊戲清單：games＝[{ id, name, ic }]；cur＝現在哪個；go(id)。只有壹個遊戲就不畫（回 null）
export function gameNav(games, cur, go, busy) {
  if (!games || games.length < 2) return null;
  return h("nav", { class: "bj-nav", "aria-label": "選遊戲" }, games.map(g => {
    const b = h("button", { type: "button", class: "bj-g" + (g.id === cur ? " on" : ""), "aria-pressed": String(g.id === cur) }, gameSign(g), h("span", { class: "bj-g-t" }, g.name));
    tipOn(b, CAS_TIPS["g_" + g.id]); b.addEventListener("click", () => { if (!busy()) go(g.id); }); // busy() 要問現在的：這排重畫時會留著（casino_keep.js）。先接說明牌、再接點擊（手機長按顯示說明那壹下不算點擊）
    return b;
  }));
}
// 立體的發牌（three.js 很大，看到牌桌才載）：桌子每次重畫完叫壹次，多出來的牌會飛進來、暗牌會掀開。root 沒有就是離開牌桌了
// 21 點（.blackjack、同桌 .seats）和德州整張桌子都是立體的（blackjack_table_3d.js）；牌的飛和掀在 casino_cards_3d.js
// 載好以前先放同色的底（.gl-wait，不是平面的桌子：平的換成立體那壹下很刺眼，翊文 12-23）；等太久才給平面的，讓人先玩
const WHOLE = ".blackjack, .seats"; // 整張桌子都是立體的：單人和同桌 21 點
const NONE = { cardsDrawn() {}, tableDrawn() {}, tableChip() {}, tableWin() {} };
const solid = solid3d("牌桌", async () => { if (!gpuOk()) return NONE; const [a, b, m] = await Promise.all([import("./casino_cards_3d.js"), import("./blackjack_table_3d.js"), import("../../fx/gl_mats.js")]); await m.matsReady(); return { ...a, ...b }; }, x => (x.tableWarm ? x.tableWarm() : []));
let table3d = null, since = 0, late = 0; // since：從什麼時候開始等；late：等太久時叫壹次的計時
const hold = (root, on) => { root.classList.toggle("gl", on); root.classList.toggle("gl-wait", on); };
export function flyCards(root, skip) { deal(root, skip); others.forEach(fn => fn()); }
function deal(root, skip) {
  const whole = root && root.matches(WHOLE) ? root : null; table3d = solid.now();
  if (table3d) { clearTimeout(late); table3d.tableDrawn(whole, skip); table3d.cardsDrawn(whole ? null : root, skip); return; }
  if (!root) { since = 0; return; }
  if (whole && gpuOk()) { const left = (since = since || performance.now()) + HOLD_MS - performance.now(); if (left > 0) { hold(whole, true); clearTimeout(late); late = setTimeout(() => { const now = document.querySelector(".gl-wait"); if (now) hold(now, false); }, left); } }
  solid.ready().then(x => { const now = document.querySelector(".blackjack, .bj-table, .cas-felt"); if (!now) return; if (x) { if (!table3d) deal(now, true); } else if (now.classList.contains("gl-wait")) hold(now, false); }); // 載的時候桌子可能重畫過了：抓現在那張
}
// 別的立體桌子（轉盤）登記壹個：每次重畫完、離開賭場都叫壹次，自己看要不要收
const others = []; export const onTable = fn => others.push(fn);
export const cardsFly = () => !!table3d;
// 贏了：籌碼從莊家那邊噴到桌上，再收進下注圈；big＝黑傑克、五張過關
export const chipWin = (from, to, big) => { if (table3d) table3d.tableWin(from, to, big); };
// 壹枚籌碼從 from 飛到 to（沒給就是下注圈最上面）；c 第幾色，wait 晚幾秒。還沒載好就不演
export function chipFly(from, c, to, wait) {
  const root = from.closest(WHOLE), ring = to || (root && (root.querySelector(".me .blackjack-ring") || root.querySelector(".blackjack-ring")));
  if (table3d && ring) table3d.tableChip(from, ring, c, wait || 0, !to);
}
// 說過的話：這桌最近 20 句左右（新的在上面），每句時間＋誰說的。entries：[{ at, who, text }]（單人的荷官、同桌的荷官和館友、旅客都放這裡）
export function openSayLog(title, entries) {
  const list = (entries || []).slice(-20).reverse(), m = miniLayer(title, list.length ? "最近說過的話，新的在上面。" : "還沒有人說話。");
  m.layer.classList.add("sp-top");
  const clock = ms => new Date(ms).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  if (list.length) m.card.append(h("ul", { class: "bj-saylog" }, list.map(x => h("li", null, h("time", null, clock(x.at)), h("b", null, x.who), h("span", null, x.text)))));
  m.card.append(h("div", { class: "hn-acts" }, btn("關掉", () => m.close(), "primary")));
  m.layer.addEventListener("click", e => { if (e.target === m.layer) m.close(); });
  return m;
}
// 第壹次坐下的玩法卡：id 見 CAS_GAME_INTRO。「怎麼玩」之後在各遊戲自己的頁面
export function gameIntro(id) {
  const t = CAS_GAME_INTRO[id];
  if (!t) return;
  try { if (localStorage.getItem("pm-cas-game-" + id)) return; localStorage.setItem("pm-cas-game-" + id, "1"); } catch (e) { return; }
  noticeCard({ who: t.name + "：", text: t.text, sub: t.sub, ms: 40000 });
}
// 「怎麼玩」：收起來的說明（規則、賠率）。lines＝壹行壹句
export const howTo = (lines, open) => h("details", { class: "bj-how", open: open ? true : null }, h("summary", null, icon("scroll"), " 怎麼玩"), lines.map(l => h("p", null, l)));
