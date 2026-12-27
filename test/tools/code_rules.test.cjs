// 程式的規矩（tools/check/code_rules.cjs）的測試：每一條都要「抓得到壞的、放得過好的」，白名單沒用到會被抓。
const assert = require("assert");
const R = require("../../tools/check/code_rules.cjs");
const mk = obj => f => { if (!(f in obj)) throw new Error("沒這個檔 " + f); return obj[f]; };
const names = Object.keys;

// 28. 同一個物件裡名字不寫兩次
{
  const files = { "shared/a.js": "export const X = { ui: { again: \"再擲\", b: 1,\n \"again\": \"再走\" } };", "web/src/b.js": "const k = \"a\"; export const Y = { a: 1, [k]: 2, get c() { return 1; }, set c(v) {}, d: { a: 3 }, ...{ a: 4 } };", "tools/c.cjs": "module.exports = { a: 1, a: 2 };" };
  const bad = R.checkTwice(names(files), mk(files)); assert.strictEqual(bad.length, 1, bad.join("\n")); assert.ok(/^shared\/a\.js:2 .*again.*第 1 行/.test(bad[0]), bad[0]);
}

// 1. shared/ 純函式
{
  const files = { "shared/a.js": "export const x = () => Math.random();\nexport const y = () => new Date();\nexport const z = () => Date.now();\nexport const w = document.title + window.innerWidth + localStorage.getItem('k') + sessionStorage.x;",
    "shared/b.js": "// Math.random 只在註解\nexport const s = \"window.x document.y\";\nexport const d = new Date(Date.UTC(2026, 0, 1)).toISOString();\nexport const o = { window: 1 }; export const q = o.window;\nexport const n = new Date(5);",
    "web/src/c.js": "Math.random(); document.title;" };
  const bad = R.checkPure(names(files), mk(files), {});
  assert.strictEqual(bad.filter(b => b.startsWith("shared/a.js")).length, 7, bad.join("\n"));
  assert.ok(!bad.some(b => b.startsWith("shared/b.js") || b.startsWith("web/")), "註解、字串、日期算術、屬性名字、web/ 都不該被擋：\n" + bad.join("\n"));
  assert.strictEqual(R.checkPure(["shared/a.js"], mk(files), { "shared/a.js|Math.random": "x", "shared/a.js|new Date()": "x", "shared/a.js|Date.now": "x", "shared/a.js|document": "x", "shared/a.js|window": "x", "shared/a.js|localStorage": "x", "shared/a.js|sessionStorage": "x" }).length, 0, "白名單要放得過");
  assert.ok(R.checkPure(["shared/b.js"], mk(files), { "shared/b.js|Math.random": "x" }).some(b => /沒有用到/.test(b)), "沒用到的白名單要報");
}
// 2. 無限動畫
{
  const css = ".a { animation: foo 1s ease-in-out infinite; }\n.b { animation: bar .3s steps(1) infinite alternate, baz 2s linear 1; }\n/* .c { animation: nope 1s infinite } */\n.d { animation-iteration-count: infinite; }\n.e { animation: three 1s 3; }";
  assert.deepStrictEqual(R.infiniteNames(css), ["foo", "bar", "(animation-iteration-count)"]);
  const f = { "web/src/css/x.css": css };
  const bad = R.checkInfinite(names(f), mk(f), {});
  assert.strictEqual(bad.length, 3, bad.join("\n"));
  assert.strictEqual(R.checkInfinite(names(f), mk(f), { "x.css": { names: ["foo", "bar", "(animation-iteration-count)"], why: "t" } }).length, 0);
  assert.ok(R.checkInfinite(names(f), mk(f), { "x.css": { names: ["foo", "bar", "(animation-iteration-count)", "gone"], why: "t" } }).some(b => /gone/.test(b)), "白名單裡已經沒有的要報");
  assert.ok(R.checkInfinite([], mk({}), { "no.css": { names: ["a"], why: "t" } }).some(b => /no\.css/.test(b)), "白名單的檔不見了要報");
}
// 3. replace(字串, 字串)
{
  const src = "a.replace('-', '/'); b.replace(\"x\", `y${z}`); c.replace(/x/g, '$1'); d.replace('k', () => 'v'); e.replace(f, 'g'); h.replace(\"-\", () => \"/\");";
  const f = { "shared/r.js": src, "test/r.js": src, "functions/shared/r.js": src };
  const bad = R.checkReplace(names(f), mk(f));
  assert.strictEqual(bad.length, 2, bad.join("\n"));
  const fx = R.fixReplace(src);
  assert.strictEqual(fx.n, 2);
  assert.strictEqual(R.fixReplace(fx.src).n, 0, "修過就乾淨");
  // 等價：$$ 在字串版會變成 $，在函式版不會，但這裡的字串都沒有 $，行為相同
  const run = s => new Function("a", "return " + s)("2026-11-20");
  assert.strictEqual(run("a.replace('-', '/')"), run("a.replace('-', () => '/')"));
}
// 4. 畫面文字用「壹」
{
  assert.deepStrictEqual(R.yiHits("每一個人、一天一次、十一天、第一章、不一樣"), ["一個", "一天", "一次", "一樣"]);
  const js = "export const A = { t: \"給你一個禮物\", u: \"給你壹個禮物\", v: `今天${n}一次`, w: \"十一次\" };\n// 一個註解\nexport const B = [\n  \"舊的一張\",\n  \"新的一張\",\n];";
  const files = { "web/src/rooms/x.js": js, "shared/core/systems_text.js": js, "shared/core/logic.js": js, "content/weeks/w/d1.json": "{\n  \"a\": \"壹個\",\n  \"b\": \"一天\",\n  \"c\": \"一次 壹檢查略過\"\n}", "content/notices/n.json": "{\"a\":\"一個\"}" };
  const added = new Map([["web/src/rooms/x.js", new Set([1, 2, 5])], ["shared/core/systems_text.js", new Set([1])], ["shared/core/logic.js", new Set([1])], ["content/weeks/w/d1.json", new Set([2, 3, 4])], ["content/notices/n.json", new Set([1])]]);
  const bad = R.checkYi(added, mk(files));
  assert.ok(bad.some(b => b.startsWith("web/src/rooms/x.js:1")), "新加的「一個」要報：" + bad.join("\n"));
  assert.ok(bad.some(b => b.startsWith("web/src/rooms/x.js:5")), "多行陣列裡新加的那行要報");
  assert.ok(!bad.some(b => b.startsWith("web/src/rooms/x.js:4")), "沒新加的行不報");
  assert.ok(!bad.some(b => /x\.js:2/.test(b)), "註解不報");
  assert.ok(bad.some(b => b.startsWith("shared/core/systems_text.js:1")), "shared 的 *_text 要查");
  assert.ok(!bad.some(b => b.startsWith("shared/core/logic.js")), "shared/core/logic.js 不是畫面文字檔");
  assert.ok(bad.some(b => b.startsWith("content/weeks/w/d1.json:3")) && !bad.some(b => /d1\.json:(2|4)/.test(b)), "json 只報新加的一天，壹和略過的不報：" + bad.join("\n"));
  assert.ok(!bad.some(b => b.startsWith("content/notices")), "公告不查");
  const d = R.parseDiff("diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -3,2 +3,3 @@\n+a\n@@ -9 +10 @@\n+b\n@@ -20,2 +20,0 @@\n-c\ndiff --git a/y b/y\n--- a/y\n+++ /dev/null\n@@ -1 +0,0 @@\n-z");
  assert.deepStrictEqual([...d.get("x")], [3, 4, 5, 10]);
  assert.ok(!d.has("y"), "刪掉的檔沒有新加的行");
}
// 5. 改名對照
{
  const text = "export const CAS_MENU = [\n  { n: 2, id: \"tea\", name: \"冰涼啤酒\", price: 45 },\n  { n: 4, id: \"juice\", name: \"堂主推薦葡萄酒\" },\n];";
  const base = { "shared/casino/text.js": text, "shared/story/core.js": "export const TASK_GIVERS = { yuga: \"Yuga Bot\", hall: \"堂主\" };" };
  const rn = [{ old: "冰涼麥茶", neu: "冰涼啤酒", table: "CAS_MENU", when: "t" }];
  const files = { ...base, "web/src/a.js": "const s = '給你壹杯冰涼麥茶';", "docs/規則/x.md": "冰涼麥茶", "docs/決定/0040.md": "冰涼麥茶", "content/weeks/w/d1.json": "冰涼麥茶" };
  const bad = R.checkNames(names(files), mk(files), rn);
  assert.deepStrictEqual(bad.map(b => b.split("：")[0]).sort(), ["docs/規則/x.md:1", "web/src/a.js:1"], bad.join("\n"));
  assert.ok(R.checkNames(names(base), mk(base), [{ old: "舊", neu: "不存在的新名", table: "CAS_MENU", when: "t" }]).some(b => /不在 CAS_MENU/.test(b)), "新名不在表裡要報");
  assert.ok(R.checkNames(names(base), mk(base), [{ old: "冰涼啤酒", neu: "冰涼啤酒", table: "CAS_MENU", when: "t" }]).some(b => /又出現在/.test(b)), "舊名變回現役要報");
  assert.ok(R.checkNames(names(base), mk(base), [{ old: "阿秤舊", neu: "堂主", table: "TASK_GIVERS", when: "t" }]).length === 0, "交代人的表也讀得到");
  const adv = { ...base, "shared/bank/advisor.js": "export const CAS_ADVISOR = {\n  title: \"新職稱\",\n  who: \"某人\",\n};", "web/src/b.js": "const t = '舊職稱';" };
  assert.deepStrictEqual(R.checkNames(names(adv), mk(adv), [{ old: "舊職稱", neu: "新職稱", table: "CAS_ADVISOR", when: "t" }]).map(b => b.split("：")[0]), ["web/src/b.js:1"], "還款專員的職稱也讀得到，舊職稱會被擋");
}
// 現在的 repo 要全部過（第 4 項看 origin/main 的差異，找不到就跳過）
{
  const log = console.log; console.log = () => {};
  let bad; try { bad = R.runAll(); } finally { console.log = log; }
  assert.deepStrictEqual(bad, [], "現在的 repo 違反了程式的規矩：\n" + bad.join("\n"));
}
// 6. 錢的漲跌顏色
{
  const css = [".bank-pl.up { color: var(--money-up); }", ".a .down, .a .up { color: #FF8A78; }", ".k-lose b { border-color: rgba(0,0,0,.5); }", ".good { color: #0f0; }", "/* .up { color: #f00; } */", ".x.up i { color: #2F6E38; }"].join(" ");
  assert.deepStrictEqual(R.moneyFindings(css), [".a .down", ".a .up", ".k-lose b", ".x.up i"]);
  const f = { "web/src/css/x.css": css };
  assert.strictEqual(R.checkMoney(names(f), mk(f), {}).length, 4);
  assert.strictEqual(R.checkMoney(names(f), mk(f), { "x.css|.a .down": "t", "x.css|.a .up": "t", "x.css|.k-lose b": "t", "x.css|.x.up i": "t" }).length, 0);
  assert.ok(R.checkMoney(names(f), mk(f), { "x.css|.a .down": "t", "x.css|.a .up": "t", "x.css|.k-lose b": "t", "x.css|.x.up i": "t", "x.css|.gone": "t" }).some(b => /gone/.test(b)), "沒用到的白名單要報");
}
{ // 資料夾的規矩第 3 條：shared/ 第一層只准子資料夾
  const RR = require("../../tools/check/repo_rules.cjs");
  const fnSrc = { "functions/casino/a.js": 'import { x } from "../../shared/bank/loan.js";\nimport { y } from "../shared/bank/loan.js";', "functions/index.js": 'import "./options.js";' };
  const fnBad = RR.check(Object.keys(fnSrc), f => fnSrc[f] || "x").filter(b => b.startsWith("functions/") && b.includes("import"));
  assert.strictEqual(fnBad.length, 1, "functions 指到外面的 import 要擋：" + fnBad.join(" | "));
  assert.ok(fnBad[0].includes("../../shared/bank/loan.js"));
  const bad = RR.check(["shared/new_thing.js", "shared/core/logic.js", "shared/casino/core.js"], () => "x");
  assert.ok(bad.some(b => b.startsWith("shared/new_thing.js")), "shared/ 第一層的 .js 要被擋");
  assert.ok(!bad.some(b => b.startsWith("shared/core/")) && !bad.some(b => b.startsWith("shared/casino/")), "子資料夾裡的不擋");
  const d = RR.check(["docs/現況.md", "docs/未來更新.md", "docs/README.md", "docs/音效與特效總表.md", "docs/素材/音效與特效總表.md"], () => "x");
  assert.ok(d.some(b => b.startsWith("docs/音效與特效總表.md")), "docs/ 第一層多的檔要被擋");
  assert.ok(!d.some(b => /^docs\/(現況|未來更新|README|素材)/.test(b) && !b.includes("少了 README")), "docs/ 第一層的三份和子資料夾不擋");
  { // 8～11（12-05 資料夾整理 I）
    const fs8 = ["shared/casino/a.js", "shared/stock/b.js", "web/public/ui3/x.webp", "content/weeks/2026-W50/d1.json", "content/notices/2026-12/x.json", "content/weeks/備用/常青2/d1.json",
      "web/src/css/rooms/lobby3.css", "test/casino/a2.test.cjs", "docs/草稿/a.md", "docs/規則/a.md", "docs/素材/README.md", "docs/素材/素材索引.md",
      "test/fx/a.test.cjs", "test/tools/a.test.cjs", "test/sim/stock/a.cjs", "test/sim/misc/b.cjs", "content/x.json"];
    const b8 = RR.check(fs8, () => "x").map(b => b.split("：")[0]);
    for (const want of ["web/public/ui3/", "web/src/css/rooms/lobby3.css", "test/casino/a2.test.cjs", "docs/草稿/", "docs/素材/素材索引.md", "test/fx/", "test/sim/misc/", "content/x.json"]) assert.ok(b8.includes(want), "要擋 " + want + "｜" + b8.join(" "));
    for (const ok of ["content/weeks/2026-W50/", "content/notices/2026-12/", "content/weeks/備用/常青2/", "docs/規則/", "test/tools/", "test/sim/stock/"]) assert.ok(!b8.includes(ok), "不該擋 " + ok);
  }
  const css = RR.check(["web/src/css/new.css", "web/src/css/misc/a.css", "web/src/css/rooms/lobby.css", "web/src/css/rooms/bank/bank.css"], () => "x");
  assert.deepStrictEqual(css.filter(b => b.startsWith("web/src/css/")).map(b => b.split("：")[0]), ["web/src/css/new.css", "web/src/css/misc/a.css"], "css 只准放 core、rooms、panels、fx");
  const sim = RR.check(["shared/stock/x.js", "test/sim/README.md", "test/sim/sim_new.cjs", "test/sim/stock/sim_x.cjs"], () => "x");
  assert.ok(sim.some(b => b.startsWith("test/sim/sim_new.cjs")) && !sim.some(b => /^test\/sim\/(README|stock)/.test(b)), "test/sim 第一層只放 README");
}
{ // 7. 開外部程式要走 tools/dev/child.cjs
  const cpn = "child" + "_process"; // 拆開寫，這個測試檔自己才不會被第 7 項抓到
  const src = { "tools/a.cjs": `const { spawnSync } = require("${cpn}");`, "test/b.test.cjs": `const cp = require("node:${cpn}");`, "tools/dev/child.cjs": `const cp = require("${cpn}");`, "tools/c.cjs": 'const { spawnSync } = require("../dev/child.cjs");', "web/src/d.js": `import x from "${cpn}";` };
  const bad = R.checkChild(Object.keys(src), f => src[f]);
  assert.strictEqual(bad.length, 2, bad.join(" | "));
  assert.ok(bad[0].startsWith("tools/a.cjs:1") && bad[1].startsWith("test/b.test.cjs:1"));
  const C = require("../../tools/dev/child.cjs");
  const r = C.spawnSync(process.execPath, ["-e", "process.stdout.write('ok')"], { encoding: "utf8" });
  assert.strictEqual(r.stdout, "ok", "helper 要跟 child_process 壹樣能用");
  assert.strictEqual(C.execSync(`"${process.execPath}" -e "process.stdout.write('hi')"`, { encoding: "utf8" }), "hi");
  assert.strictEqual(C.hide({ windowsHide: false }).windowsHide, false, "呼叫的人可以自己蓋掉");
  assert.strictEqual(C.hide().windowsHide, true);
}
{ // 8. 開發用的程式不進 dist/
  const src = { "web/src/core/main.js": "if (import.meta.env.DEV) import(\"./qa_hooks.js\");\nimport(\"./boot.js\").then(() => { if (debugScreen) import(\"./debug_boot.js\"); });", "web/src/core/bad_main.js": "import \"./qa_hooks.js\";", "web/src/x.js": "import { a } from \"./core/debug_boot.js\";", "web/src/y.js": "// import './qa_hooks.js'" };
  const bad = R.checkDevOnly(Object.keys(src), f => src[f]);
  assert.strictEqual(bad.length, 2, bad.join(" | "));
  assert.ok(bad.some(b => b.startsWith("web/src/core/bad_main.js:1")) && bad.some(b => b.startsWith("web/src/x.js:1")));
  assert.strictEqual(R.checkDevOnly(["web/src/core/main.js"], () => "import(\"./qa_hooks.js\");").length, 1, "main.js 載入不在 DEV 判斷裡要報");
  assert.strictEqual(R.checkDevOnly([], () => "", [["dist/assets/a.js", "var a=1"]]).length, 0);
  assert.strictEqual(R.checkDevOnly([], () => "", [["dist/assets/a.js", "window.__qa={}"]]).length, 1, "dist 裡有 window.__qa 要報");
  // 假伺服器（11-22）：只有 debug_boot.js 能載入 mock_net.js，只有 mock_net.js 能載入假資料；dist 裡有 window.__mock、mock-me 要報
  const mk = { "web/src/core/debug_boot.js": "const m = (await import(\"./mock_net.js\")).installMock();", "web/src/core/main.js": "import(\"./mock_net.js\");", "web/src/core/mock_net.js": "import FIX from \"./mock/fixtures.json\";", "web/src/rooms/x.js": "import FIX from \"../core/mock/fixtures.json\";" };
  const bm = R.checkDevOnly(Object.keys(mk), f => mk[f]);
  assert.strictEqual(bm.length, 2, bm.join(" | "));
  assert.ok(bm.some(b => b.startsWith("web/src/core/main.js:1")) && bm.some(b => b.startsWith("web/src/rooms/x.js:1")));
  assert.strictEqual(R.checkDevOnly([], () => "", [["dist/assets/a.js", "window.__mock={on:1}"]]).length, 1, "dist 裡有 window.__mock 要報");
  assert.strictEqual(R.checkDevOnly([], () => "", [["dist/assets/a.js", "id:\"mock-me\""]]).length, 1, "dist 裡有 mock-me 要報");
}
T9();
function T9() {
  const css = (a, b) => ({ "web/src/css/a.css": ".mini-layer.sp-top { z-index: 9100; }\n" + (b ? ".mini-layer.sp-top ~ .nb-layer { z-index: " + b + "; }" : "") });
  const run = o => R.checkLayers(Object.keys(o), f => o[f]);
  assert.deepStrictEqual(run(css(0, 9200)), []);
  assert.strictEqual(run(css(0, 9000)).length, 1);
  assert.strictEqual(run(css(0, 0)).length, 1);
  assert.deepStrictEqual(R.checkLayers(["web/src/css/b.css"], () => ".x{color:red}"), []);
}

