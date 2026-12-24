// 手作坊顯示的「地下效果」（shared/core/systems.js cellarPartFx 等）要跟地下真的在算的壹樣；試煉房間的強度加成也在這裡：node test/cellar/cellar_fx.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { const G = load(); fn(G); pass++; }
 catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const mk = pick => ({ pick: Object.assign({ 稀有度: "普通", 心情: "開心", 顏色: "紅", 帽子: "沒有", 姿勢: "站著" }, pick), perfect: false });

T("巫師帽、觸手帽、紳士帽、倒立的數字，就是 teamPower、memberPower 實際加的", G => {
  const base = G.teamPower(null, [mk({}), mk({}), mk({})], null).total;
  assert.strictEqual(G.teamPower(null, [mk({ 帽子: "巫師帽" }), mk({}), mk({})], null).total - base, G.NUM.cellarFx.wizard);
  assert.strictEqual(G.teamPower(null, [mk({ 帽子: "觸手帽" }), mk({}), mk({})], null).total - base, G.NUM.cellarFx.tentacle);
  assert.strictEqual(G.memberPower(mk({ 姿勢: "倒立" }), null) - G.memberPower(mk({}), null), G.NUM.cellarFx.handstand);
});
T("沒有地下效果的選項回空；稀有度沒擲就不知道力氣；擲了才給", G => {
  assert.deepStrictEqual(Array.from(G.cellarPartFx("帽子", "沒有")), []);
  assert.strictEqual(G.cellarFxShort("帽子", "沒有"), "");
  const rare = mk({ 稀有度: "傳說級稀有" }).pick;
  assert.strictEqual(G.cellarPickFx(mk({}).pick).power, 0);
  assert.strictEqual(G.cellarPickFx(rare, { rarityKnown: true, perfect: true }).power, G.crewUnit({ pick: rare, perfect: true }).pw);
});
T("疊加（決定 0109）：比讚、巫師帽帶幾隻算幾份、最多 2 份；觸手帽只算 1 份；招式次數每多 1 隻 +1、最多 2、觸手帽 1、完美 2", G => {
  const S = G.NUM.cellarFx.stack, W = G.NUM.cellarFx.wizard, base = G.teamPower(null, [mk({}), mk({}), mk({})], null).total, d = team => G.teamPower(null, team, null).total - base;
  assert.strictEqual(d([mk({ 帽子: "巫師帽" }), mk({}), mk({})]), W);
  assert.strictEqual(d([mk({ 帽子: "巫師帽" }), mk({ 帽子: "巫師帽" }), mk({})]), W * Math.min(2, S.wizard));
  assert.strictEqual(d([mk({ 帽子: "巫師帽" }), mk({ 帽子: "巫師帽" }), mk({ 帽子: "巫師帽" })]), W * S.wizard, "第三頂不算");
  assert.strictEqual(d([mk({ 姿勢: "比讚" }), mk({}), mk({})]), 3);
  assert.strictEqual(d([mk({ 姿勢: "比讚" }), mk({ 姿勢: "比讚" }), mk({})]), 3 * S.like, "兩隻比讚 ×2");
  assert.strictEqual(d([mk({ 姿勢: "比讚" }), mk({ 姿勢: "比讚" }), mk({ 姿勢: "比讚" })]), 3 * S.like);
  assert.strictEqual(d([mk({ 帽子: "觸手帽" }), mk({ 帽子: "觸手帽" }), mk({ 帽子: "觸手帽" })]), G.NUM.cellarFx.tentacle, "觸手帽疊了也只算壹份");
  const seat = (picks, perfect) => ({ id: "a", pepes: picks.map(p => ({ pick: mk(p).pick, power: 3, down: false, perfect: !!perfect })), used: {}, san: 10 });
  assert.strictEqual(G.fightMoveUses(seat([{ 姿勢: "斯拉夫蹲" }]), "squat"), 1);
  assert.strictEqual(G.fightMoveUses(seat([{ 姿勢: "斯拉夫蹲" }, { 姿勢: "斯拉夫蹲" }]), "squat"), 2, "兩隻蹲擋兩次");
  assert.strictEqual(G.fightMoveUses(seat([{ 姿勢: "斯拉夫蹲" }, { 姿勢: "斯拉夫蹲" }, { 姿勢: "斯拉夫蹲" }]), "squat"), 2, "最多 2 次");
  assert.strictEqual(G.fightMoveUses(seat([{ 帽子: "觸手帽" }, { 帽子: "觸手帽" }]), "tentacle"), 1, "觸手帽 1 次");
  assert.strictEqual(G.fightMoveUses(seat([{ 帽子: "觸手帽" }], true), "tentacle"), 2, "完美觸手帽 2 次");
  assert.strictEqual(G.fightMoveUses(seat([{ 帽子: "棒球帽" }], true), "cap"), 2);
});
// 翊文 12-22：「另外這些在手作彷也會更新嗎，本來就是自動連動的才對吧?」
T("手作坊的說明跟選隊員逐字壹樣", G => {
  const base = { 稀有度: "普通", 心情: "開心", 顏色: "橘", 帽子: "沒有", 姿勢: "站著" };
  for (const cat of ["心情", "顏色", "帽子", "姿勢"]) for (const o of G.PEPE_PARTS.find(p => p.name === cat).options) {
    const pick = Object.assign({}, base, { [cat]: o.name }), crew = Array.from(G.crewTraits({ pick })).filter(t => t.from === cat), ws = Array.from(G.cellarPickFx(pick, { rarityKnown: true }).lines).filter(l => l.cat === cat && l.where !== "館內");
    assert.strictEqual(ws.length, crew.length, o.name); crew.forEach((t, i) => assert.ok(ws[i].text.includes(t.say) && (!t.n || ws[i].text.includes(`${t.n} 次`)), o.name));
    if (crew.length) assert.strictEqual(G.cellarFxShort(cat, o.name), crew[0].word);
  }
  const f = G.cellarPickFx(Object.assign({}, base, { 稀有度: "超稀有" }), { rarityKnown: true }); assert.strictEqual(f.power, G.crewUnit({ pick: Object.assign({}, base, { 稀有度: "超稀有" }) }).pw); assert.strictEqual(f.role, "鼓舞");
});
console.log(`${pass} passed, ${fail} failed（手作坊的地下效果）`);
process.exit(fail ? 1 : 0);
