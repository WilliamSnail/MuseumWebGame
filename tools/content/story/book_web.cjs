// 書和書怎麼互相接（翊文 12-18：「以追蹤的線、物件、世界為發想產生書，書裡也會交叉談到其他書談過的物件，一步一步擴展世界」）
//   npm run story:web                     物件 → 講過它的書；最後列「跟別本沒有共同物件」的書
//   npm run story:web -- --week 2026-W52  只看這一週的書：每本接到哪幾本舊書、用哪樣東西接
// 物件用 content/story/registry.json 的 list；書＝每日檔的 books（照上架的週、日）和禁書。章節書、同一條 line 的連載算同一串，不算互相接。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const plain = s => String(s).replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, "$1");
const textOf = v => typeof v === "string" ? (v.includes("<") ? "" : plain(v) + "\n") : v && typeof v === "object" ? Object.entries(v).filter(([k]) => !["id", "clue", "line", "need", "svg"].includes(k)).map(([, x]) => textOf(x)).join("") : "";

// 每日檔的書：{ key, title, line, at, text }
function dayBooks(dir) {
  const out = [];
  for (const w of fs.readdirSync(dir).filter(x => /^\d{4}-W\d{2}$/.test(x)).sort()) for (let d = 1; d <= 7; d++) {
    const f = path.join(dir, w, `d${d}.json`);
    if (!fs.existsSync(f)) continue;
    (JSON.parse(fs.readFileSync(f, "utf8")).books || []).forEach(b => b && out.push({ key: `${w}/${b.id}`, title: b.title, line: b.line || "", at: `${w} d${d}`, text: textOf(b) }));
  }
  return out;
}
const thingsOf = (book, list) => list.filter(t => t.status !== "dropped" && ((t.ext && t.ext.length ? t.ext : t.words) || []).some(w => book.text.includes(w)));
const series = b => b.line ? b.line : b.key;

// 回傳 { things: [{ id, name, books }], books: [{ book, things, links: [{ to, via }] }] }；links 只接到更早、不同串的書
function web(books, list) {
  const rows = books.map(book => ({ book, things: thingsOf(book, list) }));
  rows.forEach((r, i) => {
    r.links = rows.slice(0, i).filter(o => o.book.at < r.book.at && series(o.book) !== series(r.book)).map(o => ({ to: o.book, via: o.things.filter(t => r.things.includes(t)).map(t => t.name) })).filter(l => l.via.length);
  });
  return { books: rows, things: list.filter(t => t.status !== "dropped").map(t => ({ id: t.id, name: t.name, kind: t.kind, status: t.status, books: rows.filter(r => r.things.includes(t)).map(r => r.book) })) };
}
// 劇本的 phenomenon：{ what, things: [registry 的 id，至少兩樣], books: [{ title, side }，至少兩本] }（翊文 12-18：多本書介紹某個現象，現象跟一件或多件展品有關）
const PHENOMENON_FROM = "2027-W01";
function phenomenonErrors(week, script, list) {
  if (!(week >= PHENOMENON_FROM) || !script) return [];
  const p = script.phenomenon;
  if (!p || typeof p !== "object") return ["劇本要寫 phenomenon：{ what, things, books }：這週是哪一個現象、哪幾樣東西有它的痕跡、哪幾本書各講哪一面（docs/規劃/劇情/README.md「書從現象長出來」）"];
  const out = [], ids = new Set(list.map(t => t.id)), things = Array.isArray(p.things) ? p.things : [], books = Array.isArray(p.books) ? p.books : [];
  if (typeof p.what !== "string" || p.what.length < 6) out.push("phenomenon.what 要寫一句：玩家看得到的現象（不是它是什麼）");
  if (new Set(things).size < 2) out.push("phenomenon.things 至少兩樣（registry.json 的 id）");
  things.filter(t => !ids.has(t)).forEach(t => out.push(`phenomenon.things 的「${t}」registry.json 沒有登記`));
  if (books.length < 2 || books.some(b => !b || !b.title || !b.side)) out.push("phenomenon.books 至少兩本，每本寫 title 和 side（這個作者只碰到哪一面）");
  if (new Set(books.map(b => b && b.side)).size < books.length) out.push("phenomenon.books 的 side 重複：每本要講不一樣的一面");
  return out;
}
module.exports = { web, dayBooks, thingsOf, phenomenonErrors, PHENOMENON_FROM };

if (require.main === module) {
  const a = process.argv.slice(2), i = a.indexOf("--week"), week = i >= 0 ? a[i + 1] : "";
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "registry.json"), "utf8")).list;
  const W = web(dayBooks(path.join(ROOT, "content", "weeks")), list);
  if (week) {
    const rows = W.books.filter(r => r.book.at.startsWith(week));
    if (!rows.length) console.log(`${week} 還沒有書`);
    rows.forEach(r => {
      console.log(`${r.book.at}《${r.book.title}》 講到：${r.things.map(t => t.name).join("、") || "（沒有追蹤中的東西）"}`);
      const via = {}; r.links.forEach(l => l.via.forEach(v => { (via[v] = via[v] || []).push(l.to); }));
      Object.entries(via).forEach(([v, bs]) => console.log(`    ${v} ← ${bs.slice(-3).map(b => `《${b.title}》${b.at}`).join("、")}${bs.length > 3 ? ` 等 ${bs.length} 本` : ""}`));
    });
  } else {
    W.things.sort((x, y) => y.books.length - x.books.length).forEach(t => console.log(`${String(t.books.length).padStart(3)} 本　${t.name}（${t.kind}，${t.status}）　${[...new Set(t.books.map(b => b.at.slice(5, 8)))].join(" ")}`));
    const alone = W.books.filter(r => !r.things.length), n = W.books.length;
    console.log(`\n${n} 本書裡，${alone.length} 本沒講到任何追蹤中的東西；${W.books.filter(r => r.links.length).length} 本接得到更早的別串書。`);
    alone.slice(-15).forEach(r => console.log(`  ${r.book.at}《${r.book.title}》`));
  }
}
