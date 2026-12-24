// 本機網頁沒人用會自己關（tools/dev/web_idle.cjs，12-23：停掉背景工作回報成功，網頁卻留了四個小時）。真的開一個 vite 走一遍
const assert = require("assert"), path = require("path");
const { spawn } = require("../../tools/dev/child.cjs");
const { whyClose, askWeb, ROOT } = require("../../tools/dev/web_idle.cjs"), { webs, webLine } = require("../../tools/dev/who_runs.cjs"), { freePort } = require("../../tools/check/ui_check.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 該不該關
const q = (o, d) => whyClose(Object.assign({ port: 5497, pages: 0, idleMin: 0, limit: 30 }, o)) !== null;
assert.strictEqual(q({ idleMin: 29 }), false, "還沒到 30 分鐘不關");
assert.strictEqual(q({ idleMin: 30 }), true, "30 分鐘沒人用就關");
assert.strictEqual(q({ idleMin: 60, pages: 1 }), false, "有頁面開著，先不關");
assert.strictEqual(q({ idleMin: 180, pages: 1 }), true, "忘了關的分頁，三小時後也關");
assert.strictEqual(q({ idleMin: 999, port: 5173 }), false, "人自己開的 5173 不關");
assert.strictEqual(q({ idleMin: 999, keep: true }), false, "環境變數說不要關就不關");
assert.strictEqual(q({ idleMin: 119, limit: 120, local: true }), false, "npm run local 開的：兩小時內不收");
assert.strictEqual(q({ idleMin: 120, limit: 120, local: true, port: 5173 }), true, "兩小時沒人用整套收掉");
assert.strictEqual(q({ idleMin: 200, limit: 120, local: true, pages: 1 }), false, "有頁面開著等兩倍");

// 從程式清單認出本機網頁
const v = "E:\\MuseumWebGame\\wt\\alpha\\node_modules\\.bin\\\\..\\vite\\bin\\vite.js";
const l = [{ id: 1, pp: 0, n: "node.exe", c: `"node" "${v}" --port 5497 --strictPort`, min: 285 }, { id: 2, pp: 0, n: "node.exe", c: `node "${v}" build`, min: 1 }, { id: 3, pp: 0, n: "node.exe", c: "node C:\\other\\vite\\bin\\vite.js --port 5000", min: 9 }, { id: 4, pp: 0, n: "node.exe", c: `"node" "${v}"`, min: 3 }];
assert.deepStrictEqual(webs(l).map(x => [x.port, x.who, x.id]), [[5497, "alpha", 1], [5173, "alpha", 4]], "打包的、別的專案的不算");
assert.ok(webLine(webs(l)[0], { pages: 0, idleMin: 280 }).includes("280 分鐘沒人用"));

// 真的開一個：說得出是這個資料夾開的；沒人用就自己結束
(async () => {
  const port = await freePort(), url = `http://localhost:${port}/`, t0 = Date.now();
  const p = spawn(process.execPath, [path.join(ROOT, "node_modules/vite/bin/vite.js"), "--port", String(port), "--strictPort", "--host", "localhost"], { cwd: ROOT, stdio: "ignore", env: Object.assign({}, process.env, { MUSEUM_WEB_IDLE_MIN: "0.1", MUSEUM_WEB_KEEP: "" }) });
  let code = null; p.on("exit", c => { code = c; });
  try {
    let w = null; while (!w && code === null && Date.now() - t0 < 60000) { await sleep(300); w = await askWeb(url); }
    assert.ok(w, "本機網頁要開得起來，而且說得出自己是誰"); assert.strictEqual(path.relative(w.root, ROOT), "", "是這個資料夾開的");
    const t1 = Date.now(); while (code === null && Date.now() - t1 < 45000) await sleep(300);
    assert.strictEqual(code, 0, "沒人用要自己結束"); assert.strictEqual(await askWeb(url), null, "關了以後沒有回應");
    console.log(`web_idle：11 passed（真的開一個，${Math.round((Date.now() - t1) / 1000)} 秒後自己關了）`);
  } finally { if (code === null) p.kill(); }
})().catch(e => { console.error(e.message); process.exit(1); });
