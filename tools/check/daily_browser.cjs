// 每天在 main 跑一次瀏覽器檢查（reach、ui、mid），紅了寫進「自動流程失敗通報」（12-28）。流程在 .github/workflows/browser-daily.yml。
//   沒過的只再跑一次那幾個畫面（少一份、整份超時就跑那一份的）：兩次都沒過才算壞；第二次過了記成「不穩」。不自動改東西、不改舊問題清單。
//   超過時間沒量完的另外寫成「沒跑完」，不混在壞掉裡。
//   公開的通報和紀錄只寫畫面名字、大小、哪一類問題，不抄畫面上的字（repo 是公開的）。
//   node tools/check/daily_browser.cjs history      看最近哪幾天壞了、哪個畫面不穩（要有 gh）
//   plan｜run reach｜report 是流程裡用的。
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const C = require("./cloud_check.cjs");
const ROOT = path.join(__dirname, "..", ".."), OUT = path.join(ROOT, "daily_out");
const KINDS = ["reach", "ui", "mid"], WF = "browser-check.yml", STATE = "daily-browser-state";
// 台灣時間（01-02）：兩週 500 支 PR 裡最空的是早上 5～7 點；03:20～05:00 是每日內容。UNTIL 以後不開新的一種，剩下的明天先跑
const FROM = "05:00", UNTIL = "07:00";
const PARALLEL = C.DAILY; // 一次最多佔幾台：位子一共 15 台，留給別人
const TURN_EVERY = 5, KEEP = 60;
const TITLE = "自動流程失敗通報";

// ---------- 要不要跑（純函式） ----------
const taipei = now => new Date(now + 8 * 3600e3).toISOString();
// look：今天是不是已經看過（跑了或跳過都記）。回 { go, note 要不要記今天, why }
function due(now, state, sha, force) {
  const day = taipei(now).slice(0, 10), hm = taipei(now).slice(11, 16);
  if (force) return { go: true, day, why: "手動按的" };
  if (hm < FROM) return { go: false, day, why: `還沒到 ${FROM}` };
  if (hm >= UNTIL) return { go: false, day, why: `過了 ${UNTIL}，不拖到白天，明天再跑` };
  if (state.day === day) return { go: false, day, why: "今天看過了" };
  if (state.sha === sha) return { go: false, day, note: true, why: "上次檢查以後 main 沒有新的合併" };
  return { go: true, day, why: "main 有新的合併" };
}
// 別人有沒有在等。runs：瀏覽器檢查還沒跑完的那些 [{ status }]。有人在排、或已經兩組在跑，就讓人先
const myTurn = runs => runs.filter(r => r.status === "in_progress").length < 2 && !runs.some(r => r.status !== "in_progress" && r.status !== "completed");

// 還能不能開新的一次。手動按的不管時間
const inTime = (now, force) => force || (taipei(now).slice(11, 16) >= FROM && taipei(now).slice(11, 16) < UNTIL);
// 上次沒跑到的排前面
const order = state => { const last = ((state.history || []).slice(-1)[0] || {}).missed || []; return [...KINDS.filter(k => last.includes(k)), ...KINDS.filter(k => !last.includes(k))]; };

