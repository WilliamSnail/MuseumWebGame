// 地下首頁的位子（web/src/rooms/cellar/crate_people.js）：「邀請中」不撞到共用彈窗的樣式、進隊以後不再等
const assert = require("assert"), fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", "..");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])), read = f => fs.readFileSync(f, "utf8");
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
// 正式版出過（12-24）：位子叫 wait ask，共用的 .ask 是固定在畫面下面的白框，整個位子變成大牌子
const OK = new Set(["gv-dot"]); // 故意用共用的：號碼機的紅點
function floats() {
  const m = new Map(); for (const f of walk(path.join(ROOT, "web/src/css")).filter(x => x.endsWith(".css") && !/(crate|cellar)[\w-]*\.css$/.test(x)))
    for (const [, sel, body] of read(f).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/position:\s*(fixed|absolute)/.test(body)) for (const x of sel.split(",")) if (/^\.[\w-]+$/.test(x.trim())) m.set(x.trim().slice(1), path.basename(f));
  return m;
}
const hits = (src, bad) => [...src.matchAll(/(class: ?)?"([a-z][\w-]*(?: [a-z][\w-]*)*) ?"/g)].filter(m => m[1] || m[2].includes(" ")).flatMap(m => m[2].split(" ").filter(c => bad.has(c) && !OK.has(c)).map(c => `「${m[2]}」的 ${c} 撞到 ${bad.get(c)}`));
T("地下畫面的樣式名，不跟別處會浮起來的共用樣式同名", () => {
  const bad = floats(); assert.ok(bad.has("ask"), "抓不到 .ask，這條檢查就沒有用了"); assert.strictEqual(hits('seat(tag, "wait ask", go())', bad).length, 1);
  const l = walk(path.join(ROOT, "web/src/rooms/cellar")).filter(x => x.endsWith(".js")).flatMap(f => hits(read(f), bad).map(x => path.basename(f) + "：" + x)); assert.deepStrictEqual(l, [], "換壹個名字，前面加 crate- 最安全");
});
T("邀過的人進隊就不再等；還沒回覆的留著", () => {
  const src = read(path.join(ROOT, "web/src/rooms/cellar/crate_people.js")), m = src.match(/export const askedIn = (.+);\n/); assert.ok(m, "找不到 askedIn"); // 整支要在瀏覽器裡才載得起來，只拿這壹行出來跑
  const askedIn = new Function("return " + m[1])(), asked = new Map([["a", { name: "甲" }], ["b", { name: "乙" }]]);
  askedIn(asked, { me: {}, b: {} }); assert.deepStrictEqual([...asked.keys()], ["a"]); askedIn(asked, undefined); assert.strictEqual(asked.size, 1);
  assert.ok(src.includes("party = p; askedIn(asked, p.members);"), "收到隊伍的新樣子就要叫 askedIn");
});
console.log(`crate_people：${n} 過，0 沒過`);
