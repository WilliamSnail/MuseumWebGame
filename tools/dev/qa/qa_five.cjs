// QA：前一天開始、過了早上五點才結束的（12-25）。時間用假時鐘撥，伺服器的程式在這個行程裡直接叫，資料寫在模擬器。
// 雲端：npm run cloud -- mid --screens 過五點伺服器　　本機：
//   npm run local -- --set 8 --port 5398（放背景）→ npm run qa:run -- --set 8 tools/dev/qa/qa_five.cjs
// 新的一種寫成 CASES 的一格：前一天 04:50 做一半，撥到 05:10 再做完，看有沒有少拿、有沒有卡住、會不會拿兩次。
const assert = require("assert");
const D1 = "2027-01-06", D2 = "2027-01-07", D3 = "2027-01-08"; // 星期三、四、五：只看換日，不混到換週。要在 NUM.story.pts.chipFrom 之後
const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
const house = async (q, fields) => { const ref = q.db.doc("casinoHouse/main"), h = JSON.parse((await ref.get()).data().data); if (fields) { Object.assign(h, fields); await ref.update({ data: JSON.stringify(h) }); } return h; };

const CASES = {
  async 拚經濟沒收手(q, me) {
    for (const op of ["stop", "more"]) {
      q.clock(op === "stop" ? `${D2} 04:50` : `${D3} 04:50`); let r = null;
      for (let i = 0; i < 30 && !(r && r.econRes.win); i++) { if (i && i % 3 === 0) await q.patch(me, { "ec.n": 0 }); r = ok(await q.casino(me, { act: "econCard", op: "start", card: 0 }), "開拚"); }
      assert.ok(r.econCard.run && r.econCard.run.today, "拚到第一關，沒收手");
      q.clock(20); const v = ok(await q.casino(me, { act: "open" }), "過了五點打開賭場"); assert.ok(v.econCard.run && !v.econCard.run.today, "還看得到昨天那場");
      const b0 = (await house(q)).bankroll, x = ok(await q.casino(me, { act: "econCard", op }), "按" + (op === "stop" ? "收手" : "追加"));
      assert.strictEqual(x.econRes.op, "stop"); assert.ok(x.econRes.amount > 0 && !x.econRes.bust, "當成收手"); assert.strictEqual((await house(q)).bankroll - b0, x.econRes.amount, "撥給莊家");
      const w = ok(await q.casino(me, { act: "open" }), "再打開"); assert.strictEqual(w.econCard.run, null, "真的寫回去了，回得到選卡"); assert.strictEqual(w.econCard.left, w.econCard.perDay, "沒有用掉今天的次數");
    }
  },
  async 任務籌碼(q, me) {
    const uid = await q.uid(me), P = q.G.newProfile("challenge"), S = q.G.storyState(P); S.chipDue = { [D1]: { casino: 1, bank: 1, food: 1 } };
    await q.db.doc("saves/" + uid).set({ data: JSON.stringify({ v: 3, current: "challenge", profiles: { challenge: P } }), rev: 1 });
    await q.db.doc("taskAct/" + uid).set({ days: { [D1]: { casino: true, bank: true, food: true } } });
    const C = q.G.NUM.story.pts, full = (await house(q)).budget;
    q.clock(`${D2} 04:50`); await q.casino(me, { act: "open" }); await house(q, { budget: 1000 });
    const a = ok(await q.casino(me, { act: "taskChips" }), "資金不夠時領"); assert.ok(a.short && a.got === 0, "先不付");
    q.clock(20); await q.casino(me, { act: "open" }); await house(q, { budget: Math.max(full, 1e9) });
    const c0 = (await q.wallet(me)).chips, b = ok(await q.casino(me, { act: "taskChips" }), "隔天領");
    assert.strictEqual(b.got, C.taskChip * C.taskChipDay, "昨天的補得到，照舊一天最多 2 個"); assert.strictEqual((await q.wallet(me)).chips - c0, b.got); assert.deepStrictEqual(Array.from(b.seen), [D1]);
    assert.strictEqual(ok(await q.casino(me, { act: "taskChips" }), "再領一次").got, 0, "不會拿兩次");
  },
  async 每週積分(q, me) { // 上週的 500 分沒付到，隔天只是進館也補得到
    const uid = await q.uid(me), P = q.G.newProfile("challenge"), C = q.G.NUM.story.pts; q.G.storyState(P).weeks = { [q.G.isoWeek(q.G.addDays(D2, -7))]: { miles: { 500: q.G.addDays(D2, -4) } } };
    await q.db.doc("saves/" + uid).set({ data: JSON.stringify({ v: 3, current: "challenge", profiles: { challenge: P } }), rev: 1 });
    q.clock(`${D2} 12:00`); await q.casino(me, { act: "open" }); const full = (await house(q)).budget; await house(q, { budget: 1000 });
    assert.ok(ok(await q.casino(me, { act: "taskChips" }), "資金不夠時領").short, "先不付");
    q.clock(`${D3} 05:10`); await q.casino(me, { act: "open" }); await house(q, { budget: Math.max(full, 1e9) });
    const got = ok(await q.casino(me, { act: "taskChips" }), "隔天").got; assert.ok(C.boxes.some(b => b.chips === got), "補到一個禮盒 " + got);
    assert.strictEqual(ok(await q.casino(me, { act: "taskChips" }), "再問一次").got, 0, "只補一次");
  },
};

module.exports = async q => {
  let bad = 0; const t0 = performance.now(); // 不用 Date.now()：裡面撥了假時鐘
  for (const [name, run] of Object.entries(CASES)) { const me = "五點" + name; await q.users(me, { chips: 5000000 }); try { await run(q, me); console.log(`✓ ${name}`); } catch (e) { bad++; console.log(`✗ ${name}：${e.message}`); } }
  console.log(bad ? `有 ${bad} 種不對` : `✓ 過五點伺服器：${Object.keys(CASES).length} 種都對（${Math.round((performance.now() - t0) / 1000)} 秒）`); if (bad) process.exit(1);
};
