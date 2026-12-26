// 莊家打包（決定 0251）開關打開前：同壹串操作，胖的和打包的各跑壹遍結算，錢包和莊家每壹欄都要壹樣。不用模擬器。
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const gen = require("./pack_flow/gen.cjs");

(async () => {
  const step = path.join(os.tmpdir(), `pepe_pack_step_${process.pid}.mjs`);
  let pass = 0, fail = 0;
  try {
    process.env.PACK_SHARED = gen(step);
    process.env.PACK_STEP = pathToFileURL(step).href;
    const { SC, setup, runScenario } = await import(pathToFileURL(path.join(__dirname, "pack_flow", "scenarios.mjs")).href);
    const base = await setup("fat");
    let npcHeld = 0; // 旅客的持股（house.npcStock，決定 0249）也要走過打包那層
    for (const [name, sc] of Object.entries(SC)) {
      try {
        const r = await runScenario(base, sc);
        assert.deepStrictEqual(r.diffs, [], `第 ${r.at} 次碰錢包以後不一樣：${JSON.stringify(r.diffs)}`);
        assert.ok(r.packedAsString, "打包的那邊沒有真的打包到");
        npcHeld = Math.max(npcHeld, r.npcHeld);
        pass++;
      } catch (e) { fail++; console.log("FAIL " + name + "：" + e.message.slice(0, 600)); }
    }
    if (!npcHeld) { fail++; console.log("FAIL 沒有任何一種順序讓旅客買到股票，旅客持股沒比到"); }
  } catch (e) { fail++; console.log("FAIL 比對程式跑不起來：" + (e.stack || e.message).slice(0, 800)); }
  finally { fs.rmSync(step, { force: true }); }
  console.log(`${pass} 過、${fail} 沒過`); process.exitCode = fail ? 1 : 0;
})();
