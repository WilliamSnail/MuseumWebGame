// 轉送：PR 貼標籤「小測試機」→ 把那個提交送去跑整套測試和打包 → 結果寫回 PR（決定見日誌；翊文 12-28）。
// 跑在小測試機的 relay 帳號（程式和金鑰都在 /srv/relay，只有它讀得到）；PR 的程式一律換成 yuga 跑（relay_ssh.cjs）。
//   node tools/dev/relay.cjs              常駐：等通知，另外每 30 分鐘補看一次
//   node tools/dev/relay.cjs once         只看一次現在掛著標籤的 PR
//   node tools/dev/relay.cjs once 123     只看這一個
// /srv/relay/token：只限這個 repo、能讀寫 PR 的金鑰。/srv/relay/notify：等通知的網址（內容只有 PR 號碼）。兩個都不印、不放進子程式的環境。
// 一定要守的：PR 的標題、分支名、測試輸出只當資料；留言只寫固定的句子、過沒過、秒數、main 上認得的測試檔名。
const fs = require("fs"), path = require("path");
const { spawn, spawnSync } = require("./child.cjs");

const REPO = "WilliamSnail/MuseumWebGame", LABEL = "小測試機", MARK = "<!-- box-relay -->";
const RUN_LIMIT = 30 * 60000, QUEUE_LIMIT = 3 * 3600000, QUEUED_OUT = 9, SCAN_MS = 30 * 60000, ON_TRUSTED = ["admin", "write"];
const nap = ms => new Promise(r => setTimeout(r, ms));

