// 函式的叫用次數、執行時間、冷啟動（fb_task 的 fn-latency 用；12-06 翊文「先做 1、2、4」的第 4 件：先量再決定要不要合併函式）。只讀。
// 資料：Cloud Logging（Functions 第 2 代跑在 Cloud Run 上）
//   請求紀錄 run.googleapis.com/requests：每一次叫用一則，有 httpRequest.latency（從收到請求到回完的時間）、labels.instanceId（哪個容器）、resource.labels.service_name（函式名，小寫）。
//   系統紀錄 run.googleapis.com/varlog/system：開新容器時寫「Starting new instance. Reason: …」，也有 labels.instanceId。
// 怎麼算冷啟動：每個新開的容器（系統紀錄裡看得到它開起來），它接的第一個請求就是冷的——那個請求要等容器開好、程式載入完才開始跑，多花的時間算在它的 latency 裡。
//   系統紀錄撈不到的容器（例如在統計區間開始前就開好了），就看它是不是在區間開始一小時後才第一次出現：是的話也當新開的；否則當熱的（不知道就不算冷）。
//   「冷啟動多花的時間」＝ 冷請求的中位數 − 熱請求的中位數（同一支函式）；熱請求不夠 3 則就不算。
// 只印函式名和數字，不印請求內容、IP、使用者。
const box = o => o && typeof o === "object" && !Array.isArray(o);
const secs = v => { const m = /^([\d.]+)s$/.exec(String(v || "")); return m ? +m[1] * 1000 : null; }; // "0.123s" → 毫秒
function pct(arr, p) {
  if (!arr.length) return null;
  const a = arr.slice().sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.ceil(p / 100 * a.length) - 1))];
}

// 純函式。reqs：請求紀錄 entries；starts：「Starting new instance」系統紀錄 entries；since：統計區間開始（毫秒）
function latencyStats(reqs, starts, since) {
  const svcOf = e => (box(e.resource) && box(e.resource.labels) && (e.resource.labels.service_name || e.resource.labels.function_name)) || "?";
  const instOf = e => (box(e.labels) && e.labels.instanceId) || null;
  const started = new Set((starts || []).map(instOf).filter(Boolean));
  const list = (reqs || []).map(e => ({ svc: svcOf(e), inst: instOf(e), t: Date.parse(e.timestamp), ms: secs(box(e.httpRequest) && e.httpRequest.latency) }))
    .filter(x => x.ms != null && Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  const firstSeen = new Map();
  const by = {};
  for (const x of list) {
    const s = by[x.svc] || (by[x.svc] = { svc: x.svc, n: 0, all: [], cold: [], warm: [], insts: new Set() });
    s.n++; s.all.push(x.ms);
    let cold = false;
    if (x.inst && !firstSeen.has(x.inst)) { firstSeen.set(x.inst, x.t); cold = started.has(x.inst) || x.t - since > 3600e3; }
    if (x.inst) s.insts.add(x.inst);
    (cold ? s.cold : s.warm).push(x.ms);
  }
  return Object.values(by).map(s => {
    const coldMed = pct(s.cold, 50), warmMed = pct(s.warm, 50);
    return { svc: s.svc, n: s.n, p50: pct(s.all, 50), p90: pct(s.all, 90), cold: s.cold.length, coldRate: s.n ? s.cold.length / s.n : 0, coldP50: coldMed,
      extra: coldMed != null && warmMed != null && s.warm.length >= 3 ? coldMed - warmMed : null, insts: s.insts.size };
  }).sort((a, b) => b.n - a.n || a.svc.localeCompare(b.svc));
}

const ms = v => (v == null ? "-" : v >= 10000 ? (v / 1000).toFixed(0) + "s" : v >= 1000 ? (v / 1000).toFixed(1) + "s" : Math.round(v) + "ms");
// 要印的表（markdown，貼得進交接檔）
function table(rows, days) {
  const L = [`最近 ${days} 天，每支函式（照叫用次數排）。冷＝新開容器接的第一個請求；多花＝冷的中位數 − 熱的中位數`, "",
    "| 函式 | 叫用 | 中位數 | p90 | 冷啟動 | 冷的比例 | 冷的中位數 | 冷多花 | 容器數 |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const r of rows) L.push(`| ${r.svc} | ${r.n} | ${ms(r.p50)} | ${ms(r.p90)} | ${r.cold} | ${(r.coldRate * 100).toFixed(0)}% | ${ms(r.coldP50)} | ${ms(r.extra)} | ${r.insts} |`);
  const n = rows.reduce((a, r) => a + r.n, 0), c = rows.reduce((a, r) => a + r.cold, 0);
  L.push("", `合計：${rows.length} 支、${n} 次叫用、${c} 次冷啟動（${n ? (c / n * 100).toFixed(1) : 0}%）`);
  return L;
}

// 讀 Cloud Logging（entries:list 分頁；每分鐘最多 60 次讀，所以每頁之間等一下）。maxPages 防止跑太久
async function readAll(tok, projectId, filter, { maxPages = 150, fetchImpl = fetch, wait = 1100 } = {}) {
  const out = []; let pageToken = null, pages = 0;
  do {
    // 12-06 第一次跑：加 ?fields= 只挑欄位回 400，改成整則讀
    const r = await fetchImpl("https://logging.googleapis.com/v2/entries:list", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ resourceNames: ["projects/" + projectId], filter, orderBy: "timestamp asc", pageSize: 1000 }, pageToken ? { pageToken } : {})) });
    if (!r.ok) { const t = await r.text(); let m = t; try { m = JSON.parse(t).error.message; } catch (e) { /* 不是 JSON 就照原文 */ } throw new Error("讀不到紀錄：" + r.status + " " + String(m).replace(/\s+/g, " ").slice(0, 300)); } // 錯誤印成一行（fb_task 只印第一行）
    const j = await r.json();
    out.push(...(j.entries || []));
    pageToken = j.nextPageToken || null; pages++;
    if (pageToken && wait) await new Promise(res => setTimeout(res, wait));
  } while (pageToken && pages < maxPages);
  return { entries: out, truncated: !!pageToken };
}

async function fnLatency(cred, projectId, days = 7, opt = {}) {
  const tok = (await cred.getAccessToken()).access_token;
  const since = Date.now() - days * 86400e3, ts = new Date(since).toISOString();
  const base = `timestamp>="${ts}" AND resource.type="cloud_run_revision"`;
  const req = await readAll(tok, projectId, `${base} AND logName="projects/${projectId}/logs/run.googleapis.com%2Frequests"`, opt);
  const st = await readAll(tok, projectId, `${base} AND logName="projects/${projectId}/logs/run.googleapis.com%2Fvarlog%2Fsystem" AND textPayload:"Starting new instance"`, opt);
  const rows = latencyStats(req.entries, st.entries, since);
  table(rows, days).forEach(l => console.log(l));
  console.log(`（請求紀錄 ${req.entries.length} 則${req.truncated ? "，太多只讀了前面一部分" : ""}；開新容器的系統紀錄 ${st.entries.length} 則${st.truncated ? "，只讀了一部分" : ""}）`);
  return rows;
}

module.exports = { latencyStats, table, readAll, fnLatency, pct, secs };
