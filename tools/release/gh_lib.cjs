// 共用的 GitHub 小工具（11-15 合併：翊文「記得有什麼腳本要寫都要寫，如果腳本需要合併也記得」）。
// 以前 wf_run、fb_run、say、ship 各寫壹份「找 gh、跑 gh、觸發流程、認出新的那壹次、等它跑完」，改壹處要改四處。
//   gh()                         gh 的路徑（環境變數 GH_BIN 優先，Windows 找 Program Files）
//   ghRun(args, { ok })          跑 gh；ok 為 true 時失敗不丟錯。回傳 spawnSync 的結果加 out（去頭尾空白的 stdout）
//   sleep(ms)                    同步等
//   pressed(回應)                按下去以後 GitHub 直接回的那壹次的編號（純函式，測試用）。沒有就丟錯，不去猜「最新壹次」：
//                                12-23 兩個 session 同時按，壹個拿到另壹個的報告，還印「都過了」
//   dispatch(workflow, inputs, { ref, onId })
//                                觸發、照 GitHub 回的編號等它跑完。回傳 { id, url, ok }
//   runState(id)                 這壹次現在的 { status, conclusion }（REST：gh api repos/…/actions/runs/ID）；網路錯誤丟錯
//   runVerdict(st)               { status, conclusion } → "wait" | "ok" | "fail"（純函式，測試用）
//   waitRun(id, opts)            輪詢到跑完：回傳 { ok, status, conclusion, url, timedOut }。
//                                不用 gh run watch（11-16：它會中途斷掉、非零結束，PR 600、620、627 明明部署成功卻被判失敗）。
//                                查狀態遇到網路短暫錯誤會重試（連續 maxErrors 次才放棄）；opts 可換 fetchState／sleep（測試用）
//                                queueFree：排隊的時間不算進 maxMs（queueCapMs 另外擋排太久）；onWait 每查一次叫一次
//                                dispatch 的 opts.wait 原樣傳給這裡
//   waitDeploy(sha, id, opts)    等部署：id 那次被後一次取消（deploy.yml 只留最後一個在排隊），就改等比它新、包含 sha 的那次。
//                                回傳 waitRun 的結果加 { id, sha, moved }（moved＝換過幾次；真的沒有下一次才算被取消）
//   runLog(id)                   那壹次的完整紀錄（字串）
// 雲端排程的環境擋 GraphQL：這裡只用 gh workflow／gh run／gh api（REST）。
const fs = require("fs");
const { spawnSync } = require("../dev/child.cjs");
const REPO = "WilliamSnail/MuseumWebGame";

const gh = () => process.env.GH_BIN || (fs.existsSync("C:\\Program Files\\GitHub CLI\\gh.exe") ? "C:\\Program Files\\GitHub CLI\\gh.exe" : "gh");
function ghRun(args, opts = {}) {
  const r = spawnSync(gh(), args, { encoding: "utf8", maxBuffer: 1 << 26, input: opts.input });
  if (r.error) throw r.error;
  if (r.status !== 0 && !opts.ok) throw new Error(`gh ${args.slice(0, 2).join(" ")} 失敗：${((r.stderr || "") + (r.stdout || "")).trim().slice(-300)}`);
  return Object.assign(r, { out: (r.stdout || "").trim() });
}
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const pressed = text => { let id = null; try { id = JSON.parse(text).workflow_run_id; } catch (err) { /* 不是 JSON */ } if (!Number.isInteger(id)) throw new Error("按下去了，可是 GitHub 沒有回這壹次的編號（先去 Actions 頁看有沒有在跑，不要直接重按）：" + String(text).slice(0, 200)); return String(id); };

// ---------- 等壹次 run 跑完（REST 輪詢） ----------
const runState = id => {
  const r = ghRun(["api", `repos/${REPO}/actions/runs/${id}`, "--jq", "{status,conclusion}"]);
  const j = JSON.parse(r.out || "{}");
  if (!j.status) throw new Error("查不到 run " + id + " 的狀態：" + r.out.slice(0, 100));
  return j;
};
const RUN_OK = ["success", "skipped", "neutral"], IN_LINE = ["queued", "pending", "waiting", "requested"]; // 還沒輪到的幾種狀態
const runVerdict = st => !st || st.status !== "completed" ? "wait" : RUN_OK.includes(st.conclusion) ? "ok" : "fail";
function waitRun(id, opts = {}) {
  const fetchState = opts.fetchState || runState, nap = opts.sleep || sleep;
  const every = opts.intervalMs || 10000, maxMs = opts.maxMs || 20 * 60 * 1000, maxErrors = opts.maxErrors || 6;
  const queueMaxMs = opts.queueMaxMs || 0; // 壹直排隊（queued）超過這麼久就回 stuck（11-17：固定動作排隊卡了壹小時）；0＝不管
  const url = `https://github.com/${REPO}/actions/runs/${id}`;
  let waited = 0, errs = 0, last = null, queued = 0, lined = 0; // lined：總共排了多久（queueFree 的時候不算進 waited）
  const gaveUp = () => ({ ok: false, status: last ? last.status : "unknown", conclusion: null, url, timedOut: true, waitedMs: waited, queuedMs: lined });
  for (;;) {
    try { last = fetchState(id); errs = 0; }
    catch (e) { if (++errs >= maxErrors) throw new Error(`查 run ${id} 的狀態連續失敗 ${errs} 次：${e.message}`); }
    const v = runVerdict(last);
    if (v !== "wait") return { ok: v === "ok", status: last.status, conclusion: last.conclusion, url, timedOut: false };
    if (waited >= maxMs || (opts.queueCapMs && lined >= opts.queueCapMs)) return gaveUp();
    if (last && last.status === "queued") queued += every; else queued = 0;
    if (queueMaxMs && queued > queueMaxMs) return { ok: false, status: "queued", conclusion: null, url, timedOut: false, stuck: true };
    nap(every);
    const inLine = !!last && IN_LINE.includes(last.status);
    if (inLine) lined += every;
    if (!inLine || !opts.queueFree) waited += every;
    if (opts.onWait) opts.onWait({ status: last ? last.status : "unknown", inLine, waitedMs: waited, queuedMs: lined });
  }
}

