// tools/dev/heavy.cjs：大的計算讓出電腦、排隊（12-22）
const assert = require("assert"), fs = require("fs"), path = require("path");
const H = require("../../tools/dev/heavy.cjs"), { tmpDir } = require("../tmp_dir.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { const env = [process.env.CI, process.env.MUSEUM_HEAVY]; delete process.env.CI; delete process.env.MUSEUM_HEAVY; try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.message); } finally { [["CI", env[0]], ["MUSEUM_HEAVY", env[1]]].forEach(([k, v]) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; }); } };
const put = (d, pid, at) => fs.writeFileSync(path.join(d, pid + ".json"), JSON.stringify({ name: "整套測試", at, where: "x" + pid }));
T("本機留核心給別人用，CI 照舊", () => { assert.strictEqual(H.jobs(12, undefined), 4); assert.strictEqual(H.jobs(12, "true"), 11); assert.strictEqual(H.jobs(2, undefined), 2); });
T("程式已經不在的不算，紀錄順手刪掉", () => { const d = tmpDir("heavy-"); put(d, 999999, 1); assert.deepStrictEqual(H.running(d), []); assert.strictEqual(fs.readdirSync(d).length, 0); });
T("還有空位就直接跑；結束會讓出來；已經排到的那支開出來的不用再排", () => { const d = tmpDir("heavy-"), done = H.waitTurn("測試", { dir: d, max: 1, free: () => 9, quiet: () => false }); assert.strictEqual(H.running(d).length, 1); H.waitTurn("裡面的", { dir: d, max: 1, free: () => 9, quiet: () => false }); assert.strictEqual(H.running(d).length, 1); done(); assert.strictEqual(H.running(d).length, 0); });
T("滿了會說在等誰；等太久就不等了，不會卡死", () => { const d = tmpDir("heavy-"), said = []; put(d, process.ppid, 1); const done = H.waitTurn("測試", { dir: d, max: 1, wait: 60, every: 20, free: () => 9, quiet: () => false, say: t => said.push(t) }); assert.strictEqual(said.length, 1); assert.ok(said[0].includes("x" + process.ppid)); done(); });
T("記憶體不夠、整點後 10 分鐘也會等，會說原因", () => { for (const [o, w] of [[{ free: () => 2, quiet: () => false }, /2\.0 GB/], [{ free: () => 9, quiet: () => true }, /整點/]]) { const d = tmpDir("heavy-"), said = [], done = H.waitTurn("測試", Object.assign({ dir: d, wait: 60, every: 20, say: t => said.push(t) }, o)); assert.match(said[0], w); done(); delete process.env.MUSEUM_HEAVY; } });
T("讓給小花的時間：白天整點後 10 分鐘", () => { const at = (h, m) => H.quietHour(new Date(2026, 11, 22, h, m)); assert.deepStrictEqual([at(9, 5), at(10, 0), at(10, 9), at(10, 10), at(15, 40), at(19, 3), at(20, 3)], [false, true, true, false, false, true, false]); });
console.log(`大的計算排隊：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
