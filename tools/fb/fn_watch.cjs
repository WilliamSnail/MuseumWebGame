// 伺服器錯誤巡查（12-15 翊文：「好，改快」）：看上次巡查到現在，Cloud Functions 有沒有 ERROR 以上的紀錄，有就寫進 GitHub issue「自動流程失敗通報」。只讀。
// 為什麼要有：每天對帳（daily-audit）排在 19:50，GitHub 卻常拖到隔天早上才跑；12-13 17:13 的錯誤隔了 17 個多小時才通報（docs/操作/伺服器除錯.md 12-14 那行）。
// 誰叫：.github/workflows/fn-watch.yml，每次部署完、每 15 分鐘（GitHub 的排程常常跳過，實際大約幾小時一次）。
//   node tools/fb/fn_watch.cjs --sa 金鑰.json --state .fn-watch/last          印出來
//   node tools/fb/fn_watch.cjs --sa 金鑰.json --state .fn-watch/last --issue  有錯誤就寫進 issue
// 狀態檔只記「上次看到哪個時間」：沒有就看最近 2 小時；最多往回看 48 小時。讀不到紀錄就結束碼 1、狀態不往前。
// 不用 firebase-admin（不用裝套件，跑得快）：用金鑰自己簽 JWT 換 token。repo 是公開的，issue 和紀錄裡的 email、uid 都遮掉。
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const SEV_BAD = ["ERROR", "CRITICAL", "ALERT", "EMERGENCY"];
const LAG_MS = 2 * 60e3; // 紀錄寫進 Cloud Logging 會慢一點：只看到 2 分鐘前，剩下的下次看
const FIRST_MS = 2 * 3600e3, MAX_MS = 48 * 3600e3;

