// 賭神版道具經過伺服器入口（functions/casino/holdem.js 的 casinoHoldem，決定 0272）：node test/casino/holdem_items_entry.test.cjs（npm test 也會跑）
// 不用模擬器：資料庫、登入換成記憶體裡的假貨，shared/ 用正本。看的是安靜的動作實際寫了哪幾份、畫面推給誰。
const assert = require("assert"), path = require("path"), { pathToFileURL } = require("url"), { register } = require("module");
const root = path.join(__dirname, "..", ".."), url = f => pathToFileURL(path.join(root, f)).href;

const STUBS = {
  "../options.js": "",
  "firebase-functions/v2/https": "export const onCall = f => f; export class HttpsError extends Error { constructor(code, m) { super(m); this.code = code; } }",
  "firebase-admin/firestore": "export const getFirestore = () => globalThis.__fake.db; export const FieldValue = { serverTimestamp: () => 0 };",
  "../coop/party.js": "const F = globalThis.__fake; export const bad = m => new Error(m), rtdb = () => F.rtdb, now = () => Date.now(), newId = () => 'x', memberOf = async () => ({}), needMember = async req => ({ uid: req.auth.uid, nick: req.auth.uid }), partyHooks = { beforeLeave: [], closed: [] }, changeParty = null, inbox = null, leaveCurrent = null, ledParty = null, statusOf = null;",
  "../stock/tw.js": "export const twSecret = async () => 'test';",
  "./core.js": "export const cryptoRng = Math.random;",
  "../shared/npc_list_data.js": "export const NPC_LIST = [];", // 產生的檔（不進 git）；這裡用不到旅客
};
const hooks = `const S = ${JSON.stringify(STUBS)};
export async function resolve(spec, ctx, next) {
  if ((ctx.parentURL || "").includes("/functions/")) {
    if (spec in S) return { url: "data:text/javascript," + encodeURIComponent(S[spec] || "export {};"), shortCircuit: true };
    if (spec.startsWith("../shared/")) return next("../" + spec, ctx);
  }
  return next(spec, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(hooks));

(async () => {
  const docs = {}, live = {}, wrote = [];
  const ref = p => ({ path: p, get: async () => snap(p) }), snap = p => ({ exists: p in docs, data: () => docs[p] });
  globalThis.__fake = {
    db: { doc: ref, collection: c => ({ doc: () => ref(c + "/new") }), runTransaction: fn => fn({ get: async r => snap(r.path), set: (r, v) => { docs[r.path] = v; wrote.push(r.path); } }) },
    rtdb: { ref: p => ({ get: async () => ({ val: () => (p in live ? live[p] : null) }), remove: async () => { delete live[p]; }, transaction: async fn => { const v = fn(p in live ? live[p] : null); if (v !== undefined) { live[p] = v; wrote.push(p); } } }) },
  };
  const { NUM } = await import(url("shared/core/config.js"));
  NUM.casino.holdem.items.on = true; NUM.casino.holdem.items.ink.on = true; NUM.casino.holdem.items.ink.edit = true;
  const H = await import(url("shared/casino/holdem.js")), W = await import(url("shared/casino/wallet.js")), L = await import(url("shared/core/logic.js")), I = await import(url("shared/casino/holdem_items.js"));
  const { casinoHoldem } = await import(url("functions/casino/holdem.js"));
  const day = L.taipeiDay(Date.now()), house = W.casHouseFix(W.casHouseNew(), day).house, ctx = { wallets: {}, house, day, hlog: [] };
  const t = H.casHNew({ pid: "p1", lv: 0, ed: "god", now: Date.now() }), buy = NUM.casino.holdem.levels[0][1] * 100;
  for (const u of ["A", "B"]) { const w = ctx.wallets[u] = W.casWalletFix(W.casWalletNew(), day); w.chips = 1e9; I.hiGift(w); assert.ok(H.casHBuyin(t, u, u, buy, w, ctx, Date.now()).ok); }
  assert.ok(H.casHStart(t, ctx, Date.now()).ok);
  const me = t.toAct, other = me === "A" ? "B" : "A";
  docs["casinoHoldem/p1"] = { data: JSON.stringify(t) }; docs["casinoHouse/main"] = { data: JSON.stringify(house) };
  for (const u of ["A", "B"]) docs["casinoWallets/" + u] = { data: JSON.stringify(ctx.wallets[u]) };
  live["parties/p1"] = { kind: "holdem", leader: "A", members: { A: { nick: "A", at: 1 }, B: { nick: "B", at: 2 } } };

  const call = (uid, d) => casinoHoldem({ auth: { uid }, data: Object.assign({ pid: "p1", god: true }, d) });
  const table = () => JSON.parse(docs["casinoHoldem/p1"].data), before = table();
  const r = await call(me, { act: "item", item: "ink", idx: 0, hand: before.hand });
  assert.ok(r.ok, r.reason); assert.strictEqual(r.view.hi.marks.length, 1);
  assert.deepStrictEqual(wrote.sort(), ["casinoHoldem/p1", "casinoWallets/" + me, "holdemView/p1/" + me], "只寫桌子和自己的錢包、只推給自己");
  const after = table(); assert.deepStrictEqual([after.rev, after.at, after.deadline], [before.rev, before.at, before.deadline]);
  wrote.length = 0;
  const again = await call(me, { act: "item", item: "ink", idx: 0, hand: before.hand }); assert.ok(again.ok); assert.deepStrictEqual(wrote, [], "重送不寫");
  const o = await call(other, { act: "tick" }); assert.strictEqual(o.view.hi.marks.length, 0); assert.ok(!("q" in o.view));
  // 改記號：一樣安靜，只寫桌子和自己的錢包
  wrote.length = 0;
  const now = table(), seen = [].concat(now.board, now.seats[me].hole), card = [...Array(52).keys()].find(c => !seen.includes(c));
  const e = await call(me, { act: "item", item: "relabel", idx: 1, card, hand: now.hand });
  assert.ok(e.ok, e.reason); assert.strictEqual(e.view.hi.relabel.card, card);
  assert.deepStrictEqual(wrote.sort(), ["casinoHoldem/p1", "casinoWallets/" + me, "holdemView/p1/" + me]);
  const p = await call(other, { act: "tick" }); assert.strictEqual(p.view.hi.relabel, undefined); assert.ok(!("q" in p.view));
  console.log("賭神版道具經過伺服器入口：都過");
})().catch(e => { console.log("FAIL", e.stack.split("\n").slice(0, 8).join("\n")); process.exitCode = 1; });
