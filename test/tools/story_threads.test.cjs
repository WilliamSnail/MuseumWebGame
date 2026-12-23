// 追梗（tools/content/story/thread_check.cjs，12-11）：每一種「梗沒追到、看懂拿不到」都抓得到，對的資料不誤報；真資料跑得起來
const assert = require("assert");
const { threadIssues } = require("../../tools/content/story/thread_check.cjs");
const G = require("../load_shared.cjs").load();
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

// 假的兩週：W52 d1（週一 12-21）、d3（週三 12-23）；W53 d1（12-28）
const day = (date, o = {}) => ({ date, ...o });
const libOf = weeks => ({ weeks });
const base = () => ({
  "2026-W52": { days: {
    1: day("2026-12-21", { books: [{ title: "躺平經", clue: "c-book-a" }], adds: [{ id: "r1", clue: "c-room-a" }] }),
    3: day("2026-12-23", { show: { works: [{ id: "w1", clue: "c-work-a" }] }, understand: [{ id: "u-m-x", need: ["c-book-a", "c-room-a", "c-work-a"] }] }),
  } },
});
const ledgerOf = (o = {}) => ({ mysteries: { list: [{ id: "m-x", status: "closed", closeBy: "2026-W52" }] }, revealBeats: { list: [] }, ...o });
const run = (o = {}) => threadIssues({ lib: libOf(o.weeks || base()), ledger: o.ledger || ledgerOf(), registry: o.registry || { list: [] }, fixedIds: ["book1"], today: o.today || "2026-12-24", isoWeek: G.isoWeek, from: "2026-W52" });

