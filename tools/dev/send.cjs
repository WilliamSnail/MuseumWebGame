// 一個指令，哪裡有空就送哪裡跑測試（翊文 12-28）。用法：
//   記錄只算當天：有些測試跟今天幾號有關。
//   npm run send                              整套測試和打包；分支改到畫面的，版面和點擊送 GitHub
//   npm run send -- --screens lobby,casino    畫面那兩項改成只「先看」這幾個（小測試機；放行的還是要在 GitHub 量全部）
// 只送提交過的。同一份內容（連併進來的 main 一起算）過了就不再跑、正在跑就等。能不能合併還是看 GitHub 的 test。
// 只有看到那一支明確的「過了」字樣才算過；斷線、被砍、記憶體不夠一律是「沒測到」，換下一個地方。
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { spawn, spawnSync, alive } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", "..");

// 每一項放哪裡、為什麼。說明只寫在這裡，文件指過來
const PLACES = {
  test: { name: "整套測試和打包", at: ["box", "desk"], why: "小測試機 8 緒約 90 秒、不占大家共用的桌機；桌機備用。GitHub 只能開 PR 時自己跑" },
  look: { name: "版面和點擊（先看）", at: ["box"], why: "只量幾個畫面時小測試機夠快；字比 Windows 窄 3～6%，剛好擠滿的可能漏，所以只是先看" },
  ui: { name: "版面（全部畫面）", at: ["cloud"], why: "GitHub 分十幾份同時跑；小測試機要一兩個小時" },
  reach: { name: "點擊（全部畫面）", at: ["cloud"], why: "同上" },
};
// 立體畫面順不順：只在桌機和真的手機看，這支不跑
const PLACE_NAME = { box: "小測試機", desk: "桌機", cloud: "GitHub" }, LOOK_MAX = 12, SWITCH_S = 60;

// 輸出 → 結果。status：pass、fail、unmeasured（沒測到）、conflict
function verdict(place, item, code, out) {
  const has = re => re.test(out);
  if (place === "box") {
    if (code === 5) return "conflict";
    if (code !== 0 && code !== 1) return "unmeasured";
    if (item === "look") {
      if (has(/^✗ 新的 \d+ 件/m) || has(/^\d+ 個新問題/m)) return "fail"; // ui_reach 有新問題時結束碼還是 0：看件數
      return code === 0 && has(/^✓ 都過了（/m) && has(/沒有發現新問題|沒有新的問題/) ? "pass" : "unmeasured";
    }
    if (code === 0) return has(/^✓ 都過了（/m) ? "pass" : "unmeasured";
    return has(/^✗ 沒過：/m) ? "fail" : "unmeasured";
  }
  if (place === "desk") return code === 0 && has(/全部通過（/) && has(/built in/) ? "pass" : code === 1 && has(/項沒過（|error during build|Build failed/) ? "fail" : "unmeasured";
  if (code === 0 && has(/^✓ 都過了/m)) return "pass";
  return has(/^✗ 有沒過的/m) && !has(/這次不完整/) ? "fail" : "unmeasured";
}

