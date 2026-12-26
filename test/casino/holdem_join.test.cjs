// 德州：看得到開著的桌、可以要求加入（shared/casino/holdem_join.js，決定 0267）：node test/casino/holdem_join.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } };
const NOW = 1_800_000_000_000;
function table(G, humans = 1, npcs = 0) {
  const t = G.casHNew({ pid: "p", lv: 0, now: NOW });
  const add = (uid, nick, npc) => { t.seats[uid] = Object.assign({ uid, nick, stack: 100000, put: 0, bet: 0, st: "idle", hole: ["As", "Kd"] }, npc ? { npc: { id: uid.slice(4) } } : {}); t.order.push(uid); };
  for (let i = 0; i < humans; i++) add("h" + i, "館" + i);
  for (let i = 0; i < npcs; i++) add("npc:n" + i, "旅" + i, true);
  return t;
}
const min = (G, t) => G.casHBuyLimits(t).min;
const ask = (G, t, uid = "q", chips = 1e9, now = NOW) => G.casHJoinAsk(t, uid, "問" + uid, chips, now);

T("公開那份：名字、旅客、幾個位子；不放籌碼、牌、輸贏", G => {
  const t = table(G, 2, 1), v = G.casHPublic(t);
  assert.strictEqual(JSON.stringify(Object.keys(v).sort()), JSON.stringify(["bl", "free", "min", "open", "seats"]));
  assert.strictEqual(JSON.stringify(v.seats[2]), JSON.stringify({ uid: "npc:n0", nick: "旅0", npc: true, playing: true }));
  assert.strictEqual(v.free, 3); assert.ok(v.open); assert.ok(!/stack|hole|As/.test(JSON.stringify(v)));
});
T("隱身的不列；只剩隱身的和旅客就整桌不列", G => {
  const t = table(G, 2, 1);
  assert.strictEqual(G.casHPublic(t, new Set(["h0"])).seats.map(s => s.uid).join(), "h1,npc:n0");
  assert.strictEqual(G.casHPublic(t, new Set(["h0", "h1"])), null);
  t.seats.h0.leaving = t.seats.h1.leaving = true; assert.strictEqual(G.casHPublic(t), null);
});
T("只有旅客佔滿：還能問；館友滿了不能", G => {
  const t = table(G, 1, 5); assert.strictEqual(G.casHPublic(t).free, 0); assert.ok(G.casHPublic(t).open); assert.ok(ask(G, t).ok);
  const f = table(G, 6); assert.ok(!G.casHPublic(f).open); assert.ok(/坐滿/.test(ask(G, f).reason));
});
T("問：籌碼不夠、已經在桌上、有人正在問都不行；60 秒過期換人問", G => {
  const t = table(G);
  assert.ok(/最少要帶/.test(ask(G, t, "q", min(G, t) - 1).reason)); assert.ok(!ask(G, t, "h0").ok);
  const r = ask(G, t); assert.ok(r.ok); assert.strictEqual(r.until, NOW + 60000);
  assert.strictEqual(ask(G, t, "q", 1e9, NOW + 5000).until, NOW + 60000, "重送不重算");
  assert.ok(/正在問/.test(ask(G, t, "z").reason)); assert.ok(ask(G, t, "z", 1e9, NOW + 60000).ok);
});
T("小卡只給桌上的館友", G => {
  const t = table(G, 1, 1); ask(G, t);
  assert.strictEqual(G.casHJoinView(t, "h0", NOW).join.uid, "q");
  assert.ok(!G.casHJoinView(t, "q", NOW).join); assert.ok(!G.casHJoinView(t, "h0", NOW + 60000).join);
});
T("回答：兩個人同時按只算一次；不在桌上的不能答；過期不算", G => {
  const t = table(G, 2); ask(G, t);
  assert.ok(!G.casHJoinAnswer(t, "x", "q", true, NOW).ok); assert.ok(!G.casHJoinAnswer(t, "h0", "別人", true, NOW).ok);
  const a = G.casHJoinAnswer(t, "h0", "q", true, NOW); assert.ok(a.ok && a.yes);
  assert.ok(!G.casHJoinAnswer(t, "h1", "q", false, NOW).ok);
  ask(G, t); assert.ok(!G.casHJoinAnswer(t, "h0", "q", true, NOW + 60001).ok);
});
T("婉拒：同一桌 2 分鐘內不能再問，之後可以", G => {
  const t = table(G); ask(G, t); assert.strictEqual(G.casHJoinAnswer(t, "h0", "q", false, NOW).yes, false);
  assert.ok(/婉拒/.test(ask(G, t, "q", 1e9, NOW + 119000).reason)); assert.ok(ask(G, t, "z", 1e9, NOW + 1000).ok); G.casHJoinCancel(t, "z");
  assert.ok(ask(G, t, "q", 1e9, NOW + 120000).ok);
});
T("等的中間坐滿了：回答好也進不去", G => {
  const t = table(G, 5); ask(G, t); Object.assign(t, { seats: table(G, 6).seats, order: table(G, 6).order });
  const a = G.casHJoinAnswer(t, "h0", "q", true, NOW); assert.ok(a.ok && !a.yes && a.full);
});
T("取消；別人的取消不動", G => {
  const t = table(G); ask(G, t); assert.strictEqual(G.casHJoinCancel(t, "z").write, false); assert.ok(t.join); assert.ok(G.casHJoinCancel(t, "q").ok); assert.ok(!t.join);
});
T("公開那份要不要重寫：打牌中下注不算，換手、換人、籌碼用完才算", G => {
  const t = table(G, 2), a = G.casHSig(t);
  t.seats.h0.stack -= 500; t.seats.h0.put += 500; assert.strictEqual(G.casHSig(t), a);
  t.hand++; assert.notStrictEqual(G.casHSig(t), a);
  const b = G.casHSig(t); t.seats.h1.stack = 0; assert.notStrictEqual(G.casHSig(t), b);
});
T("資料庫規則：館友能讀、只有伺服器能寫", () => {
  const rules = require("../../database.rules.json").rules;
  assert.strictEqual(rules.holdemTables[".write"], false); assert.strictEqual(rules.holdemTables[".read"], rules.raceView.now[".read"]); assert.ok(!rules.holdemAsk);
});
console.log(fail ? `德州開著的桌：${fail} 項沒過` : `德州開著的桌：${pass} 項都過`);
process.exitCode = fail ? 1 : 0;
