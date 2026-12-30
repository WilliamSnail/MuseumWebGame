// 無頭瀏覽器關乾淨（11-27，總督查到 ui_check、shot_phone 留下 24 個 Edge、21 GB）：node test/tools/browser_cleanup.test.cjs（npm test 也會跑）
// 1. tools/ 裡開瀏覽器（--user-data-dir）的腳本，都要用 tools/dev/child.cjs 的 guardBrowser 或 killBrowserProfile 收尾。
// 2. killBrowserProfile 會刪掉暫存資料夾；沒給、給不存在的路徑不會丟錯。
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os");
const C = require("../../tools/dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.name === "node_modules" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.c?js$/.test(e.name) ? [path.join(d, e.name)] : []));

T("開瀏覽器的腳本都用共用的關法", () => {
  const bad = walk(path.join(ROOT, "tools")).filter(f => !f.endsWith(path.join("dev", "child.cjs"))).filter(f => {
    const s = fs.readFileSync(f, "utf8");
    return /--user-data-dir/.test(s) && !/guardBrowser|killBrowserProfile/.test(s) && !/(who_runs|gpu_use)\.cjs$/.test(f); // who_runs 只看誰開著、gpu_use 只讀別人開好的那個用了多少顯示卡，自己都不開瀏覽器
  }).map(f => path.relative(ROOT, f));
  assert.deepStrictEqual(bad, [], "這些腳本開了無頭瀏覽器，卻沒用 tools/dev/child.cjs 的 guardBrowser（或 killBrowserProfile）收尾：" + bad.join("、"));
});
T("killBrowserProfile 刪掉暫存資料夾；沒給、不存在都不丟錯", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "brtest_"));
  fs.writeFileSync(path.join(d, "x.txt"), "1");
  C.killBrowserProfile(d);
  assert.ok(!fs.existsSync(d), "資料夾要刪掉");
  C.killBrowserProfile(null); C.killBrowserProfile(path.join(os.tmpdir(), "brtest_沒有這個"));
});
T("無頭瀏覽器都補上：不登入、不同步、不載擴充功能；自己有寫 --disable-features 的併成壹個，不會蓋掉（12-24）", () => {
  const a = C.browserArgs(["--headless=new", "--user-data-dir=x", "--disable-sync", "about:blank"]), f = a.filter(x => x.startsWith("--disable-features="));
  assert.strictEqual(f.length, 1); assert.ok(/msForceBrowserSignIn/.test(f[0]) && /msImplicitSignin/.test(f[0])); assert.ok(a.includes("--disable-extensions")); assert.strictEqual(a.filter(x => x === "--disable-sync").length, 1); assert.strictEqual(a[a.length - 1], "about:blank", "網址還是最後壹個");
  const b = C.browserArgs(["--disable-features=Mine", "u"]).filter(x => x.startsWith("--disable-features=")); assert.strictEqual(b.length, 1); assert.ok(/msForceBrowserSignIn/.test(b[0]) && /Mine/.test(b[0]) && /BackForwardCache/.test(b[0]), "上一頁快取要關：看過的頁會整頁留著，多吃約 2 GB（12-28）");
});
T("連到自己開的那壹頁：瀏覽器自己跳出來的視窗排在前面也不會連錯；還沒開好回空的（12-24）", () => {
  const me = { type: "page", url: "about:blank", webSocketDebuggerUrl: "me" }, list = [{ type: "page", url: "edge://sync-confirmation-dialog/" }, { type: "background_page", url: "about:blank" }, me];
  assert.strictEqual(C.cdpMine(list), me); assert.strictEqual(C.cdpMine(list.slice(0, 2)), null); assert.strictEqual(C.cdpMine(null), null);
});
T("guardBrowser 回傳的 close 只跑壹次", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "brtest_")); let n = 0;
  const close = C.guardBrowser(d, { kill: () => { n++; } });
  close(); close();
  assert.strictEqual(n, 1); assert.ok(!fs.existsSync(d));
});

T("Homelab-testbed 有內顯才帶內顯參數；自己指定怎麼畫的、別台的不帶", () => {
  const box = { MUSEUM_BOX_REMOTE: "1", MUSEUM_RENDER_NODE: __filename }, has = (args, env) => C.browserArgs(args, env).includes("--use-angle=gl-egl");
  assert.ok(has(["u"], box)); assert.ok(!has(["u"], {})); assert.ok(!has(["u"], { MUSEUM_BOX_REMOTE: "1", MUSEUM_RENDER_NODE: __filename + ".沒有" })); assert.ok(!has(["--enable-unsafe-swiftshader", "u"], box));
});
console.log(`${pass} passed, ${fail} failed（無頭瀏覽器關乾淨）`);
process.exit(fail ? 1 : 0);