// 要跑哪幾項
function plan(changed, screens) {
  const items = ["test"];
  if (screens.length) items.push("look");
  else if (changed.some(f => /^(web|shared)\//.test(f))) items.push("ui", "reach");
  return items;
}
// 挑地方：現在送過去幾秒後有結果。null＝現在用不了。小測試機排第一，別的要快超過一分鐘才換（快輪到的不要急著改送）
function order(list, estimates) {
  const ok = list.filter(p => estimates[p] !== null && estimates[p] !== undefined);
  return ok.sort((a, b) => (estimates[a] - (a === list[0] ? SWITCH_S : 0)) - (estimates[b] - (b === list[0] ? SWITCH_S : 0)));
}

// 同一份過了沒：dir 裡一項一個檔，只記過沒過
function claim(dir, key) {
  const f = path.join(dir, key + ".json");
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < 5; i++) {
    try { fs.writeFileSync(f, JSON.stringify({ status: "running", pid: process.pid }), { flag: "wx" }); return { mine: f }; } catch (e) { if (e.code !== "EEXIST") throw e; }
    let r = null; try { r = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { /* 正在寫 */ }
    if (r && r.status === "pass") return { passed: r };
    if (!r || (r.status === "running" && alive(r.pid))) return { wait: true };
    fs.rmSync(f, { force: true }); // 沒過的、或跑的人不在了：重跑
  }
  return { wait: true };
}
const nap = ms => new Promise(r => setTimeout(r, ms));
async function one(item, key, deps) {
  let waited = false;
  for (;;) {
    const c = claim(deps.dir, key);
    if (c.passed) return { item, status: "pass", where: c.passed.where, seconds: 0, saved: true };
    if (c.wait) { if (!waited) deps.say(`${PLACES[item].name}：同一份有人正在跑，等它。`); waited = true; await nap(deps.every || 3000); continue; }
    let res = { status: "unmeasured", where: "", seconds: 0 };
    try {
      const est = {}; for (const p of PLACES[item].at) est[p] = await deps.estimate(p, item);
      const tried = order(PLACES[item].at, est);
      for (const p of tried) {
        deps.say(`${PLACES[item].name} → ${PLACE_NAME[p]}`);
        const t = Date.now(), status = await deps.run(p, item);
        res = { status, where: p, seconds: Math.round((Date.now() - t) / 1000) };
        if (status !== "unmeasured") break;
        deps.say(`${PLACE_NAME[p]} 這次沒測到。`);
      }
    } finally {
      // 只記過和沒過；沒測到的不記
      if (res.status === "pass" || res.status === "fail") fs.writeFileSync(c.mine, JSON.stringify({ status: res.status, where: res.where, pid: process.pid }));
      else fs.rmSync(c.mine, { force: true });
    }
    return Object.assign({ item }, res);
  }
}
function table(results) {
  const word = { pass: "過", fail: "沒過", unmeasured: "沒測到", conflict: "跟 main 併不起來，沒測" };
  const l = results.map(r => `  ${PLACES[r.item].name}｜${r.saved ? "（同一份已經過了）" : PLACE_NAME[r.where] || "沒有地方可送"}｜${r.seconds} 秒｜${word[r.status]}`);
  const saved = results.filter(r => r.saved).length;
  l.push(saved ? `省下 ${saved} 項沒重跑。` : "");
  if (results.some(r => r.item === "look")) l.push("「先看」不算放行：上線前版面、點擊還是要在 GitHub 量（npm run cloud -- ui、-- reach）。");
  if (results.some(r => r.status !== "pass")) l.push("有沒過或沒測到的。沒測到的可以推上去開 PR 讓 GitHub 跑。");
  l.push("能不能合併看 GitHub 的 test。");
  return l.filter(Boolean).join("\n");
}

// ── 真的三個地方 ──
function real(screens, say) {
  const git = (...a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }), out = (...a) => (git(...a).stdout || "").trim();
  const sh = (cmd, args) => new Promise(res => {
    const p = spawn(cmd, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], shell: cmd === "npm" && process.platform === "win32" });
    let text = ""; for (const s of [p.stdout, p.stderr]) { s.setEncoding("utf8"); s.on("data", d => { text = (text + d).slice(-200000); process.stdout.write(d); }); }
    p.on("close", code => res([code === null ? 255 : code, text])); p.on("error", () => res([255, text]));
  });
  const box = () => require("./box.cjs").config(ROOT);
  const L = screens.join(",");
  return {
    dir: path.join(os.tmpdir(), "museum_send"), say,
    async estimate(place) {
      if (place === "box") {
        const c = box(); if (!c) return null;
        const r = spawnSync(c.ssh[0], [...c.ssh.slice(1), "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", c.host, `ls '${c.work}/queue' 2>/dev/null | grep -c json; true`], { encoding: "utf8", timeout: 12000 });
        return r.status === 0 ? 100 + 100 * (parseInt(r.stdout, 10) || 0) : null;
      }
      if (place === "desk") {
        // 桌機測的是手上這份：沒併進最新 main 的話，測的內容跟要記的不一樣
        if (git("merge-base", "--is-ancestor", "origin/main", "HEAD").status !== 0) return null;
        const H = require("./heavy.cjs"), ahead = H.running().length - H.limit();
        return 240 + 240 * Math.max(0, ahead + 1) + (H.freeGB() < H.ROOM_GB ? 600 : 0);
      }
      return 600;
    },
    async run(place, item) {
      if (place === "box") {
        const lines = item === "look" ? [["run", "node", "tools/check/ui_check.cjs", "--screens", L, "--sizes", "phone,desktop,small,laptop"], ["run", "node", "tools/check/ui_reach.cjs", "--screens", L, "--fast", "--jobs", "1", "--sizes", "d1707,d1366,p375,p360"]] : [[]];
        const got = [];
        for (const args of lines) { const [code, text] = await sh(process.execPath, [path.join(__dirname, "box.cjs"), ...args]); got.push(verdict("box", item, code, text)); if (got[got.length - 1] !== "pass") break; }
        return got.every(x => x === "pass") && got.length === lines.length ? "pass" : got[got.length - 1];
      }
      if (place === "desk") {
        const [c1, t1] = await sh("npm", ["test"]); if (c1 !== 0) return verdict("desk", item, c1, t1);
        const [c2, t2] = await sh("npm", ["run", "build"]); return verdict("desk", item, c2, t1 + t2);
      }
      const [code, text] = await sh(process.execPath, [path.join(ROOT, "tools", "check", "cloud_check.cjs"), item]);
      return verdict("cloud", item, code, text);
    },
    git, out,
  };
}

