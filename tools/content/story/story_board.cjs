// 線的總表：一條線一行，看得到玩家最後一次看到哪一句、下一次在哪、什麼時候收。
//   npm run story:board                 全部列出來
//   npm run story:board -- --strict     收線週各處對不上就 exit 1（npm test 用）
//   npm run story:board -- --world      （加 --full 揭露印全文）世界觀累積清單：每週玩家多知道了什麼（多知道、翻掉哪句、看懂、揭露），一週一段
//   npm run story:board -- --warn       day:check 用：斷線、空太久、收線後沒寫之後（LINE_FROM 起 exit 1）；太久沒出現、過期沒收只提醒
// 清單用 content/story/registry.json；收線週以 mysteries.closeBy 為準。不產生要進 git 的檔。
"use strict";
const fs = require("fs"), path = require("path");
const { load } = require("./player_text.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const QUIET_WEEKS = 3; // 在用的線超過這麼多週沒出現就提醒
const BROKEN_WEEKS = 2; // 劇本裡沒排下一次、又這麼多週沒出現：斷線（12-11 翊文：「蓋著白布的小神像」三週沒出現也沒人提醒）
const GAP_WEEKS = 3; // 在用的線，這次和下次出現最多隔這麼多週，再久玩家會以為斷了（12-18 翊文：「不要有讓玩家看起來沒有連貫的部分」）
const LINE_FROM = "2026-12-21"; // 這天起斷線、空太久、收線後沒寫之後會擋 day:check；之前只提醒（給延伸劇情世界補 registry 的 back、after）
const AFTER_FROM = "2026-W49"; // 這週以後收線的人和地方，要寫之後館裡怎麼反應（12-18：警衛被請進去後六週沒人提）
// ISO 週換成連續的號碼（有 53 週的年也不會跟隔年第一週撞在一起）
const weekNo = w => { const m = /^(\d{4})-W(\d{2})$/.exec(w || ""); if (!m) return null; const jan4 = Date.UTC(+m[1], 0, 4), mon = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 864e5; return Math.round((mon + (+m[2] - 1) * 6048e5) / 6048e5); };

function board({ rows, registry, today, nowWeek }) {
  const lines = [], warnings = [], breaks = [];
  for (const s of registry.list) {
    if (s.status === "dropped") continue;
    const words = (s.ext && s.ext.length ? s.ext : s.words) || [];
    const hit = rows.filter(r => words.some(w => r.text.includes(w)));
    const seen = hit.filter(r => r.live && weekNo(r.week) !== null);
    const last = seen.sort((a, b) => (a.week + a.day).localeCompare(b.week + b.day)).pop() || null;
    const next = hit.find(r => !r.live) || null;
    const quiet = last ? weekNo(nowWeek) - weekNo(last.week) : null;
    // back：劇本以外已經排好的回來（像《有人》還沒寫進帳本劇本），[{ week, what }]
    const backs = (Array.isArray(s.back) ? s.back : []).filter(b => b && weekNo(b.week) !== null && b.week >= nowWeek);
    const nextWeek = [next && next.week, ...backs.map(b => b.week)].filter(Boolean).sort()[0] || null;
    lines.push({ id: s.id, name: s.name, status: s.status, payoff: s.payoff, last, next, quiet });
    if (s.status !== "paid" && !nextWeek && quiet !== null && quiet >= BROKEN_WEEKS) breaks.push(`${s.id}：斷線，${quiet} 週沒出現（最後一次 ${last.week} d${last.day}），劇本裡也沒排下一次：排進之後的劇本或 registry 的 back，或改 paid／dropped 寫原因`);
    else if (s.status !== "paid" && !/^不收/.test(String(s.payoff || "")) && last && nextWeek && weekNo(nextWeek) - weekNo(last.week) > GAP_WEEKS) breaks.push(`${s.id}：空太久，${last.week} 之後要到 ${nextWeek} 才再出現：中間排一處（接到別條線），寫進劇本或 registry 的 back`);
    else if (s.status !== "paid" && quiet !== null && quiet > QUIET_WEEKS) warnings.push(`${s.id}：${quiet} 週沒出現了（最後一次 ${last.week} d${last.day}）`);
    if (s.status === "live" && !last) warnings.push(`${s.id}：標成在用，但玩家還沒看過`);
    if (s.status === "paid" && (s.kind === "人" || s.kind === "地方") && String(s.payoff || "").slice(0, 8) >= AFTER_FROM && !String(s.after || "").trim()) breaks.push(`${s.id}：收線了，之後館裡怎麼反應沒寫：registry 的 after 寫哪幾天提、接到哪條線；真的不用再提寫「不用再提：原因」`);
  }
  return { lines, warnings, breaks };
}
// 世界觀累積清單（12-11 翊文：每週的那件事分散在各週劇本裡，W51 以前也沒寫；劇情審查第一輪：要看得出「現在」和哪條謎）。一週一段：
//   多知道、翻掉的想法：藍圖 main.core.arc 的「多知道」「翻掉的想法」（是想法）；藍圖沒寫才用劇本 script.new.fact；都沒有印「（沒寫）」
//   讓這句變意思：劇本 script.new.flips（照抄玩家讀過的原句，read_check 會查），跟「翻掉的想法」分開印
//   謎：extend.closes、arc 的「收」、revealBeats 的 mystery、看懂的 id（u-m-xxx），用玩家看得到的問句（mysteries.q）標
//   看懂：那週 dN 的 understand（玩家真的讀到的那句）；揭露：revealBeats 標 revealed 的 detail（線索原文，預設只印開頭）
// 從第一個有內容的週排到最後一個，中間沒寫的週也印，不會整週消失。只讀帳本和週包，不寫檔。
const arcWeek = (label, nowWeek) => { const m = /W(\d{2})/.exec(label || ""); if (!m) return ""; const y = +String(nowWeek).slice(0, 4), n = +m[1], ny = +String(nowWeek).slice(6); return `${n >= 40 && ny < 40 ? y - 1 : n < 40 && ny >= 40 ? y + 1 : y}-W${m[1]}`; };
const MID = /m-[a-z]+/g;
function worldLog({ ledger, lib, nowWeek }) {
  const weeks = new Map(), at = w => { if (!weeks.has(w)) weeks.set(w, { week: w, knew: "", flips: "", quote: "", closes: new Set(), touches: new Set(), understand: [], reveals: [] }); return weeks.get(w); };
  const qOf = new Map((((ledger.mysteries || {}).list) || []).map(m => [m.id, m.q])), done = new Set((((ledger.mysteries || {}).list) || []).filter(m => m.status === "closed").map(m => m.id));
  const arcs = (((ledger.sideArcs || {}).list) || []).filter(a => a && !a.stop);
  for (const [w, x] of Object.entries((ledger.extend && ledger.extend.weeks) || {})) {
    const n = x && x.script && x.script.new; if (n && n.fact) Object.assign(at(w), { knew: n.fact, quote: n.flips || "", fromScript: true });
    ((x && x.closes) || []).forEach(id => at(w).closes.add(id));
  }
  for (const a of ((ledger.main && ledger.main.core && ledger.main.core.arc && ledger.main.core.arc.weeks) || [])) {
    const w = arcWeek(a.week, nowWeek), e = w && at(w); if (!e) continue;
    if (a["多知道"] && (!e.knew || e.fromScript)) Object.assign(e, { knew: a["多知道"], fromScript: false }); if (a["翻掉的想法"]) e.flips = a["翻掉的想法"];
    (String(a["收"] || "").match(MID) || []).forEach(id => e.closes.add(id));
  }
  for (const [w, x] of Object.entries((lib && lib.weeks) || {})) for (const [n, d] of Object.entries(x.days || {})) for (const u of ((d && d.understand) || [])) if (u && u.text) {
    const mid = (/^u-(m-[a-z]+)$/.exec(u.id || "") || [])[1] || "";
    at(w).understand.push({ day: +n, text: u.text, mystery: mid }); if (mid) at(w).touches.add(mid);
  }
  for (const b of ((ledger.revealBeats || {}).list || [])) if (b && b.status === "revealed" && b.detail) { at(b.week).reveals.push({ text: b.detail, mystery: b.mystery || "" }); if (b.mystery) at(b.week).touches.add(b.mystery); }
  const all = [...weeks.values()].filter(e => /^\d{4}-W\d{2}$/.test(e.week)).sort((a, b) => a.week.localeCompare(b.week));
  const filled = all.filter(e => e.knew || e.understand.length || e.reveals.length || e.closes.size);
  if (!filled.length) return [];
  // 中間沒有任何東西的週也要列（標「沒寫」），從第一個到最後一個
  const libWeeks = Object.keys((lib && lib.weeks) || {}).filter(w => /^\d{4}-W\d{2}$/.test(w));
  const first = [filled[0].week].concat(libWeeks).sort()[0], last = filled[filled.length - 1].week, out = [];
  const known = new Map(all.map(e => [e.week, e]));
  for (const w of [...new Set(all.map(e => e.week).concat(libWeeks))].sort()) if (w >= first && w <= last) out.push(known.get(w) || at(w));
  const name = id => ({ id, q: qOf.get(id) || "", closed: done.has(id) });
  const arcNote = new Map(((ledger.main && ledger.main.core && ledger.main.core.arc && ledger.main.core.arc.weeks) || []).map(a => [arcWeek(a.week, nowWeek), (String(a["收"] || "").match(/[（(]([^）)]+)[）)]/) || [])[1] || ""]));
  return out.map(e => ({ week: e.week, live: e.week <= nowWeek, arcs: arcs.filter(a => a.plan && a.plan[e.week]).map(a => a.name), note: arcNote.get(e.week) || "", knew: e.knew, flips: e.flips, quote: e.quote, closes: [...e.closes].map(name), touches: [...e.touches].filter(id => !e.closes.has(id)).map(name), understand: e.understand, reveals: e.reveals }));
}
// 清單的文字（--world；full 才把揭露全印）。relics：帳本 main.core.relics.line，最後一件印在結尾
function worldText(world, { full = false, relics = [], nowWeek } = {}) {
  const L = [], short = (t, n = 20) => (t.length > n ? t.slice(0, n) + "…" : t);
  const tag = list => list.map(m => `${m.id}「${m.q || "?"}」${m.closed ? "" : "（預定）"}`).join("、");
  const shut = list => { const a = list.filter(m => m.closed).map(m => m.id), b = list.filter(m => !m.closed).map(m => m.id); return `${a.length ? `　收：${a.join("、")}` : ""}${b.length ? `　預定收：${b.join("、")}` : ""}`; };
  const live = world.filter(e => e.live), next = world.find(e => !e.live);
  L.push(`【玩家目前知道的】（到 ${nowWeek}）`);
  live.forEach(e => L.push(`  ${e.week}　${e.knew || (e.understand.length ? `（沒寫多知道；看懂：${short(e.understand[e.understand.length - 1].text, 30)}）` : "（沒寫多知道）")}${shut(e.closes)}`));
  if (next) L.push(`【下一週要多知道的】${next.week}　${next.knew || "（沒寫）"}`);
  L.push("", "【每週】");
  world.forEach(e => {
    L.push(`${e.week}${e.live ? "" : "［排好，還沒上線］"}${e.closes.length ? `　收 ${tag(e.closes)}` : ""}${e.touches.length ? `　碰到 ${tag(e.touches)}` : ""}${e.arcs.length ? `　支線 ${e.arcs.join("、")}` : ""}`);
    L.push(`  多知道：${e.knew || "（沒寫）"}${e.flips ? `（翻掉：${e.flips}）` : ""}`);
    if (e.quote) L.push(`  讓這句變意思：「${e.quote}」`);
    e.understand.forEach(u => L.push(`  看懂 d${u.day}${u.mystery ? `（${u.mystery}）` : ""}：${u.text}`));
    if (e.reveals.length) {
      if (full) e.reveals.forEach(x => L.push(`  揭露${x.mystery ? `（${x.mystery}）` : ""}：${x.text}`));
      else L.push(`  揭露 ${e.reveals.length} 則：${e.reveals.map(x => `${x.mystery ? x.mystery + " " : ""}${short(x.text)}`).join("／")}（--full 看全文）`);
    }
  });
  const end = world.length ? world[world.length - 1].week : "", r = relics.length ? relics[relics.length - 1] : null;
  const notes = world.filter(e => e.note).map(e => `${e.week} ${e.note}`);
  L.push("", `【之後】藍圖和劇本排到 ${end || "—"}，之後還沒排${notes.length ? `；要注意：${notes.join("、")}` : ""}${r ? `；信仰線排到 ${r.week}〈${r.title}〉（${r.step}）` : ""}`);
  return L;
}
// 謎（帳本 mysteries）：沒收的都列，過了收線週要看得出來
function mysteryLines(ledger, nowWeek) {
  const lines = ((ledger.mysteries || {}).list || []).filter(m => m.status !== "closed").map(m => ({ id: m.id, q: m.q, closeBy: m.closeBy, late: m.closeBy < nowWeek }));
  return { lines, warnings: lines.filter(m => m.late).map(m => `${m.id}：收線週 ${m.closeBy} 過了，還沒標收`) };
}
// 支線（帳本 sideArcs）：沒停掉的，要在這週或之後排得到一步
function arcLines(ledger, nowWeek) {
  const lines = [], warnings = [];
  for (const a of ((ledger.sideArcs || {}).list || [])) {
    if (a.stop) continue;
    const next = Object.keys(a.plan || {}).sort().find(w => w >= nowWeek) || null;
    lines.push({ id: a.id, name: a.name, next, what: next ? a.plan[next] : "" });
    if (!next) warnings.push(`${a.id}：支線沒有排下一步（排進 sideArcs 的 plan，或寫 stop 和原因）`);
  }
  return { lines, warnings };
}
// 大謎一週最多收一條（決定 0195）；W50 以前照舊
const ONE_PER_WEEK_FROM = "2026-W51";
// 同一個謎，各處寫的收線週要一樣；一週也只能收一個
function closeIssues(ledger) {
  const errors = [], closeBy = new Map((ledger.mysteries.list || []).map(m => [m.id, m.closeBy]));
  ((ledger.extend.collect || {}).rows || []).forEach(r => {
    if (r.kind !== "謎" || !closeBy.has(r.under)) return;
    if (r.week !== closeBy.get(r.under)) errors.push(`${r.under}：mysteries.closeBy 是 ${closeBy.get(r.under)}，extend.collect 寫 ${r.week}（以 closeBy 為準，把另一處改掉）`);
  });
  const byWeek = new Map();
  for (const [id, w] of closeBy) if (w >= ONE_PER_WEEK_FROM) byWeek.set(w, [...(byWeek.get(w) || []), id]);
  for (const [w, ids] of byWeek) if (ids.length > 1) errors.push(`${w}：一週收了 ${ids.length} 個大謎（${ids.join("、")}），最多一個（決定 0195），改 mysteries.closeBy`);
  return errors;
}

