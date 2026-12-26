// 德州賭神版的出場曲（shared/casino/tune.js，決定 0274）：node test/casino/tune.test.cjs（npm test 也會跑）
// 預設不放、只認那幾首、傳統版和開關關著什麼都不加、賭神版的桌子看得到誰選了什麼。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-12-27", NOW = 1_000_000;
const wallet = G => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e7; return w; };
function table(G, ed) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: {}, house, day: DAY, hlog: [] }, t = G.casHNew({ pid: "p1", lv: 0, now: NOW });
  if (ed) t.ed = ed;
  for (const u of ["A", "B"]) { ctx.wallets[u] = wallet(G); assert.ok(G.casHBuyin(t, u, u, 100000, ctx.wallets[u], ctx).ok); }
  return { t, ctx };
}
T("預設不放；選、重選、取消；不認得的不收", G => {
  const w = wallet(G);
  assert.ok(!(w.hdi && w.hdi.tune));
  assert.deepStrictEqual([G.casTuneSet(w, "b").write, w.hdi.tune], [true, "b"]);
  assert.strictEqual(G.casTuneSet(w, "b").write, false);
  for (const bad of ["zz", "toString"]) assert.ok(!G.casTuneSet(w, bad).ok);
  assert.ok(G.casTuneSet(w, "").write); assert.ok(!("tune" in w.hdi));
});
T("賭神版：全桌看得到誰選了什麼；沒選的沒有那一欄", G => {
  const { t, ctx } = table(G, "god"); G.casTuneSet(ctx.wallets.A, "c");
  const v = G.casHView(t, "B", NOW, ctx), by = u => v.seats.find(s => s.uid === u);
  assert.strictEqual(by("A").tune, "c"); assert.ok(!("tune" in by("B"))); assert.strictEqual(v.tune, "");
  assert.strictEqual(G.casHView(t, "A", NOW, ctx).tune, "c");
});
T("傳統版、道具總開關關著：畫面沒有任何出場曲的欄位", G => {
  for (const ed of [null, "god"]) {
    G.NUM.casino.holdem.items.on = ed === null;
    const { t, ctx } = table(G, ed); ctx.wallets.A.hdi = { tune: "a" };
    const v = G.casHView(t, "B", NOW, ctx);
    assert.ok(!("tune" in v) && v.seats.every(s => !("tune" in s)), String(ed));
  }
  G.NUM.casino.holdem.items.on = false; assert.ok(!G.casTuneSet(wallet(G), "a").ok);
});
T("每一首都有聲音檔，單檔 150 KB 以內", G => {
  const fs = require("fs"), path = require("path");
  for (const x of G.HD_TUNES) assert.ok(fs.statSync(path.join(__dirname, "../../web/public/sfx", x.file + ".mp3")).size <= 150 * 1024, x.name);
  for (const id of ["a", "b", "c", "d"]) assert.ok(G.HD_TUNES.some(x => x.id === id), "原本的 id 存在錢包裡，不能拿掉：" + id);
});
console.log(`tune: ${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
