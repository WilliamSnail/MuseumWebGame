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