// ---------- 等部署（被後一次取消就改等後一次；12-24：連著合併時 ship 一直報「沒成功」，其實跟著後一次上線了） ----------
const deployRuns = () => JSON.parse(ghRun(["api", `repos/${REPO}/actions/workflows/deploy.yml/runs?branch=main&per_page=30`, "--jq", "[.workflow_runs[]|{id,sha:.head_sha}]"]).out || "[]");
const hasCommit = (sha, head) => ["ahead", "identical"].includes(ghRun(["api", `repos/${REPO}/compare/${sha}...${head}`, "--jq", ".status"]).out); // head 裡有沒有 sha
function waitDeploy(sha, firstId, opts = {}) {
  const list = opts.list || deployRuns, has = opts.has || hasCommit, wait = opts.waitRun || waitRun, nap = opts.sleep || sleep;
  let id = Number(firstId), head = sha, moved = 0;
  for (;;) {
    const r = Object.assign({}, wait(id, { intervalMs: opts.intervalMs || 10000, maxMs: opts.maxMs || 20 * 60 * 1000 }), { id, sha: head, moved });
    if (r.conclusion !== "cancelled") return r;
    let next = null, err = null;
    for (let i = 0; i < 6 && !next; i++) { // 後一次可能晚幾秒才查得到；查的時候斷線也再試
      if (i) nap(5000);
      try { next = list().filter(x => Number(x.id) > id).sort((a, b) => a.id - b.id).find(x => has(sha, x.sha)) || null; err = null; } catch (e) { err = e; }
    }
    if (!next) return err ? Object.assign(r, { error: err.message }) : r; // 有人手動取消，後面也沒有別的
    if (opts.onMove) opts.onMove(r, next);
    id = Number(next.id); head = next.sha; moved++;
  }
}

// 按壹次。排隊超過 queueMin 分鐘（預設 10）還沒開始：取消那次、重按壹次（只重按壹次；還沒開始跑的取消掉不會做壹半）
function dispatch(wf, inputs = {}, opts = {}) {
  const r = dispatchOnce(wf, inputs, opts);
  if (!r.stuck || opts.noRetry) return r;
  console.log(`排隊超過 ${opts.queueMin || 10} 分鐘還沒開始，取消 ${r.id}、重按壹次`);
  ghRun(["run", "cancel", String(r.id), "--repo", REPO], { ok: true });
  return dispatchOnce(wf, inputs, Object.assign({}, opts, { queueMin: 0 }));
}
function dispatchOnce(wf, inputs = {}, opts = {}) {
  const body = { ref: opts.ref || "main", inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, String(v)])), return_run_details: true };
  const id = pressed((opts.post || (b => ghRun(["api", "-X", "POST", `repos/${REPO}/actions/workflows/${wf}/dispatches`, "--input", "-"], { input: JSON.stringify(b) }).out))(body)); // 參數錯（例如輸入名字不對）在這裡就停
  const url = `https://github.com/${REPO}/actions/runs/${id}`;
  if (opts.onId) opts.onId(id, url);
  const q = opts.queueMin === 0 ? 0 : (opts.queueMin || 10) * 60 * 1000;
  const w = (opts.waitRun || waitRun)(id, Object.assign({ intervalMs: 10000, queueMaxMs: q, maxMs: opts.maxMs }, opts.wait));
  return { id, url, ok: w.ok, stuck: !!w.stuck, late: !!w.timedOut, conclusion: w.conclusion || null, waitedMs: w.waitedMs || 0, queuedMs: w.queuedMs || 0 }; // late：等到時間到了它還沒跑完
}
const runLog = id => ghRun(["run", "view", String(id), "--repo", REPO, "--log"], { ok: true }).stdout || "";

module.exports = { REPO, gh, ghRun, sleep, pressed, runState, runVerdict, waitRun, waitDeploy, dispatch, runLog };
