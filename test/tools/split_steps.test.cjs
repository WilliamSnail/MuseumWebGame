// 整套測試分三份同時跑：三份加起來要剛好等於全部（不漏、不重複），ci.yml、deploy.yml 寫的份數要對，任何一份沒過 test 要是紅的
const assert = require("assert");
const fs = require("fs"), path = require("path");
const { execFileSync } = require("../../tools/dev/child.cjs");
const { splitSteps } = require("./split_steps.cjs");
const root = path.join(__dirname, "..", "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const list = (...a) => execFileSync(process.execPath, ["test/run_all.cjs", "--list", ...a], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(l => !l.startsWith("當成"));

let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack || e.message); } };

T("三份加起來剛好是整套，順序照舊", () => {
  const all = list(), parts = [1, 2, 3].map(i => list("--part", `${i}/3`));
  assert.ok(all.length > 300);
  assert.deepStrictEqual(parts.flat().sort(), all.slice().sort());
  parts.forEach(p => assert.deepStrictEqual(p, all.filter(x => p.includes(x))));
});
T("照秒數分：最重的那份不會超過平均太多", () => {
  const t = JSON.parse(read("test/tools/times.json")), all = list();
  const load = splitSteps(all, 3, t).map(p => p.reduce((s, i) => s + (t[all[i]] || 1), 0));
  const avg = load.reduce((a, b) => a + b) / 3, big = Math.max(...all.map(k => t[k] || 1));
  assert.ok(Math.max(...load) <= avg + big, load.join("、"));
});
T("份數寫錯不會安靜地跑零項", () => {
  for (const bad of ["0/3", "4/3", "x"]) assert.throws(() => list("--part", bad));
});
T("ci.yml、deploy.yml：1、2、3 份都在，指令的總份數一樣", () => {
  for (const f of [".github/workflows/ci.yml", ".github/workflows/deploy.yml"]) {
    const y = read(f);
    assert.ok(y.includes("part: [1, 2, 3]") && y.includes("--part ${{ matrix.part }}/3"), f);
    assert.ok(y.includes("fail-fast: false"), f);
  }
});
T("ci.yml 最後的 test：等三份和打包，always()，沒有全部 success 就紅", () => {
  const ci = read(".github/workflows/ci.yml"), t = ci.slice(ci.indexOf("\n  test:\n"));
  assert.ok(t.includes("needs: [part, rest]") && t.includes("if: always()"));
  assert.ok(t.includes('test "${{ needs.part.result }}" = success') && t.includes('test "${{ needs.rest.result }}" = success'));
  assert.ok(!/continue-on-error/.test(ci));
});

console.log(`${pass} passed, ${fail} failed（測試分三份）`);
process.exit(fail ? 1 : 0);
