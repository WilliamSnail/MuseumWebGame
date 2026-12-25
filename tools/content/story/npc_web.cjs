// 旅客和旅客之間的關係（翊文 12-25：「有把他們用腳本等等的方法讓劇情能追蹤他們之間的相關嗎」）
//   npm run npc:web                     每組關係一行：互相提到幾次、上次動、下一段、多久沒動
//   npm run npc:web -- --who 小寶        這個人的所有關係，和所有提到他的句子在哪裡（旅客檔、地圖、每日內容、書）
//   npm run npc:web -- --check          只檢查（npm test 會跑）；--date 2027-02-01 假裝是那一天
// 關係寫在 content/story/旅客關係.json，格式看 content/README.md 第十節。日期都從旅客檔的 arc 讀，不在關係檔再抄一次。
// 名字要整個對上才算（「老闆」「警衛」這種短的一半是誤抓）；會撞到別的意思的詞寫在 words.<id>.not。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", ".."), REL = path.join(ROOT, "content", "story", "旅客關係.json"), MAP = path.join(ROOT, "content", "map", "旅客.json");
const KINDS = ["家人", "較勁", "朋友", "鄰居", "單方面"], BUY = ["with", "after", "same", "above"], DAY = /^\d{4}-\d{2}-\d{2}$/;
const STALE = 21, SAME = 7; // 幾天沒動算太久；同一步的兩段最多差幾天
const read = f => JSON.parse(fs.readFileSync(f, "utf8")), list = v => Array.isArray(v) ? v : [];
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const nameOf = n => String(n.name).replace(/（.*?）/g, ""); // 「阿利（理財專員）」找「阿利」
const strings = (v, at = "") => typeof v === "string" ? [{ at, text: v }] : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => strings(x, at ? `${at}.${k}` : k)) : [];

// 一位旅客自己的話：故事線和地圖上的句子照那一段的日期，其他（台詞、閒聊、小傳、地下、送禮，以後加的也算）沒有日期（from 是 ""）
const META = new Set(["id", "name", "kind", "note", "likes", "route", "budget", "stay", "job", "arc", "branch", "__file"]);
function saysOf(n, spot) {
  const c = n.casino || {}, out = strings(Object.assign(Object.fromEntries(Object.entries(n).filter(([k]) => !META.has(k))), { casino: { lines: c.lines } }));
  list(c.about).forEach((a, i) => out.push(...strings(a.say, `about.${i}`).map(s => Object.assign(s, { to: a.who }))));
  list(n.arc).forEach(a => out.push(...strings({ text: a.text, news: a.news, variants: a.variants }, `arc#${a.step}`).map(s => Object.assign(s, { from: a.from }))));
  list((n.branch || {}).steps).forEach(a => out.push(...strings({ text: a.text, news: a.news }, `branch#${a.step}`).map(s => Object.assign(s, { from: a.from }))));
  if (spot) { out.push(...strings({ line: spot.line, night: (spot.night || {}).line }, "地圖")); list(spot.next).forEach((x, i) => out.push(...strings(x.line, `地圖.next.${i}`).map(s => Object.assign(s, { from: x.from || (list(n.arc).find(a => a.step === x.step) || {}).from })))); }
  return out.map(s => Object.assign({ from: "" }, s));
}
const cut = (text, not) => list(not).reduce((s, w) => s.split(w).join("　"), text);
const hits = (text, n, words) => cut(text, ((words || {})[n.id] || {}).not).includes(nameOf(n));

