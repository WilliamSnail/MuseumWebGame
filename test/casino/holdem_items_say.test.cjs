// 賭神版接話台詞（shared/casino/holdem_items_say.js）：node test/casino/holdem_items_say.test.cjs
// 泡泡放得下、每壹句回話都接得到、同壹組不重複。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true });
const said = new Set(), all = [];
const add = s => { for (const p of s.split("｜")) assert.ok([...p].length <= G.HD_SAY_LEN, s); all.push(s); };
for (const [kind, by] of Object.entries(G.HD_ITEM_OPEN)) for (const [id, list] of Object.entries(by)) for (const s of list) { add(s); said.add(id + "|" + s); assert.ok(kind && id.startsWith("v-"), kind); }
for (const [id, list] of Object.entries(G.HD_ITEM_REPLY)) for (const x of list) { assert.notStrictEqual(x.who, id); for (const s of x.say) { add(s); said.add(id + "|" + s); } }
for (const list of Object.values(G.HD_ITEM_REPLY)) for (const x of list) assert.ok(said.has(x.who + "|" + x.hear), "接不到：" + x.hear);
G.HD_ITEM_SELLER.forEach(add);
assert.strictEqual(new Set(all).size, all.length, "有重複的句子");
console.log(`賭神版接話台詞：${all.length} 句都過`);
