// 地圖上找得到旅客（content/map/旅客.json）：真的檔過、壞的會擋、句子跟著故事段或日期換、在館裡的名單、帳本排好日期的句子那天才放。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs"), pack = require("../../tools/content/pack/map_pack.cjs"), C = require("../../tools/check/map_people.cjs");
const G = load(), J = x => JSON.stringify(x); let n = 0; const T = (name, fn) => { try { fn(); n++; } catch (e) { console.log("✗", name, "\n", e.message); process.exitCode = 1; } };
const NPC = [{ id: "v-a", name: "甲", kind: "visitor", arc: [{ step: 1 }, { step: 2 }] }, { id: "v-b", name: "乙", kind: "visitor", arc: [] }, { id: "t-c", name: "丙", kind: "trace" }];
const good = () => ({ version: 1, people: [{ id: "v-a", at: "m-x", line: "他在喝茶。", next: [{ step: 2, line: "茶涼了。" }] }], skip: { "v-b": { why: "沒有固定的地方" } } });
T("真的檔都過，每位都找得到或寫了原因", () => assert.deepStrictEqual(C.check(), []));
T("對的過；漏人、重複、地方不對、太長、用「一」、沒有那段故事、劇情角色、還沒到的日期都擋", () => {
  assert.deepStrictEqual(C.peopleErrors(good(), NPC, ["m-x"]), []);
  const bad = (f, re) => { const w = good(); f(w); const e = C.peopleErrors(w, NPC, ["m-x"], { latest: "2027-01-01" }); assert.ok(e.some(x => re.test(x)), re + "：" + e.join("／")); };
  bad(w => { delete w.skip["v-b"]; }, /沒有地方/); bad(w => { w.people.push(w.people[0]); }, /兩次/); bad(w => { w.people[0].at = "m-y"; }, /不在帳本/);
  bad(w => { w.people[0].line = "字".repeat(31); }, /30 字/); bad(w => { w.people[0].line = "一杯茶。"; }, /用「壹」/); bad(w => { w.people[0].next[0].step = 5; }, /不在他的故事/);
  bad(w => { w.people.push({ id: "t-c", at: "m-x", line: "甲。" }); }, /劇情角色/); bad(w => { w.people[0].next = [{ from: "2027-02-01", line: "甲。" }]; }, /還沒寫到/);
});
T("地圖資料不再有第二份名單；每個有人的地方都算得出來", () => {
  assert.ok(G.MAP_SPOTS.every(s => !("npc" in s)));
  const cafe = G.MAP_PEOPLE.filter(p => p.at === "m-netcafe").length; // 不寫死幾位：加人不會紅
  assert.ok(cafe >= 3); assert.strictEqual(G.mapPeople("m-netcafe", "2026-12-26", null).length, cafe);
  const all = [...new Set(G.MAP_PEOPLE.map(p => p.at))].flatMap(s => G.mapPeople(s, "2026-12-26", null).map(p => p.id));
  assert.strictEqual(all.length, new Set(all).size); assert.strictEqual(all.length, G.MAP_PEOPLE.length);
});
T("句子：故事走到那壹段才換；要全館人次的，人次沒到不換；日期的到了才換", () => {
  const p = G.MAP_PEOPLE.find(x => x.next && x.next[0].step), a = G.npcById(p.id).arc.find(x => x.step === p.next[0].step), at = (d, c) => G.mapPeople(p.at, d, c).find(x => x.id === p.id).line;
  assert.strictEqual(at(G.addDays(a.from, -1), null), p.line); assert.strictEqual(at(a.from, null), p.next[0].line);
  const q = G.MAP_PEOPLE.find(x => x.next && x.next[0].step && G.npcById(x.id).arc[x.next[0].step - 1].need), b = G.npcById(q.id).arc[q.next[0].step - 1];
  const seen = c => G.mapPeople(q.at, b.from, c).find(x => x.id === q.id).line;
  assert.strictEqual(seen({ commissions: 0, hallVisits: 0 }), q.line); assert.strictEqual(seen({ commissions: 0, hallVisits: 1e6 }), q.next[0].line);
  const D = [{ id: "v-bai", at: "m-x", line: "甲", next: [{ from: "2027-01-05", line: "乙" }, { from: "2027-01-09", line: "丙" }] }], on = d => G.mapPeople("m-x", d, null, null, D)[0].line;
  assert.deepStrictEqual(["2027-01-04", "2027-01-05", "2027-01-09"].map(on), ["甲", "乙", "丙"]);
});
T("晚上換地方：到了那個鐘點才換，清晨五點換日就回來；沒給鐘點當白天；同壹時刻只在壹個地方", () => {
  const at = h => ["m-netcafe", "m-hall"].map(s => G.mapPeople(s, "2026-12-26", null, h).filter(p => ["v-jie", "v-wei", "v-bin"].includes(p.id)).length).join();
  assert.deepStrictEqual([null, 5, 12, 18, 19, 23, 0, 4].map(at), ["3,0", "3,0", "3,0", "3,0", "0,3", "0,3", "0,3", "0,3"]);
  const j = h => G.mapPeople(h === 20 ? "m-hall" : "m-netcafe", "2026-12-26", null, h).find(p => p.id === "v-jie").line; assert.notStrictEqual(j(20), j(12));
});
T("館分兩塊：晚上才來逛的不算在館裡做事的人，不管是誰；名單上的不重複", () => {
  const at = h => G.mapHallSplit(G.mapPeople("m-hall", "2026-12-26", null, h), { "v-jie": "hall", "v-duck": "casino" }), ids = l => l.map(p => p.id), night = G.MAP_PEOPLE.filter(p => p.night && p.night.at === "m-hall").map(p => p.id);
  assert.ok(night.includes("v-wei") && night.includes("v-bin") && night.includes("v-jie"));
  for (const h of [19, 23, 0, 4]) { const r = at(h); assert.ok(r.work.length && !ids(r.work).some(id => night.includes(id)), h + " 點"); assert.strictEqual(J(ids(r.inn)), J([...night, "v-duck"])); assert.ok(r.inn.slice(0, night.length).every(p => p.line)); }
  assert.strictEqual(J(ids(at(12).work)), J(ids(at(20).work))); assert.strictEqual(J(ids(at(12).inn)), J(["v-jie", "v-duck"]));
});
T("現在在館裡：照大廳那份名單；沒有人見過的那位不列；沒登入是空的", () => {
  assert.strictEqual(J(G.mapInHouse({ hall: { ids: ["v-jie", "c-first"] }, casino: { ids: ["v-wei"] }, food: {} })), J({ "v-jie": "hall", "v-wei": "casino" }));
  assert.strictEqual(J(G.mapInHouse(null)), "{}");
});
T("帳本排好日期的句子、普通的新地方：寫到那天才放，不重複放", () => {
  const L = { world: { mapPlan: { list: [{ id: "m-n", name: "新", layer: "L1", date: "2027-01-05", x: 1, y: 2, line: "甲" }], people: [{ id: "v-a", week: "2027-W01", day: "d2", line: "乙" }] } } };
  const map = { spots: [] }, who = good(), no = () => false, yes = () => true;
  assert.strictEqual(pack.syncSpots(map, L, no).length + pack.syncPeople(who, L, no).length, 0);
  pack.syncSpots(map, L, yes); assert.strictEqual(map.spots[0].from + map.spots[0].line, "2027-01-05甲"); assert.strictEqual(pack.syncPeople(who, L, yes).length, 1);
  assert.strictEqual(who.people[0].next[1].from, "2027-01-05"); assert.strictEqual(pack.syncPeople(who, L, yes).length, 0); assert.strictEqual(pack.syncSpots(map, L, yes).length, 0);
});
console.log(`地圖上的旅客：${n} 項過`);
