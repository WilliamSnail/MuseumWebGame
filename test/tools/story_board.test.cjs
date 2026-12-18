// 線的總表和「新拼圖」檢查（tools/content/story/story_board.cjs、read_check.cjs，12-11）
const assert = require("assert");
const { board, arcLines, mysteryLines, closeIssues } = require("../../tools/content/story/story_board.cjs");
const { before } = require("../../tools/content/story/player_text.cjs");
const { checkScript } = require("../../tools/content/story/read_check.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

const rows = [
  { week: "2026-W47", day: 1, where: "房間", text: "手套的尺寸跟你的手壹樣", live: true },
  { week: "2026-W51", day: 7, where: "書", text: "牠壹直沒有站起來。站起來，你會掉下去。", live: true },
  { week: "2026-W52", day: 2, where: "房間", text: "手套又掛出來了", live: false },
];
const reg = { list: [{ id: "glove", name: "手套", words: ["手套"], status: "live", payoff: "2027-W01" }, { id: "gone", name: "不收了", words: ["手套"], status: "dropped" }] };

T("總表：最後看到只算上線的，下一次取劇本，太久沒出現會提醒，不收的不列", () => {
  const r = board({ rows, registry: reg, today: "2026-12-19", nowWeek: "2026-W51" });
  assert.strictEqual(r.lines.length, 1);
  assert.strictEqual(r.lines[0].last.week, "2026-W47");
  assert.strictEqual(r.lines[0].next.week, "2026-W52");
  assert.strictEqual(r.lines[0].quiet, 4);
  assert.ok(r.warnings.concat(r.breaks).some(x => x.includes("glove")));
});
T("收線週：collect 和 closeBy 不一樣會擋，一樣不擋", () => {
  const L = week => ({ mysteries: { list: [{ id: "m-x", closeBy: "2026-W50" }] }, extend: { collect: { rows: [{ kind: "謎", under: "m-x", week }] } } });
  assert.strictEqual(closeIssues(L("2026-W52")).length, 1);
  assert.deepStrictEqual(closeIssues(L("2026-W50")), []);
});
T("收線週：W51 起兩個大謎排同一週會擋，W50 的舊排法不擋", () => {
  const L = week => ({ mysteries: { list: [{ id: "m-x", closeBy: week }, { id: "m-y", closeBy: week }] }, extend: {} });
  assert.strictEqual(closeIssues(L("2026-W52")).length, 1);
  assert.deepStrictEqual(closeIssues(L("2026-W50")), []);
});
T("新拼圖：沒寫、翻不到舊句都擋；翻得到就過；只看更早的週", () => {
  const L = n => ({ extend: { weeks: { "2026-W52": { script: { new: n, d1: { must: [] } } } } } });
  const fact = "牠不是蹲著，是跪著，要有人墊。";
  assert.ok(checkScript(L(undefined), rows).some(x => x.includes("fact")));
  assert.ok(checkScript(L({ fact, flips: "沒有人看過的壹句話" }), rows).some(x => x.includes("找不到")));
  assert.ok(checkScript(L({ fact, flips: "手套又掛出來了" }), rows).some(x => x.includes("找不到")), "同一週的不算舊句");
  assert.deepStrictEqual(checkScript(L({ fact, flips: "牠壹直沒有站起來" }), rows), []);
  assert.strictEqual(before(rows, "2026-W51").length, 1);
});
T("禁書掛上架週：還沒上架的也算在它那一週，跟書同名的看懂跟著走", () => {
  const { load } = require("../../tools/content/story/player_text.cjs");
  const G = require("../load_shared.cjs").load();
  const rs = load({ G, today: "2026-12-01", ledger: { extend: { weeks: {} } } }).rows;
  const late = G.BOOK_SEQUELS.find(b => b.need === "from:2026-12-23");
  const mine = rs.filter(r => r.on === "2026-12-23");
  assert.ok(late && mine.length && mine.every(r => r.week === "2026-W52" && !r.live));
  assert.ok(!before(rs, "2026-W52").some(r => r.on === "2026-12-23"));
  assert.ok(before(rs, "2026-W53").some(r => r.on === "2026-12-23"));
});
T("支線：停掉的不列，沒排下一步的提醒", () => {
  const r = arcLines({ sideArcs: { list: [{ id: "a", plan: { "2026-W53": "x" } }, { id: "b", plan: { "2026-W40": "x" } }, { id: "c", stop: "不走了" }] } }, "2026-W51");
  assert.deepStrictEqual(r.lines.map(l => l.id), ["a", "b"]);
  assert.strictEqual(r.warnings.length, 1);
});
T("謎：收掉的不列，過期沒收的提醒", () => {
  const r = mysteryLines({ mysteries: { list: [{ id: "a", status: "open", closeBy: "2026-W50" }, { id: "b", status: "open", closeBy: "2026-W52" }, { id: "c", status: "closed", closeBy: "2026-W40" }] } }, "2026-W51");
  assert.deepStrictEqual(r.lines.map(m => m.id), ["a", "b"]);
  assert.strictEqual(r.warnings.length, 1);
});

T("斷線：沒排下一次又兩週沒出現要提醒；有排下一次、已收的、剛出現的不提醒（12-11）", () => {
  const { board } = require("../../tools/content/story/story_board.cjs");
  const R = [{ week: "2026-W48", day: 3, where: "房間", text: "白布底下的小神像", live: true }];
  const reg = st => ({ list: [{ id: "god", name: "小神像", words: ["小神像"], status: st, payoff: "不收：常設" }] });
  assert.ok(board({ rows: R, registry: reg("live"), nowWeek: "2026-W50" }).breaks.some(x => x.includes("斷線")));
  assert.ok(!board({ rows: R.concat({ week: "2026-W52", day: 1, where: "書", text: "小神像又出現", live: false }), registry: reg("live"), nowWeek: "2026-W50" }).breaks.some(x => x.includes("斷線")), "有排下一次");
  assert.ok(!board({ rows: R, registry: reg("paid"), nowWeek: "2026-W50" }).breaks.some(x => x.includes("斷線")), "已收");
  assert.ok(!board({ rows: R, registry: reg("live"), nowWeek: "2026-W49" }).breaks.some(x => x.includes("斷線")), "才一週");
});
T("世界觀累積：藍圖的想法優先、劇本的原句另外標「讓這句變意思」（劇情審查第三輪），再加看懂和揭露；照週排、分上線沒上線（12-11）", () => {
  const { worldLog } = require("../../tools/content/story/story_board.cjs");
  const ledger = {
    extend: { weeks: { "2026-W52": { script: { new: { fact: "牠是跪著", flips: "牠沒站起來" } } } } },
    main: { core: { arc: { weeks: [{ week: "W52", 多知道: "藍圖的說法" }, { week: "W51（已定）", 多知道: "館戴在牠頭上", 翻掉的想法: "館蓋在地上" }, { week: "W01", 多知道: "明年的事" }] } } },
    revealBeats: { list: [{ week: "2026-W49", status: "revealed", detail: "牆上的正字" }, { week: "2026-W49", status: "skipped", detail: "沒放的" }] },
  };
  const lib = { weeks: { "2026-W49": { days: { 7: { understand: [{ text: "地板底下是另壹座館" }] } } } } };
  const w = worldLog({ ledger, lib, nowWeek: "2026-W51" });
  assert.deepStrictEqual(w.map(e => e.week), ["2026-W49", "2026-W51", "2026-W52", "2027-W01"]);
  assert.strictEqual(w[2].knew, "藍圖的說法", "藍圖寫的是想法，優先");
  assert.strictEqual(w[2].quote, "牠沒站起來", "劇本 flips 是玩家讀過的原句，另外標");
  assert.ok(require("../../tools/content/story/story_board.cjs").worldText(w, { nowWeek: "2026-W51" }).join("\n").includes("讓這句變意思：「牠沒站起來」"));
  assert.strictEqual(worldLog({ ledger: { extend: ledger.extend }, lib, nowWeek: "2026-W51" }).find(e => e.week === "2026-W52").knew, "牠是跪著", "藍圖沒寫才用劇本");
  assert.strictEqual(w[1].flips, "館蓋在地上");
  assert.deepStrictEqual(w[0].reveals.map(x => x.text), ["牆上的正字"], "沒放的揭露不算");
  assert.strictEqual(w[0].understand[0].text, "地板底下是另壹座館");
  assert.ok(w[1].live && !w[2].live);
});
T("世界觀清單第一輪：沒寫的週也印、標謎的問句、有「現在」、揭露預設縮短、結尾說排到哪（劇情審查 12-11）", () => {
  const { worldLog, worldText } = require("../../tools/content/story/story_board.cjs");
  const ledger = {
    mysteries: { list: [{ id: "m-x", q: "帳為什麼差壹隻？" }, { id: "m-y", q: "外面是什麼？" }] },
    extend: { weeks: { "2026-W48": { closes: ["m-x"] } } },
    main: { core: { arc: { weeks: [{ week: "W50", 多知道: "館戴在牠頭上", 收: "m-y、別的" }] } } },
    revealBeats: { list: [{ week: "2026-W47", status: "revealed", mystery: "m-x", detail: "壹二三四五六七八九十壹二三四五六七八九十多出來的字" }] },
  };
  const lib = { weeks: { "2026-W46": { days: {} }, "2026-W48": { days: { 7: { understand: [{ id: "u-m-x", text: "差的是在數的人" }] } } } } };
  const w = worldLog({ ledger, lib, nowWeek: "2026-W48" });
  assert.deepStrictEqual(w.map(e => e.week), ["2026-W46", "2026-W47", "2026-W48", "2026-W50"], "W46 沒內容也要列");
  assert.deepStrictEqual(w[2].closes.map(m => m.q), ["帳為什麼差壹隻？"]);
  assert.strictEqual(w[2].understand[0].mystery, "m-x");
  assert.deepStrictEqual(w[3].closes.map(m => m.id), ["m-y"], "藍圖的收抓得到謎");
  const txt = worldText(w, { nowWeek: "2026-W48", relics: [{ week: "2027-W09", title: "最後一頁", step: "祂" }] }).join("\n");
  assert.ok(txt.indexOf("【玩家目前知道的】") === 0 && txt.includes("【下一週要多知道的】2026-W50　館戴在牠頭上"));
  assert.ok(txt.includes("2026-W46　（沒寫多知道）"));
  assert.ok(!txt.includes("多出來的字") && txt.includes("--full"), "揭露預設縮短");
  assert.ok(worldText(w, { full: true, nowWeek: "2026-W48" }).join("\n").includes("多出來的字"));
  assert.ok(txt.includes("排到 2026-W50") && txt.includes("2027-W09〈最後一頁〉（祂）"));
});
T("世界觀清單第二輪：沒 closed 的謎寫「預定收」、標支線、結尾帶收尾備註（劇情審查 12-11）", () => {
  const { worldLog, worldText } = require("../../tools/content/story/story_board.cjs");
  const ledger = {
    mysteries: { list: [{ id: "m-a", q: "甲？", status: "closed" }, { id: "m-b", q: "乙？", status: "open" }] },
    extend: { weeks: { "2026-W50": { closes: ["m-a", "m-b"] } } },
    main: { core: { arc: { weeks: [{ week: "W51", 多知道: "丙", 收: "m-c（收尾寫法要問翊文）" }] } } },
    sideArcs: { list: [{ id: "arc-x", name: "文化部的補助", plan: { "2026-W50": "壹步" } }, { id: "arc-y", name: "停掉的", stop: "原因", plan: { "2026-W50": "x" } }] },
  };
  const w = worldLog({ ledger, lib: { weeks: {} }, nowWeek: "2026-W50" });
  const txt = worldText(w, { nowWeek: "2026-W50" }).join("\n");
  assert.ok(txt.includes("收：m-a　預定收：m-b"), txt);
  assert.ok(txt.includes("m-b「乙？」（預定）") && !txt.includes("m-a「甲？」（預定）"));
  assert.ok(txt.includes("支線 文化部的補助") && !txt.includes("停掉的"));
  assert.ok(txt.includes("要注意：2026-W51 收尾寫法要問翊文"), "備註不管在哪週都要帶到結尾");
});
T("斷線、空太久、收線後沒寫之後：要擋；back 排好的回來算下一次（12-18）", () => {
  const seen = [{ week: "2026-W49", day: 5, where: "書", text: "舊賀年卡", live: true }];
  const one = (s, rs = seen) => board({ rows: rs, registry: { list: [s] }, today: "2026-12-21", nowWeek: "2026-W52" }).breaks;
  const card = { id: "card", name: "賀年卡", kind: "物", words: ["賀年卡"], status: "live", payoff: "2027-W04" };
  assert.ok(one(card).some(x => x.includes("斷線")), "沒排下一次");
  assert.ok(one({ ...card, back: [{ week: "2027-W04", what: "1/31" }] }).some(x => x.includes("空太久")), "隔太久才回來");
  assert.deepStrictEqual(one({ ...card, back: [{ week: "2026-W52", what: "公佈欄" }] }), []);
  assert.deepStrictEqual(one({ ...card, payoff: "不收：氣氛", back: [{ week: "2027-W04", what: "1/31" }] }), [], "不收的線不管間隔");
  const man = { id: "man", name: "警衛", kind: "人", words: ["警衛"], status: "paid", payoff: "2026-W50 d5" };
  assert.ok(one(man, []).some(x => x.includes("之後")), "收線的人要寫之後");
  assert.deepStrictEqual(one({ ...man, after: "不用再提：只是路人" }, []), []);
  assert.deepStrictEqual(one({ ...man, payoff: "2026-W40 d1" }, []), [], "W49 以前收的不管");
});
console.log(`線的總表和新拼圖：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
