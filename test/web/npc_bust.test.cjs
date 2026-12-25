// 旅客都有自己的頭像（12-25）：content/npc 裡會來館裡的每一位都要有圖，新增的人沒畫會說是誰
//   圖在 web/src/panels/npc_bust_art.js；還沒畫的人遊戲裡會先放一個字，不會壞，但要補
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), DIR = path.join(ROOT, "content/npc");
const people = fs.readdirSync(DIR).filter(f => /^[cv]-.*\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))); // t- 開頭的不在旅客名單裡
const art = import("../../web/src/panels/npc_bust_art.js").then(m => m.BUST);

test("每一位旅客都有頭像", async () => {
  const B = await art, miss = people.filter(n => !B[n.id]).map(n => `${n.name}（${n.id}）`);
  assert.ok(people.length > 50, "旅客檔沒讀到");
  assert.deepEqual(miss, [], `這幾位還沒畫，加進 web/src/panels/npc_bust_art.js：${miss.join("、")}`);
});
test("沒有多出來的（代號打錯、人已經拿掉）", async () => {
  const ids = new Set(people.map(n => n.id));
  assert.deepEqual(Object.keys(await art).filter(k => !ids.has(k)), []);
});
test("每張圖都畫得出來：底色用頭像自己的、沒有寫壞的數字、兩個人不共用同一張", async () => {
  const B = await art, seen = new Map();
  for (const [id, svg] of Object.entries(B)) {
    assert.ok(!/undefined|NaN|<svg/.test(svg), `${id} 的圖寫壞了`);
    assert.ok(!svg.includes("var(--bg)"), `${id} 挖洞的底色要用 --bust-bg，不然洞會變成別的顏色`);
    assert.ok(!seen.has(svg), `${id} 跟 ${seen.get(svg)} 是同一張`); seen.set(svg, id);
  }
});
