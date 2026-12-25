// 伺服器錯誤巡查（tools/fb/fn_watch.cjs）的純函式：要看哪一段時間、遮個資、併同樣的、issue 的字
const assert = require("assert");
const W = require("../../tools/fb/fn_watch.cjs");

const H = 3600e3, now = Date.parse("2026-12-15T04:00:00Z");
// 沒有狀態：看最近 2 小時（扣掉紀錄慢寫進來的 2 分鐘）
let w = W.windowOf(null, now);
assert.strictEqual(w.until, now - W.LAG_MS);
assert.strictEqual(w.until - w.since, W.FIRST_MS);
// 有狀態：從上次看到的時間接著看，不重複、不漏
w = W.windowOf(now - 30 * 60e3, now);
assert.strictEqual(w.since, now - 30 * 60e3);
// 太久沒跑：最多往回看 48 小時
w = W.windowOf(now - 100 * H, now);
assert.strictEqual(w.until - w.since, W.MAX_MS);
// 上次看到的比現在還晚（時鐘不準）：不會倒過來
w = W.windowOf(now + H, now);
assert.ok(w.until >= w.since);

// 遮 email、uid（repo 公開，issue 大家看得到）
const masked = W.maskLog("a.b+c@gmail.com 的 uid abcdefghijABCDEFGHIJ01234567 出錯");
assert.ok(!masked.includes("gmail") && !masked.includes("abcdefghij"), masked);

// 同一支函式同樣的訊息併成一則
const e = (fn, msg, t) => ({ severity: "ERROR", timestamp: t, resource: { labels: { service_name: fn } }, textPayload: msg });
const g = W.groupEntries([e("casinoplay", "TypeError: w.cf.push is not a function", "2026-12-13T09:13:05Z"), e("casinoplay", "TypeError: w.cf.push is not a function", "2026-12-13T09:13:01Z"), e("bankop", "別的錯", "2026-12-13T09:00:00Z")]);
assert.strictEqual(g.length, 2);
assert.strictEqual(g[0].n, 2);
assert.strictEqual(g[0].t, "2026-12-13T09:13:05Z", "留最新那則的時間");

// issue 的字：台灣時間、幾則、函式名、怎麼查
const body = W.issueBody(g, 3, { since: Date.parse("2026-12-13T08:00:00Z"), until: Date.parse("2026-12-13T10:00:00Z") }, "https://x/run/1", false);
assert.ok(body.includes("12-13 16:00～12-13 18:00"), body);
assert.ok(body.includes("3 則") && body.includes("casinoplay") && body.includes("同樣 2 則") && body.includes("https://x/run/1"), body);
assert.ok(body.includes("伺服器除錯.md"), body);
// 訊息裡的反引號不弄壞 markdown
assert.ok(!W.issueBody([{ t: "", fn: "f", msg: "a`b", n: 1 }], 1, { since: 0, until: 0 }, "", true).includes("a`b"));

// 被拒絕的請求沒有文字：印狀態碼和每一則的時間，不印網址、IP（12-25）
const rq = (status, t) => ({ severity: "WARNING", timestamp: t, resource: { labels: { service_name: "casinoholdem" } }, httpRequest: { status, requestUrl: "https://x/casinoholdem?q=secret", remoteIp: "203.0.113.9" } });
const r = W.groupEntries([rq(400, "2026-12-24T16:18:54.1Z"), rq(400, "2026-12-24T16:10:00.2Z"), rq(429, "2026-12-24T15:00:00Z")]);
assert.strictEqual(r.length, 2, "狀態碼不同分開");
const line = W.groupLine(r[0]);
assert.ok(line.includes("casinoholdem HTTP 400") && line.includes("2026-12-24T16:18:54Z") && line.includes("2026-12-24T16:10:00Z") && line.includes("同樣 2 則"), line);
assert.ok(!/secret|203\.0|https/.test(JSON.stringify(r) + line), line);

// 連不上就再試；試到第 3 次還不行才丟錯；伺服器回錯誤碼不重試（交給呼叫的人看 r.ok）
(async () => {
  const real = global.fetch;
  let n = 0;
  global.fetch = async () => { n++; if (n < 3) throw new Error("fetch failed"); return { ok: true }; };
  assert.deepStrictEqual(await W.fetchRetry("u", {}, 3, 1), { ok: true });
  assert.strictEqual(n, 3);
  n = 0; global.fetch = async () => { n++; throw new Error("fetch failed"); };
  await assert.rejects(W.fetchRetry("u", {}, 3, 1), /fetch failed/);
  assert.strictEqual(n, 3);
  n = 0; global.fetch = async () => { n++; return { ok: false, status: 500 }; };
  assert.strictEqual((await W.fetchRetry("u", {}, 3, 1)).status, 500);
  assert.strictEqual(n, 1);
  global.fetch = real;
  console.log("fn_watch：passed");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