// 全部算好：{ rows: 每組關係, errors, warns }。today 之前（含）的段才算走到
function web({ npcs, rel, map = { people: [] }, today }) {
  const errors = [], warns = [], by = new Map(npcs.map(n => [n.id, n])), words = rel.words || {}, seen = new Set(), E = (g, t) => errors.push(`旅客關係「${g}」：${t}`);
  const says = new Map(npcs.map(n => [n.id, saysOf(n, list(map.people).find(p => p.id === n.id))]));
  const ok = [];
  for (const g of list(rel.list)) {
    const id = g && g.id; if (!id || seen.has(id)) { E(id || "？", "id 沒寫或重複"); continue; } seen.add(id);
    const who = list(g.who), lost = who.filter(w => !by.has(w)); if (who.length < 2 || new Set(who).size < who.length) { E(id, "who 要寫兩位以上、不重複"); continue; } if (lost.length) { E(id, `沒有這位旅客：${lost.join("、")}`); continue; }
    if (!KINDS.includes(g.kind)) E(id, `kind 只能是 ${KINDS.join("、")}`); if (g.kind === "單方面" && who.length !== 2) E(id, "單方面只能寫兩位，第一位提到第二位"); if (!g.what) E(id, "what 要寫一句話"); if (!DAY.test(g.from || "")) E(id, "from 要寫哪一天開始（年-月-日）");
    Object.keys(g.buy || {}).filter(k => !BUY.includes(k)).forEach(k => E(id, `buy 沒有「${k}」，只有 ${BUY.join("、")}`));
    ok.push(g);
  }
  // 台詞裡寫到另一位，關係檔要有這一組
  const pair = (a, b) => ok.some(g => g.who.includes(a) && g.who.includes(b));
  for (const n of npcs) for (const o of npcs) if (n !== o && !pair(n.id, o.id)) { const s = says.get(n.id).find(x => x.to === o.id || hits(x.text, o, words)); if (s) errors.push(`${nameOf(n)}的話寫到${nameOf(o)}（${n.id} 的 ${s.at}：${s.text}），content/story/旅客關係.json 沒有這一組`); }
  const rows = ok.map(g => {
    const count = {}; // count["a>b"]：a 的話提到 b 幾句。calls：這一組裡怎麼叫他（「姑姑」）
    for (const a of g.who) for (const b of g.who) if (a !== b) count[`${a}>${b}`] = says.get(a).filter(s => s.to === b || hits(s.text, by.get(b), words) || list((g.calls || {})[b]).some(w => s.text.includes(w))).length;
    (g.kind === "單方面" ? g.who.slice(0, 1) : g.who).forEach(a => { if (!g.who.some(b => count[`${a}>${b}`] > 0)) warns.push(`旅客關係「${g.id}」：${nameOf(by.get(a))}從來沒有提過對方`); });
    // 還不知道的事
    list(g.knows).forEach(k => {
      if (!k || !by.has(k.who) || !k.what || !list(k.words).length || !(k.until === null || DAY.test(k.until || ""))) { E(g.id, "knows 要寫 who、what、words，until 寫哪一天知道（還沒定就寫 null）"); return; }
      const yet = d => k.until === null || d < k.until; says.get(k.who).filter(s => yet(s.from || today)).forEach(s => { const w = k.words.find(x => s.text.includes(x)); if (w) E(g.id, `${nameOf(by.get(k.who))}${k.until ? ` ${k.until} 以前` : ""}還不知道「${k.what}」，可是 ${s.at} 寫了「${w}」：${s.text}`); });
    });
    // 走到哪：每一步指到誰的第幾段，日期從那一段讀
    const steps = list(g.steps).map((s, i) => { const refs = list(s && s.at).map(r => { const [id, no] = String(r).split("#"), a = g.who.includes(id) && list(by.get(id).arc).find(x => x.step === +no); if (!a) E(g.id, `第 ${i + 1} 步的「${r}」找不到（寫法 v-xxx#2，要是這一組的人）`); return a ? { ref: r, from: a.from } : null; }).filter(Boolean).sort((a, b) => (a.from < b.from ? -1 : 1)); if (!list(s && s.at).length) E(g.id, `第 ${i + 1} 步沒有寫 at`); return refs; }).filter(l => l.length);
    steps.forEach((l, i) => {
      const first = l[0], last = l[l.length - 1], before = i ? steps[i - 1][steps[i - 1].length - 1] : null;
      if (gap(first.from, last.from) > SAME) E(g.id, `第 ${i + 1} 步兩邊對不上：${first.ref} 是 ${first.from}，${last.ref} 要到 ${last.from}`);
      if (before && first.from < before.from) E(g.id, `第 ${i + 1} 步的 ${first.ref}（${first.from}）比前一步的 ${before.ref}（${before.from}）還早`);
    });
    const days = steps.flat().map(r => r.from), done = days.filter(d => d <= today).concat(g.from <= today ? [g.from] : []).sort(), next = steps.flat().filter(r => r.from > today).sort((a, b) => (a.from < b.from ? -1 : 1))[0] || null, last = done[done.length - 1] || null;
    return { id: g.id, who: g.who, names: g.who.map(w => nameOf(by.get(w))), kind: g.kind, what: g.what, count, last, next, steps: steps.flat(), idle: last ? gap(last, today) : null };
  });
  return { rows, errors, warns };
}
// 每日排程要看的：這週走到的（week，今天以前的也列，{ row, step }）、太久沒動的（stale，最久的先，最多 3 組）
function forPlan(rows, monday, sunday) {
  return { week: rows.flatMap(r => r.steps.filter(s => s.from >= monday && s.from <= sunday).map(step => ({ row: r, step }))).sort((a, b) => (a.step.from < b.step.from ? -1 : 1)), stale: rows.filter(r => r.idle > STALE && !(r.next && r.next.from <= sunday)).sort((a, b) => b.idle - a.idle).slice(0, 3) };
}
function gather(today) {
  const { readNpc } = require("../../check/npc_check.cjs");
  return { npcs: readNpc().npcs, rel: read(REL), map: read(MAP), today: today || require("../../../test/load_shared.cjs").load().todayStr() };
}
const line = r => { const c = Object.entries(r.count).map(([k, n]) => { const [a, b] = k.split(">").map(id => r.names[r.who.indexOf(id)]); return `${a}→${b} ${n}`; }).join("、"); return `${r.names.join("、")}（${r.kind}）${r.what}\n    提到：${c}\n    上次動 ${r.last || "還沒開始"}${r.idle > 0 ? `（${r.idle} 天前）` : ""}　下一段 ${r.next ? `${r.next.from} ${r.next.ref}` : "還沒排"}`; };
// 每日內容、書、地圖：提到他的句子
function mentions(n, words, dir = path.join(ROOT, "content")) {
  const skip = new Set([REL, path.join(dir, "story", "帳本.json"), path.join(dir, "npc", n.id + ".json")]), out = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const f = path.join(d, e.name); if (e.isDirectory()) return walk(f); if (!e.name.endsWith(".json") || skip.has(f)) return; const raw = fs.readFileSync(f, "utf8"); if (!raw.includes(nameOf(n)) && !raw.includes(`"${n.id}"`)) return; strings(JSON.parse(raw)).forEach(s => { if (hits(s.text, n, words) || s.text === n.id) out.push({ file: path.relative(ROOT, f).split(path.sep).join("/"), at: s.at, text: s.text }); }); });
  walk(dir); return out;
}
module.exports = { web, forPlan, gather, mentions, saysOf, nameOf };

if (require.main === module) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : ""; }, who = opt("--who"), D = gather(opt("--date")), W = web(D);
  if (who) {
    const n = D.npcs.find(x => x.id === who || nameOf(x) === who || x.name === who); if (!n) { console.log(`沒有「${who}」這位旅客`); process.exit(1); }
    const mine = W.rows.filter(r => r.who.includes(n.id)), said = mentions(n, D.rel.words); console.log(mine.length ? mine.map(line).join("\n") : `${n.name}還沒有寫進關係檔`);
    console.log(`\n提到${nameOf(n)}的地方：${said.length} 處`); said.forEach(s => console.log(`  ${s.file}　${s.at}　${s.text === n.id ? "（指到他）" : s.text.replace(/\s+/g, " ").slice(0, 60)}`));
  } else {
    if (!a.includes("--check")) console.log(W.rows.map(line).join("\n"));
    W.warns.forEach(x => console.log("⚠ " + x)); W.errors.forEach(x => console.log("✗ " + x));
    console.log(W.errors.length ? `旅客關係：${W.errors.length} 個問題` : `旅客關係：${W.rows.length} 組，都過了（${W.warns.length} 個警告）`);
  }
  if (W.errors.length) process.exitCode = 1;
}
