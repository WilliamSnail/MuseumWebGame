// 讀不到行情時先不結算：整個動作不做、什麼都不存。不用模擬器。
const assert = require("assert"), fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const root = path.join(__dirname, "..", "..");

(async () => {
  const { quoteCache, bothQuotes } = await import(pathToFileURL(path.join(root, "functions/stock/quote_read.js")).href);
  let pass = 0, fail = 0;
  const T = async (name, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL " + name + "：" + e.message.slice(0, 500)); } };
  const fake = () => {
    const s = { t: 1000000, reads: 0, down: false, doc: { v: 1 } };
    s.get = quoteCache(async () => { s.reads++; if (s.down) throw new Error("x"); return s.doc; }, { ttl: 8000, name: "假", now: () => s.t });
    return s;
  };
  const warn = console.warn; console.warn = () => {};
  await T("讀失敗回 undefined、還沒有這份回 null", async () => {
    const a = fake(); a.down = true; assert.strictEqual(await a.get(), undefined);
    const b = fake(); b.doc = null; assert.strictEqual(await b.get(), null);
  });
  await T("一分鐘內讀到過的還能用，過了就不能", async () => {
    const a = fake(); await a.get(); a.down = true;
    a.t += 59000; assert.deepStrictEqual(await a.get(), { v: 1 });
    a.t += 2000; assert.strictEqual(await a.get(), undefined);
  });
  await T("失敗以後 8 秒內不再讀，指定再讀才讀", async () => {
    const a = fake(); a.down = true; await a.get();
    a.t += 7000; await a.get(); assert.strictEqual(a.reads, 1);
    await a.get(true); assert.strictEqual(a.reads, 2);
    a.t += 8000; a.down = false; assert.deepStrictEqual(await a.get(), { v: 1 });
  });
  await T("壹邊或兩邊讀不到：整個不做", async () => {
    for (const [x, y] of [[true, false], [false, true], [true, true]]) {
      const tw = fake(), us = fake(); tw.down = x; us.down = y;
      assert.strictEqual(await bothQuotes(tw.get, us.get), null);
    }
  });
  await T("第壹次失敗、馬上再讀成功：照常", async () => {
    const tw = fake(), us = fake(); let n = 0;
    const once = quoteCache(async () => { if (!n++) throw new Error("x"); return { v: 2 }; }, { ttl: 8000, name: "假" });
    assert.deepStrictEqual(await bothQuotes(once, us.get), { tw: { v: 2 }, us: { v: 1 } });
    assert.deepStrictEqual(await bothQuotes(tw.get, us.get), { tw: { v: 1 }, us: { v: 1 } });
  });
  console.warn = warn;
  await T("playCore 在交易開始以前就丟出去（什麼都不會存）", async () => {
    const src = fs.readFileSync(path.join(root, "functions/casino/core.js"), "utf8");
    const body = src.slice(src.indexOf("export async function playCore"));
    const stop = body.indexOf("if (!q) throw new HttpsError("), txn = body.indexOf("runTransaction");
    assert.ok(stop > 0 && stop < txn, "要在交易以前丟");
    assert.ok(!/\b(set|update|create|delete)\(/.test(body.slice(0, stop)), "丟出去以前不能有寫入");
    assert.ok(!/stocks(Tw|Us)\(\)/.test(src), "行情只能經過 bothQuotes 讀");
  });
  console.log(`${pass} 過、${fail} 沒過`); process.exitCode = fail ? 1 : 0;
})();
