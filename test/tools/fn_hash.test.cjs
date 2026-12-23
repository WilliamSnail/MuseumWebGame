// 函式這包的指紋（tools/release/fn_hash.cjs，11-16）：同樣的內容同壹個指紋；公告資料、.env 不算；函式程式改了指紋就變
const assert = require("assert"), fs = require("fs"), path = require("path");
const { fnHash, fnNeed } = require("../../tools/release/fn_hash.cjs");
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
T("copy_shared 複製前先清空目的資料夾：搬家後留下的舊檔會被清掉（11-20；用自己的暫存資料夾，不動真的 functions/shared/，11-21）", () => {
  const tmp = tmpDir("copy-shared-"), d = path.join(tmp, "old_stale_dir");
  fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "x.js"), "//"); fs.writeFileSync(path.join(tmp, "stale_top.js"), "//");
  copyShared(tmp);
  assert.ok(!fs.existsSync(d) && !fs.existsSync(path.join(tmp, "stale_top.js")), "舊檔要被清掉"); assert.ok(fs.existsSync(path.join(tmp, "core", "config.js")) && fs.existsSync(path.join(tmp, "day_data.js")), "新的要複製進來");
  fs.rmSync(tmp, { recursive: true, force: true });
});
// ---- 要不要部署函式：只跟「上一次」比（12-23）。以前問的是「這個指紋部署過嗎」，退回壞掉的改動時指紋跟更早那次一樣，伺服器就留在壞的 ----
const YML = fs.readFileSync(path.join(__dirname, "..", "..", ".github", "workflows", "deploy.yml"), "utf8");
// 照 deploy.yml 的步驟走一遍：live 是線上的函式，caches 是記錄（照建立的順序，讀的時候拿最新的）
function world() {
  const w = { live: null, caches: [], deployed: 0 };
  w.deploy = (hash, { event = "push", fail = false, readFail = false } = {}) => {
    const last = readFail || !w.caches.length ? "" : w.caches[w.caches.length - 1], r = fnNeed(last, hash, event);
    if (!r.need) return r;
    w.caches.push("busy"); w.deployed++;
    if (fail) { w.live = "一半 " + hash; return r; }
    w.live = hash; w.caches.push(hash); return r;
  };
  return w;
}
T("好的 → 壞的 → 退回好的：伺服器要跟著退回", () => { const w = world(); w.deploy("A"); w.deploy("B"); w.deploy("A"); assert.strictEqual(w.live, "A"); });
T("換到一半失敗，再退回：不可以留著一半", () => { const w = world(); w.deploy("A"); w.deploy("B", { fail: true }); w.deploy("A"); assert.strictEqual(w.live, "A"); });
T("沒變就不部署（省錢的效果留著）；只改網頁好幾次也一樣", () => { const w = world(); w.deploy("A"); for (let i = 0; i < 5; i++) assert.strictEqual(w.deploy("A").need, false); assert.strictEqual(w.deployed, 1); });
T("沒有紀錄、讀不到紀錄、手動部署：一律連函式一起", () => {
  const w = world(); assert.ok(w.deploy("A").need, "第一次"); assert.ok(w.deploy("A", { readFail: true }).need, "讀不到"); assert.ok(w.deploy("A", { event: "workflow_dispatch" }).need, "手動");
  assert.ok(fnNeed("A\n", "A", "push").need === false, "檔案結尾的換行不算不一樣"); assert.ok(fnNeed("A", "", "push").need, "算不出指紋就照常部署");
});
T("亂數 500 串：部署成功以後，線上的一定是這次的", () => {
  let s = 7; const rnd = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 500; k++) { const w = world(); for (let i = 0; i < 12; i++) { const h = "ABC"[rnd(3)], fail = rnd(4) === 0; const r = w.deploy(h, { fail, readFail: rnd(6) === 0, event: rnd(8) ? "push" : "workflow_dispatch" }); if (!r.need || !fail) assert.strictEqual(w.live, h); } }
});
T("deploy.yml 照這個順序：先擋掉別的分支 → 讀上一次 → 決定 → 先記正在換 → 部署 → 成功才記指紋", () => {
  const at = s => { const i = YML.indexOf(s); assert.ok(i > 0, "deploy.yml 找不到 " + s); return i; };
  const order = [at("if: github.ref != 'refs/heads/main'"), at("restore-keys: fn-last-"), at("fn_hash.cjs --need .fn-last/hash"), at("echo busy > .fn-last/hash"), at("key: fn-last-${{ github.run_id }}-${{ github.run_attempt }}-1"), at("firebase deploy --project prod --only hosting,firestore,database,functions"), at("echo \"${{ steps.fnh.outputs.hash }}\" > .fn-last/hash"), at("key: fn-last-${{ github.run_id }}-${{ github.run_attempt }}-2")];
  assert.deepStrictEqual(order, order.slice().sort((a, b) => a - b), "步驟的順序不對");
  assert.ok(!YML.includes("fn-deployed-"), "不要再用「部署過嗎」的記號"); assert.ok(!/fn-last-[\s\S]{0,200}lookup-only/.test(YML), "要真的讀出內容來比，不能只問有沒有");
});
console.log(`${pass} passed, ${fail} failed（函式這包的指紋）`); process.exit(fail ? 1 : 0);
