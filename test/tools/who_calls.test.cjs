// 「誰都沒有在用」的檢查工具（tools/dev/who_calls.cjs）：node test/tools/who_calls.test.cjs（npm test 也會跑）
//   用假的小專案測：該列的要列到，還在用的不能列進去（列錯會害人刪掉還在用的）。最後用真的專案看幾個壹定在用的。
const assert = require("assert"), { reach, code, ENTRY } = require("../../tools/dev/who_calls.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const run = files => { const { live, seen } = reach(files, ["web/src/core/main.js"]); return { on: k => live.has(k), seen }; };

T("入口走得到的算在用；走不到的、只被走不到的叫的，都列出來", () => {
  const r = run({ "web/src/core/main.js": `import { a } from "../../../shared/a.js"; a();`, "shared/a.js": `export function a() { return b(); } function b() { return 1; } export function dead() { return onlyDead(); } function onlyDead() {}` });
  assert.ok(r.on("shared/a.js#a") && r.on("shared/a.js#b")); assert.ok(!r.on("shared/a.js#dead") && !r.on("shared/a.js#onlyDead"));
});
T("只 import 沒有用到，不算在用；整支沒人載入看得出來", () => {
  const r = run({ "web/src/core/main.js": `import { a } from "../../../shared/a.js";`, "shared/a.js": `export const a = 1;`, "shared/b.js": `export const b = 1;` });
  assert.ok(!r.on("shared/a.js#a")); assert.ok(r.seen.has("shared/a.js") && !r.seen.has("shared/b.js"));
});
T("改名匯入、轉手匯出、export *、import *、動態載入，都走得到", () => {
  const r = run({ "web/src/core/main.js": `import { a as x, c } from "../../../shared/hub.js"; import * as S from "../../../shared/s.js"; x(); c(); S.one(); import("./later.js");`, "web/src/core/later.js": `import { late } from "../../../shared/l.js"; export const go = () => late();`,
    "shared/hub.js": `export { a } from "./a.js"; export * from "./c.js";`, "shared/a.js": `export const a = () => 1;`, "shared/c.js": `export const c = () => 1, d = 2;`, "shared/s.js": `export const one = () => 1; export const two = 2;`, "shared/l.js": `export const late = () => 1;` });
  for (const k of ["shared/a.js#a", "shared/c.js#c", "shared/s.js#one", "shared/l.js#late"]) assert.ok(r.on(k), k); assert.ok(!r.on("shared/c.js#d") && !r.on("shared/s.js#two"));
});
T("物件的欄位名字不算叫到它；畫面的檔壹載入就跑的算", () => {
  const r = run({ "web/src/core/main.js": `import "./ui.js"; import { a } from "../../../shared/a.js"; a.dead; ({ dead: 1 });`, "web/src/core/ui.js": `import { hook } from "../../../shared/a.js"; const X = {}; X.on = () => hook();`, "shared/a.js": `export const a = {}; export const dead = 1; export const hook = () => 1;` });
  assert.ok(r.on("shared/a.js#hook")); assert.ok(!r.on("shared/a.js#dead"));
});
T("伺服器從 functions/shared/ 拿的，算到 shared/ 那壹份", () => { const { live } = reach({ "functions/index.js": `export { f } from "./x/f.js";`, "functions/x/f.js": `import { r } from "../shared/r.js"; export const f = () => r();`, "shared/r.js": `export const r = () => 1;` }, ["functions/index.js"]); assert.ok(live.has("shared/r.js#r")); });
T("真的專案：網頁和伺服器都在用的幾個不會被列成沒人用；舊的合作地下只留還在用的", () => {
  const { live, mods } = reach(code(), ENTRY); for (const k of ["shared/casino/find.js#casCellarDive", "shared/cellar/pay.js#crateSettle", "shared/coop/npc.js#coopNpcP", "shared/coop/trace.js#hallReports", "shared/social/party.js#fixParty"]) assert.ok(live.has(k), k);
  for (const m of Object.values(mods).filter(m => m.file.startsWith("shared/coop/"))) for (const k of Object.keys(m.decl)) assert.ok(live.has(m.file + "#" + k), `${m.file} 的 ${k} 沒有人用了：要刪就連測試、文件一起刪`);
});
console.log(`沒人用的檢查工具：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
