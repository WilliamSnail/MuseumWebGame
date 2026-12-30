// 牌桌位子上的頭像（web/src/rooms/casino/ui_casino_seats.js、web/src/panels/npc_bust.js）：旅客放自己的，館友照舊是佩佩（翊文 12-25）。
// 真的跑那支程式；只有它引用的整個大廳（ui_core、連線、音樂、面板）是假的。
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), { registerHooks } = require("node:module");
const ROOT = path.join(__dirname, "..", "..");
class El {
  constructor(tag) { Object.assign(this, { nodeType: 1, tag, className: "", kids: [], attrs: {}, dataset: {}, style: {}, innerHTML: "" }); }
  append(...l) { this.kids.push(...l); } setAttribute(k, v) { this.attrs[k] = v; } addEventListener() {}
  get all() { return this.kids.flatMap(x => x.kids ? [x, ...x.all] : []); } get text() { return this.kids.map(x => x.kids ? x.text : x.t).join(""); }
  one(cls) { return this.all.filter(x => x.className.split(" ").includes(cls)); }
}
const doc = { createElement: t => new El(t), createTextNode: t => ({ nodeType: 3, t }), addEventListener() {}, querySelector: () => null, documentElement: { dataset: {}, style: {} }, body: {} };
Object.assign(globalThis, { document: doc, window: globalThis, addEventListener() {}, location: { search: "", hash: "", hostname: "localhost" }, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
// 假的大廳：frogHTML 把挑到哪一隻寫出來，才比得出「跟原本一樣」
const FAKE = { "core/ui_core.js": 'export const ADDONS={},P={},frogHTML=k=>"佩佩"+JSON.stringify(k),netRoom=()=>"",setAmbOver=()=>{};', "core/net_firebase.js": "export const NET={where(){}};", "fx/ui_mood.js": "export const ambHeat=0,mountMood=()=>{};",
  "panels/ui_board.js": "export const overlay=()=>{};", "casino/casino_mark.js": "export const markEl=()=>null;", "casino/ui_casino_felt.js": "export const flyCards=()=>{};" };
registerHooks({ load(url, ctx, next) { const k = Object.keys(FAKE).find(x => url.endsWith("/web/src/" + x) || url.endsWith("/rooms/" + x)); return k ? { format: "module", source: FAKE[k], shortCircuit: true } : next(url, ctx); } });
const load = async () => ({ ...await import("../../web/src/rooms/casino/ui_casino_seats.js"), ...await import("../../web/src/panels/npc_bust.js"), L: await import("../../shared/core/logic.js") });
const htmlOf = el => [el, ...el.all].map(x => x.innerHTML).join("");

test("旅客的位子裡沒有佩佩：畫好的是剪影，還沒畫的是一個字；21 點和德州的寫法都認得", async () => {
  const M = await load();
  for (const uid of ["n~v-lantern", "npc:v-lantern"]) {
    const el = M.seatEl({ spot: "ll", uid, name: "阿茶", tag: "客", face: M.npcFace(uid, "阿茶") });
    assert.match(htmlOf(el), /<svg/); assert.doesNotMatch(htmlOf(el), /佩佩/); assert.strictEqual(el.one("seats-face").length, 1, "一個位子一個頭像"); assert.strictEqual(el.one("seats-tag").length, 1, "「客」要留著");
  }
  for (const uid of ["n~v-nobody", "npc:v-nobody", "u-old-seat"]) { const f = M.npcFace(uid, "阿福"); assert.strictEqual(f.text, "福"); assert.strictEqual(htmlOf(f), ""); }
});
test("館友的位子跟原本一樣：照 id 從 1,280 隻裡挑同一隻", async () => {
  const M = await load();
  assert.strictEqual(M.L.BASE_TOTAL, 1280);
  for (const uid of ["u-kk", "u-fu", "Zx81"]) {
    const el = M.seatEl({ spot: "ll", uid, name: "館友", face: null }), want = "佩佩" + JSON.stringify(M.L.codexPick([...uid].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % 1280));
    assert.strictEqual(el.one("seats-face")[0].innerHTML, want); assert.strictEqual(el.one("seats-npc").length, 0);
  }
});
test("還沒畫的放哪個字：阿、小、老開頭放第二個；「的」取後面那段；括號不算", async () => {
  const { npcInitial } = await load();
  for (const [n, w] of [["阿福", "福"], ["小雨", "雨"], ["老周", "周"], ["桂姨", "桂"], ["夜市的阿姨", "姨"], ["退休的郵差", "郵"], ["阿利（理財專員）", "利"], ["老", "老"], ["", "？"], [null, "？"]]) assert.strictEqual(npcInitial(n), w, String(n));
});
test("兩張牌桌都有把旅客的頭像接上，而且只有旅客才接", () => {
  for (const [f, x] of [["ui_casino_table.js", "x"], ["ui_casino_holdem_table.js", "s"]]) assert.ok(fs.readFileSync(path.join(ROOT, "web/src/rooms/casino", f), "utf8").includes(`face: ${x}.npc ? npcFace(${x}.uid, ${x}.nick) : null`), f);
});
