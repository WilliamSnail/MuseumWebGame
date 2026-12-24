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
console.log(`大的計算排隊：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
