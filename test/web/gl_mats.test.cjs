// 立體的材料庫：索引（docs/素材/立體材質.md）跟程式（web/src/fx/gl_mats.js）要對得上；用到的名字都要真的有。
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const src = read("web/src/fx/gl_mats.js"), block = src.slice(src.indexOf("export const MATS = {"), src.indexOf("export function mat("));
const names = [...block.matchAll(/^ {2}(\w+): \{ name:/gm)].map(m => m[1]);

test("材料庫：每種材料都寫在索引的表裡，表裡也沒有不存在的", () => {
  const doc = [...read("docs/素材/立體材質.md").matchAll(/^\| `(\w+)` \|/gm)].map(m => m[1]);
  assert.ok(names.length > 5, "讀不到 MATS，寫法改了就改這支測試");
  assert.deepStrictEqual([...doc].sort(), [...names].sort(), "docs/素材/立體材質.md 的表要跟 MATS 壹樣");
});
test("材料庫：畫面檔叫的名字都有", () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []);
  for (const f of walk(path.join(ROOT, "web/src"))) { const t = fs.readFileSync(f, "utf8"); if (!/fx\/gl_mats\.js"/.test(t)) continue; for (const m of t.matchAll(/\bmat\("(\w+)"/g)) assert.ok(names.includes(m[1]), path.relative(ROOT, f) + "：沒有這種材料 " + m[1]); }
});
test("材料庫：用到的圖都存好了，也沒有多的", () => {
  const want = [...new Set([...block.matchAll(/(?:bump|map): "([\w-]+)"/g)].map(m => m[1] + ".webp")), "room.png", "three.txt"].sort();
  assert.deepStrictEqual(fs.readdirSync(path.join(ROOT, "web/public/gl")).sort(), want, "跑 node tools/dev/shot/mats_bake.cjs 重存");
});
test("材料庫：反光是照現在這版 three.js 存的（升級 three.js 要重跑 mats_bake.cjs）", () => {
  const v = JSON.parse(read("node_modules/three/package.json")).version.split(".")[1];
  assert.strictEqual(read("web/public/gl/three.txt").trim(), v, "重跑 node tools/dev/shot/mats_bake.cjs，再跑 mats_sheet.cjs 看反光對不對");
});
test("先準備立體畫面的檔不能把 three.js 帶進首頁", () => {
  for (const f of ["gl_ok.js", "gl_warm.js"]) assert.ok(!/from "three"|gl_stage\.js"|gl_mats\.js"/.test(read("web/src/fx/" + f)), f + " 不能 import three.js");
});
test("沒有顯示卡的電腦認得出來（賭場就用平面的）", () => {
  const re = /const SOFT = (\/.+\/i);/.exec(read("web/src/fx/gl_ok.js")); assert.ok(re, "讀不到 SOFT，寫法改了就改這支測試");
  const soft = new RegExp(re[1].slice(1, -2), "i");
  for (const n of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)", "llvmpipe (LLVM 15)"]) assert.ok(soft.test(n), n);
  for (const n of ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Intel, Intel(R) UHD Graphics 620)", "Apple GPU", "Adreno (TM) 640", "Mali-G78"]) assert.ok(!soft.test(n), n);
});
