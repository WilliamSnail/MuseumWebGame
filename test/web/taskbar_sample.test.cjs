// 「這裡有任務」那條的範例（網址加 ?taskbar，點擊檢查用）：每個會有任務的廳都要叫得出來。新的廳有了任務，忘了加進來，這裡會說
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const read = f => fs.readFileSync(path.join(__dirname, "../..", f), "utf8");
const core = read("shared/story/core.js"), ui = read("web/src/panels/ui_story.js");
const body = core.split("export function taskGo(")[1].split("\n}\n")[0];
const want = new Set([...body.matchAll(/room: "(\w+)"/g)].map(m => m[1]));
want.delete("crate"); // 地下的場地蓋滿整個畫面，那條本來就收起來（css/rooms/crate.css）
const line = /const RT_ROOMS = \[([^\]]+)\]/.exec(ui);
assert(line, "ui_story.js 找不到 RT_ROOMS");
const have = new Set([...line[1].matchAll(/"(\w+)"/g)].map(m => m[1]));
assert(want.size > 5, "taskGo 的寫法換了，這支要跟著改");
assert.deepStrictEqual([...want].filter(r => !have.has(r)), [], "這些廳有任務，RT_ROOMS（ui_story.js）沒有寫到，點擊檢查會量不到提示條");
for (const f of ["tools/check/ui_reach.cjs", "tools/check/ui_check.cjs"]) assert(read(f).includes("&taskbar"), `${f} 開網頁的時候沒有帶 taskbar`);
console.log("taskbar_sample ok");
