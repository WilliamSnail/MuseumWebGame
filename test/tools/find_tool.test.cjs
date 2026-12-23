// 找工具的指令（tools/dev/find_tool.cjs，12-23）：大家會問的事，前三個要找得到；工具的檔頭都要寫用途
const assert = require("assert");
const { rows, search, like, headLines } = require("../../tools/dev/find_tool.cjs");
const list = rows(), top = (q, n = 3) => search(list, q.split(" ")).slice(0, n).map(r => r.file);
// 左邊是人會打的字，右邊是該出現的工具。以後有人找不到、自己重做了一支，就在這裡加一條，再去改那支的檔頭或 find_tool.cjs 的 SAME
const ASK = [["排隊", "tools/dev/heavy.cjs"], ["誰 電腦", "tools/dev/who_runs.cjs"], ["改檔", "tools/dev/apply_edits.cjs"], ["搬檔", "tools/dev/move_paths.cjs"], ["照圖", "tools/dev/shot/shot.cjs"], ["截圖 手機", "tools/dev/shot/shot.cjs"], ["點 大小", "tools/check/ui_reach.cjs"],
  ["素材", "tools/assets/find_asset.cjs"], ["撞檔", "tools/dev/team.cjs"], ["正式站", "tools/fb/fb_task.cjs"], ["登入 照圖", "tools/dev/shot/shot_login.cjs"], ["調數值", "tools/dev/tune.cjs"], ["公告", "tools/content/notice/notice.cjs"], ["用字", "tools/check/code_rules.cjs"], ["找 工具", "tools/dev/find_tool.cjs"]];
const miss = ASK.filter(([q, f]) => !top(q).includes(f)).map(([q, f]) => `「${q}」前三個沒有 ${f}，只有 ${top(q).join("、") || "（沒有）"}`);
assert.deepStrictEqual(miss, [], miss.join("\n"));
assert.deepStrictEqual(search(list, ["絕對不會有的字"]), []);
// 新工具跟現有的像不像：12-23 真的重做過的三支，拿當時的說明去比，都要指得出原本那支
const AGAIN = [["等別組量測跑完、記憶體夠、不是小花的時段，才跑（排隊用電腦）", "tools/dev/heavy.cjs"], ["改很多檔，逐字比對，剛好對到一處才換，找不到就丟錯", "tools/dev/edit_lib.cjs"], ["同一個畫面開好幾種視窗大小，各照一張圖存成 png", "tools/dev/shot/shot.cjs"]];
const lost = AGAIN.filter(([h, f]) => !like(list, [h]).some(r => r.file === f)).map(([h, f]) => `${f} 沒被指出來：${h} → ${like(list, [h]).map(r => r.file).join("、")}`); assert.deepStrictEqual(lost, [], lost.join("\n"));
assert.deepStrictEqual(headLines("#!/usr/bin/env node\n\"use strict\";\n// 第一句\n// 用法：x\nconst a = 1; // 不算\n"), ["第一句", "用法：x"]);
{ const r = rows({ files: ["tools/a.cjs"], read: () => "// 做甲\n", scripts: { "a:go": "node tools/a.cjs --x" }, readme: "| `tools/a.cjs` | 說明乙 |" })[0]; assert.deepStrictEqual(r.cmds, ["a:go"]); assert.strictEqual(search([r], ["乙"]).length, 1, "README 那一列也找得到"); assert.strictEqual(search([r], ["a:go"]).length, 1); }
const blank = list.filter(r => !r.head.some(l => /[一-鿿]/.test(l))).map(r => r.file); assert.deepStrictEqual(blank, [], "檔頭沒寫用途就找不到：" + blank.join("、"));
console.log("find_tool ok：" + list.length + " 支工具");
