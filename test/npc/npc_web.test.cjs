// 旅客之間的關係（tools/content/story/npc_web.cjs）：node test/npc/npc_web.test.cjs（npm test 也會跑）
const assert = require("assert");
const W = require("../../tools/content/story/npc_web.cjs"), D = require("../../tools/content/day/day_plan.cjs"), G = require("../load_shared.cjs").load();
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const npc = (id, name, talk = [], arc = [], more = {}) => Object.assign({ id, name, kind: "visitor", talk, arc: arc.map(([from, text], i) => ({ step: i + 1, from, text })), casino: { lines: {} } }, more);
const A = (...t) => npc("v-a", "甲太太", t, [["2027-01-01", "開始"], ["2027-02-01", "買了"]]), B = (...t) => npc("v-b", "乙太太（鄰居）", t, [["2027-01-03", "也開始"], ["2027-02-10", "也買了"]]), C = npc("v-c", "魚丸");
const base = { id: "ab", who: ["v-a", "v-b"], kind: "較勁", what: "比誰先買", from: "2027-01-01" };
const run = (npcs, list, more = {}) => W.web(Object.assign({ npcs, rel: { list, words: more.words }, today: "2027-01-20" }, more));
const has = (l, w) => assert.ok(l.some(x => x.includes(w)), `要有「${w}」：${l.join("｜") || "（沒有）"}`);

T("真的關係檔過得了，三位常客都在", () => { const r = W.web(W.gather("2026-12-25")); assert.deepStrictEqual(r.errors, []); ["v-jie", "v-wei", "v-bin"].forEach(id => assert.ok(r.rows.some(x => x.who.includes(id)))); });
T("寫到另一位的名字、關係檔沒有：擋；有就過。括號裡的身分不用寫", () => {
  has(run([A("乙太太又來了。"), B()], []).errors, "沒有這一組"); assert.deepStrictEqual(run([A("乙太太又來了。"), B("甲太太也在。")], [base]).errors, []);
});
T("地下、送禮、地圖、故事線、互相講話也都算", () => {
  has(run([Object.assign(A(), { cellar: { lines: { hi: ["乙太太怕黑。"] } } }), B()], []).errors, "cellar"); has(run([Object.assign(A(), { casino: { lines: {}, about: [{ who: "v-b", when: "fold", say: ["哼。"] }] } }), B()], []).errors, "about");
  has(run([A(), B()], [], { map: { people: [{ id: "v-a", line: "在等乙太太。" }] } }).errors, "地圖"); has(run([npc("v-a", "甲太太", [], [["2027-01-01", "乙太太先到。"]]), B()], []).errors, "arc#1");
});
T("撞到別的意思的詞不算", () => { const n = [A("我要魚丸湯。"), C]; has(run(n, []).errors, "魚丸"); assert.deepStrictEqual(run(n, [], { words: { "v-c": { not: ["魚丸湯"] } } }).errors, []); });
T("有人從來沒提過對方：警告；單方面的只看第一位；怎麼叫他也算提到", () => {
  has(run([A("乙太太呢？"), B()], [base]).warns, "乙太太從來沒有"); assert.deepStrictEqual(run([A("乙太太呢？"), B()], [Object.assign({}, base, { kind: "單方面" })]).warns, []);
  assert.deepStrictEqual(run([A("乙太太呢？"), B("姊姊先請。")], [Object.assign({}, base, { calls: { "v-a": ["姊姊"] } })]).warns, []);
});
T("還不知道的事先說出來：擋。那天以後的故事線可以說；還沒定哪天的，什麼時候都不能說", () => {
  const k = until => [Object.assign({}, base, { knows: [{ who: "v-a", what: "是乙做的", until, words: ["做的"] }] })], errs = (n, until) => run([n, B("甲太太")], k(until)).errors.filter(x => x.includes("還不知道"));
  const late = npc("v-a", "甲太太", ["乙太太"], [["2027-01-01", "開始"], ["2027-02-01", "原來是她做的"]]);
  assert.strictEqual(errs(A("乙太太做的。"), "2027-02-01").length, 1); assert.strictEqual(errs(late, "2027-02-01").length, 0); assert.strictEqual(errs(late, "2027-02-02").length, 1); assert.strictEqual(errs(late, null).length, 1);
  assert.strictEqual(errs(A("乙太太做的。"), "2027-01-20").length, 0, "已經到了那天"); has(run([A("乙太太"), B("甲太太")], [Object.assign({}, base, { knows: [{ who: "v-a" }] })]).errors, "knows");
});
T("兩邊的故事線對不上：同一步差太多天、後一步比前一步早、指到沒有的段，都擋", () => {
  const e = steps => run([A("乙太太"), B("甲太太")], [Object.assign({}, base, { steps })]).errors;
  assert.deepStrictEqual(e([{ at: ["v-a#1", "v-b#1"] }, { at: ["v-a#2"] }, { at: ["v-b#2"] }]), []);
  has(e([{ at: ["v-a#2", "v-b#2"] }]), "兩邊對不上"); has(e([{ at: ["v-a#2"] }, { at: ["v-b#1"] }]), "還早"); has(e([{ at: ["v-a#9"] }]), "找不到"); has(e([{}]), "沒有寫 at");
});
T("欄位寫錯會擋", () => {
  has(run([A(), B()], [Object.assign({}, base, { who: ["v-a", "v-x"] })]).errors, "沒有這位旅客"); has(run([A(), B()], [Object.assign({}, base, { kind: "仇人" })]).errors, "kind"); has(run([A(), B()], [base, base]).errors, "重複"); has(run([A(), B()], [Object.assign({}, base, { buy: { steal: "v-b" } })]).errors, "buy");
});
T("給每日排程的：這週走到的（週一當天也算）、超過三週沒動的最多三組", () => {
  const r = Object.assign({}, base, { steps: [{ at: ["v-a#1"] }, { at: ["v-a#2"] }] }), at = today => W.web({ npcs: [A("乙太太"), B("甲太太")], rel: { list: [r] }, today }).rows;
  assert.deepStrictEqual(W.forPlan(at("2027-02-01"), "2027-02-01", "2027-02-07").week.map(x => x.step.ref), ["v-a#2"]); assert.strictEqual(W.forPlan(at("2027-01-22"), "2027-01-18", "2027-01-24").stale.length, 0, "剛好 21 天"); assert.strictEqual(W.forPlan(at("2027-01-23"), "2027-01-18", "2027-01-24").stale.length, 1);
  assert.strictEqual(W.forPlan(at("2027-01-30"), "2027-01-25", "2027-02-01").stale.length, 0, "這週就會動，不用催"); const four = [1, 2, 3, 4].map(i => Object.assign({}, at("2027-03-10")[0], { id: "r" + i })); assert.strictEqual(W.forPlan(four, "2027-03-08", "2027-03-14").stale.length, 3);
});
T("day:plan 印得出來；關係檔壞掉只說一句，不擋", () => {
  const g = D.gatherFor("2027-01-18", G), show = o => { const r = D.format(D.planDay(Object.assign({}, g, o))); return Array.isArray(r) ? r.join("\n") : String(r); };
  assert.ok(/這週會走到的關係：.*彬彬/.test(show({}))); assert.ok(show({ rel: { list: [null], words: null }, npcs: g.npcs.concat([null]) }).includes("關係"));
});
console.log(`旅客之間的關係：${pass} 過、${fail} 沒過`); if (fail) process.exit(1);
