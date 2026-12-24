// 圖鑑收滿送的裝飾（things_codex.js）：展廳用的小圖都在、大小對得上；立體的演得完、停下來跟沒演過一樣
const assert = require("assert"), fs = require("fs"), path = require("path"), PUB = path.join(__dirname, "..", "..", "web", "public");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), set: () => true }); // 畫布的假筆
global.document = { createElement: () => ({ width: 1, height: 1, getContext: () => any() }) };
const size = f => { const b = fs.readFileSync(path.join(PUB, f)); assert.strictEqual(b.toString("latin1", 12, 16), "VP8X", f + " 要去背"); return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]; };
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
(async () => {
  const { DECOS, makeDeco } = await import("../../web/src/fx/things_codex.js"), art = fs.readFileSync(path.join(__dirname, "../../web/src/core/art.js"), "utf8");
  const rule = name => new RegExp(art.match(new RegExp(name + " = id => \\(\\/([^/]+)\\/\\.test"))[1]), stand = rule("standBox"), frame = rule("artFrame");
  const look = o => { const out = []; o.g.updateMatrixWorld(true); o.g.traverse(m => out.push(m.matrixWorld.elements.map(x => x.toFixed(5)), m.material && m.material.color ? m.material.color.getHexString() : "")); return JSON.stringify(out); };
  T("沒有這個就回 null；四種心情各一個，展台兩個、框兩個", () => { assert.strictEqual(makeDeco("沒有"), null); assert.strictEqual(DECOS.length, 4); assert.deepStrictEqual([DECOS.filter(id => stand.test(id)).length, DECOS.filter(id => frame.test(id)).length], [2, 2]); });
  T("展廳用的小圖都在，大小跟造型寫的一樣（框要跟寶箱那套一樣大，洞才對得上）", () => { for (const id of DECOS) { const o = makeDeco(id), files = stand.test(id) ? ["back", "front"].map(k => `gallery/${id}-${k}.webp`) : [`gallery/frame-${id}.webp`]; files.forEach(f => assert.deepStrictEqual(size(f), [o.w, o.h], f)); assert.deepStrictEqual([o.w, o.h], size(stand.test(id) ? "gallery/chest-gold-back.webp" : "gallery/frame-orn-gold.webp")); } });
  T("動作真的有動，演完停下來跟沒演過一樣", () => { for (const id of DECOS) { const a = makeDeco(id), b = makeDeco(id); a.still(); b.act(0.3); assert.notStrictEqual(look(a), look(b), id); for (let t = 0; t <= 1.0001; t += 0.05) b.act(Math.min(1, t)); b.still(); assert.strictEqual(look(a), look(b), id); assert.ok(a.sec >= 1 && a.sec <= 2, id); } });
  console.log(`codex_deco.test：${n} 過，0 沒過`);
})().catch(e => { console.error(e); process.exit(1); });
