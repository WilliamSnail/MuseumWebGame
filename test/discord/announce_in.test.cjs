// 公告的小入口（functions/discord/announce_core.js）：鑰匙、同編號、不確定、上限、更正撤回。不連網路
const assert = require("assert"), crypto = require("crypto"), fs = require("fs"), path = require("path");
const { pathToFileURL } = require("url");
const ROOT = path.join(__dirname, "..", "..");
const KEY = "prod-key-for-tests-only-000000", TKEY = "test-key-for-tests-only-000000", hash = s => crypto.createHash("sha256").update(s).digest("hex");

function world(over = {}) {
  const docs = new Map(), sent = [];
  let tail = Promise.resolve();
  const w = {
    docs, sent, clock: Date.parse("2026-12-29T12:00:00+08:00"), fail: null,
    cfg: { token: "bot-token-fake", keys: [{ env: "prod", hash: hash(KEY), channel: "111111" }, { env: "test", hash: hash(TKEY), channel: "222222" }] },
  };
  w.deps = {
    cfg: w.cfg, now: () => w.clock,
    store: {
      tx: fn => (tail = tail.catch(() => {}).then(() => fn({ get: async p => docs.get(p), set: (p, v) => docs.set(p, v) }))),
      list: async (col, n) => [...docs].filter(([p]) => p.startsWith(col + "/")).map(([p, data]) => ({ id: p.split("/")[1], data })).slice(-n),
    },
    discord: async (method, p, body) => {
      sent.push({ method, path: p, body });
      if (w.fail) throw Object.assign(new Error("x " + KEY), w.fail);
      return { id: "m" + sent.length };
    },
  };
  return Object.assign(w, over);
}

