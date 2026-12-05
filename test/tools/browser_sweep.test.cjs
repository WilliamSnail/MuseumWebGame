// tools/dev/child.cjs 的 sweepStaleBrowsers：開瀏覽器的 node 已經不在（被硬關），下次開瀏覽器前要把它留下的設定資料夾收掉；還活著的不能動
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os");
const { sweepStaleBrowsers } = require("../../tools/dev/child.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.message); } };
T("PID 已經不在的收掉、還活著的留著", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sweep-test-")), dead = path.join(root, "a"), live = path.join(root, "b");
  fs.mkdirSync(dead); fs.mkdirSync(live); fs.writeFileSync(path.join(dead, ".owner"), "999999"); fs.writeFileSync(path.join(live, ".owner"), String(process.pid));
  const n = sweepStaleBrowsers(root);
  assert.strictEqual(n, 1); assert.ok(!fs.existsSync(dead), "死掉的資料夾刪了"); assert.ok(fs.existsSync(live), "自己的留著");
  fs.rmSync(root, { recursive: true, force: true });
});
console.log(`${pass} passed, ${fail} failed（無頭瀏覽器收乾淨）`);
process.exit(fail ? 1 : 0);
