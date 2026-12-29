import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// 公告的小入口接上 Functions（判斷在 announce_core.js）。
// 設定都從 process.env 讀，部署時 deploy.yml 寫進 functions/.env：ANNOUNCE_KEY_HASH、ANNOUNCE_TEST_KEY_HASH（鑰匙的 SHA-256）、
// ANNOUNCE_TEST_CHANNEL_ID。沒設就回 503，不影響部署和其他 Function。模擬器不連真的 Discord（outConfig）。
import { onRequest } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { anHandle } from "./announce_core.js";
import { discordCall, outConfig } from "./out.js";

const env = k => String(process.env[k] || "").trim();

export const announceIn = onRequest({ maxInstances: 2, timeoutSeconds: 30 }, async (req, res) => {
  try {
    const db = getFirestore(), o = await outConfig();
    const test = o.fake ? "emulator-test-channel" : env("ANNOUNCE_TEST_CHANNEL_ID");
    const cfg = { token: o.token, keys: [{ env: "prod", hash: env("ANNOUNCE_KEY_HASH"), channel: o.channel }, { env: "test", hash: env("ANNOUNCE_TEST_KEY_HASH"), channel: test }] };
    const store = {
      tx: fn => db.runTransaction(t => fn({ get: async p => (await t.get(db.doc(p))).data(), set: (p, v) => t.set(db.doc(p), v) })),
      list: async (col, n) => (await db.collection(col).orderBy("at", "desc").limit(n).get()).docs.map(d => ({ id: d.id, data: d.data() })),
    };
    const r = await anHandle({ method: req.method, auth: req.get("authorization"), body: req.body }, { cfg, store, now: () => Date.now(), discord: (method, path, body, docId) => discordCall(o, method, path, body, docId) });
    res.status(r.status).json(r.body);
  } catch (e) {
    console.error("announceIn：出錯", e && e.message);
    res.status(500).json({ ok: false, state: "unsure", reason: "入口出錯，用同一個編號查狀態" });
  }
});