// GitHub
function github(token, f = fetch) {
  return async (method, url, body) => {
    const r = await f(`https://api.github.com${url}`, { method, headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "box-relay" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw Object.assign(new Error(`GitHub ${method} ${url.split("?")[0]} 回 ${r.status}`), { status: r.status });
    return r.status === 204 ? null : r.json();
  };
}
async function trusted(api, login) {
  if (!/^[A-Za-z0-9-]+$/.test(login || "")) return false;
  try { return ON_TRUSTED.includes((await api("GET", `/repos/${REPO}/collaborators/${login}/permission`)).permission); } catch (e) { if (e.status === 404) return false; throw e; }
}
// 設定檔讀進來先驗格式：多一個換行，fetch 的錯誤訊息會把整把金鑰帶出來、被印進紀錄
const SHAPE = { token: /^[A-Za-z0-9_]+$/, notify: /^https:\/\/[A-Za-z0-9.-]+\/[A-Za-z0-9_-]+$/ };
function setting(dir, name) {
  let v = ""; try { v = fs.readFileSync(path.join(dir, name), "utf8").trim(); } catch (e) { /* 沒有這個檔 */ }
  if (!SHAPE[name].test(v)) throw new Error(`設定檔 ${name} 沒有、或格式不對（內容不印）`);
  return v;
}
// 可以送嗎：{ sha } 可以；{ skip } 不關這支的事；{ refuse } 有人貼了、但是不能送
async function lastLabel(api, n) {
  let last = null;
  for (let page = 1; page <= 10; page++) {
    const l = await api("GET", `/repos/${REPO}/issues/${n}/events?per_page=100&page=${page}`);
    for (const e of l) if (e.event === "labeled" && e.label && e.label.name === LABEL) last = e;
    if (l.length < 100) break;
  }
  return last;
}
async function check(api, n) {
  const pr = await api("GET", `/repos/${REPO}/pulls/${n}`);
  if (pr.state !== "open" || !pr.labels.some(l => l.name === LABEL)) return { skip: true };
  if (!pr.head.repo || pr.head.repo.full_name !== REPO) return { refuse: "分叉（fork）來的 PR 不送" };
  if (!(await trusted(api, pr.user.login))) return { refuse: "開這個 PR 的帳號不在協作名單" };
  const last = await lastLabel(api, n);
  if (!last || !(await trusted(api, last.actor && last.actor.login))) return { refuse: "貼標籤的帳號不在協作名單" };
  return { sha: pr.head.sha, asked: last.id };
}

// 沒過的是哪幾個測試檔：輸出是 PR 的程式印的，不能照抄。只拿「✗ 名字：」的名字去 main 的清單查檔名，查不到的只算件數
function failedFiles(output, mainList) {
  const table = new Map();
  for (const m of mainList.matchAll(/^\s*\["((?:[^"\\]|\\.)*)",\s*\[([^\]]*)\]/gm)) table.set(m[1], [...m[2].matchAll(/"([\w./-]+\.[cm]?js)"/g)].map(x => x[1]));
  const files = new Set(); let unknown = 0;
  for (const m of output.matchAll(/^✗ (.+?)：/gm)) { if (m[1] === "沒過") continue; const f = table.get(m[1]); if (f && f.length) f.forEach(x => files.add(x)); else unknown++; }
  return { files: [...files].slice(0, 10), more: Math.max(0, files.size - 10), unknown };
}
function words(r) {
  const head = `${MARK}\n小測試機（整套測試和打包）`;
  if (r.refuse) return `${head}：這次沒送，${r.refuse}。看 GitHub 的 test 就好。`;
  const at = `commit \`${r.sha.slice(0, 9)}\``;
  if (r.code !== 0 && r.code !== 1) return `${head}：${at} **這次沒測到**，看 GitHub 的 test 就好。要再試就再貼一次標籤。`;
  const l = [`${head}：${at} **${r.code === 0 ? "通過" : "沒過"}**（${r.seconds} 秒）`];
  if (r.code === 1) {
    if (r.failed.files.length) l.push("沒過的測試：" + r.failed.files.map(f => `\`${f}\``).join("、") + (r.failed.more ? `，另外 ${r.failed.more} 個` : ""));
    if (r.failed.unknown) l.push(`另外有 ${r.failed.unknown} 項是 main 的清單沒有的。`);
    if (!r.failed.files.length && !r.failed.unknown) l.push("整套測試沒有列出沒過的項目：可能是打包沒過。");
  }
  l.push("能不能合併看 GitHub 的 test。之後又推了新的 commit，這則就是舊的。");
  return l.join("\n");
}
// asked：這次是哪一次貼標籤。跑的時候又貼了一次，標籤要留著
async function report(api, n, body, asked) {
  const me = (await api("GET", "/user")).login;
  let old = null;
  for (let page = 1; page <= 10 && !old; page++) {
    const l = await api("GET", `/repos/${REPO}/issues/${n}/comments?per_page=100&page=${page}`);
    old = l.find(c => c.user.login === me && c.body.startsWith(MARK)) || null;
    if (l.length < 100) break;
  }
  if (old) await api("PATCH", `/repos/${REPO}/issues/comments/${old.id}`, { body });
  else await api("POST", `/repos/${REPO}/issues/${n}/comments`, { body });
  if (asked !== undefined) { const now = await lastLabel(api, n); if (now && now.id !== asked) return false; }
  try { await api("DELETE", `/repos/${REPO}/issues/${n}/labels/${encodeURIComponent(LABEL)}`); } catch (e) { if (e.status !== 404) throw e; }
  return true;
}

// 一個 PR 從頭到尾。deps：api、fetchPr(n) 回傳抓到的提交、run(sha) 回傳 { code, output }、mainList()
async function one(n, deps) {
  for (let again = 0; again < 3; again++) {
    const c = await check(deps.api, n);
    if (c.skip) return "skip";
    if (c.refuse) { await report(deps.api, n, words(c)); return "refuse"; }
    if ((await deps.fetchPr(n)) !== c.sha) continue; // 抓的當下又推了新的：整個重查
    // 跑過、只是留言沒寫成的：不重跑，拿記著的結果再寫
    const key = `${n}:${c.asked}:${c.sha}`, done = deps.done || (deps.done = new Map());
    let r = done.get(key);
    if (!r) {
      const t = Date.now(), got = await deps.run(c.sha);
      if (got.code === QUEUED_OUT) return "later"; // 排太久、還沒跑：標籤留著，下次補看
      // 結束碼 1 要看到「✗ 沒過：」才算測試沒過；不然是還沒跑到就壞了
      const code = got.code === 1 && !/^✗ 沒過：/m.test(got.output) ? 7 : got.code;
      r = { sha: c.sha, code, seconds: Math.round((Date.now() - t) / 1000), failed: code === 1 ? failedFiles(got.output, deps.mainList()) : null };
      done.set(key, r);
    }
    const kept = !(await report(deps.api, n, words(r), c.asked));
    done.delete(key); // 只記到留言寫成為止
    if (kept) return "again";
    return r.code === 0 ? "pass" : r.code === 1 ? "fail" : "unmeasured";
  }
  return "moving";
}

// 台灣時間 03:20～04:30 不開新的
function quietMs(now = Date.now()) { const d = new Date(now + 8 * 3600000), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 200 && m < 270 ? (270 - m) * 60000 : 0; }

function real(dir, env = process.env) {
  const token = setting(dir, "token"), notify = setting(dir, "notify"), mirror = path.join(dir, "mirror.git");
  const git = (...a) => { const r = spawnSync("git", ["--git-dir", mirror, ...a], { encoding: "utf8", timeout: 300000 }); if (r.status !== 0) throw new Error(`git ${a[0]} 沒做成`); return r.stdout; };
  if (!fs.existsSync(mirror)) { spawnSync("git", ["init", "-q", "--bare", mirror]); git("remote", "add", "origin", `https://github.com/${REPO}.git`); git("config", "remote.origin.fetch", "+refs/heads/main:refs/remotes/origin/main"); }
  // 子程式只拿得到這幾樣環境變數：金鑰不會跟著走
  const clean = { PATH: env.PATH, HOME: env.HOME, LANG: env.LANG || "C.UTF-8", MUSEUM_BOX: "yuga", MUSEUM_BOX_SSH: `node ${path.join(__dirname, "relay_ssh.cjs")}` };
  return {
    api: github(token),
    notify: () => notify,
    fetchPr: async n => { git("fetch", "-q", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main", `+refs/pull/${+n}/head:refs/relay/pr`); return git("rev-parse", "refs/relay/pr").trim(); },
    mainList: () => git("show", "refs/remotes/origin/main:test/run_all.cjs"),
    run: sha => watch(spawn(process.execPath, [path.join(__dirname, "box.cjs"), "--sha", sha], { cwd: mirror, env: clean, stdio: ["ignore", "pipe", "pipe"], detached: true })),
  };
}

// 看著跑測試的那支。排隊另外算：那邊印出「▶」（拿到鎖、開始跑）才開始算 RUN_LIMIT，PR 的程式最多占這麼久。
// 排太久回 QUEUED_OUT：什麼都還沒跑，標籤留著下次再來
function watch(p, limits = { queue: QUEUE_LIMIT, run: RUN_LIMIT }) {
  return new Promise(res => {
    let output = "", started = false, gaveUp = false;
    const kill = () => p.kill("SIGKILL"); // 斷了輸入，那邊自己會停、收乾淨
    let late = setTimeout(() => { gaveUp = true; kill(); }, limits.queue);
    const add = d => {
      output = (output + d).slice(-200000);
      if (!started && /^▶ /m.test(output)) { started = true; clearTimeout(late); late = setTimeout(kill, limits.run); }
    };
    for (const s of [p.stdout, p.stderr]) { s.setEncoding("utf8"); s.on("data", add); } // 一塊一塊接會把中文切壞，「✗ 沒過：」就認不到
    p.on("exit", () => setTimeout(() => { p.stdout.destroy(); p.stderr.destroy(); }, 10000).unref());
    p.on("close", code => { clearTimeout(late); res({ code: gaveUp && !started ? QUEUED_OUT : code === null ? 6 : code, output }); });
    p.on("error", () => { clearTimeout(late); res({ code: 7, output }); });
  });
}

async function main(argv, dir = process.env.RELAY_DIR || "/srv/relay") {
  const deps = real(dir), say = t => console.log(`${new Date().toISOString()} ${t}`), queue = new Set();
  let busy = false;
  const work = async () => {
    if (busy) return; busy = true;
    for (const n of queue) {
      if (quietMs()) await nap(quietMs());
      queue.delete(n);
      try { const got = await one(n, deps); say(`PR ${n}：${got}`); if (got === "again") queue.add(n); } catch (e) { say(`PR ${n}：出錯（${e.message.slice(0, 200)}）`); }
    }
    busy = false;
  };
  const add = n => { queue.add(n); return work(); };
  const scan = async () => {
    try { for (const x of await deps.api("GET", `/repos/${REPO}/issues?state=open&per_page=100&labels=${encodeURIComponent(LABEL)}`)) if (x.pull_request) queue.add(x.number); } catch (e) { say(`看不到清單（${e.message.slice(0, 200)}）`); }
    await work();
  };
  if (argv[0] === "once") { if (/^\d+$/.test(argv[1] || "")) await add(+argv[1]); else await scan(); return 0; }
  setInterval(scan, SCAN_MS);
  for (;;) {
    scan(); // 開起來、或斷線接回來：先補看掛著標籤的
    try {
      const r = await fetch(`${deps.notify()}/json`);
      let rest = "";
      for await (const chunk of r.body) {
        const lines = (rest + Buffer.from(chunk).toString("utf8")).split("\n"); rest = lines.pop();
        for (const l of lines) { const n = notified(l); if (n) add(n); }
      }
    } catch (e) { say("通知的連線斷了，一分鐘後再接"); } // 不印錯誤內容：裡面會有網址
    await nap(60000);
  }
}
// 通知只當「去看一下」：只認一個號碼
function notified(line) { try { const m = JSON.parse(line); return m.event === "message" && /^\d{1,7}$/.test(m.message) ? +m.message : 0; } catch (e) { return 0; } }

module.exports = { one, check, words, failedFiles, notified, quietMs, main, setting, watch, QUEUED_OUT, MARK, LABEL, REPO };
if (require.main === module) main(process.argv.slice(2)).then(n => { process.exitCode = n; }, e => { console.log(e.message); process.exitCode = 1; });
