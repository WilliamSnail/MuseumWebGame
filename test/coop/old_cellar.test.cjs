// 收掉的舊地下收藏庫（12-24）留下的資料還讀得進來：node test/coop/old_cellar.test.cjs（npm test 也會跑）
//   old_cellar.json 是收掉以前，用那一版的規則真的走出來的一份（假的館友）：存檔、賭場錢包、三個隊伍（帶旅客的、有人留守的、選試煉的）、記下來的限時活動。
//   規則可以刪，資料一個欄位都不能少。這份 json 不要重做、不要改（舊規則已經沒有了）。
const assert = require("assert"), { load } = require("../load_shared.cjs"), OLD = JSON.stringify(require("./old_cellar.json"));
let pass = 0, fail = 0, G;
const T = (name, fn) => { try { G = load({ __realMoney: true }); fn(JSON.parse(OLD)); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const J = x => JSON.parse(JSON.stringify(x)), D = "2026-12-24";
// a 有的，b 全部都有、值也一樣（b 可以多）：回傳少掉或變掉的路徑
const lost = (a, b, p = "") => (a && typeof a === "object" ? Object.keys(a).flatMap(k => (b && typeof b === "object" && k in b ? lost(a[k], b[k], p + "." + k) : [p + "." + k])) : a === b ? [] : [p]);

T("存檔：讀進來一個欄位都沒少、值都一樣；再存再讀也一樣", o => {
  const gift = [".profiles.challenge.hats.seq"], s = G.migrateSave(J(o.save)); assert.deepStrictEqual(lost(o.save, J(s)), gift); assert.deepStrictEqual(lost(J(s), J(G.migrateSave(J(s)))), []); // 只有帽子的流水號會變：打開帽子那天，解開過的各送壹頂（決定 0231）
  assert.deepStrictEqual(J(s.profiles.challenge.hats.list.map(x => x.hat)).sort(), ["毛帽", "紙箱頂"].sort(), "以前在舊的地下解開的兩頂，也各送壹頂");
  const P = s.profiles.challenge; for (const k of ["coopReports", "hallReport", "coopDay"]) assert.ok(P[k], k); for (const k of ["best", "floorsDone", "foes", "coopDeep", "coopNpc", "cleared"]) assert.ok(P.cellar[k], "cellar." + k);
});
T("以前走出來的都還在：走過的層、怪物圖鑑、守門掉的、看懂的事、解開的帽子、掛在展廳的報告", o => {
  const P = G.migrateSave(J(o.save)).profiles.challenge; G.ensureDay(P, D);
  assert.ok(P.cellar.floorsDone[1] && P.cellar.foes.f1g && P.limited.got["foe-f1g"]); assert.ok(G.isUnlocked(P, "帽子", "毛帽") && G.isUnlocked(P, "帽子", "紙箱頂"));
  assert.ok(G.understandList(P).some(x => x.id === "coop_dust" && x.got && x.text), "看懂的事"); assert.strictEqual(G.hallReports(P).rep.id, P.hallReport);
  for (const k of ["coopReports", "hallReport", "coopDay"]) assert.ok(!G.VISITOR_KEYS.includes(k), k + " 是帳號的，換參觀者不會不見");
});
T("新的地下接著走：舊的層數、報告、趟數都不動", o => {
  const P = G.migrateSave(J(o.save)).profiles.challenge; G.ensureDay(P, D); const keep = J({ r: P.coopReports, h: P.hallReport, d: P.coopDay, f: P.cellar.floorsDone, foes: P.cellar.foes }); G.setRng(G.mulberry32(3));
  const r = G.crateSettle(P, G.SCENE_FLOORS[1], { id: "new1", over: "win", how: "push", settled: true, san0: 60, san: 60, hurt: [], marks: [], used: [], players: 1 }, { day: D, when: "base" }); G.setRng(null); assert.ok(r);
  assert.deepStrictEqual(lost(keep, J({ r: P.coopReports, h: P.hallReport, d: P.coopDay, f: P.cellar.floorsDone, foes: P.cellar.foes })), []);
});
T("錢包：撿過的紀錄（cellarFind、finds、findChips）留著，籌碼一枚都沒變；接著從海底撈也不動它", o => {
  const w = G.casWalletFix(J(o.wallet), "2026-12-21"); assert.deepStrictEqual(lost({ c: o.wallet.cellarFind, f: o.wallet.st.finds, n: o.wallet.st.findChips, k: o.wallet.chips }, J({ c: w.cellarFind, f: w.st.finds, n: w.st.findChips, k: w.chips })), []);
  const h = Object.assign(G.casHouseFix(G.casHouseNew(), D).house, { sea: 1e8 }), r = G.casCellarDive(w, h, { id: "s", floor: 4 }, D, () => 0.5); assert.ok(r.found > 0);
  assert.deepStrictEqual(J(w.cellarFind), o.wallet.cellarFind); assert.strictEqual(w.st.finds, o.wallet.st.finds + 1); assert.strictEqual(w.st.findChips, o.wallet.st.findChips + r.found);
});
T("資料庫裡還有的舊隊伍：讀得進來、當作解散，進不去、開不了、不能帶旅客；自己可以離開", o => {
  assert.strictEqual(o.parties.length, 3);
  for (const old of o.parties) {
    const p = G.fixParty(J(old)); assert.strictEqual(p.phase, "closed"); assert.deepStrictEqual(lost(Object.assign({}, old, { phase: "closed" }), J(p)), [], "別的欄位照原樣");
    assert.ok(!G.partyJoin(p, "c", "丙", 9).ok); assert.ok(!G.partyReady(p, "a", true).ok); assert.ok(!G.canStartParty(p, "a").ok); assert.ok(!G.partyNpcAdd(p, "a", { npc: "v-photo", name: "阿岸" }, 3).ok);
    assert.ok(G.partyLeave(p, "a").ok); assert.strictEqual(p.phase, "closed");
  }
  for (const kind of G.PARTY_KINDS) assert.strictEqual(G.fixParty(G.newParty({ pid: "p", kind, leader: "a", leaderNick: "甲", now: 1 })).phase, "lobby", kind + " 照舊");
});
T("以前記下來的限時活動（多 1 趟）：讀得進來", o => assert.deepStrictEqual(J(G.eventRunFix(J(o.event))), o.event));
console.log(`舊的地下收藏庫留下的資料：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