async function main(argv) {
  const i = argv.indexOf("--screens"), screens = i >= 0 ? String(argv[i + 1] || "").split(",").filter(Boolean) : [];
  if (argv.length !== (i >= 0 ? 2 : 0) || (i >= 0 && !screens.length)) { console.log("寫法：npm run send [-- --screens lobby,casino]"); return 2; }
  if (screens.length > LOOK_MAX) { console.log(`✗ 超過 ${LOOK_MAX} 個畫面就不用「先看」：不寫 --screens，直接送 GitHub 量全部。`); return 2; }
  const deps = real(screens, t => console.log(t)), { git, out } = deps;
  if (out("status", "--porcelain")) { console.log("✗ 有沒提交的改動。先提交再送（小測試機只拿得到提交過的，記錄也是照提交算）。"); return 2; }
  if (git("fetch", "-q", "origin", "main").status !== 0) { console.log("✗ 抓不到最新的 main：不知道這份併起來是什麼內容。連上網再跑。"); return 2; }
  const merged = git("merge-tree", "--write-tree", "origin/main", "HEAD");
  if (merged.status !== 0) { console.log("✗ 跟最新的 main 併不起來。先併好、提交，再送。"); return 5; }
  const tree = merged.stdout.split("\n")[0].trim(), changed = out("diff", "--name-only", "origin/main...HEAD").split("\n").filter(Boolean);
  const results = [];
  // 版面、點擊跟整套測試不同地方，可以同時；同一個地方的自己會排隊
  for (const item of plan(changed, screens)) {
    const key = crypto.createHash("sha1").update(`${new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)}\n${tree}\n${item}\n${item === "look" ? [...screens].sort().join(",") : ""}`).digest("hex");
    results.push(await one(item, key, deps));
    if (results[results.length - 1].status === "conflict") break;
  }
  console.log("\n" + table(results));
  return results.every(r => r.status === "pass") ? 0 : 1;
}

module.exports = { verdict, plan, order, claim, one, table, PLACES };
if (require.main === module) main(process.argv.slice(2)).then(n => { process.exitCode = n; }, e => { console.log("✗ " + e.message); process.exitCode = 2; });