{ // 搬家的行不算新加的（11-23）
  const text = "壹行很長很長的文字：一個人走過一條街，看見一盞燈。", other = "一行新寫的很長很長的文字：一個人走過一條街。";
  const map = new Map([["a.js", new Set([1, 2, 3])]]);
  R.dropMoved(map, new Set([text]), () => ["短", "  " + text + "  ", other].join("\n"));
  assert.deepStrictEqual([...map.get("a.js")], [1, 3], "同樣的行被刪掉又出現＝搬家，不算新加；沒被刪的、太短的還是算");
}
// 10. 看不見的控制字元（11-28）
{
  const BS = String.fromCharCode(8), NUL = String.fromCharCode(0), BSL = String.fromCharCode(92);
  const src = { "web/a.js": "const r = /sound" + BS + "/;", "tools/b.cjs": "x.split(" + NUL + ")", "tools/c.cjs": "const r = /sound" + BSL + "b/; x.split('" + BSL + "u0000')", "web/d.png": BS };
  const bad = R.checkCtrl(Object.keys(src), f => src[f]);
  assert.strictEqual(bad.length, 2, bad.join("｜")); assert.ok(bad[0].startsWith("web/a.js:1") && bad[0].includes("字碼 8")); assert.ok(bad[1].startsWith("tools/b.cjs:1"));
}
{ // 零寬字元、檔中間的 BOM 也擋；檔頭的 BOM、測試檔裡故意放的不擋（11-29）
  const Z = String.fromCharCode(0x200B), BOM = String.fromCharCode(0xFEFF), NL = String.fromCharCode(10);
  const src = { "tools/z.cjs": "const a = 1;" + Z, "tools/m.cjs": "x" + NL + "y" + BOM, "tools/h.cjs": BOM + "const b = 2;", "test/x.test.cjs": "名字" + Z };
  const bad = R.checkCtrl(Object.keys(src), f => src[f]);
  assert.strictEqual(bad.length, 2, bad.join("｜")); assert.ok(bad[0].startsWith("tools/z.cjs:1")); assert.ok(bad[1].startsWith("tools/m.cjs:2"));
}
{ // 11. 新加的文件行用一般的「一」；引號、反引號裡的、略過標記、不是文件的檔不查（11-29）
  const src = { "docs/a.md": "第壹行\n引用「第壹代」\n用 `壹` 寫\n第壹天 壹檢查略過", "content/x.json": "壹", "docs/決定/README.md": "壹" };
  const added = new Map([["docs/a.md", new Set([1, 2, 3, 4])], ["content/x.json", new Set([1])], ["docs/決定/README.md", new Set([1])]]);
  const bad = R.checkDocYi(added, k => src[k]);
  assert.strictEqual(bad.length, 1, bad.join("｜")); assert.ok(bad[0].startsWith("docs/a.md:1"));
}
{ // 14. 新加的樣式行不寫死字級；用 var(--type-*)、略過標記、不是樣式檔的不查（12-07）
  const src = { "web/src/css/a.css": [".a { font-size: .8rem; }", ".b { font-size: var(--type-small, .75rem); }", ".c { font-size: 2rem; } /* 字級略過 */", ".d { font-size: inherit; }"].join("\n"), "web/src/x.js": "font-size: 1rem" };
  const added = new Map([["web/src/css/a.css", new Set([1, 2, 3, 4])], ["web/src/x.js", new Set([1])]]);
  const bad = R.checkFont(added, k => src[k]);
  assert.strictEqual(bad.length, 1, bad.join("｜")); assert.ok(bad[0].startsWith("web/src/css/a.css:1"));
}
{ // 23. 新加的樣式不多一種差一點點的顏色（12-24）
  const vars = { "web/src/css/core/ui.css": ":root { --gold: #C8A25A; --ink: #1D1D1B; --bad: #A8382D; }", "web/src/css/core/theme.css": ":root { --gold-lo: #8C6A2E; }", "web/src/css/core/onescreen.css": ".onescreen-room{ --ink: #2E2014;\n --paper: #F3E6C4; }" };
  const css = [".a { color: #f3e3bd; }", ".b { color: var(--paper, #f3e3be); }", ".c { background: linear-gradient(#c9a255, #8d6b2f); box-shadow: 0 0 2px #c9a256; }", ".d { --x: #c9a257; background: url(\"data:image/svg+xml,<svg fill='#c9a258'/>\"); }",
    ".e { color: #c9a259; } /* 色碼略過：招牌的燈 */", ".f { color: #c9a25a; } /* 色碼略過 */", ".g { color: #2255ee; }", ".h { border: 1px solid #C8A25B; }", ".i { color: #2f2115; }", ".j { color: #c9a25b80; } /* #c9a25c */", ".k { background:", "  linear-gradient(#c9a25d, #c9a25e); }", ".l { color: #A8382E; }", ".m { color: #c9a25f; }"].join("\n");
  const read = k => vars[k] || css, all = new Set(css.split("\n").map((l, i) => i + 1)), F = "web/src/css/a.css";
  const bad = R.checkHex(new Map([[F, all], ["web/src/a.js", all]]), new Set(["#c9a25f"]), read);
  assert.deepStrictEqual(bad.map(b => b.split("：")[0]), [1, 6, 8, 9].map(n => F + ":" + n), bad.join("｜")); // 藍的旁邊沒有接近的變數、錢和好壞的顏色不建議、以前就用過的都不擋
  assert.ok(/var\(--paper, #f3e6c4\)/.test(bad[0]) && /沒有寫原因/.test(bad[1]) && /改用 var\(--gold\)/.test(bad[2]) && /裡是這個顏色/.test(bad[3]), bad.join("｜"));
  assert.strictEqual(R.checkHex(new Map([[F, new Set([2])]]), new Set(), read).length, 0, "只看新加的行");
}
{ // 25. 間距、圓角、按鈕高度只用尺度裡的值（12-24）
  const { checkScale } = require("../../tools/check/ui_scale.cjs"), F = "web/src/css/a.css";
  const run = (css, old = "", lines) => checkScale(new Map([[F, new Set(lines || css.split("\n").map((l, i) => i + 1))], ["web/src/a.js", new Set([1])]]), old, () => css);
  const none = [".a { gap: 8px; padding: 0 12px 6px; margin: -5px auto 40px; border-radius: 999px; }", ".b { padding: calc(100% - 7px) max(10px, env(safe-area-inset-left)); border-radius: 50% 48% / 13px; margin: .3em; }", ".c .btn { min-height: 44px; } .btn .icon { height: 30px; } .row { height: 46px; }", ".d { gap: var(--g, 7px); border-radius: 34px 34px 0 0; }", ".e { gap: 7px; } /* 尺度略過：跟圖上的格子對齊 */", "/* gap: 7px */ .f { padding: .5rem; --x-gap: 7px; }"].join("\n");
  assert.deepStrictEqual(run(none), []);
  const bad = run([".a { gap: 7px; }", ".b { padding: 10px 8px; border-radius: 8px; }", ".c > .big-btn:hover { height: 48px; }", ".d { gap: .4375rem; } /* 尺度略過 */"].join("\n"));
  assert.strictEqual(bad.length, 4, bad.join("｜"));
  assert.ok(bad[0].startsWith(F + ":1、" + F + ":4：") && /多了 2 處，改用 6 或 8/.test(bad[0]) && /沒有寫原因/.test(bad[0]) && /8 或 12/.test(bad[1]) && /6 或 10/.test(bad[2]) && /44 或 52/.test(bad[3]), bad.join("｜"));
  const old = ".a { gap: 7px; color: red; }\n.b { gap: 5px; }";
  assert.deepStrictEqual(run(".a { gap: 7px; color: blue; }\n.b { gap: 5px; }", old, [1]), [], "同壹行的舊值不算新加的");
  assert.ok(/這次多了 1 處/.test(run(old + "\n.c { gap: 7px; }", old, [3])[0]) && run(old + "\n.c { gap: 7px; }", old, [3])[0].startsWith(F + ":3："), "只指新的那行");
}
{ // 18. 檔案最外層不能放建好的元素（12-23，放到新的地方會從舊的地方消失）
  const src = { "web/src/a.js": "const TABS = [[\"n\", h(\"b\", null, \"字\")]];\nexport const ok = () => h(\"b\");\nconst fine = { a: x => btn(\"好\") };\nexport const I = icon(\"x\");\nfunction f() { const y = h(\"i\"); return y; }\nconst M = LIST.map(t => [t, h(\"b\", null, t)]);", "tools/b.js": "const Z = h(\"b\");" };
  const bad = R.checkShared(Object.keys(src), k => src[k]);
  assert.deepStrictEqual(bad.map(b => b.split("：")[0]), ["web/src/a.js:1", "web/src/a.js:4", "web/src/a.js:6"], bad.join("｜"));
  assert.strictEqual(R.checkShared(["web/src/a.js"], k => src[k], { "web/src/a.js#TABS": "x", "web/src/a.js#I": "x", "web/src/a.js#M": "x" }).length, 0);
}
{ // 19. 開無頭瀏覽器只用同一份（12-23）
  const src = { "tools/dev/a.cjs": "spawn(exe, [`--remote-debugging-port=${p}`])", "tools/dev/b.cjs": "const { openBrowser } = require('../check/ui_check.cjs')", "tools/check/ui_check.cjs": "--remote-debugging-port", "web/src/a.js": "remote-debugging-port" };
  assert.deepStrictEqual(R.checkBrowser(Object.keys(src), k => src[k]).map(b => b.split("：")[0]), ["tools/dev/a.cjs"]);
  // 埠要給 0：白名單裡的也要（兩個瀏覽器抽到同一個埠，量錯還算過）
  const port = { "tools/check/ui_check.cjs": "`--remote-debugging-port=${port}`", "tools/dev/ok.cjs": '"--remote-debugging-port=0", x', "tools/dev/fix.cjs": "--remote-debugging-port=9222", "web/src/a.js": "--remote-debugging-port=9222" };
  assert.deepStrictEqual(R.checkPort(Object.keys(port), k => port[k]).map(b => b.split("：")[0]), ["tools/check/ui_check.cjs", "tools/dev/fix.cjs"]);
  const mine = { "tools/dev/child.cjs": "fetch(`${u}/json/list`)", "tools/dev/x.cjs": "(await fetch(u + '/json/list')).json()", "tools/dev/gpu.cjs": "fetch(`${u}/json/version`)" };
  assert.deepStrictEqual(R.checkMine(Object.keys(mine), k => mine[k]).map(b => b.split("：")[0]), ["tools/dev/x.cjs"]);
}
{ // 17. 新加的捲動框要擋住外層、背景重畫不直接 rerender（12-23）
  const src = { "web/src/css/a.css": [".a { overflow-y: auto; }", ".b { overflow-y: auto; overscroll-behavior: contain; }", ".c { overflow: auto; } /* 捲動略過 */", ".d { overflow: hidden; }"].join("\n"),
    "web/src/x.js": ["load().then(() => { rerender(); });", "setInterval(() => rerender(), 1000);", "load().then(() => refreshQuiet());", "btn.onclick = () => rerender();", "send().then(() => rerender()); // 重畫略過：玩家自己按的"].join("\n") };
  const added = new Map([["web/src/css/a.css", new Set([1, 2, 3, 4])], ["web/src/x.js", new Set([1, 2, 3, 4, 5])]]);
  const bad = R.checkReach(added, k => src[k]);
  assert.deepStrictEqual(bad.map(b => b.split("：")[0]), ["web/src/css/a.css:1", "web/src/x.js:1", "web/src/x.js:2"], bad.join("｜"));
}
{ // 21. 狀態的樣式名字不跟別處撞（12-24 館外地圖的 ask 套到投票框的樣式）
  const src = { "web/src/css/a.css": ".ask { position: fixed; }\n.tip { color: red; }\n.map .off { position: absolute; }\n/* .old { position: fixed; } */", "web/src/a.js": "const c = \"map\" + (x ? \" ask\" : \"\");\nel.classList.toggle(\"ask\", on);\nel.classList.add(\"tip\", \"off\", \"old\"); const t = \" map-asking\", s = \"ask me\";\nseat(tag, \"wait ask\"); seat(tag, \"wait asked\");" };
  const bad = R.checkClash(Object.keys(src), f => src[f]);
  assert.deepStrictEqual(bad.map(b => b.split("：")[0]), ["web/src/a.js:1", "web/src/a.js:4", "web/src/a.js:2"], "撞名的抓得到，別的不誤報：" + bad.join("／"));
}
{ // 20. -webkit- 的樣式不寫在標準的後面（12-23 手機的數字條掉到底下）
  const src = { "web/src/css/a.css": [".a { backdrop-filter: none; -webkit-backdrop-filter: none; }", ".b { -webkit-backdrop-filter: none; backdrop-filter: none; }", ".c { backdrop-filter: none; }",
    "/* backdrop-filter: none; -webkit-backdrop-filter: none; */", ".d { mask-image: none;", "  color: red; -webkit-mask-image: none; }", ".e { color: red; } .f { -webkit-color: red; }"].join("\n") };
  assert.strictEqual(R.checkVh(["web/src/css/a.css"], () => ".a { min-height: 100vh; }\n.b { min-height: 100vh; min-height: 100svh; }\n.c { max-height: 100vh; }\n.d { height: calc(100vh - 2px); min-height: 100svh; }").length, 2, "只寫 100vh 的要報；max-height 不管");
  assert.deepStrictEqual(R.checkPrefix(Object.keys(src), k => src[k]).map(b => b.split("：")[0]), ["web/src/css/a.css:1", "web/src/css/a.css:5"]);
}
{ // 27. 小卡的寬度只給 --card-w（12-25 手機上偏右）
  const src = [".mini-card.a { width: min(460px, 94vw); }", ".mini-card.b { --card-w: 460px; max-width: 94vw; }", ".c { width: min(980px, 96vw); } /* 寬度略過：外層沒有留邊 */", "/* .d { width: 94vw; } */ .e { width: min(300px, calc(100vw - 16px)); }", ".mini-card.f { color: red;", "  width: min(440px, calc(100vw - 32px)); }", ".g { width: 90vw; }"].join("\n");
  assert.deepStrictEqual(R.checkCardW(["web/src/css/a.css"], () => src).map(b => b.split("：")[0]), ["web/src/css/a.css:1", "web/src/css/a.css:6", "web/src/css/a.css:7"]);
}
{ // 29. 等存檔要有時限（12-25）
  const src = ["await NET.flush();", "await NET.saved(2000);", "NET.flush().catch(() => {}); // 存檔略過：只是送出去", "// 以前寫 NET.flush()", "if (a) await NET.flush().catch(() => {}); // 存檔略過："].join("\n");
  assert.deepStrictEqual(R.checkFlush(["web/src/a.js", "tools/b.js"], () => src).map(b => b.split("：")[0]), ["web/src/a.js:1", "web/src/a.js:5"]);
  for (const s of ["await NET?.flush();", "const { flush } = NET; await flush();", "const f = NET.flush;"]) assert.strictEqual(R.checkFlush(["web/src/a.js"], () => s).length, 1, s);
}
{ // 30. web/ 不看裝置的「減少動態」（12-27）
  const src = ["body.reduce-motion .a { animation: none; }", "@media (prefers-reduced-motion: reduce) { .a { animation: none; } }", 'matchMedia("(prefers-reduced-motion: reduce)")'].join("\n");
  assert.deepStrictEqual(R.checkMotion(["web/src/a.js", "tools/b.cjs", "docs/c.md"], () => src).map(b => b.split("：")[0]), ["web/src/a.js:2", "web/src/a.js:3"]);
}
{ // 12. 測試不寫真的 functions/shared/（12-01）
  const src = {
    "test/a.test.cjs": 'execFileSync(process.execPath, [path.join(ROOT, "tools", "release", "copy_shared.cjs")]);',
    "test/b.test.cjs": "const h = fnHash().hash;",
    "test/c.test.cjs": 'fs.readFileSync(path.join(ROOT, "functions", "shared", "x.js"))',
    "test/f.test.cjs": 'import("../../functions/shared/day_data.js")',
    "test/g.test.cjs": 'T("不動真的 functions/shared/，11-21", () => {});',
    "test/d.test.cjs": 'const d = require("../tmp_dir.cjs").copyShared(); fnHash(d); read("tools/release/copy_shared.cjs"); read("functions/index.js");\n// functions/shared/x.js 只在註解',
    "test/tmp_dir.cjs": 'execFileSync(p, [path.join(a, "copy_shared.cjs")]);',
    "tools/e.cjs": 'require("./copy_shared.cjs");',
  };
  const bad = R.checkTestShared(Object.keys(src), f => src[f]);
  assert.deepStrictEqual(bad.map(b => b.split(":")[0]), ["test/a.test.cjs", "test/b.test.cjs", "test/c.test.cjs", "test/f.test.cjs"], bad.join("\n"));
}
{ // 13. 行尾註解不准吞掉程式（12-05）
  const src = {
    "shared/bad.js": ["export function f(r) { if (r.ok) { g(); } // 成交寫一句 else note(F, r.why);", "}"].join(String.fromCharCode(10)),
    "shared/bad2.js": ["export function f(r) { if (r) { g(); } // 說明 else { h() }", "}"].join(String.fromCharCode(10)),
    "shared/good.js": ["export function f(r) { if (r) { g(); } else note(r); } // 不然就寫一句（else 那條）", 'export const s = "// else x();"; // or else nothing'].join(String.fromCharCode(10)),
  };
  const bad = R.checkSwallow(Object.keys(src), f => src[f]);
  assert.deepStrictEqual(bad.map(b => b.split(":")[0]), ["shared/bad.js", "shared/bad2.js"], bad.join(" | "));
}
{ // 15. 錢包的欄位不撞名（12-14：w.cf）
  const src = {
    "shared/casino/a.js": "export function f(w, day) { if (!w.cf) w.cf = { day, n: 0 }; w.only = []; w.n = 1; }",
    "shared/casino/b.js": "export function g(w) { if (w.cfc == null) { w.cf = []; return; } w.st = {}; w.n = 2; }",
    "shared/casino/c.js": "// w.cf = []\nexport function h(w, house) { w.st = {}; house.cf = []; }",
    "functions/shared/x.js": "w.cf = [];",
    "shared/casino/d.js": "export function k(w) { w.q = w.q || {}; }",
    "functions/casino/e.js": "const z = ctx => { ctx.w.q ||= []; };",
  };
  const ok = { st: { files: ["shared/casino/b.js", "shared/casino/c.js"], why: "t" } };
  const bad = R.checkWallet(names(src), mk(src), ok);
  assert.strictEqual(bad.length, 2, bad.join("｜"));
  assert.ok(bad[1].includes("w.q") && bad[1].includes("functions/casino/e.js:1"), "|| {}、||= 和 ctx.w 也要認得");
  assert.ok(bad[0].includes("w.cf") && bad[0].includes("shared/casino/a.js:1") && bad[0].includes("shared/casino/b.js:1") && !bad[0].includes("c.js"));
  assert.ok(R.checkWallet(names(src), mk(src), { st: { files: ["shared/casino/b.js"], why: "t" } }).some(b => b.includes("w.st")), "白名單以外多一個檔還是要報");
  assert.ok(R.checkWallet(names(src), mk(src), { st: { files: ["shared/casino/b.js", "shared/casino/c.js", "shared/gone.js"], why: "t" } }).some(b => /gone\.js/.test(b)), "白名單裡沒用到的檔要報");
}
{ // 16. 莊家不用 JSON 複製（12-15：基金護欄的複本沒有匯率）
  const src = {
    "shared/casino/a.js": "const h2 = JSON.parse(JSON.stringify(house));",
    "functions/casino/b.js": "const x = 1;\nconst cp = JSON.parse(JSON.stringify(h || {}));",
    "shared/casino/c.js": "const n = JSON.parse(JSON.stringify(h.npcLive || null)); const w2 = JSON.parse(JSON.stringify(w)); const h3 = copyKeepHidden(house);",
    "functions/shared/d.js": "JSON.parse(JSON.stringify(house))",
  };
  const bad = R.checkHouseCopy(Object.keys(src), f => src[f]);
  assert.deepStrictEqual(bad.map(b => b.split("：")[0]), ["shared/casino/a.js:1", "functions/casino/b.js:2"], bad.join(" | "));
}
{ // copyKeepHidden：藏起來的欄位接回去、還是不會被寫出去
  const { load } = require("../load_shared.cjs"), G = load();
  const h = { a: 1, b: { c: 2 } }; Object.defineProperty(h, "_fx", { value: { px: 1 }, enumerable: false, configurable: true, writable: true });
  const c = G.copyKeepHidden(h);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c)), { a: 1, b: { c: 2 } }, "藏起來的不寫出去");
  assert.strictEqual(c._fx, h._fx, "藏起來的接回去");
  c.b.c = 9; assert.strictEqual(h.b.c, 2, "其他欄位是新的一份");
  assert.strictEqual(G.copyKeepHidden(null), null);
}
{ // 22. 合併留下的衝突記號（12-24）。記號用拼的，不然這支測試會擋到自己
  const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("../../tools/dev/child.cjs"), { tmpDir } = require("../tmp_dir.cjs");
  const A = "<".repeat(7), B = ">".repeat(7);
  const src = { "docs/甲.md": `好\n${A} HEAD\n左\n${"=".repeat(7)}\r\n右\n${B} origin/main\r\n`, "a.js": `const s = "${A} 在句子中間";\n${A}沒有空格\n`, "b.md": "標題\n=======\n" };
  assert.deepStrictEqual(R.checkConflict(names(src), mk(src)).map(b => b.split("：")[0]), ["docs/甲.md:2", "docs/甲.md:6"], "行首的才擋，說得出第幾行");
  const dir = tmpDir("conflict-");
  const git = (...a) => assert.strictEqual(spawnSync("git", a, { cwd: dir, encoding: "utf8" }).status, 0, a.join(" "));
  git("init", "-q"); fs.writeFileSync(path.join(dir, ".gitignore"), "skip.md\n");
  assert.deepStrictEqual(R.conflictFiles(dir), [], "沒有的時候不能當成出錯");
  for (const f of ["進git.md", "還沒add.json", "skip.md"]) fs.writeFileSync(path.join(dir, f), `${B} x\n`);
  fs.writeFileSync(path.join(dir, "圖.webp"), Buffer.concat([Buffer.from([0, 1, 0]), Buffer.from(`\n${A} x\n`)]));
  git("add", "進git.md");
  assert.deepStrictEqual(R.conflictFiles(dir).sort(), ["進git.md", "還沒add.json"].sort(), "中文檔名、還沒 add 的都要查；不進 git 的和圖不查");
  assert.throws(() => R.conflictFiles(path.join(os.tmpdir(), "沒有這個資料夾-" + process.pid)), "git 跑不起來要說，不能當成沒有");
}
// 24. git 裡的檔換行要是 LF
{
  const fs = require("fs"), path = require("path"), { spawnSync } = require("../../tools/dev/child.cjs"), { tmpDir } = require("../tmp_dir.cjs");
  const dir = tmpDir("eol-"), git = (...a) => assert.strictEqual(spawnSync("git", a, { cwd: dir, encoding: "utf8" }).status, 0, a.join(" "));
  git("init", "-q"); git("config", "core.autocrlf", "false");
  fs.writeFileSync(path.join(dir, "好.js"), "a\nb\n"); fs.writeFileSync(path.join(dir, "壞.js"), "a\r\nb\r\n"); fs.writeFileSync(path.join(dir, "混 的.md"), "a\r\nb\n"); fs.writeFileSync(path.join(dir, "圖.bin"), Buffer.from([0, 13, 10, 0]));
  git("add", "-A");
  const list = R.eolFiles(dir);
  assert.deepStrictEqual(list.map(x => x.file + " " + x.eol).sort(), ["壞.js crlf", "混 的.md mixed"].sort(), "LF 和二進位檔不擋");
  assert.ok(/git add 壞\.js/.test(R.checkEol([{ file: "壞.js", eol: "crlf" }])[0]), "要說怎麼改");
}
console.log("程式的規矩的測試都過了");
