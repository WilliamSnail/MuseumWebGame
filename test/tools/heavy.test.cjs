// tools/dev/heavy.cjs：大的計算讓出電腦、排隊（12-22）
const assert = require("assert"), fs = require("fs"), path = require("path");
const H = require("../../tools/dev/heavy.cjs"), { tmpDir } = require("../tmp_dir.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { const env = [process.env.CI, process.env.MUSEUM_HEAVY]; delete process.env.CI; delete process.env.MUSEUM_HEAVY; try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.message); } finally { [["CI", env[0]], ["MUSEUM_HEAVY", env[1]]].forEach(([k, v]) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; }); } };
const put = (d, pid, at) => fs.writeFileSync(path.join(d, pid + ".json"), JSON.stringify({ name: "整套測試", at, where: "x" + pid }));
T("本機留核心給別人用，CI 照舊", () => { assert.strictEqual(H.jobs(12, undefined), 4); assert.strictEqual(H.jobs(12, "true"), 11); assert.strictEqual(H.jobs(2, undefined), 2); });
T("程式已經不在的不算，紀錄順手刪掉", () => { const d = tmpDir("heavy-"); put(d, 999999, 1); assert.deepStrictEqual(H.running(d), []); assert.strictEqual(fs.readdirSync(d).length, 0); });
T("還有空位就直接跑；結束會讓出來；已經排到的那支開出來的不用再排", () => { const d = tmpDir("heavy-"), done = H.waitTurn("測試", { dir: d, max: 1, free: () => 9 }); assert.strictEqual(H.running(d).length, 1); H.waitTurn("裡面的", { dir: d, max: 1, free: () => 9 }); assert.strictEqual(H.running(d).length, 1); done(); assert.strictEqual(H.running(d).length, 0); });
T("滿了會說在等誰；等太久就不等了，不會卡死", () => { const d = tmpDir("heavy-"), said = []; put(d, process.ppid, 1); const done = H.waitTurn("測試", { dir: d, max: 1, wait: 60, every: 20, free: () => 9, say: t => said.push(t) }); assert.strictEqual(said.length, 1); assert.ok(said[0].includes("x" + process.ppid)); done(); });
T("記憶體不夠會等，會說原因；整點後 10 分鐘不用讓（翊文 12-23）", () => { const d = tmpDir("heavy-"), said = [], done = H.waitTurn("測試", { dir: d, wait: 60, every: 20, free: () => 2, say: t => said.push(t) }); assert.match(said[0], /2\.0 GB/); done(); assert.strictEqual(H.quietHour, undefined); });
T("共用設定：調低到幾點，過了、寫壞了、沒寫都回到 2", () => {
  const d = tmpDir("heavy-"), at = new Date(2026, 11, 24, 13, 0).getTime();
  assert.strictEqual(H.limit(d, at), 2); assert.match(H.setLimit(1, "18:00", d, at), /18:00/);
  assert.deepStrictEqual([H.limit(d, at), H.limit(d, at + 5 * 3600000 + 1)], [1, 2]);
  for (const bad of [["0", "18:00"], ["9", "18:00"], ["1", "12:00"], ["1", "晚上"]]) assert.throws(() => H.setLimit(bad[0], bad[1], d, at), undefined, bad.join(" "));
  fs.writeFileSync(path.join(d, "limit.json"), "{"); assert.strictEqual(H.limit(d, at), 2);
});
T("調低的時候第二組要等前面做完，等再久也不硬闖", () => {
  const d = tmpDir("heavy-"), said = []; fs.writeFileSync(path.join(d, "limit.json"), JSON.stringify({ max: 1, until: Date.now() + 1500 })); put(d, process.ppid, 1);
  const t0 = Date.now(), done = H.waitTurn("測試", { dir: d, wait: 60, every: 50, free: () => 9, say: x => said.push(x) }); done();
  assert.ok(Date.now() - t0 >= 1400, "到點回到 2 組才輪到"); assert.match(said[0], /排隊中/);
});
// 帶了參數就跳過排隊＝跟別的截圖撞在一起（12-27：fx_shot --only）。已經排到的開出來的，waitTurn 自己認得，不用在外面判斷
T("檢查工具不准有條件地排隊", () => {
  const dir = path.join(__dirname, "..", "..", "tools", "check"), bad = fs.readdirSync(dir).filter(f => f.endsWith(".cjs") && fs.readFileSync(path.join(dir, f), "utf8").split("\n").some(l => /^\s*if\s*\(.*waitTurn\(/.test(l)));
  assert.deepStrictEqual(bad, []);
});
// 帶了參數就跳過排隊＝跟別的截圖撞在一起（12-27：fx_shot --only）。已經排到的開出來的，waitTurn 自己認得，不用在外面判斷
T("檢查工具不准有條件地排隊", () => {
  const dir = path.join(__dirname, "..", "..", "tools", "check"), bad = fs.readdirSync(dir).filter(f => f.endsWith(".cjs") && fs.readFileSync(path.join(dir, f), "utf8").split("\n").some(l => /^\s*if\s*\(.*waitTurn\(/.test(l)));
  assert.deepStrictEqual(bad, []);
});
// ---------- 等很久的不會自己闖進去（12-24：兩個洞都是讀程式找到的，今天 18:00 會碰到第壹個） ----------
// 時間用假的：每看壹次有沒有空位（free 會被叫壹次）就把鐘往前撥，不用真的等。live 是另外開的、還活著的程式
const MIN = 60000, HOUR = 60 * MIN, { spawn } = require("../../tools/dev/child.cjs");
const live = [1, 2].map(() => spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" })), sleepers = live.map(c => c.pid).concat(process.ppid);
process.on("exit", () => live.forEach(c => { try { c.kill(); } catch (e) { /* 已經結束 */ } }));
const mineOf = d => path.join(d, process.pid + ".json"), touch = (d, pid) => fs.utimesSync(path.join(d, pid + ".json"), Date.now() / 1000, Date.now() / 1000);
// ahead：前面有誰；step(第幾圈, 撥鐘, 資料夾)。回傳第幾圈輪到。壹直輪不到會丟錯，不會卡住
function queue({ ahead, low, step, max = 80 }) {
  const d = tmpDir("heavy-"), real = Date.now; let add = 0, n = 0; Date.now = () => real() + add;
  try {
    ahead.forEach((pid, i) => put(d, pid, i + 1)); if (low) fs.writeFileSync(path.join(d, "limit.json"), JSON.stringify({ max: 1, until: Date.now() + low }));
    const done = H.waitTurn("測試", { dir: d, every: 1, say() {}, free: () => { n++; if (n > max) throw new Error("壹直輪不到"); step(n, ms => { add += ms; ahead.forEach(pid => { if (fs.existsSync(path.join(d, pid + ".json"))) touch(d, pid); }); }, d); return 9; } }); done(); return n;
  } finally { Date.now = real; }
}
const leave = (d, pid) => fs.unlinkSync(path.join(d, pid + ".json"));
T("調低的時間到了，排很久的不會壹起闖：從那壹刻才開始算等太久", () => {
  // 調低 1 小時，每圈過 5 分鐘；第 12 圈以後到點，回到 2 組，前面兩組還在跑。到點後再過 5 圈（5 分鐘）前面走了壹組，才輪到
  const n = queue({ ahead: sleepers.slice(0, 2), low: HOUR, step: (i, go, d) => { go(i <= 12 ? 5 * MIN : MIN); if (i === 17) leave(d, sleepers[0]); } });
  assert.strictEqual(n, 18, "第 " + n + " 圈就進去了，前面兩組還在跑");
});
T("調低的時候等超過 3 小時，自己的單子不會過期，也不會因此闖進去", () => {
  const n = queue({ ahead: sleepers.slice(0, 1), low: 10 * HOUR, step: (i, go, d) => { go(30 * MIN); if (i === 12) leave(d, sleepers[0]); } }); assert.strictEqual(n, 13, "第 " + n + " 圈就進去了");
});
T("單子被別人刪掉：重寫壹張、照原本的先後，這圈不算輪到", () => {
  let was, now; const n = queue({ ahead: sleepers.slice(0, 1), low: HOUR, step: (i, go, d) => { if (i === 2) { was = JSON.parse(fs.readFileSync(mineOf(d), "utf8")).at; go(MIN); fs.unlinkSync(mineOf(d)); } if (i === 5) { now = JSON.parse(fs.readFileSync(mineOf(d), "utf8")).at; leave(d, sleepers[0]); } } });
  assert.strictEqual(n, 6, "第 " + n + " 圈就進去了"); assert.strictEqual(now, was);
});
T("平常等太久，壹次只放最前面那壹組：最多多壹組，不會全部壹起跑", () => {
  const n = queue({ ahead: sleepers, step: (i, go, d) => { go(5 * MIN); if (i === 10) leave(d, sleepers[0]); } }); assert.strictEqual(n, 11, "第 " + n + " 圈就進去了，前面還有三組");
});
T("跑超過 3 小時、人還在的，單子留著；PID 被別的程式拿去用的才刪", () => {
  const d = tmpDir("heavy-"), pid = sleepers[0], old = Date.now() - 4 * HOUR, back = () => fs.utimesSync(path.join(d, pid + ".json"), old / 1000, old / 1000);
  put(d, pid, old); back(); let asked = 0; const run = at => H.running(d, () => { asked++; return at; }).length;
  assert.strictEqual(run(old - 1000), 1, "跑 4 小時的還算"); assert.strictEqual(run(old - 1000), 1); assert.strictEqual(asked, 1, "問過壹次，3 小時內不用再問"); back(); assert.strictEqual(run(old + HOUR), 0, "程式比單子晚開，不是同壹支"); put(d, pid, old); back(); assert.strictEqual(run(null), 0, "問不到就照以前，當過期"); assert.strictEqual(fs.readdirSync(d).length, 0);
});
T("真的問得到壹支程式什麼時候開的", () => { const at = H.startedAt(sleepers[0]); assert.ok(Math.abs(Date.now() - at) < 5 * MIN, String(at)); assert.ok(Math.abs(H.startedAt(process.pid) - (Date.now() - process.uptime() * 1000)) < 5000); assert.strictEqual(H.startedAt(999999), null); });
console.log(`大的計算排隊：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
