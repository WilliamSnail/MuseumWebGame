// 地下首頁的位子（web/src/rooms/cellar/crate_people.js）：邀過的人進隊以後不再等（樣式撞名由 code_rules 第 21 條擋）
const assert = require("assert"), fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", "..");
const read = f => fs.readFileSync(f, "utf8");
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
T("邀過的人進隊就不再等；還沒回覆的留著", () => {
  const src = read(path.join(ROOT, "web/src/rooms/cellar/crate_people.js")), m = src.match(/export const askedIn = (.+);\n/); assert.ok(m, "找不到 askedIn"); // 整支要在瀏覽器裡才載得起來，只拿這壹行出來跑
  const askedIn = new Function("return " + m[1])(), asked = new Map([["a", { name: "甲" }], ["b", { name: "乙" }]]);
  askedIn(asked, { me: {}, b: {} }); assert.deepStrictEqual([...asked.keys()], ["a"]); askedIn(asked, undefined); assert.strictEqual(asked.size, 1);
  assert.ok(src.includes("party = p; askedIn(asked, p.members);"), "收到隊伍的新樣子就要叫 askedIn");
});
console.log(`crate_people：${n} 過，0 沒過`);
