// 函式這包的指紋（tools/release/fn_hash.cjs，11-16）：同樣的內容同壹個指紋；公告資料、.env 不算；函式程式改了指紋就變
const assert = require("assert"), fs = require("fs"), path = require("path"), { execFileSync } = require("../../tools/dev/child.cjs");
const { fnHash, fnNeed, files } = require("../../tools/release/fn_hash.cjs");
const { tmpDir, copyShared } = require("../tmp_dir.cjs");
const REAL = path.join(__dirname, "..", "..", "functions");
// 整包複製到暫存資料夾再算：不動真的 functions/（其他測試同時在讀它的原始碼；12-01）
const FN = tmpDir("fn-hash-");
fs.cpSync(REAL, FN, { recursive: true, filter: p => !/^(shared|node_modules)$/.test(path.relative(REAL, p).split(path.sep)[0]) });
copyShared(path.join(FN, "shared"));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
T("同樣的內容算兩次壹樣", () => assert.strictEqual(fnHash(FN).hash, fnHash(FN).hash));
T("不算 node_modules、.env、公告資料", () => { const { list } = fnHash(FN); assert.ok(list.includes("index.js") && list.includes("shared/core/config.js"), "函式程式和規則都要算進去"); assert.ok(!list.some(f => /node_modules|^\.env|notices_data/.test(f)), list.filter(f => /node_modules|^\.env|notices_data/.test(f)).join(",")); });
T("functions/ 的程式改了指紋就變", () => {
  const f = path.join(FN, "index.js"), old = fs.readFileSync(f), h0 = fnHash(FN).hash;
  try { fs.writeFileSync(f, Buffer.concat([old, Buffer.from("\n// test\n")])); assert.notStrictEqual(fnHash(FN).hash, h0); }
  finally { fs.writeFileSync(f, old); }
  assert.strictEqual(fnHash(FN).hash, h0, "改回來就回到原本的指紋");
});
T("functions/ 底下進版控的程式每一支都有算；firebase.json 的函式設定改了，指紋也要變", () => {
  const list = new Set(files(FN)), git = execFileSync("git", ["ls-files", "-z", "functions"], { cwd: path.join(REAL, ".."), encoding: "utf8" }).split("\0").filter(f => /\.(c?js|mjs|json)$/.test(f)).map(f => f.slice(10));
  assert.ok(git.length > 20); assert.deepStrictEqual(git.filter(f => !list.has(f)), [], "這幾支改了也不會部署");
  const d = tmpDir("fn-conf-"); fs.writeFileSync(path.join(d, "index.js"), "//"); assert.notStrictEqual(fnHash(d, "別的設定").hash, fnHash(d).hash);
});
T("copy_shared 複製前先清空目的資料夾：搬家後留下的舊檔會被清掉（11-20；用自己的暫存資料夾，不動真的 functions/shared/，11-21）", () => {
  const tmp = tmpDir("copy-shared-"), d = path.join(tmp, "old_stale_dir");
  fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "x.js"), "//"); fs.writeFileSync(path.join(tmp, "stale_top.js"), "//");
  copyShared(tmp);
  assert.ok(!fs.existsSync(d) && !fs.existsSync(path.join(tmp, "stale_top.js")), "舊檔要被清掉"); assert.ok(fs.existsSync(path.join(tmp, "core", "config.js")) && fs.existsSync(path.join(tmp, "day_data.js")), "新的要複製進來");
  fs.rmSync(tmp, { recursive: true, force: true });
});
// ---- 要不要部署函式：只跟「上一次」比（12-23）。以前問的是「這個指紋部署過嗎」，退回壞掉的改動時指紋跟更早那次一樣，伺服器就留在壞的 ----
const YML = fs.readFileSync(path.join(__dirname, "..", "..", ".github", "workflows", "deploy.yml"), "utf8");
// 照 deploy.yml 的步驟走一遍：live 是線上的函式，caches 是記錄（照建立的順序，讀的時候拿最新的）。noSave：第幾次存快取失敗
function world() {
  const w = { live: null, caches: [], deployed: 0 };
  w.deploy = (hash, { event = "push", fail = false, readFail = false, noSave = 0 } = {}) => {
    const last = readFail || !w.caches.length ? "" : w.caches[w.caches.length - 1], r = fnNeed(last, hash, event);
    if (!r.need) return r;
    if (noSave !== 1) w.caches.push("busy"); else if (event === "push") return { ...r, stop: true }; // 沒存到就停，還沒動正式站
    w.deployed++;
    if (fail) { w.live = "一半 " + hash; return { ...r, stop: true }; }
    w.live = hash; if (noSave !== 2) w.caches.push(hash); return r;
  };
  return w;
}
T("好的 → 壞的 → 退回好的：伺服器要跟著退回", () => { const w = world(); w.deploy("A"); w.deploy("B"); w.deploy("A"); assert.strictEqual(w.live, "A"); });
T("換到一半失敗，再退回：不可以留著一半", () => { const w = world(); w.deploy("A"); w.deploy("B", { fail: true }); w.deploy("A"); assert.strictEqual(w.live, "A"); });
T("紀錄存不進去：第一次沒存到就先不部署，第二次沒存到下次會重新部署，退回都不會漏", () => {
  let w = world(); w.deploy("A"); assert.ok(w.deploy("B", { noSave: 1 }).stop); assert.strictEqual(w.live, "A", "停的時候正式站還沒動");
  w = world(); w.deploy("A"); w.deploy("B", { noSave: 2 }); w.deploy("A"); assert.strictEqual(w.live, "A");
});
T("沒變就不部署（省錢的效果留著）；只改網頁好幾次也一樣", () => { const w = world(); w.deploy("A"); for (let i = 0; i < 5; i++) assert.strictEqual(w.deploy("A").need, false); assert.strictEqual(w.deployed, 1); });
T("沒有紀錄、讀不到紀錄、手動部署：一律連函式一起", () => {
  const w = world(); assert.ok(w.deploy("A").need, "第一次"); assert.ok(w.deploy("A", { readFail: true }).need, "讀不到"); assert.ok(w.deploy("A", { event: "workflow_dispatch" }).need, "手動");
  assert.ok(fnNeed("A\n", "A", "push").need === false, "檔案結尾的換行不算不一樣"); assert.ok(fnNeed("A", "", "push").need, "算不出指紋就照常部署");
});
T("亂數 500 串：部署成功以後，線上的一定是這次的", () => {
  let s = 7; const rnd = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 500; k++) { const w = world(); for (let i = 0; i < 12; i++) { const h = "ABC"[rnd(3)], event = rnd(8) ? "push" : "workflow_dispatch", n = rnd(9); const r = w.deploy(h, { fail: rnd(4) === 0, readFail: rnd(6) === 0, event, noSave: event === "push" && n < 3 ? n : 0 }); if (!r.stop) assert.strictEqual(w.live, h); } }
});
T("真的跑一次指令：--need 寫給流程看的 hash、need、why 都對", () => {
  const d = tmpDir("fn-need-"), src = path.join(d, "src"), rec = path.join(d, "hash"), out = path.join(d, "out"), CLI = path.join(__dirname, "..", "..", "tools", "release", "fn_hash.cjs");
  fs.mkdirSync(src); fs.writeFileSync(path.join(src, "index.js"), "//"); // 小的資料夾：快，也不會動到真的 functions/shared/
  const run = (last, event) => {
    fs.writeFileSync(out, ""); if (last === null) fs.rmSync(rec, { force: true }); else fs.writeFileSync(rec, last + "\n");
    execFileSync(process.execPath, [CLI, "--dir", src, "--need", rec, "--event", event, "--github-output"], { env: { ...process.env, GITHUB_OUTPUT: out }, stdio: "pipe" });
    return Object.fromEntries(fs.readFileSync(out, "utf8").trim().split("\n").map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  };
  const a = run(null, "push"); assert.match(a.hash, /^[0-9a-f]{32}$/); assert.strictEqual(a.need, "true", "沒有紀錄"); assert.ok(a.why);
  assert.strictEqual(run(a.hash, "push").need, "false", "跟上一次一樣"); assert.strictEqual(run("busy", "push").need, "true", "上次換到一半"); assert.strictEqual(run(a.hash, "workflow_dispatch").need, "true", "手動部署");
});
// 一步一步比對（條件、存哪裡、叫什麼名字）。上面的模擬是用 JS 重寫的，流程檔改壞了它不會知道，所以這裡逐字比；要改流程就兩邊一起改
T("deploy.yml：每一步跟上面模擬的一樣，一個字都不差", () => {
  const steps = YML.slice(YML.indexOf("\n  deploy:")).split(/\n      - /).slice(1).map(b => b.split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")));
  const HAS = "if: env.HAS_KEY == 'true'", CH = HAS + " && steps.fnh.outputs.need != 'false'", KEY = "key: fn-last-${{ github.run_id }}-${{ github.run_attempt }}-", SAVE = "uses: actions/cache/save@v4", READ = "uses: actions/cache/restore@v4", P = ["with:", "path: .fn-last"], SOFT = "continue-on-error: true";
  const want = [
    ["name: 只能從 main 部署", "if: github.ref != 'refs/heads/main'", 'run: echo "::error::只能從 main 部署，這次是 $GITHUB_REF_NAME" && exit 1'],
    ["name: 讀上一次部署的函式指紋", HAS + " && github.event_name == 'push'", SOFT, READ, ...P, KEY + "read", "restore-keys: fn-last-"],
    ["name: 這次要不要部署函式", "id: fnh", HAS, 'run: node tools/release/fn_hash.cjs --need .fn-last/hash --event "${{ github.event_name }}" --github-output'],
    ["name: 先記下正在換函式", CH, "run: mkdir -p .fn-last && echo busy > .fn-last/hash"],
    ["name: 存起來（換到一半失敗的話，下一次看得到）", CH, SOFT, SAVE, ...P, KEY + "1"],
    ["name: 確認真的存到了（沒存到就先不部署）", CH, "continue-on-error: ${{ github.event_name != 'push' }}", READ, ...P, KEY + "1", "lookup-only: true", "fail-on-cache-miss: true"],
    ["name: 部署（網頁、Firestore 和 Realtime Database 的規則、Functions）", HAS],
    ["name: 部署成功，記下線上的指紋", CH, 'run: mkdir -p .fn-last && echo "${{ steps.fnh.outputs.hash }}" > .fn-last/hash'],
    ["name: 存起來（下次一樣就不部署函式）", CH, SOFT, SAVE, ...P, KEY + "2"],
  ];
  const at = want.map(w => steps.findIndex(s => s[0] === w[0])); assert.ok(!at.includes(-1), "少了：" + want.filter((_, i) => at[i] < 0).map(w => w[0]));
  assert.deepStrictEqual(at.slice(1), at.slice(1).map((_, i) => at[1] + i), "這幾步要連在一起、照順序，中間不要插別的"); assert.ok(at[0] === 0, "「只能從 main」要是第一步");
  want.forEach((w, i) => { if (i !== 6) assert.deepStrictEqual(steps[at[i]], w); });
  const d = steps[at[6]], cmd = d.filter(l => /^(if|else|fi|npx firebase deploy)\b/.test(l) && l !== HAS).slice(-5), D = "npx firebase deploy --project prod --only hosting,firestore,database", E = " --non-interactive --force";
  assert.strictEqual(d[1], HAS); assert.deepStrictEqual(cmd, ['if [ "${{ steps.fnh.outputs.need }}" = "false" ]; then', D + E, "else", D + ",functions" + E, "fi"]);
  assert.ok(!d.some(l => /continue-on-error|always\(\)|set \+e|\|\| true/.test(l)), "部署失敗一定要停在這一步，不然會記成成功");
  assert.ok(/concurrency:\n\s+group: deploy-prod\n\s+cancel-in-progress: false/.test(YML), "部署到一半不要被下一次砍掉"); assert.ok(!YML.includes("fn-deployed-"), "不要再用「部署過嗎」的記號");
});
console.log(`${pass} passed, ${fail} failed（函式這包的指紋）`); process.exit(fail ? 1 : 0);