// ---------- 哪裡壞（純函式） ----------
const NOID = "沒跑完";
const STOPS = () => require("./ui_reach.cjs");
// kind、rows（ui_reach 量的格子）、texts（每一份印的字）、less（少幾份）、missing（哪幾份沒回來）→ [{ screen, what, sizes, jobs }]
function problems(kind, rows, texts, less, missing = []) {
  const m = new Map();
  const add = (screen, what, size, job) => { const k = `${screen}｜${what}`, o = m.get(k) || { screen, what, sizes: [], jobs: [] }; if (size && !o.sizes.includes(size)) o.sizes.push(size); if (job && !o.jobs.includes(job)) o.jobs.push(job); m.set(k, o); };
  const part = job => /^\d+（/.test(job) ? "其中一份" : job; // 分號碼的那幾份名字每次不一樣，不拿來比
  for (const r of rows) { if (r.error) add(r.id, "出錯", r.size); if (r.hscroll > 1) add(r.id, "橫向跑掉", r.size); }
  if (rows.length) for (const x of STOPS().judgeRows(rows).fresh) { const [id, what] = x.key.split("｜"); for (const z of x.sizes) add(id, what, z); }
  for (const t of texts) {
    const lines = t.split("\n"), head = /^# (.*?)｜結束碼 ([^｜]+)｜/.exec(lines[0]); if (!head) continue;
    const [, job, code] = head, before = m.size, late = code.trim() === "null" || /^✗ .*分鐘還沒量完/m.test(t); let at = null, hit = false;
    for (const l of lines.slice(1)) {
      const k = /^ {3}(\S+?)@(\S+?)（卡在：/.exec(l); // ui_check 一格超過時間
      if (k) { add(k[1], NOID, k[2], job); hit = true; continue; }
      const s = /^✗ ([^（\s]+)（.*）@(\S+?)\s*$/.exec(l);
      if (s) { at = { screen: s[1], size: s[2] }; continue; }
      const w = at && /^ {3}([^：]+)：/.exec(l);
      if (w) { add(at.screen, w[1], at.size, job); hit = true; continue; }
      at = null;
      const mid = /^✗ (沒走到|沒過)：(.+)$/.exec(l);
      if (mid) { add(mid[2].replace(/\d+/g, "N").trim(), mid[1], "", job); hit = true; }
    }
    // 整份超時、或沒過卻讀不出是哪個畫面：記整份
    if (late) add(part(job), NOID, "", job);
    else if (code !== "0" && !hit && m.size === before && kind !== "reach") add(part(job), "檢查沒過", "", job);
    else if (code !== "0" && !rows.some(r => r.error) && kind === "reach") add("其中一份", "檢查沒過", "", job);
  }
  for (const j of missing) add(part(j), NOID, "", j);
  if ((less > 0 && ![...m.values()].some(p => p.what === NOID)) || (kind === "reach" && !rows.length)) add("整組", NOID, "", "");
  return [...m.values()];
}
// 第二次只跑哪幾個（回空字串＝整組重跑）。parts：{ 份的名字: [那一份的畫面] }
function retryScreens(kind, list, parts = {}) {
  const want = new Set();
  for (const p of list) {
    if (kind === "mid") { if (!p.jobs.length) return ""; p.jobs.forEach(j => j.split("、").forEach(x => want.add(x))); }
    else if (p.screen === "整組" || p.screen === "其中一份") {
      if (!p.jobs.length || !p.jobs.every(j => parts[j])) return "";
      p.jobs.forEach(j => parts[j].forEach(x => want.add(x)));
    } else want.add(/^立體動畫\d+$/.test(p.screen) ? "立體動畫" : p.screen);
  }
  const s = [...want].join(",");
  return C.SAFE.test(s) ? s : "";
}
// 一份裡有哪些畫面（看動畫的沒有 --screens，名字就是能指名的那個）
const partsOf = jobs => Object.fromEntries(jobs.map(j => { const i = (j.cmd || []).indexOf("--screens"); return [j.name, i >= 0 ? j.cmd[i + 1].split(",") : [j.name.replace(/^(立體動畫)\d+$/, "$1")]]; }));
const key = p => `${p.screen}｜${p.what}`;
// 兩次都有＝壞了；只有一次＝不穩；第二次沒跑完的另外記（第一次在那裡看到的也不能說是過了）
function judge(first, second) {
  const two = new Set(second.map(key)), one = new Set(first.map(key));
  const unfinished = second.filter(p => p.what === NOID), cut = new Set(unfinished.map(p => p.screen));
  const unknown = p => !two.has(key(p)) && p.what !== NOID && (cut.has(p.screen) || cut.has("整組") || cut.has("其中一份"));
  return {
    broken: second.filter(p => p.what !== NOID && one.has(key(p))),
    unfinished: unfinished.concat(first.filter(unknown)),
    flaky: first.filter(p => !two.has(key(p)) && !unknown(p)).concat(second.filter(p => p.what !== NOID && !one.has(key(p)))),
  };
}

// 這次流程要不要顯示紅色：有壞的、或有哪一種沒跑到。通報照開，綠色會被看成沒事（12-28）。只有不穩的不算
const red = results => results.some(r => r.missed || (r.broken || []).length || (r.unfinished || []).length);

