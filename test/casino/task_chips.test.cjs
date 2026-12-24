// 每日任務、每週積分的籌碼（決定 0146，從莊家出）：node test/casino/task_chips.test.cjs（npm test 也會跑）
// 存檔說做完＋伺服器看到做過才付、壹天最多 2 個、里程碑壹格壹次、禮盒、莊家不夠先不付（絕不變負）、守恆
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-24";
const fresh = G => ({ w: G.casWalletFix(G.casWalletNew(), D), house: G.casHouseFix(G.casHouseNew(), D).house });
const total = (w, h) => w.chips + h.budget, at = (day, due, acts) => [{ day, due, acts }];

T("兩邊都有才付：只說做完、伺服器沒看到，或只看到、存檔沒說，都不付", G => {
  const { w, house } = fresh(G), c0 = w.chips;
  assert.strictEqual(G.casTaskChips(w, house, D, { days: at(D, { casino: 1 }, {}) }).chips, 0);
  assert.strictEqual(G.casTaskChips(w, house, D, { days: at(D, {}, { casino: 1 }) }).chips, 0);
  assert.strictEqual(w.chips, c0);
  const r = G.casTaskChips(w, house, D, { days: at(D, { casino: 1 }, { casino: 1 }) });
  assert.strictEqual(r.chips, G.NUM.story.pts.taskChip); assert.strictEqual(w.chips, c0 + r.chips);
});
T("同一種壹天只付壹次；壹天最多 taskChipDay 個", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, all = { casino: 1, bank: 1, food: 1, visit: 1, gift: 1 };
  const r = G.casTaskChips(w, house, D, { days: at(D, all, all) });
  assert.strictEqual(r.items.length, C.taskChipDay); assert.strictEqual(r.chips, C.taskChip * C.taskChipDay);
  assert.strictEqual(G.casTaskChips(w, house, D, { days: at(D, all, all) }).chips, 0);
  const r2 = G.casTaskChips(w, house, G.addDays(D, 1), { days: at(G.addDays(D, 1), all, all) }); assert.strictEqual(r2.items.length, C.taskChipDay); // 隔天再拿
});
T("守恆：錢包加博物館資金不變，來源記 taskChips", G => {
  const { w, house } = fresh(G), t0 = total(w, house), all = { casino: 1, bank: 1 };
  G.casTaskChips(w, house, D, { days: at(D, all, all) });
  assert.strictEqual(total(w, house), t0);
  assert.strictEqual(house.led.flow.taskChips, -2 * G.NUM.story.pts.taskChip); // 池子的角度：負＝從博物館資金出去
});
T("里程碑：固定籌碼壹格壹次；禮盒照權重抽、記 taskWeek", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, t0 = total(w, house), c0 = w.chips;
  const miles = [{ key: "2026-W48:400", chips: 200000, box: 0 }, { key: "2026-W48:300", chips: 0, box: 1 }];
  const r = G.casTaskChips(w, house, D, { days: at(D, {}, {}), miles, rng: () => 0 }); // rng 0 → 第壹種盒子
  assert.strictEqual(r.chips, 200000 + C.boxes[0].chips); assert.strictEqual(w.chips, c0 + r.chips);
  assert.strictEqual(G.casTaskChips(w, house, D, { days: at(D, {}, {}), miles, rng: () => 0 }).chips, 0, "領過不再付");
  assert.strictEqual(total(w, house), t0);
  assert.strictEqual(house.led.flow.taskWeek, -r.chips);
  const hi = fresh(G); const rh = G.casTaskChips(hi.w, hi.house, D, { days: at(D, {}, {}), miles: [{ key: "x:300", chips: 0, box: 1 }], rng: () => 0.9999 });
  assert.strictEqual(rh.chips, C.boxes[C.boxes.length - 1].chips); // 最大的盒子
});
T("博物館資金不夠：先不付、不記，下次補；基金不會變負", G => {
  const { w, house } = fresh(G), c0 = w.chips; house.budget = 10000;
  const r = G.casTaskChips(w, house, D, { days: at(D, { casino: 1 }, { casino: 1 }), miles: [{ key: "a:300", chips: 0, box: 1 }], rng: () => 0 });
  assert.strictEqual(r.chips, 0); assert.ok(r.short); assert.strictEqual(w.chips, c0); assert.strictEqual(house.budget, 10000);
  house.budget = 1e9;
  const r2 = G.casTaskChips(w, house, D, { days: at(D, { casino: 1 }, { casino: 1 }), miles: [{ key: "a:300", chips: 0, box: 1 }], rng: () => 0 });
  assert.ok(r2.chips > 0 && !r2.short); assert.ok(house.budget >= 0);
});
T("當天沒領到的，隔天還領得到；付過的不會再付（12-25）", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, D2 = G.addDays(D, 1), due = { [D]: { casino: 1, bank: 1, food: 1 } }, acts = { [D]: { casino: true, bank: true, food: true } };
  G.NUM.story.pts.chipFrom = D; house.budget = 10000; assert.ok(G.casTaskChips(w, house, D, { days: G.casTaskDays(due, acts, D) }).short);
  house.budget = 1e9; const r = G.casTaskChips(w, house, D2, { days: G.casTaskDays(due, acts, D2) });
  assert.strictEqual(r.chips, C.taskChip * C.taskChipDay, "隔天補領，照舊壹天最多 2 個");
  due[D2] = { gift: 1 }; acts[D2] = { gift: true };
  assert.strictEqual(G.casTaskChips(w, house, D2, { days: G.casTaskDays(due, acts, D2) }).chips, C.taskChip, "今天的另外算，不佔昨天的名額");
});
T("往回看幾天，都不會把付過的再付壹次", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, due = {}, acts = {}; C.chipFrom = D; house.budget = 1e9; let got = 0;
  for (let i = 0; i < 30; i++) { const d = G.addDays(D, i); due[d] = { casino: 1, bank: 1 }; acts[d] = { casino: true, bank: true }; for (let k = 0; k < 2; k++) got += G.casTaskChips(w, house, d, { days: G.casTaskDays(due, acts, d) }).chips; }
  assert.strictEqual(got, 30 * C.taskChip * C.taskChipDay);
  assert.ok(G.CAS_TASK_BACK < 8, "往回看的天數要比付款紀錄留的天數短");
  assert.strictEqual(G.casTaskDays({ [G.addDays(D, -20)]: { casino: 1 }, [G.addDays(D, 1)]: { casino: 1 }, 壞: 1 }, { [G.addDays(D, -20)]: { casino: true }, [G.addDays(D, 1)]: { casino: true } }, D).length, 0, "太舊的、還沒到的不算");
});
T("里程碑會核對是哪一週", G => {
  const C = G.NUM.story.pts, all = { miles: { 100: D, 300: D, 400: D, 500: D } }, wk = n => G.isoWeek(G.addDays(D, -7 * n)), weeks = {};
  for (let i = -2; i < 12; i++) weeks[wk(i)] = all;
  weeks["不是週"] = all; weeks["2026-W99"] = all; weeks[""] = all;
  const list = G.casTaskMiles(weeks, D), labels = [...new Set(list.map(m => m.key.split(":")[0]))];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(labels)), Array.from({ length: C.mileWeeks }, (_, i) => wk(i)));
  assert.strictEqual(list.length, C.mileWeeks * 3, "300、400、500 三格有籌碼");
  for (const bad of [null, undefined, "壞", [], { [wk(0)]: null }, { [wk(0)]: { miles: "壞" } }]) assert.strictEqual(G.casTaskMiles(bad, D).length, 0);
});
T("每週都領滿、走半年：每一格只付一次", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, weeks = {}, seen = {}; house.budget = 1e12; assert.ok(C.mileKeep > C.mileWeeks);
  for (let i = 0; i < 26 * 7; i++) {
    const day = G.addDays(D, i); weeks[G.isoWeek(day)] = { miles: { 300: day, 400: day, 500: day } };
    G.casTaskChips(w, house, day, { miles: G.casTaskMiles(weeks, day), rng: () => 0 }).items.forEach(x => { seen[x.label] = (seen[x.label] || 0) + 1; });
    assert.ok(Object.keys(w.tk.m).length <= (C.mileKeep + 1) * 3, "紀錄不會壹直長");
  }
  assert.strictEqual(Object.keys(seen).length, Object.keys(weeks).length * 3); assert.ok(Object.values(seen).every(n => n === 1), "一格一次");
});
T("起算日以前沒領到的先不補、紀錄留著；把日期往前調就補得到（12-25）", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, FROM = "2026-12-25", d = n => G.addDays(FROM, n), one = { casino: 1 }, due = { [d(-2)]: one, [d(-1)]: one, [d(0)]: one, [d(1)]: one }, acts = due; house.budget = 1e9;
  assert.strictEqual(C.chipFrom, FROM);
  assert.strictEqual(G.casTaskDays(due, acts, d(1)).map(x => x.day).join(), [d(0), d(1)].join(), "起算日和之後的");
  assert.strictEqual(G.casTaskDays(due, acts, d(-1)).map(x => x.day).join(), d(-1), "起算日以前，當天的照舊領得到");
  assert.strictEqual(Array.from(G.casTaskSeen(due, acts)).join(), [d(0), d(1)].join(), "以前的不算結清");
  assert.strictEqual(G.casTaskChips(w, house, d(1), { days: G.casTaskDays(due, acts, d(1)) }).chips, 2 * C.taskChip);
  C.chipFrom = d(-1); assert.strictEqual(G.casTaskChips(w, house, d(1), { days: G.casTaskDays(due, acts, d(1)) }).chips, C.taskChip, "只多補那一天，付過的不會再付");
});
T("還領得到幾天：含做完那天是七天，跟公告壹樣（12-25）", G => {
  const E = "2027-03-10", one = { [E]: { casino: 1 } }, last = n => G.casTaskDays(one, one, G.addDays(E, n)).length;
  assert.deepStrictEqual([last(0), last(6), last(7)], [1, 1, 0]);
});
T("伺服器沒讀到做過什麼：壹天都不算結清（12-25）", G => {
  const E = "2027-03-10", due = { [E]: { casino: 1 } };
  for (const none of [null, undefined]) { assert.strictEqual(G.casTaskSeen(due, none).length, 0); assert.strictEqual(G.casTaskDays(due, none, E).length, 0); }
  assert.strictEqual(G.casTaskSeen(due, {}).length, 1, "讀到了、真的沒做過：結清"); assert.strictEqual(G.casTaskSeen(null, {}).length, 0);
});
T("上週的 500 分沒付到：隔天只是進館也會去問，補得到、只補壹次（12-25）", G => {
  const { w, house } = fresh(G), C = G.NUM.story.pts, P = G.newProfile("challenge"), last = G.isoWeek(G.addDays(D, -7)), D2 = G.addDays(D, 1), S = G.storyState(P);
  const ask = day => G.casTaskChips(w, house, day, { days: G.casTaskDays(S.chipDue, {}, day), miles: G.casTaskMiles(S.weeks, day), rng: () => 0 });
  assert.strictEqual(G.casTaskAsk(P, D), false, "什麼都沒領過：不用問"); S.weeks[last] = { miles: { 100: D } }; assert.strictEqual(G.casTaskAsk(P, D), false, "那一格沒有籌碼");
  S.weeks[last].miles[500] = D; house.budget = 10000; assert.ok(ask(D).short); assert.strictEqual(w.tk.m[last + ":500"], undefined);
  house.budget = 1e9; assert.strictEqual(G.casTaskAsk(P, D2), true); assert.strictEqual(ask(D2).chips, C.boxes[0].chips); assert.strictEqual(ask(D2).chips, 0); assert.strictEqual(ask(G.addDays(D, 2)).chips, 0);
  assert.strictEqual(G.casTaskAsk(P, G.addDays(D, 7 * C.mileWeeks)), false, "過了那幾週就不問了"); assert.strictEqual(G.casTaskAsk(null, D), false);
});
T("壞資料不丟錯（w.tk 不是物件）", G => {
  const { w, house } = fresh(G); w.tk = "壞"; const r = G.casTaskChips(w, house, D, { days: at(D, { bank: 1 }, { bank: 1 }) });
  assert.strictEqual(r.chips, G.NUM.story.pts.taskChip);
});
// 伺服器那支（functions/casino/task_act.js）：換上假的資料庫，看讀不到的時候回什麼
(async () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../functions/casino/task_act.js"), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const act = get => new Function("getFirestore", "FieldValue", "weekIndex", "console", src + "\nreturn { readActDays, readActs };")(() => ({ doc: () => ({ get }) }), {}, () => 0, { warn() {} });
  try {
    const bad = act(async () => { throw new Error("斷線"); }), none = act(async () => ({ exists: false })), good = act(async () => ({ exists: true, data: () => ({ days: { [D]: { casino: true } } }) }));
    assert.strictEqual(await bad.readActDays("u"), null, "讀不到：null"); assert.deepStrictEqual(await bad.readActs("u", D), {});
    assert.deepStrictEqual(await none.readActDays("u"), {}, "沒有紀錄：空的"); assert.deepStrictEqual(await good.readActs("u", D), { casino: true }); pass++;
  } catch (e) { fail++; console.log("FAIL 讀做過什麼", e.message); }
  console.log(`task_chips：${pass} 過，${fail} 沒過`);
  process.exit(fail ? 1 : 0);
})();
