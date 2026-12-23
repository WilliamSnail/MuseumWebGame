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

// 遊戲清單：games＝[{ id, name, ic }]；cur＝現在哪個；go(id)。只有壹個遊戲就不畫（回 null）
export function gameNav(games, cur, go, busy) {
  if (!games || games.length < 2) return null;
  return h("nav", { class: "bj-nav", "aria-label": "選遊戲" }, games.map(g => {
    const b = h("button", { type: "button", class: "bj-g" + (g.id === cur ? " on" : ""), "aria-pressed": String(g.id === cur), disabled: busy ? true : null }, icon(g.ic), h("span", { class: "bj-g-t" }, g.name));
    tipOn(b, CAS_TIPS["g_" + g.id]); b.addEventListener("click", () => go(g.id)); // 先接說明牌、再接點擊（手機長按顯示說明那壹下不算點擊）
    return b;
  }));
}
// 立體的發牌（three.js 很大，看到牌桌才載）：桌子每次重畫完叫壹次，多出來的牌會飛進來、暗牌會掀開。root 沒有就是離開牌桌了
// 單人 21 點（.blackjack）整張桌子都是立體的（blackjack_table_3d.js）；德州、同桌只有牌會飛（casino_cards_3d.js）
let cards3d = null, table3d = null, asked = false;
export function flyCards(root, skip) {
  const whole = root && root.classList.contains("blackjack") ? root : null;
  if (table3d) { table3d.tableDrawn(whole, skip); cards3d(whole ? null : root, skip); return; }
  if (!root || asked) return; asked = true;
  Promise.all([import("./casino_cards_3d.js"), import("./blackjack_table_3d.js"), import("../../fx/gl_stage.js")]).then(([a, b, c]) => { cards3d = a.cardsDrawn; table3d = c.webglOk() ? b : { tableDrawn() {}, tableChip() {}, tableWin() {} }; const now = document.querySelector(".blackjack, .bj-table, .cas-felt"); if (now) flyCards(now, true); }, () => { asked = false; }); // 載的時候桌子可能重畫過了：抓現在那張
}
export const cardsFly = () => !!table3d;
// 贏了：籌碼從莊家那邊噴到桌上，再收進下注圈；big＝黑傑克、五張過關
export const chipWin = (from, to, big) => { if (table3d) table3d.tableWin(from, to, big); };
// 壹枚籌碼從 from 飛到 to（沒給就是下注圈最上面）；c 第幾色，wait 晚幾秒。還沒載好就不演
export function chipFly(from, c, to, wait) {
  const root = from.closest(".blackjack"), ring = to || (root && root.querySelector(".blackjack-ring"));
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
