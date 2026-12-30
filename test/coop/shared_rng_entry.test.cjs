// 一起融合、參觀、收佩佩經過伺服器入口真的跑一次（跑得到擲骰那幾行）：node test/coop/shared_rng_entry.test.cjs
// 不用模擬器：資料庫、登入換成記憶體裡的假貨，shared/ 用正本。
const assert = require("assert"), path = require("path"), { pathToFileURL } = require("url"), { register } = require("module");
const root = path.join(__dirname, "..", ".."), url = f => pathToFileURL(path.join(root, f)).href;

const STUBS = {
  "../options.js": "",
  "firebase-functions/v2/https": "export const onCall = f => f; export class HttpsError extends Error { constructor(code, m) { super(m); this.code = code; } }",
  "firebase-admin/firestore": "export const getFirestore = () => globalThis.__fake.db; export const FieldValue = { serverTimestamp: () => 0 };",
  "firebase-admin/database": "export const getDatabase = () => globalThis.__fake.rtdb;",
  "../stock/tw.js": "export const twSecret = async () => { globalThis.__fake.asked++; return 'test'; };",
  "../casino/task_act.js": "export const markAct = async () => {}, markGift = async () => {};",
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
  const docs = {}, live = {};
  const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const snap = p => ({ exists: p in docs, data: () => docs[p] }), ref = p => ({ path: p, get: async () => snap(p), set: async v => { docs[p] = v; } });
  const tx = { get: async r => snap(r.path), set: (r, v) => { docs[r.path] = v; }, update: (r, v) => { Object.assign(docs[r.path], v); }, delete: r => { delete docs[r.path]; } };
  globalThis.__fake = {
    asked: 0,
    db: { doc: ref, runTransaction: fn => fn(tx) },
    rtdb: { ref: p => ({ get: async () => ({ val: () => (p in live ? clone(live[p]) : null) }), push: async () => {}, update: async v => { Object.assign(live[p] = live[p] || {}, v); }, remove: async () => { delete live[p]; },
      transaction: async fn => { const v = fn(p in live ? clone(live[p]) : null); if (v !== undefined && v !== null) live[p] = v; return { committed: v !== undefined, snapshot: { exists: () => p in live, val: () => clone(live[p]) } }; } }) },
  };
  const L = await import(url("shared/core/logic.js")), P = await import(url("shared/social/party.js")), V = await import(url("shared/social/gifts.js"));
  const { partyAction } = await import(url("functions/coop/party.js"));
  const { visitHall, claimMail } = await import(url("functions/social/visit.js"));
  const today = L.todayStr(Date.now());
  const keyOf = 顏色 => L.pepeKey(Object.assign({}, L.DEFAULT_PICK, { 顏色 }));
  const colors = L.allOpts("顏色");
  const saveWith = 顏色 => { const s = L.newSave(), pr = s.profiles.challenge = L.newProfile("challenge"); L.ensureDay(pr, today); pr.insp = 100; if (顏色) pr.pepes[keyOf(顏色)] = { n: 1, perfect: false, s: 1, d: today }; return s; };
  const put = (uid, s) => { docs["members/" + uid] = { nick: uid }; docs["saves/" + uid] = { data: JSON.stringify(s), rev: 1 }; };
  put("A", saveWith(colors[0])); put("B", saveWith(colors[1]));
  const data = uid => JSON.parse(docs["saves/" + uid].data);

  // 一起融合
  const party = P.newParty({ pid: "p1", kind: "fusion", leader: "A", leaderNick: "A", now: 1 });
  assert.ok(P.partyJoin(party, "B", "B", 2).ok);
  for (const [u, c] of [["A", colors[0]], ["B", colors[1]]]) { assert.ok(P.partyPick(party, u, [keyOf(c)]).ok); P.partyReady(party, u, true); }
  live["parties/p1"] = party;
  const f = await partyAction({ auth: { uid: "A" }, data: { pid: "p1", act: "start" } });
  assert.ok(f.ok); assert.strictEqual(live["parties/p1"].phase, "done"); assert.strictEqual(docs["saves/A"].rev, 2);

  // 參觀
  const v = await visitHall({ auth: { uid: "A" }, data: { owner: "B" } });
  assert.strictEqual(v.open, true, "展廳是開的，走得到擲骰那段");

  // 收佩佩
  const k = keyOf(colors[2]);
  docs["mail/A/items/g1"] = JSON.parse(JSON.stringify(V.giftMail({ id: "g1", fromNick: "B", gift: { kind: "pepe", key: k, perfect: false, title: null }, today })));
  const c = await claimMail({ auth: { uid: "A" }, data: { ids: ["g1"] } });
  assert.ok(c.ok, c.reason); assert.ok(data("A").profiles.challenge.pepes[k], "收到了");
  assert.strictEqual(globalThis.__fake.asked, 3, "三個入口都先拿祕密");
  console.log("融合、參觀、收佩佩經過伺服器入口：都過");
})().catch(e => { console.log("FAIL", e.stack.split("\n").slice(0, 8).join("\n")); process.exitCode = 1; });