function checkAll(o = {}) {
  const t = load(o);
  const registry = o.registry || JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "registry.json"), "utf8"));
  const r = board({ rows: t.rows, registry, today: t.today, nowWeek: t.G.isoWeek(t.today) });
  const a = arcLines(t.ledger, t.G.isoWeek(t.today));
  const m = mysteryLines(t.ledger, t.G.isoWeek(t.today));
  const lib = o.lib || t.G.storyLibrary(require("../day/week_check.cjs").readWeeks().files);
  const world = worldLog({ ledger: t.ledger, lib, nowWeek: t.G.isoWeek(t.today) });
  const on = t.today >= LINE_FROM;
  return { ...r, world, arcs: a.lines, mysteries: m.lines, warnings: r.warnings.concat(on ? [] : r.breaks, a.warnings, m.warnings), lineErrors: on ? r.breaks : [], errors: closeIssues(t.ledger) };
}

module.exports = { board, worldLog, worldText, arcLines, mysteryLines, closeIssues, checkAll, QUIET_WEEKS, BROKEN_WEEKS, GAP_WEEKS, LINE_FROM, AFTER_FROM };

if (require.main === module) {
  const r = checkAll();
  const cut = s => (s.length > 36 ? s.slice(0, 36) + "…" : s);
  const at = x => (x ? `${x.week} ${x.day ? "d" + x.day : ""} ${x.where}「${cut(x.text)}」` : "—");
  if (process.argv.includes("--world")) {
    const t = require("./player_text.cjs").load({}), relics = (((t.ledger.main || {}).core || {}).relics || {}).line || [];
    worldText(r.world, { full: process.argv.includes("--full"), relics, nowWeek: t.G.isoWeek(t.today) }).forEach(x => console.log(x));
    process.exit(0);
  }
  if (!process.argv.includes("--strict") && !process.argv.includes("--warn")) {
    r.lines.sort((a, b) => (b.quiet === null ? 99 : b.quiet) - (a.quiet === null ? 99 : a.quiet))
      .forEach(l => console.log(`${l.name}（${l.id}）${l.status}　收：${l.payoff || "—"}\n  最後看到：${at(l.last)}${l.quiet ? `（${l.quiet} 週前）` : ""}\n  下一次：${l.next ? at(l.next) + "［未上線］" : "劇本裡沒有"}`));
    r.mysteries.sort((a, b) => a.closeBy.localeCompare(b.closeBy)).forEach(m => console.log(`謎 ${m.id}「${m.q}」收：${m.closeBy}${m.late ? "（過期沒標收）" : ""}`));
    r.arcs.forEach(a => console.log(`支線 ${a.name}（${a.id}）下一步：${a.next ? a.next + "　" + a.what : "沒排"}`));
    console.log("");
  }
  r.warnings.forEach(x => console.log("警告 " + x));
  r.errors.forEach(x => console.log("✗ " + x));
  if (process.argv.includes("--warn")) r.lineErrors.forEach(x => console.log("✗ " + x));
  console.log(r.errors.length ? `線的總表：${r.errors.length} 處沒過` : `線的總表：${r.lines.length} 條線，收線週沒有打架，${r.warnings.length} 個提醒`);
  if (process.argv.includes("--strict")) process.exit(r.errors.length ? 1 : 0);
  if (process.argv.includes("--warn")) process.exit(r.lineErrors.length ? 1 : 0);
}
