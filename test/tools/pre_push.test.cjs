// git push 前的檢查：有一樣沒過就不推；掛鉤裝得上、自己設過別的不動
const assert = require("assert");
const fs = require("fs"), path = require("path");
const P = require("../../tools/release/pre_push.cjs"), Q = require("../../tools/release/quick.cjs");
const { execFileSync } = require("../../tools/dev/child.cjs");
const { tmpDir } = require("../tmp_dir.cjs");
const root = path.join(__dirname, "..", "..");

let pass = 0, fail = 0;
const T = (name, fn) => { const log = console.log; try { console.log = () => {}; fn(); console.log = log; pass++; } catch (e) { console.log = log; fail++; console.log("FAIL", name, "\n   ", e.stack || e.message); } };

T("掛鉤檔叫得到 pre_push.cjs；要擋的每一樣 npm run quick 也查", () => {
  assert.ok(fs.readFileSync(path.join(root, P.HOOKS, "pre-push"), "utf8").includes("exec node tools/release/pre_push.cjs"));
  const quick = new Set(Q.CHECKS.map(c => c.run[0]));
  P.CHECKS.forEach(([f]) => assert.ok(fs.existsSync(path.join(root, f)) && quick.has(f), f));
});
T("一樣沒過就回 1", () => {
  const d = tmpDir("pre_push");
  fs.writeFileSync(path.join(d, "ok.js"), ""); fs.writeFileSync(path.join(d, "no.js"), "process.exit(1)");
  assert.strictEqual(P.main(d, [["ok.js"]]), 0);
  assert.strictEqual(P.main(d, [["ok.js"], ["no.js"]]), 1);
});
T("install：沒設就設、設過別的不動", () => {
  const d = tmpDir("pre_push_git"), get = () => execFileSync("git", ["config", "--get", "core.hooksPath"], { cwd: d, encoding: "utf8" }).trim();
  execFileSync("git", ["init", "-q"], { cwd: d });
  P.install(d); assert.strictEqual(get(), P.HOOKS);
  execFileSync("git", ["config", "core.hooksPath", "mine"], { cwd: d }); P.install(d); assert.strictEqual(get(), "mine");
});

console.log(`${pass} passed, ${fail} failed（推之前的檢查）`);
process.exit(fail ? 1 : 0);
