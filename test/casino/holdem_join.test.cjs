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
  assert.strictEqual(JSON.stringify(Object.keys(v).sort()), JSON.stringify(["at", "bl", "free", "min", "open", "seats"]));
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
  const f = table(G, 6); assert.ok(!G.casHPublic(f).open); assert.ok(/剛好滿了/.test(ask(G, f).reason));
});
T("問：籌碼不夠、已經在桌上、有人正在問都不行；60 秒過期換人問", G => {
  const t = table(G);
  assert.ok(/最少要帶/.test(ask(G, t, "q", min(G, t) - 1).reason)); assert.ok(!ask(G, t, "h0").ok);
  const r = ask(G, t); assert.ok(r.ok); assert.strictEqual(r.until, NOW + 60000);
  assert.strictEqual(ask(G, t, "q", 1e9, NOW + 5000).until, NOW + 60000, "重送不重算");
  assert.ok(/正在問/.test(ask(G, t, "z").reason)); assert.ok(ask(G, t, "q", 1e9, NOW + 25000).ok); assert.ok(ask(G, t, "q", 1e9, NOW + 45000).ok); assert.ok(ask(G, t, "z", 1e9, NOW + 60000).ok);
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
  assert.ok(/後再問/.test(ask(G, t, "q", 1e9, NOW + 119000).reason)); assert.ok(ask(G, t, "z", 1e9, NOW + 1000).ok); G.casHJoinCancel(t, "z", NOW + 1000);
  assert.ok(ask(G, t, "q", 1e9, NOW + 120000).ok);
});
T("等的中間坐滿了：回答好也進不去", G => {
  const t = table(G, 5); ask(G, t); Object.assign(t, { seats: table(G, 6).seats, order: table(G, 6).order });
  const a = G.casHJoinAnswer(t, "h0", "q", true, NOW); assert.ok(a.ok && !a.yes && a.full);
});
T("取消；別人的取消不動", G => {
  const t = table(G); ask(G, t); assert.strictEqual(G.casHJoinCancel(t, "z", NOW).write, false); assert.ok(t.join); assert.ok(G.casHJoinCancel(t, "q", NOW).ok); assert.ok(!t.join);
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
T("移桌要他同意：沒同意、後來才在別桌坐下就不移；打到一半不移；滿了不能先把他拉出舊桌", G => {
  const seat = { seat: "還坐著" };
  assert.ok(/沒問過/.test(G.casHJoinMoveNo(seat, false, 1, false))); assert.strictEqual(G.casHJoinMoveNo(seat, true, 1, false), null);
  assert.strictEqual(G.casHJoinMoveNo({ busy: "打到一半" }, true, 1, false), "打到一半");
  assert.ok(/滿/.test(G.casHJoinMoveNo(null, true, 6, false))); assert.strictEqual(G.casHJoinMoveNo(null, false, 6, true), null);
  const t = table(G); G.casHJoinAsk(t, "q", "問", 1e9, NOW, true); assert.strictEqual(G.casHJoinAnswer(t, "h0", "q", true, NOW).asker.leave, true);
});
T("取消和答應搶同一筆：指著別桌、沒有了就不算；取消後 10 秒內不能重問同一桌", G => {
  assert.ok(G.casHAskIs({ pid: "p" }, "p")); assert.ok(!G.casHAskIs(null, "p")); assert.ok(!G.casHAskIs({ pid: "x" }, "p"));
  assert.ok(G.casHAskBusy({ pid: "x", until: NOW + 1 }, "p", NOW)); assert.ok(!G.casHAskBusy({ pid: "p", until: NOW + 1 }, "p", NOW)); assert.ok(!G.casHAskBusy({ pid: "x", until: NOW }, "p", NOW));
  const t = table(G); ask(G, t); G.casHJoinCancel(t, "q", NOW);
  assert.ok(/秒後再問/.test(ask(G, t, "q", 1e9, NOW + 9000).reason)); assert.ok(ask(G, t, "q", 1e9, NOW + 10000).ok);
});
T("問的人沒再說一聲（關掉、隱身的也一樣）就作廢", G => {
  const t = table(G); ask(G, t); assert.ok(G.casHJoinView(t, "h0", NOW + 24000).join);
  assert.ok(!G.casHJoinView(t, "h0", NOW + 25000).join); assert.ok(!G.casHJoinAnswer(t, "h0", "q", true, NOW + 25000).ok);
});
T("隱身的不佔看得見的位子：空位、問不問得了照看得見的算；真的滿了問的時候擋", G => {
  const t = table(G, 6), v = G.casHPublic(t, new Set(["h0"]));
  assert.strictEqual(v.free, 1); assert.ok(v.open); assert.strictEqual(v.seats.length, 5); assert.ok(/剛好滿了/.test(ask(G, t).reason));
});
T("公開表：舊的不蓋新的；較新的一定寫；收掉的桌寫完要刪；座位又變了照新的再寫；太久沒動不給問", G => {
  assert.ok(G.casHTableStale({ r: 5 }, 4)); assert.ok(!G.casHTableStale({ r: 5 }, 6)); assert.ok(!G.casHTableStale(null, 1));
  const a = table(G, 2); a.rev = 3; const same = Object.assign(table(G, 2), { rev: 4 }), more = Object.assign(table(G, 3), { rev: 4 });
  assert.strictEqual(G.casHTableAfter(null, a), "remove"); assert.strictEqual(G.casHTableAfter(same, a), "done"); assert.strictEqual(G.casHTableAfter(more, a), "again"); assert.strictEqual(G.casHTableAfter(a, more), "done");
});
T("自己一個人等很久的桌子還能問；沒有館友在線、桌子沒了才算收了", G => {
  const t = table(G); assert.ok(!G.casHTableGone(t, true)); assert.ok(ask(G, t, "q", 1e9, NOW + 7200000).ok);
  assert.ok(G.casHTableGone(t, false)); assert.ok(G.casHTableGone(null, true));
});
T("重送不把期限往後推；過期、換桌才重新算；桌上記的跟那一筆一樣", G => {
  const a = G.casHAskClaim(null, "p", NOW); assert.strictEqual(a.until, NOW + 60000);
  assert.strictEqual(G.casHAskClaim(a, "p", NOW + 50000).until, a.until); assert.strictEqual(G.casHAskClaim(a, "p", NOW + 60000).until, NOW + 120000); assert.strictEqual(G.casHAskClaim(a, "x", NOW).until, NOW + 60000);
  const t = table(G); G.casHJoinAsk(t, "q", "問", 1e9, NOW + 40000, false, a.until); assert.strictEqual(t.join.until, a.until);
});
T("取消沒收到那一筆就不回成功", G => {
  assert.ok(G.casHCancelReply(true, false).ok); assert.ok(/已經結束/.test(G.casHCancelReply(false, false).reason)); assert.ok(/已經答應/.test(G.casHCancelReply(false, true).reason));
});
T("自己一個人改隱身：公開那一列整個拿掉；客戶端改完會叫伺服器重寫", G => {
  assert.strictEqual(G.casHPublic(table(G, 1), new Set(["h0"])), null);
  const fs = require("fs"), path = require("path"), src = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
  assert.ok(/upd\.invisible !== undefined\) call\("casinoHoldem", \{ act: "republish" \}/.test(src("web/src/core/net_firebase.js")));
  assert.ok(/act === "republish"\) return republish\(me\)/.test(src("functions/casino/holdem.js")));
});
console.log(fail ? `德州開著的桌：${fail} 項沒過` : `德州開著的桌：${pass} 項都過`);
process.exitCode = fail ? 1 : 0;
