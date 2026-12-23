// tools/dev/css_drop.cjs：只拿掉提到舊 class 的選擇器，別的留著
const assert = require("assert"), { drop, matcher } = require("../../tools/dev/css_drop.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + name + "：" + e.message); } };
const go = (css, ...names) => drop(css, matcher(names)).css.replace(/\s+/g, " ").trim();
T("整條都是舊的：刪掉，空的 @media 也刪", () => assert.strictEqual(go("@media (max-width: 9px) { .old { a: b } } .new { a: b }", "old"), ".new { a: b }"));
T("好幾個選擇器：只拿掉舊的那個", () => assert.strictEqual(go(".old p, .new p { a: b }", "old"), ".new p { a: b }"));
T(":is() 裡面也一樣", () => assert.strictEqual(go(":is(.old, .new) > p { a: b }", "old"), ":is(.new) > p { a: b }"));
T("*：開頭一樣的都算；名字比較長的不會誤刪", () => { assert.strictEqual(go(".old-a { a: b } .older { a: b }", "old-*"), ".older { a: b }"); assert.strictEqual(go(".old-a { a: b }", "old"), ".old-a { a: b }"); });
T("動畫的影格不動", () => assert.strictEqual(go("@keyframes k { from { a: b } to { a: c } }", "k"), "@keyframes k { from { a: b } to { a: c } }"));
console.log(`${pass} passed, ${fail} failed（拿掉舊樣式的工具）`);
process.exit(fail ? 1 : 0);
