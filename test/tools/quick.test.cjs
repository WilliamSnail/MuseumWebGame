// tools/release/quick.cjs：推之前的快檢查。跟 main 比的那幾支要跟 ci.yml 一樣；清單裡的檔都在、CI 也會跑；改到什麼跑什麼
const assert = require("assert"), fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "../..");
const Q = require("../../tools/release/quick.cjs"), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const ci = [...read(".github/workflows/ci.yml").matchAll(/run: node (\S+) --base origin/g)].map(m => m[1]).sort();
assert.ok(ci.length >= 5); assert.deepStrictEqual(Q.VS_MAIN.map(x => x[0]).sort(), ci, "ci.yml 裡帶 --base 的，快檢查也要有（tools/release/quick.cjs 的 VS_MAIN）");
for (const { run: [f] } of Q.CHECKS) assert.ok(fs.existsSync(path.join(ROOT, f)), f + " 不在了：清單要改");
// 快檢查不能比 GitHub 嚴：清單裡的，整套測試也要跑到（檢查本體，或測試檔裡有對現在的 repo 跑）
const runAll = read("test/run_all.cjs"), tests = fs.readdirSync(__dirname).filter(f => f.endsWith(".cjs") && f !== "quick.test.cjs").map(f => read("test/tools/" + f)).join("\n") + read("test/casino/books_sign.test.cjs");
for (const { run: [f] } of Q.CHECKS) assert.ok(runAll.includes(`"${f}"`) || tests.includes(path.basename(f)), f + "：GitHub 沒有跑這支，快檢查也不該擋");
// 程式的規矩拆成幾份，合起來要一條不少，也不重複
const part = k => Q.CHECKS.filter(c => /code_rules/.test(c.run[0]) && c.run[1] === k).flatMap(c => c.run[2].split(",")).sort(); assert.deepStrictEqual(part("--not"), part("--only")); assert.strictEqual(new Set(part("--only")).size, part("--only").length);
const names = files => Q.pick(files).map(r => path.basename(r[0], ".cjs"));
const docs = names(["docs/維護日誌/2026/a.md"]), web = names(["web/src/rooms/a.js"]), all = names([]);
assert.ok(docs.includes("indexes.test") && docs.includes("plan_index.test") && docs.includes("test_list") && !docs.includes("check_imports"), "只改文件的，不用等遊戲那幾支");
assert.ok(web.includes("check_imports") && web.includes("gen_index") && web.includes("cloud_check.test"), "改了畫面的要看 import、素材、有沒有分到份");
assert.strictEqual(all.length, Q.CHECKS.length, "看不出改了什麼就全部跑"); assert.ok(names(["test/content/check_systems.cjs"]).includes("check_systems"), "改到檢查自己也要跑");
// 會讀文件、設定的檢查，改到那些檔也要跑（12-25：退役的程式那支會看文件，條件漏寫，只改文件的 PR 推上去才紅）。每一支讀了什麼用 quick_reads.cjs 量
assert.ok(docs.includes("retired"), "停用的說法寫在文件裡也會擋"); assert.ok(names([".github/workflows/browser-check.yml"]).includes("cloud_check.test")); assert.ok(names(["AGENTS.md"]).includes("ui_check.test")); assert.ok(names(["test/sim/bank/a.cjs"]).includes("find_tool.test")); assert.ok(names(["tools/check/pass_gaps.json"]).includes("pass_sources"));
const { missed } = require("../../tools/release/quick_reads.cjs"), one = { run: ["a.cjs"], on: /^web\// };
assert.deepStrictEqual(missed(one, ["web/a.js", "a.cjs", "docs/b.md", "docs/b.md", "node_modules/x/i.js", "../外面.md", "C:/tmp/x"]), ["docs/b.md"]); assert.deepStrictEqual(missed({ run: ["a.cjs"] }, ["docs/b.md"]), [], "每次都跑的不用看");
assert.deepStrictEqual(Q.quickTests(["test/tools/par.test.cjs", "test/tools/indexes.test.cjs", "test/run_all.cjs", "test/tools/沒有這支.test.cjs"]), ["test/tools/par.test.cjs"], "清單裡有的不重複跑");
assert.deepStrictEqual(Q.notes({}), []); assert.ok(/commit/.test(Q.notes({ dirty: 2 })[0]) && /git merge origin\/main/.test(Q.notes({ behind: 3 })[0]) && /交給 GitHub/.test(Q.notes({ dropped: 1 })[0]));
assert.ok(/require\("\.\/quick\.cjs"\)/.test(read("tools/release/ship.cjs")) && !/const QUICK = \[/.test(read("tools/release/ship.cjs")), "ship 用同一份清單，不要自己再寫一份");
console.log("quick ok");
