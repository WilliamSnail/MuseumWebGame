// 讀進度（tools/dev/road_read.cjs）：用假的一份路線圖加兩份進度檔
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), { execFileSync } = require("../../tools/dev/child.cjs");
const RR = require("../../tools/dev/road_read.cjs"), D = require("../../tools/dev/road_due.cjs"), dir = require("../tmp_dir.cjs").tmpDir("road_read-");
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
const git = (...a) => String(execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
const ROAD = "# 路線圖\n\n## 一、正在做的\n- 🔶 **甲事**（分支 `claude/甲`）｜誰 翊文・甲組\n  - ⬜ 甲的小項｜幫忙 乙組\n- ⬜ **兩組的事**｜誰 甲組、乙組\n- ⏳ **乙事**｜日期 01-01｜誰 乙組｜Issue 12\n- ⬜ **沒人的事**\n\n## 二、等翊文決定\n- ⏳ **甲的題目**｜誰 甲組\n";

// 只有路線圖：讀到的字一模一樣
git("init", "-q"); put(RR.ROAD, ROAD);
assert.strictEqual(RR.text(dir), ROAD);
assert.strictEqual(RR.summary(RR.read(dir), () => 0), "", "沒有進度檔就不印總表");
git("add", "-A"); git("commit", "-qm", "1");

// 搬：兩組的、小項寫別組的、沒寫誰的不搬；行一行不多一行不少
const a = RR.move(ROAD, "甲組"), b = RR.move(a.road, "乙組");
assert.strictEqual(a.moved, 2, "甲事（小項跟著走）和甲的題目");
assert.ok(a.file.includes("## 要做的\n\n- 🔶 **甲事**") && a.file.indexOf("甲的題目") > a.file.indexOf("## 等翊文決定"), a.file);
assert.ok(RR.sameLines([ROAD], [a.road, a.file]) && RR.sameLines([a.road], [b.road, b.file]));
assert.ok(a.unsure.some(l => l.includes("兩組的事")) && a.unsure.some(l => l.includes("沒人的事")), a.unsure.join());
assert.strictEqual(b.moved, 1);

// 兩份假的進度檔
put(RR.ROAD, b.road); put(RR.fileOf("甲組"), a.file); put(RR.fileOf("乙組"), b.file); put(RR.DIR + "/README.md", "說明\n");
const files = RR.read(dir), all = RR.items(dir);
assert.deepStrictEqual(files.map(f => f.group), ["", "乙組", "甲組"]);
const titles = all.map(x => x.title);
assert.strictEqual(new Set(titles).size, titles.length, "不重複");
assert.deepStrictEqual(titles.slice().sort(), ["甲事", "甲的小項", "兩組的事", "乙事", "沒人的事", "甲的題目"].sort());
const one = all.find(x => x.title === "乙事");
assert.deepStrictEqual([one.file, one.group, one.date, one.issue, one.mark], [RR.fileOf("乙組"), "乙組", "01-01", 12, "⏳"]);
assert.strictEqual(all.find(x => x.title === "甲事").branch, "claude/甲");
assert.ok(D.due(files, "2027-01-02").some(r => r.title === "乙事" && r.file === RR.fileOf("乙組")), "到期看得到");
const n = RR.join(files).split("\n").findIndex(l => l.includes("**乙事**")) + 1;
assert.strictEqual(RR.locate(files, n), `${RR.fileOf("乙組")}:${one.n}`);
const table = RR.summary(files, f => D.due([f], "2027-01-02").length);
assert.ok(/乙組｜在做 0・等人 1・過期 1/.test(table) && /甲組｜在做 1/.test(table) && table.includes("甲的題目"), table);

// 讀某個版本
git("add", "-A"); git("commit", "-qm", "2");
assert.strictEqual(RR.text(dir, "HEAD~1"), ROAD);
assert.deepStrictEqual(RR.read(dir, "HEAD").map(f => f.file), files.map(f => f.file));

// 開工寫進哪一份
const W = require("../../tools/dev/new_worktree.cjs");
assert.strictEqual(W.roadFile(dir, "新的事", "甲組"), RR.fileOf("甲組"));
assert.strictEqual(W.roadFile(dir, "新的事", "丙組"), RR.ROAD);
assert.strictEqual(W.roadFile(dir, "乙事", "甲組"), RR.fileOf("乙組"), "已經有那一行就用那一份");

// 併分支：兩邊加的行都留
const f = RR.fileOf("甲組"), M = require("../../tools/release/merge_rows.cjs"), base = a.file;
const merged = M.mergeRows(base, RR.addTo(base, "要做的", ["- ⬜ **我加的**"]), RR.addTo(base, "要做的", ["- ⬜ **他加的**"]));
assert.ok(merged.includes("我加的") && merged.includes("他加的"), merged);
assert.ok(require("../../tools/release/merge_main.cjs").canAuto(f) && !RR.isRoad(RR.DIR + "/README.md"));
// 一項只能在一份；舊分支把搬走的行帶回路線圖；路線圖又出現有進度檔那組的新行
assert.deepStrictEqual(RR.dupes(files), []);
assert.deepStrictEqual(RR.dupes(files.concat({ file: RR.fileOf("丙組"), group: "丙組", text: "## 上線後要看的\n- ⏳ **很長的同一個題目**\n" }, { file: RR.fileOf("丁組"), group: "丁組", text: "## 要做的\n- ⬜ **很長的同一個題目**\n" })), [], "不同類的段落不算");
const bring = t => files.map(x => (x.file === RR.ROAD ? Object.assign({}, x, { text: x.text + t }) : x));
const back = RR.dupes(bring("\n- 🔶 **甲事又回來了嗎**（分支 `claude/甲`）\n"));
assert.ok(back.length === 1 && back[0].includes("搬走了") && back[0].includes(RR.fileOf("甲組")), back.join());
const L = require("../../tools/check/log_proof.cjs"), added = bring("\n- ⬜ **甲組的新事情**｜誰 翊文・甲組\n- ⬜ **兩組合做的新事**｜誰 甲組、乙組\n- ⬜ **別組的新事情啦**｜誰 丙組\n");
const got = L.groupIssues({ base: RR.join(files), files: added });
assert.ok(got.length === 1 && got[0].includes(RR.fileOf("甲組")), got.join());
assert.deepStrictEqual(L.groupIssues({ base: RR.join(added), files: added }), [], "本來就在的不算");
const full = RR.join(files), line = full.split("\n").findIndex(l => l.includes("**甲事**")) + 1;
const stay = L.roadIssues({ changed: ["tools/x.cjs"], touched: [], logs: [], roadmap: full, branch: "claude/甲", at: n => RR.locate(files, n) });
assert.ok(line && stay[0].startsWith(RR.fileOf("甲組") + ":"), stay.join());
console.log("讀進度：過了");
