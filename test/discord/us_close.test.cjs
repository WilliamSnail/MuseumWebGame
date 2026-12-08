// 美股晨間行情（11-27，翊文：每天早上在 Discord 發美股收盤的漲跌，遊戲風格、實際數字、英文代號、每支壹行）：node test/discord/us_close.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const A = require("../../tools/content/discord/announce.cjs");
const G = load();
G.NUM.casino.fxa.on = false; // 前面是舊制（寫館內匯率、沒有匯率不發）；美股改用美金打開的另外一條
let pass = 0, fail = 0;
const T = async (name, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const NAMES = Object.fromEntries(G.OUT_STOCKS.map(s => [s.id, s.name]));
const SYMS = { nightindex: "QQQ", greeneye: "NVDA", redclaw: "AMD", oldgamestore: "GME", bluefireyard: "AR" };
const doc = o => Object.assign({ day: "2026-11-25", openIdx: 0, closed: false, fx: 32.93,
  R: { nightindex: { px: 633.93 }, greeneye: { px: 149.3 }, redclaw: { px: 406.03 }, oldgamestore: { px: 26.97 }, bluefireyard: { px: 37.13 } },
  prevReal: { nightindex: 638.4, greeneye: 155.38, redclaw: 400, oldgamestore: 27.5, bluefireyard: 37.13 } }, o);

(async () => {
  await T("組字：遊戲名＋代號、漲跌、美元價（前面加 $，11-28）；指數另外壹行；漲跌各列在自己的行；家數；週五寫下週壹", () => {
    const t = G.dcUsCloseText(doc({ day: "2026-11-27" }), NAMES, G.US_IDS, true, SYMS);
    assert.ok(t.includes("晨間行情") && t.includes("美東 11-27，提早收盤"), t);
    assert.ok(t.startsWith("## 🌅 Yuga Bot 銀行　晨間行情\n") && t.endsWith("\n-# ——Yuga Bot 銀行") && !t.includes("\n\n\n"), t); // 排版 12-07：標題 ##、署名小字、不連空兩行
    assert.ok(t.includes(`📊 **${NAMES.nightindex} QQQ　$633.93（▼0.7%）**\n-# 4 支裡，漲 1 支、跌 2 支、平 1 支。\n\n📈 漲得最兇\n`), t);
    assert.ok(/📈 漲得最兇\n> .+AMD ▲1\.5%（\$406\.03）\n\n📉 跌得最深\n/.test(t), t);
    assert.ok(/📉 跌得最深\n> .+NVDA ▼3\.9%（\$149\.30）\n> .+GME ▼1\.9%（\$26\.97）\n-# 價格是美元；館內匯率 32\.93。\n\n💬 /.test(t), t);
    assert.ok(t.includes("下週壹上午夜盤"), "11-27 是週五");
    assert.ok(!/一/.test(t), "用壹不用一");
  });
  await T("沒開盤、休市、沒有匯率、資料太少：回空字串（不發）", () => {
    assert.strictEqual(G.dcUsCloseText(doc({ openIdx: null }), NAMES, G.US_IDS), "");
    assert.strictEqual(G.dcUsCloseText(doc({ closed: true }), NAMES, G.US_IDS), "");
    assert.strictEqual(G.dcUsCloseText(doc({ fx: null, fxLast: null }), NAMES, G.US_IDS), "");
    assert.strictEqual(G.dcUsCloseText(doc({ R: { greeneye: { px: 1 } } }), NAMES, G.US_IDS), "");
    assert.ok(G.dcUsCloseText(doc({ fx: null, fxLast: 33 }), NAMES, G.US_IDS).includes("匯率 33"), "今天沒匯率用昨天的");
  });
  await T("美股改用美金打開（決定 0177）：不寫館內匯率，寫即時匯率和抓價時間；早上固定匯率沒抓到也照發；沒開盤、休市照舊不發", () => {
    G.NUM.casino.fxa.on = true;
    try {
      const fxDoc = { px: { fx_usdtwd: 32150 }, qt: { fx_usdtwd: Date.parse("2026-11-28T07:58:00+08:00") } };
      const t = G.dcUsCloseText(doc({ fx: null, fxLast: null }), NAMES, G.US_IDS, false, SYMS, fxDoc);
      assert.ok(t.includes("NVDA ▼3.9%（$149.30）") && t.includes("價格是美元；即時匯率 32.15（台灣 11-28 07:58 的價，之後還會動）。") && !t.includes("館內匯率"), t);
      assert.ok(!/一/.test(t), "用壹不用一");
      assert.ok(G.dcUsCloseText(doc(), NAMES, G.US_IDS, false, SYMS).includes("價格是美元。"), "拿不到即時匯率只寫美元");
      assert.strictEqual(G.dcUsCloseText(doc({ openIdx: null }), NAMES, G.US_IDS), "");
      assert.strictEqual(G.dcUsCloseText(doc({ closed: true }), NAMES, G.US_IDS), "");
    } finally { G.NUM.casino.fxa.on = false; }
  });
  await T("兩個指數（11-28 加 SPY）：都在最上面各壹行、不算進漲跌排行和家數", () => {
    const d = doc({ R: Object.assign({}, doc().R, { bigindex: { px: 728.29 } }), prevReal: Object.assign({}, doc().prevReal, { bigindex: 725 }) });
    const t = G.dcUsCloseText(d, NAMES, G.US_IDS, false, Object.assign({ bigindex: "SPY" }, SYMS));
    assert.ok(t.includes(`📊 **${NAMES.nightindex} QQQ　$633.93（▼0.7%）**\n📊 **${NAMES.bigindex} SPY　$728.29（▲0.5%）**\n-# 4 支裡`), t);
    assert.ok(t.includes("4 支裡"), t);
  });
  await T("今日館訊那邊：同壹個時間、排在後面；抓到今天的字就發，日期不對或空字串就不發", async () => {
    const e = A.usCloseEntry("2026-11-28", G.addDays);
    assert.strictEqual(e.id, "usclose-2026-11-28"); assert.ok(e.isDay);
    const fake = body => async () => ({ ok: true, json: async () => body });
    assert.strictEqual(await A.usCloseText("2026-11-28", fake({ day: "2026-11-28", text: "行情" })), "行情");
    assert.strictEqual(await A.usCloseText("2026-11-28", fake({ day: "2026-11-27", text: "舊的" })), "");
    assert.strictEqual(await A.usCloseText("2026-11-28", fake({ day: "2026-11-28", text: "" })), "");
    await assert.rejects(A.usCloseText("2026-11-28", async () => ({ ok: false, status: 500 })));
  });
  await T("runDue：make 是非同步的也行；空字串記成發過、不送出", async () => {
    const sent = [], entries = [{ id: "a", atMs: 0, until: 1e15, make: async () => "" }, { id: "b", atMs: 0, until: 1e15, make: async () => "有字" }];
    const r = await A.runDue(entries, [], 1000, async t => { sent.push(t); return true; });
    assert.deepStrictEqual(sent, ["有字"]); assert.ok(r.posted.includes("a") && r.posted.includes("b"));
  });
  await T("排程寫的 usTalk 換掉預設評語；沒寫、讀不到就照舊", () => {
    const fs = require("fs"), path = require("path"), d = require("../tmp_dir.cjs").tmpDir("ustalk-"), f = path.join(d, "d6.json");
    fs.writeFileSync(f, JSON.stringify({ usTalk: "照新聞寫的評語" }));
    const J = (...a) => a.join("\n");
    assert.strictEqual(A.usCloseWithTalk(J("頭", "💬 預設", "尾"), f), J("頭", "💬 照新聞寫的評語", "尾"));
    fs.writeFileSync(f, JSON.stringify({}));
    assert.strictEqual(A.usCloseWithTalk(J("頭", "💬 預設"), f), J("頭", "💬 預設"));
    assert.strictEqual(A.usCloseWithTalk(J("頭", "💬 預設"), path.join(d, "沒有.json")), J("頭", "💬 預設"));
    assert.strictEqual(A.usCloseWithTalk("", f), "");
  });
  await T("最後壹行（決定 0187）：隔天有盤後寫窗口沒有關；只有夜盤的那天（12-09）寫今天上午夜盤；星期五寫下週壹", () => {
    const last = day => G.dcUsCloseText(doc({ day }), NAMES, Object.keys(SYMS), false, SYMS).split("\n").slice(-2)[0];
    assert.strictEqual(last("2026-12-08"), "今天上午夜盤，窗口再開。", "隔天 12-09 只有夜盤");
    assert.ok(last("2026-12-09").startsWith("窗口今天沒有關"), "隔天 12-10 有盤後：" + last("2026-12-09"));
    assert.ok(last("2026-12-15").startsWith("窗口今天沒有關"));
    assert.strictEqual(last("2026-12-11"), "下週壹上午夜盤，窗口再開。", "12-11 是星期五");
  });
  await T("要發哪壹場（決定 0187）：行情文件已經換到下壹個交易日，昨夜那場從 days 拿；那天沒走到正常盤（假日）不發", () => {
    const REG = G.usT("2026-12-15").reg, want = "2026-12-15";
    const close = { nightindex: 633.93, greeneye: 149.3, redclaw: 406.03, oldgamestore: 26.97, bluefireyard: 37.13 }, prev = { nightindex: 638.4, greeneye: 155.38, redclaw: 400, oldgamestore: 27.5, bluefireyard: 37.13 };
    const rolled = seg => ({ day: "2026-12-16", openIdx: 0, R: {}, prevReal: {}, fxLast: 32.9, days: { [want]: Object.assign({ openIdx: 0, ser: {}, close, prev, fx: 32.93 }, seg == null ? {} : { seg }) } });
    const d = G.dcUsCloseDoc(rolled(1435), want);
    assert.strictEqual(d.day, want); assert.strictEqual(d.R.greeneye.px, 149.3); assert.strictEqual(d.prevReal.greeneye, 155.38); assert.strictEqual(d.fx, 32.93);
    const t = G.dcUsCloseText(d, NAMES, Object.keys(SYMS), false, SYMS);
    assert.ok(t.includes("美東 12-15") && t.includes("夜光科技指數 QQQ　$633.93（▼0.7%）"), t);
    assert.strictEqual(t, G.dcUsCloseText(doc({ day: want }), NAMES, Object.keys(SYMS), false, SYMS), "跟還沒換日時組出來的字壹樣");
    assert.ok(G.dcUsCloseDoc(rolled(null), want), "舊資料沒有 seg：照發");
    assert.strictEqual(G.dcUsCloseDoc(rolled(REG - 1), want), null, "最後壹個新價在正常盤以前（假日只有前壹晚的盤後）：不發");
    assert.strictEqual(G.dcUsCloseDoc(rolled(1435), "2026-12-14"), null, "days 裡沒有那天");
    assert.strictEqual(G.dcUsCloseDoc({ day: "2026-12-16", days: { [want]: { openIdx: null, ser: {}, close, prev } } }, want), null, "那天是事後補的收盤（沒開過盤）：不發");
    // 還沒換日（星期六早上：下壹場是星期壹）：照舊用文件本身
    const cur = doc({ day: want }); for (const id of Object.keys(cur.R)) cur.R[id].seg = 1435;
    assert.strictEqual(G.dcUsCloseDoc(cur, want), cur);
    const hol = doc({ day: want }); for (const id of Object.keys(hol.R)) hol.R[id].seg = 3;
    assert.strictEqual(G.dcUsCloseDoc(hol, want), null, "還沒換日、但整天沒走到正常盤：不發");
    assert.strictEqual(G.dcUsCloseDoc(null, want), null); assert.strictEqual(G.dcUsCloseDoc(cur, "壞"), null);
  });
  console.log(`${pass} passed, ${fail} failed（美股晨間行情）`);
  process.exit(fail ? 1 : 0);
})();