// ---------- 通報（純函式） ----------
const mark = (kind, p) => `\`${kind}｜${key(p)}\``;
const line = (kind, p) => `- ${mark(kind, p)}${p.sizes.length ? `（${p.sizes.join("、")}）` : ""}`;
const listed = (results, field) => results.flatMap(r => (r[field] || []).map(p => ({ kind: r.kind, p, r })));
const broken = results => listed(results, "broken"), unfinished = results => listed(results, "unfinished");
// old：通報裡已經寫過的字。回 { body, fresh 有沒有新的 }
function issueText(results, sha, old) {
  const all = broken(results).concat(unfinished(results)), fresh = all.filter(x => !old.includes(mark(x.kind, x.p)));
  if (!fresh.length) return { fresh: false, body: `每天的瀏覽器檢查（版本 ${sha}）：上面寫的 ${all.length} 個問題還在。` };
  const parts = [`每天的瀏覽器檢查（版本 ${sha}）：`, ""];
  for (const [field, title] of [["broken", "兩次都沒過"], ["unfinished", "沒跑完（超過時間或少一份，不知道有沒有壞）"]]) {
    const found = fresh.filter(x => (x.r[field] || []).includes(x.p)); if (!found.length) continue;
    parts.push(`### ${title}`, "");
    for (const r of results) {
      const l = found.filter(x => x.r === r); if (!l.length) continue;
      parts.push(`**${r.kind}**（${r.url}）`, ...l.map(x => line(x.kind, x.p)), "", `看照片（留 3 天）：\`npm run cloud -- see ${r.id} --photos 照片\``, "");
    }
  }
  if (all.length > fresh.length) parts.push(`另外 ${all.length - fresh.length} 個之前寫過的還在。`, "");
  return { fresh: true, body: parts.join("\n").trim() };
}
// 哪幾天壞、哪個不穩（history 和每次的摘要用）
function tally(history) {
  const n = {};
  for (const h of history) for (const x of h.flaky || []) n[x] = (n[x] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}：${v} 次`);
}

// ---------- 跟 GitHub 講話 ----------
const G = () => require("../release/gh_lib.cjs");
const gh = (args, opts) => G().ghRun(args, opts).out;
const branch = () => process.env.GITHUB_REF_NAME || "main";
const sleepMin = m => G().sleep(m * 60000);
function readState() {
  const l = JSON.parse(gh(["api", `repos/${G().REPO}/actions/artifacts?name=${STATE}&per_page=50`])).artifacts;
  const a = l.find(x => !x.expired && x.workflow_run.head_branch === branch());
  if (!a) return { history: [] };
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "daily_state_"));
  try { gh(["run", "download", String(a.workflow_run.id), "--repo", G().REPO, "-n", STATE, "-D", d]); return JSON.parse(fs.readFileSync(path.join(d, "state.json"), "utf8")); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
function writeState(state) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "state.json"), JSON.stringify(state, null, 1));
}
function waitGitHubTurn() {
  for (let waited = 0; inTime(Date.now(), process.env.DAILY_FORCE === "1"); waited += TURN_EVERY) {
    const runs = JSON.parse(gh(["api", `repos/${G().REPO}/actions/workflows/${WF}/runs?per_page=40`])).workflow_runs.filter(r => r.status !== "completed");
    if (myTurn(runs)) return true;
    if (waited % 30 === 0) console.log(`別人的檢查還在排（${runs.length} 組），讓他們先（等了 ${waited} 分鐘）`);
    sleepMin(TURN_EVERY);
  }
  return false;
}
// 按一次、等完、抓回來判
function once(kind, screens) {
  const jobs = C.plan(kind, screens);
  const r = G().dispatch(WF, { kind, screens, sizes: "", parallel: PARALLEL, at: process.env.GITHUB_SHA || "" }, { ref: branch(), maxMs: C.WAIT_MIN * 60000, noRetry: true, queueMin: 0, wait: C.waitOpts(), onId: (id, url) => console.log(url) });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "daily_run_"));
  try {
    gh(["run", "download", String(r.id), "--repo", G().REPO, "-p", `out-${kind}-*`, "-D", dir], { ok: true });
    const texts = fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))).filter(f => f.endsWith(".txt")).map(f => fs.readFileSync(f, "utf8"));
    const back = new Set(texts.map(t => (/^# (.*?)｜/.exec(t) || [])[1])), missing = jobs.filter(j => !back.has(j.name)).map(j => j.name);
    const s = C.sum(kind, dir, jobs.length), list = s.ok && r.ok ? [] : problems(kind, s.rows, texts, s.less, missing);
    if (!r.ok && !list.length) list.push({ screen: "整組", what: NOID, sizes: [], jobs: [] }); // GitHub 說沒過、抓回來看不出哪裡
    return { id: r.id, url: r.url, list, parts: partsOf(jobs) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function runKind(kind) {
  if (!waitGitHubTurn()) return { kind, missed: true, broken: [], unfinished: [], flaky: [] };
  const a = once(kind, "");
  if (!a.list.length) return { kind, id: a.id, url: a.url, broken: [], unfinished: [], flaky: [] };
  const again = retryScreens(kind, a.list, a.parts);
  console.log(`沒過 ${a.list.length} 件，再跑一次（${again || "整組"}）`);
  if (!waitGitHubTurn()) return { kind, id: a.id, url: a.url, broken: [], unfinished: a.list, flaky: [] }; // 沒時間再跑一次：分不出是壞還是不穩
  const b = once(kind, again), j = judge(a.list, b.list);
  return Object.assign({ kind, id: b.id, url: b.url }, j);
}
// 開著的、或最近關掉的通報裡有寫過這些，就接在那一張（關掉的重新打開）
function tell(results, sha) {
  const title = branch() === "main" ? TITLE : `（測試）${TITLE}`;
  const all = JSON.parse(gh(["issue", "list", "--repo", G().REPO, "--state", "all", "--limit", "60", "--json", "number,title,state,author"])).filter(i => i.title === title && i.author.is_bot);
  const textOf = i => { const v = JSON.parse(gh(["issue", "view", String(i.number), "--repo", G().REPO, "--json", "body,comments"])); return [v.body, ...v.comments.map(c => c.body)].join("\n"); };
  let at = all.find(i => i.state === "OPEN"), old = at ? textOf(at) : "";
  if (!at) for (const i of all.slice(0, 5)) { const t = textOf(i); if (broken(results).concat(unfinished(results)).some(x => t.includes(mark(x.kind, x.p)))) { at = i; old = t; gh(["issue", "reopen", String(i.number), "--repo", G().REPO]); break; } }
  const { body } = issueText(results, sha, old), { SELF_CLOSE } = require("./actions_health.cjs");
  if (at) gh(["issue", "comment", String(at.number), "--repo", G().REPO, "--body", body]);
  else gh(["issue", "create", "--repo", G().REPO, "--title", title, "--body", `${body}\n\n（tools/check/daily_browser.cjs。${SELF_CLOSE}）`]);
}
const output = (k, v) => { console.log(`${k}=${v}`); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
const summary = lines => { console.log(lines.join("\n")); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n\n") + "\n"); };

function main(argv) {
  const [cmd, kind] = argv, sha = (process.env.GITHUB_SHA || "").slice(0, 9);
  if (cmd === "plan") {
    const state = readState(), d = due(Date.now(), state, sha, process.env.DAILY_FORCE === "1");
    console.log(d.why); output("go", d.go); output("note", !!d.note); order(state).forEach((k, i) => output(`k${i + 1}`, k));
    if (d.note) writeState(Object.assign(state, { day: d.day }));
    return 0;
  }
  if (cmd === "run") {
    if (!KINDS.includes(kind)) throw new Error("要寫 " + KINDS.join("、"));
    const r = runKind(kind); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${kind}.json`), JSON.stringify(r));
    summary(r.missed ? [`${kind}：到 ${UNTIL} 還輪不到，明天先跑`] : [`${kind}：壞 ${r.broken.length} 件、沒跑完 ${r.unfinished.length} 件、不穩 ${r.flaky.length} 件`, ...r.broken.map(p => line(kind, p)), ...r.unfinished.map(p => "沒跑完 " + line(kind, p)), ...r.flaky.map(p => "不穩 " + line(kind, p))]);
    return 0;
  }
  if (cmd === "report") {
    const results = KINDS.map(k => { try { return JSON.parse(fs.readFileSync(path.join(OUT, `${k}.json`), "utf8")); } catch (e) { return { kind: k, url: process.env.DAILY_URL || "", id: "", broken: [], unfinished: [{ screen: "整組", what: NOID, sizes: [] }], flaky: [] }; } });
    const state = readState(), day = taipei(Date.now()).slice(0, 10), missed = results.filter(r => r.missed).map(r => r.kind);
    if (broken(results).length || unfinished(results).length) tell(results, sha);
    state.history = [...(state.history || []), { day, sha, broken: broken(results).map(x => `${x.kind}｜${key(x.p)}`), unfinished: unfinished(results).map(x => `${x.kind}｜${key(x.p)}`), flaky: results.flatMap(r => r.flaky.map(p => `${r.kind}｜${key(p)}`)), missed }].slice(-KEEP);
    writeState(Object.assign(state, { day, sha: missed.length ? state.sha : sha })); // 有沒跑到的：同一個版本明天再跑
    summary([`版本 ${sha}：壞 ${broken(results).length} 件、沒跑完 ${unfinished(results).length} 件${missed.length ? `，沒跑到 ${missed.join("、")}` : ""}`, "不穩的（累計）：", ...tally(state.history)]);
    return red(results) ? 1 : 0;
  }
  if (cmd === "history") {
    const h = readState().history || [];
    console.log(h.length ? h.map(x => `${x.day} ${x.sha} 壞 ${x.broken.length}、不穩 ${x.flaky.length}`).join("\n") + "\n不穩的：\n" + tally(h).join("\n") : "還沒有紀錄");
    return 0;
  }
  console.log("用法：node tools/check/daily_browser.cjs history"); return 1;
}
module.exports = { inTime, order, UNTIL, due, myTurn, problems, retryScreens, partsOf, judge, issueText, tally, red, FROM, KINDS, PARALLEL };
if (require.main === module) { try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error("✗ " + e.message); process.exitCode = 1; } }