T("對的資料：同一週的房間和特展、書、u-<謎>，都不誤報", () => {
  const r = run();
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.counts.clues, 3); assert.strictEqual(r.counts.owned, 3);
});
T("看懂拿不到：要的線索是上一週的房間或特展（過週就拿不到）", () => {
  const w = base();
  w["2026-W53"] = { days: { 1: day("2026-12-28", { understand: [{ id: "u-late", need: ["c-room-a", "c-book-a"] }] }) } };
  const r = run({ weeks: w, today: "2026-12-29" });
  assert.ok(r.errors.some(x => x.includes("u-late") && x.includes("c-room-a")), r.errors.join("\n"));
  assert.ok(!r.errors.some(x => x.includes("c-book-a") && x.includes("拿不到")), "書永遠拿得到");
});
T("線索沒主：沒看懂、不在 revealBeats、registry 沒寫", () => {
  const w = base(); w["2026-W52"].days[1].books.push({ title: "另壹本", clue: "c-lonely" });
  const r = run({ weeks: w });
  assert.ok(r.errors.some(x => x.includes("c-lonely") && x.includes("沒有主")));
  const viaReg = run({ weeks: w, registry: { list: [{ id: "lonely", clues: ["c-lonely"] }] } });
  assert.ok(!viaReg.errors.some(x => x.includes("c-lonely")), "registry 寫了 clues 就算有主");
  const viaBeat = run({ weeks: w, ledger: ledgerOf({ revealBeats: { list: [{ clues: ["c-lonely"] }] } }) });
  assert.ok(!viaBeat.errors.some(x => x.includes("c-lonely")), "revealBeats 用到也算有主");
});
T("謎收線沒有看懂：closed 或 closeBy 過了", () => {
  const w = base(); delete w["2026-W52"].days[3].understand;
  w["2026-W52"].days[3].show.works[0].clue = "c-work-a";
  const reg = { list: [{ id: "a", clues: ["c-book-a", "c-room-a", "c-work-a"] }] };
  const r = run({ weeks: w, registry: reg });
  assert.ok(r.errors.some(x => x.includes("m-x") && x.includes("沒有看懂")), r.errors.join("\n"));
  const late = run({ weeks: w, registry: reg, today: "2026-12-28", ledger: ledgerOf({ mysteries: { list: [{ id: "m-x", status: "open", closeBy: "2026-W52" }] } }) });
  assert.ok(!late.errors.some(x => x.includes("m-x")) && late.late.some(x => x.includes("m-x")), "只是時間到了：另外列，不算這個 PR 的錯（12-24）");
  const open = run({ weeks: w, registry: reg, ledger: ledgerOf({ mysteries: { list: [{ id: "m-x", status: "open", closeBy: "2026-W53" }] } }) });
  assert.ok(!open.errors.some(x => x.includes("m-x")), "還沒到收線週不算");
  const viaReg = run({ weeks: w, registry: { list: [{ id: "a", mystery: "m-x", understood: "book1", clues: ["c-book-a", "c-room-a", "c-work-a"] }] } });
  assert.ok(!viaReg.errors.some(x => x.includes("m-x")), "registry 指到謎、寫了固定的看懂也算");
});
T("registry：paid 沒寫 understood、id 對不上", () => {
  const r = run({ registry: { list: [
    { id: "p1", status: "paid", payoff: "2026-W52" },
    { id: "p2", status: "paid", payoff: "不收：只是氣氛" },
    { id: "p3", status: "paid", payoff: "2026-W52", understood: "u-m-x" },
    { id: "p4", status: "live", payoff: "2026-W53", mystery: "m-none", clues: ["c-none"], understood: "u-none" },
  ] } });
  assert.ok(r.errors.some(x => x.includes("p1") && x.includes("paid")));
  assert.ok(!r.errors.some(x => x.includes("「p2」")) && !r.errors.some(x => x.includes("「p3」")));
  ["m-none", "c-none", "u-none"].forEach(k => assert.ok(r.errors.some(x => x.includes("p4") && x.includes(k)), k));
});
T("舊帳只警告：FROM 以前的線索沒主、謎沒看懂不擋", () => {
  const w = { "2026-W50": { days: { 1: day("2026-12-07", { books: [{ title: "舊", clue: "c-old" }] }) } } };
  const r = run({ weeks: w, ledger: ledgerOf({ mysteries: { list: [{ id: "m-old", status: "closed", closeBy: "2026-W50" }] } }) });
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.some(x => x.includes("c-old")) && r.warnings.some(x => x.includes("m-old")));
});
T("信仰線：放過的那件要有 registry 追；走到祂要有看懂；還沒到的不查", () => {
  const line = [{ week: "2026-W52", title: "躺平經", step: "痕跡" }, { week: "2026-W53", title: "最後壹頁", step: "祂" }];
  const L = ledgerOf({ main: { core: { relics: { line } } } });
  const none = run({ weeks: { "2026-W52": { days: {} } }, ledger: L, today: "2026-12-29" });
  assert.ok(!none.errors.some(x => x.includes("躺平經")) && none.warnings.some(x => x.includes("還沒看到")), "排了沒放只警告");
  const early = run({ weeks: { "2026-W52": { days: {}, cellarWeek: "這週會放躺平經" } }, ledger: L, today: "2026-12-29" });
  assert.ok(!early.errors.some(x => x.includes("躺平經")), "只有週檔寫到名字，還不算放了（12-24）");
  const put = base(); put["2026-W52"] = { days: { 3: day("2026-12-23", { books: [{ title: "躺平經" }] }) } };
  const r = run({ weeks: put, ledger: L, today: "2026-12-23" });
  assert.ok(r.errors.some(x => x.includes("躺平經") && x.includes("registry")));
  assert.ok(!r.errors.some(x => x.includes("最後壹頁")), "W53 還沒到");
  const ok = run({ weeks: put, ledger: L, today: "2026-12-23", registry: { list: [{ id: "lie", words: ["躺平經"] }] } });
  assert.ok(!ok.errors.some(x => x.includes("躺平經")));
  const w = base(); w["2026-W53"] = { days: { 1: day("2026-12-28", { books: [{ title: "最後壹頁" }] }) } };
  const late = run({ weeks: w, ledger: L, today: "2026-12-29", registry: { list: [{ id: "lie", words: ["躺平經"] }, { id: "last", words: ["最後壹頁"] }] } });
  assert.ok(late.errors.some(x => x.includes("祂") && x.includes("看懂")));
  const paid = run({ weeks: w, ledger: L, today: "2026-12-29", registry: { list: [{ id: "lie", words: ["躺平經"] }, { id: "last", words: ["最後壹頁"], understood: "book1" }] } });
  assert.ok(!paid.errors.some(x => x.includes("祂")));
});
T("真資料：跑得起來、W51 以前的都只是警告（npm test 不會紅）", () => {
  const { execFileSync } = require("../../tools/dev/child.cjs");
  const out = String(execFileSync(process.execPath, [require("path").join(__dirname, "../../tools/content/story/thread_check.cjs"), "--strict"], { encoding: "utf8" }));
  assert.ok(out.includes("追梗") && out.includes("✓ 沒有錯"), out.slice(0, 300));
  const dc = require("fs").readFileSync(require("path").join(__dirname, "../../tools/content/day/day_check.cjs"), "utf8");
  assert.ok(dc.includes('thread_check.cjs", "--strict", "--due"'), "寫內容的人自己的檢查要連過期的一起擋");
});
console.log(`story_threads.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
