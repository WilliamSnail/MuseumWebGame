// 理財專員阿利（shared/casino/planner.js、planner_text.js）：node test/casino/planner.test.cjs（npm test 也會跑）
// 他只介紹、不排名：台詞不准有「最好、最賺、第壹、冠軍…」；空格填得出來；介紹順序只看名字、不看績效；同壹天同壹個種子同壹句。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(load()); pass++; } catch (e) { fail++; console.log("沒過：" + name + "\n  " + (e && e.message)); } };

// 排名、保證賺錢的字：包含排序、最高級、保證、必賺。阿利壹句都不能說
const BAN = ["最好", "最賺", "最強", "最高", "最低", "第壹名", "第一名", "第壹檔", "第一檔", "No1", "冠軍", "榜首", "排名", "名次", "No.", "穩賺", "必賺", "保證", "包賺", "不會賠"];
const allLines = G => {
  const out = [], walk = (v, p) => { if (typeof v === "string") out.push([p, v]); else if (Array.isArray(v)) v.forEach((x, i) => walk(x, p + "[" + i + "]")); else if (v && typeof v === "object") Object.keys(v).forEach(k => walk(v[k], p + "." + k)); };
  walk(G.PLANNER_LINES, "PLANNER_LINES"); out.push(["PLANNER_NOTE", G.PLANNER_NOTE]);
  return out;
};

T("台詞不排名、不保證賺錢", G => {
  for (const [p, s] of allLines(G)) if (p !== "PLANNER_NOTE") for (const w of BAN) assert.ok(!s.includes(w), `${p} 有「${w}」：${s}`);
});
T("台詞用壹不用一、沒有英文字母、沒有留下大括號以外的空格", G => {
  for (const [p, s] of allLines(G)) {
    assert.ok(!s.includes("一"), `${p} 用了「一」：${s}`);
    assert.ok(!/[A-Za-z]/.test(s.replace(/\{(nick|fund)\}/g, "")), `${p} 有英文字母：${s}`);
    for (const m of s.matchAll(/\{(\w+)\}/g)) assert.ok(["nick", "fund"].includes(m[1]), `${p} 不認得的空格 {${m[1]}}`);
  }
});
T("每壹類都有句子；時段四種都有；句子不太長", G => {
  const L = G.PLANNER_LINES;
  ["pitch", "tail", "comply", "annoyed", "empty", "liang", "debt", "quizAsk", "quizDone", "bye"].forEach(k => assert.ok(L[k].length >= 2, k));
  ["morning", "noon", "evening", "night"].forEach(k => assert.ok(L.greet[k].length >= 3, k));
  for (const [p, s] of allLines(G)) assert.ok([...s].length <= 60, `${p} 太長（${[...s].length} 字）`);
});
T("介紹基金的句子都帶 {fund}，填完看不到大括號", G => {
  G.PLANNER_LINES.pitch.forEach(s => assert.ok(s.includes("{fund}") || s.includes("這壹檔"), s));
  const a = G.plannerFill("{fund}，{nick}好", { fund: "小明 基金", nick: "小華" });
  assert.strictEqual(a, "小明 基金，小華好");
  assert.ok(!/[{}]/.test(G.plannerFill("{fund}{nick}{x}", {})));
});
T("時段切點：5、11、17、23", G => {
  const e = { 4: "night", 5: "morning", 10: "morning", 11: "noon", 16: "noon", 17: "evening", 22: "evening", 23: "night", 0: "night" };
  Object.keys(e).forEach(h => assert.strictEqual(G.plannerSlot(+h), e[h], h));
});
T("同壹天同壹個種子同壹句；每壹句都挑得到", G => {
  assert.strictEqual(G.plannerSay("pitch", "d1", { fund: "甲 基金" }), G.plannerSay("pitch", "d1", { fund: "甲 基金" }));
  const seen = new Set(); for (let i = 0; i < 60; i++) seen.add(G.plannerSay("pitch", "s" + i, { fund: "X" }));
  assert.strictEqual(seen.size, G.PLANNER_LINES.pitch.length);
  assert.ok(G.plannerSay("greet", "g", { nick: "甲" }, 8).length > 0);
});
T("介紹順序只看名字：不管績效、人數怎麼排，順序壹樣", G => {
  const a = [{ nick: "乙", pct: 90, followers: 1 }, { nick: "甲", pct: -5, followers: 99 }, { nick: "丙", pct: 10, followers: 5 }];
  const b = [{ nick: "丙", pct: -50, followers: 0 }, { nick: "乙", pct: 5, followers: 100 }, { nick: "甲", pct: 80, followers: 3 }];
  assert.deepStrictEqual(G.plannerOrder(a).map(x => x.nick), G.plannerOrder(b).map(x => x.nick));
  assert.deepStrictEqual(G.plannerOrder([{ nick: "" }, null, { nick: "甲" }]).map(x => x.nick), ["甲"]);
  assert.strictEqual(G.plannerToday([], "2026-12-07", 0), null);
});
T("今天介紹哪壹檔：照日期輪，按「再介紹」往下走，繞完回到第壹檔", G => {
  const f = ["甲", "乙", "丙", "丁"].map(n => ({ nick: n }));
  const first = G.plannerToday(f, "2026-12-07", 0).nick, seen = [];
  for (let i = 0; i < 4; i++) seen.push(G.plannerToday(f, "2026-12-07", i).nick);
  assert.strictEqual(new Set(seen).size, 4);
  assert.strictEqual(G.plannerToday(f, "2026-12-07", 4).nick, first);
  assert.strictEqual(G.plannerToday(f, "2026-12-07", -3).nick, first);
});
T("阿利的 NPC 檔：是旅客、在銀行、有 job", G => {
  const o = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "npc", "v-planner.json"), "utf8"));
  assert.strictEqual(o.kind, "visitor"); assert.ok(o.route.bank >= 4); assert.strictEqual(o.job.title, "理財專員"); assert.ok(o.name.includes(G.PLANNER_NAME));
  JSON.stringify(o, (k, v) => { if (typeof v === "string") for (const w of BAN) assert.ok(!v.includes(w), `v-planner.json 有「${w}」：${v}`); return v; });
  assert.ok(G.NPC_ROSTER.some(n => n.id === "v-planner"));
});
T("兩位專員分清楚（12-07）：阿利的職稱跟梁安的不壹樣；欠錢時的話都提到梁安；卡上那行寫得出梁安的職稱和名字；新的字不用「排」", G => {
  assert.notStrictEqual(G.PLANNER_TITLE, G.CAS_ADVISOR.title);
  G.PLANNER_LINES.debt.forEach(s => assert.ok(s.includes("梁"), s));
  assert.ok(G.PLANNER_OTHER.includes(G.CAS_ADVISOR.title + G.CAS_ADVISOR.who), G.PLANNER_OTHER);
  assert.ok(G.PLANNER_DEBT_BTN.includes(G.CAS_ADVISOR.who) && G.PLANNER_SUB.includes(G.PLANNER_TITLE));
  [...G.PLANNER_LINES.debt, G.PLANNER_OTHER, G.PLANNER_DEBT_BTN, G.PLANNER_SUB, G.CAS_ADVISOR.fund].forEach(s => { assert.ok(!s.includes("排"), `有「排」：${s}`); assert.ok(!s.includes("一"), `用了「一」：${s}`); });
  assert.ok(G.plannerSay("debt", "d", { nick: "小華" }).length > 0 && !/[{}]/.test(G.plannerSay("debt", "d", {})));
});
console.log(`planner：過 ${pass}、沒過 ${fail}`);
process.exit(fail ? 1 : 0);
