// 整體審查的工具（tools/content/story/whole_read.cjs，12-22）
const assert = require("assert");
const { wholeDue, wholeText, record } = require("../../tools/content/story/whole_read.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };
const led = (weeks, whole) => ({ main: { core: { whole } }, extend: { weeks: Object.fromEntries(weeks.map(([k, vol, s]) => [k, { vol, script: s === 0 ? undefined : {} }])) } });
const W = [["2027-W03", 2], ["2027-W04", 2], ["2027-W05", 2], ["2027-W06", 2], ["2027-W07", 2], ["2027-W08", 2, 0], ["2027-W09", 3, 0]];

T("沒做過會擋；做過、還沒滿四週不擋", () => {
  assert.ok(wholeDue(led(W), "2027-W04"));
  assert.strictEqual(wholeDue(led(W, [{ through: "2027-W03" }]), "2027-W07"), "");
});
T("滿四週會擋，新的一卷也會擋，再跑一次就放行", () => {
  assert.ok(wholeDue(led(W, [{ through: "2027-W03" }]), "2027-W08").includes("4 週"));
  assert.ok(wholeDue(led(W, [{ through: "2027-W07" }]), "2027-W09").includes("新的一卷"));
  assert.strictEqual(wholeDue(led(W, [{ through: "2027-W03" }, { through: "2027-W07" }]), "2027-W08"), "");
});
T("從頭讀照週、照天排，只放主線", () => {
  const s = wholeText({ through: "2027-W01", rows: [{ week: "2027-W01", day: 1, where: "書", text: "乙" }, { week: "2026-W53", day: 2, where: "房間", text: "甲" }, { week: "2026-W53", day: 1, where: "任務", text: "丙" }, { week: "2027-W02", day: 1, where: "書", text: "丁" }] });
  assert.ok(s.indexOf("甲") < s.indexOf("乙") && s.indexOf("甲") > 0);
  assert.ok(!s.includes("丙") && !s.includes("丁"));
});
T("二選一印在讀懂那天後面", () => {
  const ledger = { extend: { weeks: { "2027-W01": { script: { d5: { must: [{ where: "讀懂", text: "懂" }] }, choice: { ask: "問", yes: { label: "好", after: "甲" }, no: { label: "不", after: "乙" } } } } } } };
  const s = wholeText({ through: "2027-W01", ledger, rows: [{ week: "2027-W01", day: 5, where: "讀懂", text: "懂" }, { week: "2027-W01", day: 6, where: "書", text: "隔天" }] });
  assert.ok(s.includes("d5 選擇：問［好］甲［不］乙"));
  assert.ok(s.indexOf("讀懂") < s.indexOf("選擇") && s.indexOf("選擇") < s.indexOf("隔天"));
});
T("週中的幕選完發生什麼，印在那天後面；給每天寫檔的人的話不印", () => {
  const ledger = { extend: { weeks: { "2027-W01": { script: { d2: { free: "安靜日。幕：「［去］［不去］」寫成 ask，兩個選項各寫 after：去＝「甲。」；不去＝「乙。」任務、市場照常。" }, d3: { free: "任務照常。" } } } } } };
  const s = wholeText({ through: "2027-W01", ledger, rows: [{ week: "2027-W01", day: 2, where: "幕", text: "［去］［不去］" }, { week: "2027-W01", day: 3, where: "書", text: "隔天" }] });
  assert.ok(s.includes("去＝「甲。」") && s.includes("不去＝「乙。」") && s.indexOf("甲") < s.indexOf("隔天"));
  assert.ok(!s.includes("安靜日") && !s.includes("照常"));
});
T("記分數：三位都要有，讀到最後一份劇本那週", () => {
  const l = led(W, [{ through: "2027-W03" }]);
  assert.throws(() => record(l, ["一般玩家=7"], "2027-01-01"));
  assert.strictEqual(record(l, ["一般玩家=7", "克蘇魯和哲理=7", "故事結構=7"], "2027-01-01").through, "2027-W07");
  assert.strictEqual(l.main.core.whole.length, 2);
});
console.log(`整體審查：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
