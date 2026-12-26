// 公佈欄說的每一句，玩家在遊戲裡哪裡看得到（翊文 12-26：公佈欄說封面多了號碼，圖書館那本卻沒變）。
// 每天的檔多一格 boardSee：照 board 的句子順序一句一個。day:check --strict 會查（day_check.cjs）。
//   "add:房間id"　"show"　"cellar"　"casino"　"event"　"book:今天的書id"　"mark:固定的書id"　"story:原因"（沒叫人去看東西的那句）
const { asList, isObj } = require("./day_lib.cjs");
const FROM = "2026-12-26"; // 這天起才查，以前的不補
const CHANGED = /多了|多出|少了|不見|變了|變成|換了|換成|搬走|搬到/;

// board 拆成句子：換行、。！？ 斷句（引號裡的不斷）
function sentences(board) {
  const out = []; let cur = "", depth = 0;
  for (const c of String(board || "")) {
    if (c === "「" || c === "『") depth++; if (c === "」" || c === "』") depth = Math.max(0, depth - 1);
    if (c === "\n") depth = 0;
    else cur += c;
    if (c === "\n" || (!depth && "。！？".includes(c))) { if (cur.trim()) out.push(cur.trim()); cur = ""; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
// 圖書館固定的書（禁書、續集、館藏章節）
const fixedBooks = G => [...asList(G.FORBIDDEN_BOOKS), ...asList(G.BOOK_SEQUELS), ...asList(G.MORE_CHAPTERS)].map(b => Object.assign({}, b, { id: String(b.id) }));

// 這天的 boardSee 有沒有問題。回傳要印的句子
function boardSeeErrors(date, day, wk, G) {
  if (date < FROM || !isObj(day) || typeof day.board !== "string") return [];
  const S = sentences(day.board), see = day.boardSee, books = fixedBooks(G), E = [];
  if (!Array.isArray(see) || see.length !== S.length) return [`boardSee 要照公佈欄的順序一句一個：公佈欄 ${S.length} 句（${S.map(s => s.slice(0, 8)).join("／")}），boardSee ${Array.isArray(see) ? see.length + " 個" : "沒寫"}`];
  S.forEach((s, i) => {
    const v = String(see[i]), cut = v.indexOf(":"), kind = cut < 0 ? v : v.slice(0, cut), id = cut < 0 ? "" : v.slice(cut + 1), at = `boardSee 第 ${i + 1} 個「${v}」（${s.slice(0, 12)}…）`, changed = CHANGED.test(s);
    const named = changed && books.find(b => s.includes(`《${b.title}》`));
    if (named && v !== `mark:${named.id}`) return E.push(`${at}：公佈欄說《${named.title}》變了，要寫 mark:${named.id}，那本書也要有 mark（shared/core/systems_text.js），玩家翻得到才算`);
    const has = {
      mark: () => books.some(b => b.id === id && isObj(b.mark) && b.mark.from <= date && b.mark.line),
      add: () => asList(day.adds).some(r => r && r.id === id),
      show: () => isObj(day.show),
      cellar: () => isObj(day.cellarScene),
      casino: () => isObj(day.casino) || isObj(wk && wk.casino),
      event: () => asList(day.events).length + asList(wk && wk.events).length > 0,
      book: () => asList(day.books).some(b => b && b.id === id),
      story: () => [...id.trim()].length >= 4,
    }[kind];
    if (!has) return E.push(`${at}：不認得。能寫 add:房間id、show、cellar、casino、event、book:書id、mark:固定的書id、story:原因`);
    if (kind === "book" && changed) return E.push(`${at}：句子說某樣東西變了，只在今天的書裡提到不算看得到：要對到那樣東西自己（房間、特展、地下、書的 mark），做不到就改句子`);
    if (!has()) E.push(`${at}：${kind === "story" ? "story: 後面要寫為什麼不用看得到" : kind === "mark" ? "這本固定的書沒有 mark，或日期還沒到" : "今天沒有這樣東西"}`);
  });
  return E;
}
module.exports = { FROM, sentences, fixedBooks, boardSeeErrors };
