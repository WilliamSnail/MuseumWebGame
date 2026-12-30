#!/usr/bin/env node
// 測試卡住逾時就自動重跑一次（12-28：部署的 test (2) 停在 checkout 十幾分鐘，後面的部署全在等）。.github/workflows/stuck-rerun.yml 叫：
//   node tools/release/stuck_rerun.cjs <run id>
// 只認「逾時」。測試沒過、有人按取消、被新的推送取消，都不重跑。重跑沒過照樣是紅的，不會把沒過的當成過。
// 寫正式資料的不重跑：Deploy 只在 deploy 那個工作一步都沒跑過、而且 main 還停在那個 commit 時才重跑（不然會拿舊的蓋掉新的）。
const TIMEOUT = /exceeded the maximum execution time|has timed out after/;
const FAILED = /Process completed with exit code/;
const RULES = {
  CI: { jobs: /^(part \(\d+\)|rest)$/, after: ["test"] }, // test 只是看前面的結果
  Deploy: { jobs: /^(test \(\d+\)|prepare)$/, after: [] },
};

// run { name, attempt, sha, head 那個分支現在的頭 }、jobs [{ name, conclusion, notes [訊息] }] → { rerun, why }
function decide(run, jobs) {
  const no = why => ({ rerun: false, why }), rule = RULES[run.name];
  if (!rule) return no(`${run.name} 不在會重跑的流程裡`);
  if (run.attempt !== 1) return no("已經重跑過了");
  if (run.sha !== run.head) return no("分支已經往前了");
  const bad = jobs.filter(j => !["success", "skipped"].includes(j.conclusion) && !rule.after.includes(j.name));
  if (!bad.length) return no("沒有卡住的工作");
  for (const j of bad) {
    if (!rule.jobs.test(j.name)) return no(`${j.name} 不能自動重跑`);
    const text = j.notes.join("\n");
    if (!TIMEOUT.test(text) || FAILED.test(text)) return no(`${j.name} 不是只有逾時`);
  }
  return { rerun: true, why: `逾時：${bad.map(j => j.name).join("、")}` };
}

function main(id) {
  const G = require("./gh_lib.cjs"), api = p => JSON.parse(G.ghRun(["api", `repos/${G.REPO}/${p}`]).out);
  const r = api(`actions/runs/${id}`);
  const head = api(`commits/${encodeURIComponent(r.head_branch)}`).sha;
  const jobs = api(`actions/runs/${id}/jobs?per_page=50`).jobs.map(j => ({
    name: j.name, conclusion: j.conclusion,
    notes: ["success", "skipped"].includes(j.conclusion) ? [] : api(`check-runs/${j.id}/annotations`).map(a => a.message || ""),
  }));
  const d = decide({ name: r.name, attempt: r.run_attempt, sha: r.head_sha, head }, jobs);
  console.log((d.rerun ? "重跑一次。" : "不重跑。") + d.why);
  if (d.rerun) G.ghRun(["run", "rerun", String(id), "--failed", "--repo", G.REPO]);
}

module.exports = { decide };
if (require.main === module) main(process.argv[2]);
