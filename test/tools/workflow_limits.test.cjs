// GitHub 流程的時間上限和卡住重跑（12-28）：node test/tools/workflow_limits.test.cjs
// 沒寫上限的工作卡住會掛六小時，後面的部署全在等。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { decide } = require("../../tools/release/stuck_rerun.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const DIR = path.join(__dirname, "..", "..", ".github", "workflows");
const files = fs.readdirSync(DIR).filter(f => /\.ya?ml$/.test(f));
const read = f => fs.readFileSync(path.join(DIR, f), "utf8").replace(/\r\n/g, "\n");

// 重複的鍵 GitHub 整個檔讀不懂：PR 上沒有任何檢查，看起來像沒事。照縮排認「同一塊」，| 和 > 下面的字不看
function dupKeys(text) {
  const bad = [], stack = [];
  let skip = -1;
  text.split("\n").forEach((line, i) => {
    const n = line.length - line.trimStart().length, t = line.slice(n);
    if (skip >= 0 && (!t || n > skip)) return;
    skip = -1;
    if (!t || t[0] === "#") return;
    const m = /^((?:- +)?)([^\s:'"#][^:#]*|"[^"]*"|'[^']*'):(?:\s+(.*))?$/.exec(t);
    const at = n + (m ? m[1].length : 0);
    while (stack.length && stack[stack.length - 1].at > at) stack.pop();
    if (!m) return;
    if (m[1] && stack.length && stack[stack.length - 1].at === at) stack.pop(); // 清單的下一項
    if (!stack.length || stack[stack.length - 1].at < at) stack.push({ at, keys: new Set() });
    const keys = stack[stack.length - 1].keys;
    if (keys.has(m[2])) bad.push(`${i + 1}: ${m[2]}`);
    keys.add(m[2]);
    if (/^[|>]/.test(m[3] || "")) skip = at;
  });
  return bad;
}
T("抓得到重複的鍵", () => {
  assert.deepStrictEqual(dupKeys("a:\n  x: 1\n  x: 2\n"), ["3: x"]);
  assert.deepStrictEqual(dupKeys("s:\n  - uses: a\n    timeout-minutes: 3\n    timeout-minutes: 3\n  - uses: b\n    with:\n      k: 1\n"), ["4: timeout-minutes"]);
  assert.deepStrictEqual(dupKeys("s:\n  - run: |\n      a: 1\n      a: 2\n  - run: x\nb:\n  k: 1\nc:\n  k: 1\n"), []);
});
T("流程檔沒有重複的鍵", () => {
  assert.deepStrictEqual(files.flatMap(f => dupKeys(read(f)).map(d => `${f}:${d}`)), []);
});

T("每個工作都要寫 timeout-minutes", () => {
  const bad = [];
  for (const f of files) {
    const jobs = read(f).split(/^jobs:\n/m)[1] || "";
    for (const block of jobs.split(/^(?=  [\w-]+:\s*$)/m)) {
      const id = /^  ([\w-]+):/.exec(block);
      if (id && !/^    uses:/m.test(block) && !/^    timeout-minutes:/m.test(block)) bad.push(`${f} 的 ${id[1]}`);
    }
  }
  assert.deepStrictEqual(bad, []);
});
T("每個 checkout 步驟另外有短的上限", () => {
  const bad = [];
  for (const f of files) for (const step of read(f).split(/^(?=\s*- )/m)) {
    if (!/uses: actions\/checkout@/.test(step)) continue;
    const n = /^\s+timeout-minutes: (\d+)/m.exec(step);
    if (!n || +n[1] > 5) bad.push(f);
  }
  assert.deepStrictEqual(bad, []);
});

const TIME = "The job running on runner X has exceeded the maximum execution time of 15 minutes.", STEP = "The action 'actions/checkout@v5' has timed out after 3 minutes.";
const run = (name, more) => Object.assign({ name, attempt: 1, sha: "a", head: "a" }, more);
const job = (name, conclusion, ...notes) => ({ name, conclusion, notes });
const deploy = (...extra) => [job("test (1)", "success"), job("test (2)", "failure", STEP), job("prepare", "success"), job("deploy", "skipped"), ...extra];

T("測試卡在 checkout、整個工作逾時：重跑一次", () => {
  assert.ok(decide(run("Deploy"), deploy()).rerun);
  assert.ok(decide(run("CI"), [job("part (1)", "cancelled", TIME, "The operation was canceled."), job("rest", "success"), job("test", "failure", "Process completed with exit code 1.")]).rerun);
});
T("測試沒過、取消、重跑過、分支往前、部署開始過：都不重跑", () => {
  const no = (r, jobs, why) => assert.ok(!decide(r, jobs).rerun, why);
  no(run("CI"), [job("part (1)", "failure", "Process completed with exit code 1."), job("test", "failure")], "沒過");
  no(run("CI"), [job("part (1)", "cancelled", TIME), job("part (2)", "failure", "Process completed with exit code 1.")], "一份逾時、一份沒過");
  no(run("CI"), [job("part (1)", "cancelled", "The operation was canceled.")], "有人取消");
  no(run("Deploy", { attempt: 2 }), deploy(), "重跑過");
  no(run("Deploy", { head: "b" }), deploy(), "main 往前了");
  no(run("Deploy"), [job("test (1)", "success"), job("deploy", "cancelled", TIME)], "部署逾時");
  no(run("Firebase 固定動作"), [job("task", "cancelled", TIME)], "寫資料的");
});
T("重跑的流程看得到它要看的工作名字", () => {
  const ci = read("ci.yml"), dep = read("deploy.yml"), me = read("stuck-rerun.yml");
  assert.match(ci, /^name: CI$/m); assert.match(dep, /^name: Deploy$/m); assert.match(me, /workflows: \[CI, Deploy\]/);
  for (const [s, ids] of [[ci, ["part", "rest", "test"]], [dep, ["test", "prepare", "deploy"]]]) for (const id of ids) assert.match(s, new RegExp(`^  ${id}:$`, "m"));
});

console.log(`流程時間上限：${pass} 過、${fail} 沒過`);
if (fail) process.exit(1);