(async () => {
  const C = await import(pathToFileURL(path.join(ROOT, "functions", "discord", "announce_core.js")).href);
  let n = 0;
  const test = async (name, fn) => { await fn(); n++; console.log("✓ " + name); };
  const ask = async (w, body, key = KEY) => { const r = await C.anHandle({ method: "POST", auth: key && `Bearer ${key}`, body }, w.deps); assert.ok(!JSON.stringify(r).includes(KEY) && !JSON.stringify(r).includes("bot-token-fake"), "回應不能有鑰匙"); return r; };
  const send = (w, id, text = "館方公告", extra) => ask(w, Object.assign({ act: "send", id, text }, extra));

  await test("沒設鑰匙全部拒絕；沒鑰匙、錯鑰匙 401；都沒有發", async () => {
    const none = world(); none.cfg.keys.forEach(k => (k.hash = ""));
    assert.strictEqual((await send(none, "a")).status, 503);
    const w = world();
    assert.strictEqual((await ask(w, { act: "send", id: "a", text: "x" }, "")).status, 401);
    assert.strictEqual((await ask(w, { act: "send", id: "a", text: "x" }, "wrong-key-000000000000000000")).status, 401);
    const same = world(); same.cfg.keys[1].hash = same.cfg.keys[0].hash;
    assert.strictEqual((await send(same, "a")).status, 401, "兩把一樣就都不收");
    assert.strictEqual(w.sent.length + none.sent.length + same.sent.length, 0);
  });

  await test("頻道由鑰匙決定：送來的資料指定不了；@ 提及關掉", async () => {
    const w = world();
    await send(w, "a", "@everyone 嗨", { channel: "999999" });
    await ask(w, { act: "send", id: "a", text: "嗨" }, TKEY);
    assert.deepStrictEqual(w.sent.map(s => s.path), ["/channels/111111/messages", "/channels/222222/messages"]);
    assert.deepStrictEqual(w.sent[0].body.allowed_mentions, { parse: [] });
    assert.ok(w.docs.has("discordPosts/a") && w.docs.has("discordPostsTest/a"), "測試和正式各記各的");
  });

  await test("同編號送兩次只發一次；同編號不同字拒絕；兩個同時送也只發一次", async () => {
    const w = world();
    assert.strictEqual((await send(w, "a")).body.state, "sent");
    const again = await send(w, "a");
    assert.ok(again.body.ok && again.body.state === "sent");
    assert.strictEqual((await send(w, "a", "別的字")).status, 409);
    await Promise.all([send(w, "b"), send(w, "b")]);
    assert.strictEqual(w.sent.length, 2);
  });

  await test("逾時、斷線、5xx 記不確定，再問只回狀態不重發", async () => {
    for (const fail of [{ name: "AbortError" }, {}, { status: 502 }]) {
      const w = world({ fail });
      assert.strictEqual((await send(w, "a")).body.state, "unsure");
      w.fail = null;
      const again = await send(w, "a");
      assert.ok(!again.body.ok && again.body.state === "unsure");
      assert.strictEqual(w.sent.length, 1);
    }
  });

  await test("停在送出中太久也算不確定", async () => {
    const w = world();
    w.docs.set("discordPosts/a", { state: "sending", kind: "manual", text: "館方公告", hash: hash("館方公告"), at: w.clock, startedAt: w.clock });
    w.clock += C.AN_STUCK_MS + 1;
    assert.strictEqual((await ask(w, { act: "status", id: "a" })).body.state, "unsure");
  });

  await test("Discord 明確不收（4xx）：沒發、不佔次數、同編號可以再送", async () => {
    const w = world({ fail: { status: 429 } });
    assert.strictEqual((await send(w, "a")).body.state, "failed");
    assert.strictEqual(w.docs.get("discordPostDays/prod-2026-12-29").manual, 0);
    w.fail = null;
    assert.strictEqual((await send(w, "a")).body.state, "sent");
  });

  await test("一天的上限：手動和定時分開算，換日（台灣時間）歸零", async () => {
    const w = world();
    for (let i = 0; i < C.AN_LIMIT.manual; i++) assert.ok((await send(w, "m" + i)).body.ok);
    assert.strictEqual((await send(w, "over")).status, 429);
    assert.ok((await send(w, "t1", "定時", { kind: "timed" })).body.ok);
    w.clock = Date.parse("2026-12-30T00:00:01+08:00");
    assert.ok((await send(w, "over")).body.ok);
    assert.strictEqual(w.sent.length, C.AN_LIMIT.manual + 2);
  });

  await test("字太長、沒字、編號不對、不認得的動作：不發", async () => {
    const w = world();
    for (const body of [{ act: "send", id: "a", text: "x".repeat(C.AN_MAX + 1) }, { act: "send", id: "a", text: " " }, { act: "send", id: "a/b", text: "x" }, { act: "ban", id: "a" }]) assert.strictEqual((await ask(w, body)).status, 400);
    assert.strictEqual(w.sent.length, 0);
  });

  await test("更正、撤回只動自己發過的；合起來有上限", async () => {
    const w = world();
    assert.strictEqual((await ask(w, { act: "edit", id: "nope", text: "x" })).status, 404);
    await send(w, "a");
    assert.ok((await ask(w, { act: "edit", id: "a", text: "改過" })).body.ok);
    assert.strictEqual(w.sent[1].method, "PATCH");
    assert.ok(w.sent[1].path.endsWith("/m1"));
    assert.strictEqual((await ask(w, { act: "edit", id: "a", text: "x" }, TKEY)).status, 404, "測試鑰匙動不到正式的");
    for (let i = 1; i < C.AN_LIMIT.change; i++) await ask(w, { act: "edit", id: "a", text: "第" + i });
    assert.strictEqual((await ask(w, { act: "delete", id: "a" })).status, 429);
    w.clock += 86400000;
    assert.strictEqual((await ask(w, { act: "delete", id: "a" })).body.state, "deleted");
    assert.strictEqual((await ask(w, { act: "delete", id: "a" })).body.state, "deleted");
    assert.strictEqual(w.sent.filter(s => s.method === "DELETE").length, 1);
  });

  await test("看狀態列得出最近幾則", async () => {
    const w = world();
    await send(w, "a");
    assert.deepStrictEqual((await ask(w, { act: "status" })).body.posts.map(p => [p.id, p.state]), [["a", "sent"]]);
  });

  await test("接線：index.js 有匯出、部署時有設才寫進去、不用 defineSecret", async () => {
    const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.match(read("functions/index.js"), /export \{ announceIn \} from "\.\/discord\/announce_in\.js"/);
    const yml = read(".github/workflows/deploy.yml");
    for (const k of ["ANNOUNCE_KEY_HASH", "ANNOUNCE_TEST_KEY_HASH", "ANNOUNCE_TEST_CHANNEL_ID"]) assert.ok(yml.includes(k), k);
    assert.ok(!/defineSecret\(/.test(read("functions/discord/announce_in.js")));
  });
  console.log(`announce_in ok（${n} 項）`);
})().catch(e => { console.error("✗ " + (e.stack || e.message)); process.exitCode = 1; });
