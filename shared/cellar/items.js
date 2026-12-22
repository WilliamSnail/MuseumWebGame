// ================================================================
//  地下的道具（決定 0208，翊文 12-22：「單次或多次性的道具…可以讓他連結到每日獎勵獲取的嗎」「照這樣做」）
//  兩種：用掉就沒的（熱可可、小抄、水桶、舊傘），放在原本的背包（P.story.bag，任務獎勵、信箱、館友證都認得）；
//       每天補滿壹次的（針線包、小夜燈），走過那壹層就有，壹天能用壹次（P.cellar.tools 記哪天用過）。
//  只有「你」能用（你推不動東西，剛好給你事做）。壹趟帶 NUM.cellarBoard.item.carry 樣，每種最多存 keep 個。
//  沒有道具也壹定過得了：場景的檢查和程式試走都不帶道具。不能用籌碼買，所以不影響經濟。
//    aim：用的時候要點什麼（mate 壹隻隊友、down 蹲著的隊友、cell 壹格地板、self 不用點）
//    pocketAll(P, today)  現在有什麼；pocketGain(P, id)  拿到壹個（滿了換成還沒滿的，全滿換靈感）；pocketSpend(P, 用掉的, today)
//  規則在 board.js 的 bdAct（k: "item"）。發的地方：每日簽到（signin.js）、活躍積分（story/core.js），都要新的地下打開（NUM.ui.crate）才發。
// ================================================================
import { NUM } from "../core/config.js";
import { STORY_ITEMS, storyState } from "../story/state.js";

export const CELLAR_ITEMS = {
  cocoa: { bag: "dn:熱可可", aim: "mate", art: "cocoa" }, crib: { bag: "dn:小抄", aim: "self", art: "scroll" }, bucket: { bag: "dn:水桶", aim: "cell", art: "bucket" }, umbrella: { bag: "dn:舊傘", aim: "mate", art: "umbrella" },
  sewing: { tool: 1, aim: "down", art: "sewing" }, nightlight: { tool: 2, aim: "cell", art: "nightlight" }, // tool：走過第幾層就有
};
export const POCKET_KINDS = Object.keys(CELLAR_ITEMS).filter(k => CELLAR_ITEMS[k].bag);
export const cellarOpen = () => !!(NUM.ui && NUM.ui.crate);
// 地下走到第幾層，給人看的（館友證、每週榜、管理頁、贈與的門檻）都讀這裡：12-22 大家重新從 B1 開始（決定 0216），看新的那本；「走過 B幾才有」的解鎖看舊的 P.cellar.best
export const cellarDeep = P => { const c = (P && P.cellar) || {}, n = cellarOpen() ? (c.walk || {}).best : c.best; return Math.max(0, Math.floor(+n) || 0); };
export const pocketPick = n => POCKET_KINDS[((n % POCKET_KINDS.length) + POCKET_KINDS.length) % POCKET_KINDS.length]; // 照號碼輪，不擲骰：大家同壹天拿到壹樣的
const pocketBag = P => storyState(P).bag;
// 現在有什麼：[{ id, n 還有幾個, tool, ready 今天還能用嗎 }]
export function pocketAll(P, today) {
  const bag = pocketBag(P), done = (P.cellar && P.cellar.floorsDone) || {}, used = (P.cellar && P.cellar.tools) || {};
  return Object.keys(CELLAR_ITEMS).map(id => { const c = CELLAR_ITEMS[id]; return c.tool ? { id, n: done[c.tool] ? 1 : 0, tool: true, ready: !!done[c.tool] && used[id] !== today } : { id, n: Math.max(0, Math.floor(+bag[c.bag]) || 0), tool: false, ready: +bag[c.bag] > 0 }; }).filter(x => x.n > 0);
}
// 幫你挑帶哪幾樣：每天補滿的先帶（不用白不用），再來是最多的
export const pocketAuto = (P, today) => pocketAll(P, today).filter(x => x.ready).sort((a, b) => (b.tool ? 1 : 0) - (a.tool ? 1 : 0) || b.n - a.n).slice(0, NUM.cellarBoard.item.carry).map(x => x.id);
// 拿到壹個。回傳 { id 真的拿到哪壹樣, insp 全部都滿了換成的靈感 }
export function pocketGain(P, id) {
  const bag = pocketBag(P), keep = NUM.cellarBoard.item.keep, i = Math.max(0, POCKET_KINDS.indexOf(id)), k = POCKET_KINDS.map((x, j) => POCKET_KINDS[(i + j) % POCKET_KINDS.length]).find(x => (+bag[CELLAR_ITEMS[x].bag] || 0) < keep);
  if (!k) { P.insp = (P.insp || 0) + 1; return { id: null, insp: 1 }; } bag[CELLAR_ITEMS[k].bag] = (+bag[CELLAR_ITEMS[k].bag] || 0) + 1; return { id: k, insp: 0 };
}
// 走完壹趟，把用掉的扣掉。used：board.js 的 players[].used
export function pocketSpend(P, used, today) {
  const bag = pocketBag(P); (used || []).forEach(id => { const c = CELLAR_ITEMS[id]; if (!c) return; if (c.tool) { if (P.cellar) { if (!P.cellar.tools) P.cellar.tools = {}; P.cellar.tools[id] = today; } return; } if (+bag[c.bag] > 0) { bag[c.bag]--; if (!bag[c.bag]) delete bag[c.bag]; } });
}
export const pocketName = id => { const c = CELLAR_ITEMS[id]; return c && c.bag ? STORY_ITEMS[c.bag].name : ""; };
