// 讀不到行情時先不結算：有壹次讀失敗的碰錢包，之後的結果要跟「沒有那壹次」壹樣（籌碼、部位、持股、掛單）。不用模擬器。
// 用打包比對那套假行情和結算步驟（pack_flow/）。
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const gen = require("./pack_flow/gen.cjs");

(async () => {
  const step = path.join(os.tmpdir(), `pepe_noquote_step_${process.pid}.mjs`);
  let pass = 0, fail = 0;
  try {
    process.env.PACK_SHARED = gen(step);
    process.env.PACK_STEP = pathToFileURL(step).href;
    const at_ = f => import(pathToFileURL(path.join(__dirname, "pack_flow", f)).href);
    const { setup, D0 } = await at_("scenarios.mjs"), { at, CRASH, touch } = await at_("world.mjs");
    const D1 = "2026-12-16", D2 = "2026-12-17", gone = { nullTw: true, nullUs: true };
    const crash = (from, to) => ["islandforge", "handbrain"].map(id => ({ mk: "tw", id, day: D1, from, to, f: 0.75 })).concat({ mk: "tw", id: "bigassembly", day: D1, from, to, f: 1.25 });
    const money = w => Object.fromEntries(Object.entries(w.wallets).map(([k, s]) => { const x = JSON.parse(s); return [k, { chips: x.chips, pos: ((x.lev && x.lev.pos) || []).map(({ pid, ...p }) => [p.id, p.side, p.qty, p.px, !!p.hold]), own: x.stk && x.stk.own, orders: x.stk && x.stk.orders }]; }));
    const last = [["A", at(D2, "10:00")], ["M", at(D2, "10:01")], ["H", at(D2, "10:02")]];
    const base = await setup("fat", D0);
    const run = async seq => { const W = { house: base.house, wallets: { ...base.wallets } }; for (const [who, t, o] of seq) await touch(W, who, t, "fat", o || {}); return money(W); };
    const CASES = {
      "情況1": { crash: [60, 75], seq: [["B", at(D1, "09:20")], ["B", at(D1, "10:20")], ["A", at(D1, "10:30"), gone], ["A", at(D1, "10:40")], ...last] },
      "情況2": { crash: [230, 269], seq: [["B", at(D1, "10:20")], ["B", at(D2, "05:01"), gone], ...last] },
      "情況3": { crash: [230, 269], seq: [["B", at(D1, "10:20")], ["A", at(D2, "05:02"), gone], ...last] },
      "情況4": { crash: [60, 75], seq: [["B", at(D1, "10:20")], ["A", at(D1, "23:00"), gone], ["M", at(D1, "23:01"), gone], ...last] },
    };
    for (const [name, c] of Object.entries(CASES)) {
      try {
        CRASH.length = 0; CRASH.push(...crash(...c.crash));
        assert.deepStrictEqual(await run(c.seq), await run(c.seq.filter(x => !(x[2] && x[2].nullTw))));
        pass++;
      } catch (e) { fail++; console.log("FAIL " + name + "：" + e.message.slice(0, 700)); }
    }
  } catch (e) { fail++; console.log("FAIL 跑不起來：" + (e.stack || e.message).slice(0, 800)); }
  finally { fs.rmSync(step, { force: true }); }
  console.log(`${pass} 過、${fail} 沒過`); process.exitCode = fail ? 1 : 0;
})();