// email、uid 樣子的字遮掉（fb_task 的 fn-errors 也用）。純函式
const maskLog = s => String(s == null ? "" : s).replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "（email）").replace(/\b[A-Za-z0-9]{28}\b/g, "（uid）");
// 同一支函式、同一個狀態碼、訊息開頭一樣的併成一則（新的在前），ts 留每一則的時間。fb_task 的 fn-errors 也用。純函式
// 請求紀錄（伺服器拒絕的 4xx）沒有文字，只有 httpRequest：只拿 status，網址、IP 一律不讀（12-25：5 則空白的 WARNING 看不出原因）
function groupEntries(list) {
  const seen = new Map();
  for (const e of list || []) {
    const fn = (e.resource && e.resource.labels && (e.resource.labels.service_name || e.resource.labels.function_name)) || "?";
    const msg = maskLog(e.textPayload || (e.jsonPayload && (e.jsonPayload.message || JSON.stringify(e.jsonPayload))) || "").replace(/\s+/g, " ").slice(0, 300);
    const status = Number(e.httpRequest && e.httpRequest.status) || 0, t = e.timestamp || "", key = fn + "|" + status + "|" + msg.slice(0, 120);
    const old = seen.get(key);
    if (old) { old.n++; old.ts.push(t); continue; }
    seen.set(key, { t, sev: e.severity, fn, status, msg, n: 1, ts: [t] });
  }
  return [...seen.values()];
}
// 印一組（fn-errors 和巡查共用）。時間是 UTC，新的在前，太多只列前 20 個
const TIMES_MAX = 20;
function groupLine(g) {
  const at = t => String(t).slice(0, 19) + "Z";
  const more = g.n > 1 ? `（同樣 ${g.n} 則；另外的時間 ${g.ts.slice(1, TIMES_MAX).map(at).join("、")}${g.n > TIMES_MAX ? "…" : ""}）` : "";
  return `${at(g.t)} ${g.sev} ${g.fn}${g.status ? ` HTTP ${g.status}` : ""}${more}：${g.msg}`;
}
// 這次要看哪一段：{ since, until }（毫秒）。last：狀態檔記的時間（毫秒，沒有是 null）。純函式
function windowOf(last, now) {
  const until = now - LAG_MS;
  let since = Number.isFinite(last) ? last : until - FIRST_MS;
  if (since < until - MAX_MS) since = until - MAX_MS;
  return { since, until: Math.max(since, until) };
}
const tw = ms => new Date(ms + 8 * 3600e3).toISOString().slice(5, 16).split("T").join(" ");
// 寫進 issue 的字。groups：groupEntries 的結果；more：還有下一頁。純函式
function issueBody(groups, total, win, runUrl, more) {
  const head = `**伺服器錯誤**：台灣 ${tw(win.since)}～${tw(win.until)} 有 ${total}${more ? " 則以上" : " 則"} ERROR 以上的紀錄${runUrl ? `（${runUrl}）` : ""}`;
  const rows = groups.slice(0, 15).map(g => `- ${g.t ? tw(Date.parse(g.t)) : "?"} \`${g.fn}\`${g.status ? ` HTTP ${g.status}` : ""}${g.n > 1 ? `（同樣 ${g.n} 則）` : ""}：${g.msg.replace(/`/g, "'")}`);
  if (groups.length > 15) rows.push(`- 還有 ${groups.length - 15} 種，看上面的紀錄`);
  return [head, ...rows, "", "查法：docs/操作/伺服器除錯.md。" + require("../check/actions_health.cjs").SELF_CLOSE].join("\n");
}

// 連不上（fetch 直接丟錯，不是伺服器回錯誤碼）就等一下再試，最多 3 次：12-15 部署完第一次跑就遇到一次 fetch failed，手動再跑就好了
async function fetchRetry(url, opt, tries = 3, waitMs = 3000) {
  for (let i = 1; ; i++) {
    try { return await fetch(url, opt); } catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, waitMs * i)); }
  }
}
// 用服務帳號金鑰換 token（只要讀紀錄的權限）
async function tokenOf(sa) {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000), aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const unsigned = b64({ alg: "RS256", typ: "JWT" }) + "." + b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/logging.read", aud, iat: now, exp: now + 600 });
  const sig = crypto.createSign("RSA-SHA256").update(unsigned).sign(sa.private_key).toString("base64url");
  const r = await fetchRetry(aud, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: unsigned + "." + sig }) });
  if (!r.ok) throw new Error("換不到 token：" + r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).access_token;
}
async function readErrors(tok, projectId, win) {
  const filter = `timestamp>"${new Date(win.since).toISOString()}" AND timestamp<="${new Date(win.until).toISOString()}" AND (resource.type="cloud_run_revision" OR resource.type="cloud_function") AND severity>=ERROR`;
  const r = await fetchRetry("https://logging.googleapis.com/v2/entries:list", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
    body: JSON.stringify({ resourceNames: ["projects/" + projectId], filter, orderBy: "timestamp desc", pageSize: 300 }) });
  if (!r.ok) throw new Error("讀不到紀錄：" + r.status + " " + (await r.text()).slice(0, 200));
  const j = await r.json();
  return { list: (j.entries || []).filter(e => SEV_BAD.includes(e.severity)), more: !!j.nextPageToken };
}

async function main(argv) {
  const arg = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const sa = JSON.parse(fs.readFileSync(arg("--sa"), "utf8")), state = arg("--state");
  const lastTxt = state && fs.existsSync(state) ? fs.readFileSync(state, "utf8").trim() : "";
  const win = windowOf(lastTxt ? Date.parse(lastTxt) : null, Date.now());
  const tok = await tokenOf(sa).catch(e => { throw new Error(`換 token（${String(sa.token_uri || "").split("/")[2] || "沒有 token_uri"}）時 ` + why(e)); });
  const { list, more } = await readErrors(tok, sa.project_id, win).catch(e => { throw new Error("讀 Cloud Logging 時 " + why(e)); });
  const groups = groupEntries(list);
  console.log(`台灣 ${tw(win.since)}～${tw(win.until)}：ERROR 以上 ${list.length}${more ? " 則以上" : " 則"}`);
  for (const g of groups) console.log(groupLine(g));
  if (list.length && argv.includes("--issue")) {
    const runUrl = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : "";
    require("../check/actions_health.cjs").report(issueBody(groups, list.length, win, runUrl, more));
    console.log("寫進 issue 了");
  }
  if (state) { fs.mkdirSync(path.dirname(state), { recursive: true }); fs.writeFileSync(state, new Date(win.until).toISOString() + "\n"); }
}

// 印出原因：fetch 連不上只會說 fetch failed，真正的原因（DNS、逾時、憑證）在 e.cause（12-15 第一次跑就只看到這句）
const why = e => [e && e.message || String(e), e && e.cause && (e.cause.code || e.cause.message)].filter(Boolean).join("：");
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.log(why(e)); process.exitCode = 1; });
module.exports = { fetchRetry, maskLog, groupEntries, groupLine, windowOf, issueBody, LAG_MS, FIRST_MS, MAX_MS };
