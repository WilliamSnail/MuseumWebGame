// 傍晚行情（11-27，翊文：「傍晚行情 這個還不錯，可以也排成發嗎」）：node test/discord/evening.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
G.NUM.casino.fxa.on = false; // 前面幾條是舊制（寫館內匯率）；美股改用美金打開的在最後一條
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const NAMES = Object.fromEntries(G.OUT_STOCKS.map(s => [s.id, s.name]));
const mk = (day, rows, fx) => ({ day, openIdx: 0, fx, R: Object.fromEntries(rows.map(([id, c]) => [id, { px: c }])), prevReal: Object.fromEntries(rows.map(([id, , p]) => [id, p])) });
const TW = mk("2026-11-27", [["islandforge", 2180, 2145], ["cloudcabinet", 1670, 1570], ["customchip", 3595, 3735], ["pillpot", 103, 100]]);
const US = mk("2026-11-27", [["nightindex", 649.43, 633.93], ["greeneye", 155.6, 149.3], ["redclaw", 427, 406.03], ["oldgamestore", 26.9, 26.97], ["bluefireyard", 37.13, 37.13]], 32.93);
const base = o => Object.assign({ day: "2026-11-27", usDay: "2026-11-27", tw: TW, us: US, names: NAMES, twIds: G.TW_IDS, usIds: G.US_IDS, twSyms: { islandforge: "2330", cloudcabinet: "6669" }, usSyms: { greeneye: "NVDA" } }, o);

T("兩邊都有：台股收盤、美股盤前（指數、每支壹行、美元價前面加 $）、家數、評語；用壹不用一", () => {
  const t = G.dcEveningText(base({ early: true }));
  assert.ok(t.includes("傍晚行情") && t.includes("兩本帳"), t);
  assert.ok(t.includes(["### 🏮 台股收盤（11-27）", "-# 4 支裡，漲 3 支、跌 1 支、平 0 支。", "", "📈 漲得最兇", "> 大戶櫃匠 6669 ▲6.4%（1,670）"].join("\n")), t);
  assert.ok(t.includes("### 🌙 美股盤前（價還在動）\n") && /\n> 綠眼顯卡 NVDA ▲4\.2%（\$155\.60）\n/.test(t), t);
  assert.ok(t.includes("\n-# 價格是美元；館內匯率 32.93。\n") && t.includes("\n💬 ") && t.includes("⏰ 美股今天提早收盤"), t);
  assert.ok(!/一/.test(t));
});
T("排版（12-07，翊文「排版再好壹點…有點擠在壹起」）：標題 ##、市場 ###、指數粗體、排行壹組壹塊、兩組中間空壹行、補充是小字；不會連空兩行", () => {
  const t = G.dcEveningText(base({ twIdx: { px: 39308.08, prev: 39151.81 } })), ls = t.split("\n");
  assert.strictEqual(ls[0], "## 🌇 Yuga Bot 銀行　傍晚行情");
  assert.strictEqual(ls.filter(l => l.startsWith("### ")).length, 2, "兩個市場各壹個小標");
  assert.ok(!t.includes("**Yuga") && !t.includes("**台股收盤**") && !t.includes("漲得最兇："), "標題不再另外加粗、排行的小標不帶冒號");
  ls.forEach((l, i) => { if (l === "📈 漲得最兇" || l === "📉 跌得最深") { assert.strictEqual(ls[i - 1], "", "排行前面空壹行"); assert.ok(ls[i + 1].startsWith("> "), "排行的列前面有引用線"); } });
  assert.ok(ls.filter(l => l.startsWith("> ")).every(l => /[▲▼]/.test(l)), "引用線裡只有個股");
  assert.ok(ls.filter(l => l.startsWith("📊 ")).every(l => /^📊 \*\*.+\*\*$/.test(l)), "指數那幾行粗體");
  assert.strictEqual(ls[ls.length - 1], "-# ——Yuga Bot 銀行");
  assert.ok(!t.includes("\n\n\n"), "不會連空兩行");
  const none = G.dcEveningText(base({ tw: mk("2026-11-27", [["islandforge", 95, 100], ["pillpot", 95, 100], ["customchip", 99, 100]]) }));
  assert.ok(none.includes("📈 漲得最兇\n> 沒有壹支在漲\n\n📉 跌得最深\n> "), none);
});
T("合併那則不超過 Discord 壹則 2,000 字（館訊佔滿上限、兩邊行情都有、名字最長的六支、提早收盤）", () => {
  const P = { DIGEST_MAX: +/DIGEST_MAX = (\d+)/.exec(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "functions", "stock", "evening_post.js"), "utf8"))[1] }; // 那支是伺服器的 ES 模組，這裡只讀數字
  assert.ok(P.DIGEST_MAX >= 500, "讀得到館訊那段的上限");
  const long =ids => ids.slice().sort((x, y) => [...(NAMES[y] || y)].length - [...(NAMES[x] || x)].length).slice(0, 6);
  const rows = ids => long(ids).map((id, i) => [id, 12345.67 * (1 + (i - 2.5) / 20), 12345.67]);
  const twIds = G.TW_IDS, usIds = G.US_IDS.filter(id => !G.US_INDEX_IDS.includes(id));
  const us = mk("2026-11-27", rows(usIds).concat(G.US_INDEX_IDS.map(id => [id, 12345.67, 12000])), 32.93);
  const syms = ids => Object.fromEntries(ids.map(id => [id, "WWWWW"]));
  const market = G.dcEveningText(base({ tw: mk("2026-11-27", rows(twIds)), us, twIdx: { px: 39308.08, prev: 39151.81 }, early: true, twSyms: syms(twIds), usSyms: syms(G.US_IDS), names: G.OUT_NAMES_EMO || NAMES }));
  const many = Array.from({ length: 80 }, (_, i) => ({ id: "n" + i, title: "很長的公告標題第" + i + "則，說明館裡改了什麼東西", publish: "2026-11-27", sections: [] }));
  const digest = G.dcDigestText(many, "2026-11-27", () => "其他", ["其他"], many, P.DIGEST_MAX);
  const all = [digest, market].join("\n\n━━━━━━━━━━\n\n") + `\n\n🎟 入館：${G.DC_DIGEST_SITE}`;
  assert.ok(market.length < 900, "行情那段 " + market.length + " 字");
  assert.ok(all.length <= 2000, "合併 " + all.length + " 字");
});
T("只有壹邊：台股沒開就只寫美股、美股沒開就只寫台股；兩邊都沒開回空字串", () => {
  const usOnly = G.dcEveningText(base({ tw: mk("2026-11-26", [["islandforge", 1, 1], ["pillpot", 1, 1], ["customchip", 1, 1]]) }));
  assert.ok(!usOnly.includes("台股收盤") && usOnly.includes("美股盤前"), usOnly);
  const twOnly = G.dcEveningText(base({ us: Object.assign({}, US, { closed: true }) }));
  assert.ok(twOnly.includes("台股收盤") && !twOnly.includes("美股盤前") && !twOnly.includes("⏰"), twOnly);
  assert.strictEqual(G.dcEveningText(base({ day: "2026-11-28", usDay: "2026-11-28" })), "");
});
T("美國放假那天（12-25、1-1）：前一晚有盤後，文件看起來像開著，也不寫美股；臨時休市（每一支都沒有新價）一樣（12-24）", () => {
  const us = day => Object.assign({}, US, { day }), tw = day => Object.assign({}, TW, { day }), at = (day, o) => G.dcEveningText(base(Object.assign({ day, usDay: day, tw: tw(day), us: us(day) }, o)));
  assert.strictEqual(at("2026-12-25", { tw: null }), "", "台股也休市：兩邊都沒有就不發");
  const jan = at("2027-01-18"); assert.ok(jan.includes("台股收盤") && !jan.includes("美股盤前") && G.EVENING_TALK.twOnly.some(x => jan.includes(x)), jan);
  assert.ok(at("2026-12-28").includes("美股盤前"), "平常日照寫");
  const all = Object.fromEntries(G.US_IDS.map(id => [id, true])), odd = at("2026-12-28", { us: Object.assign(us("2026-12-28"), { stale: all }) }); assert.ok(!odd.includes("美股盤前"), odd);
  assert.ok(at("2026-12-28", { us: Object.assign(us("2026-12-28"), { stale: Object.assign({}, all, { greeneye: false }) }) }).includes("美股盤前"), "只要有一支在動就寫");
});
T("評語照兩邊的心情挑；同壹天同壹句", () => {
  const T2 = G.EVENING_TALK, talk = o => (G.dcEveningText(base(o)).split("\n").find(l => l.startsWith("💬 ")) || "").slice(3);
  assert.ok(T2.twDownUsUp.includes(talk({ tw: mk("2026-11-27", [["islandforge", 95, 100], ["pillpot", 95, 100], ["customchip", 99, 100]]) })), "台股跌、美股盤前漲");
  assert.ok(T2.bothUp.includes(talk({})), "兩邊都漲");
  assert.strictEqual(talk({}), talk({}));
  Object.values(T2).flat().forEach(s => assert.ok(!/一/.test(s), s));
});

T("館訊合併到 18:17（11-27）：只挑最近 3 天、還沒發過的公告；pick 和字數上限照給的", () => {
  const L = [{ id: "a", title: "壹", publish: "2026-11-28", sections: [] }, { id: "b", title: "二", publish: "2026-11-27", sections: [] }, { id: "c", title: "三", publish: "2026-11-20", sections: [] }, { id: "d", title: "四", publish: "2026-11-28", cat: "特展活動", sections: [] }];
  const p = G.dcDigestPick(L, "2026-11-28", ["b"]);
  assert.deepStrictEqual(p.map(n => n.id).join(), "a", "b 發過、c 太舊、d 是特展");
  assert.strictEqual(G.dcDigestPick(L, "2026-11-28", []).map(n => n.id).join(), "a,b", "沒發過的昨天那則也補上");
  const many = Array.from({ length: 30 }, (_, i) => ({ id: "n" + i, title: "很長的公告標題第" + i + "則，說明館裡改了什麼東西", publish: "2026-11-28", sections: [] }));
  const t = G.dcDigestText(many, "2026-11-28", () => "其他", ["其他"], many, 400);
  assert.ok(t.length < 520 && t.includes("…還有"), "超過上限就寫還有幾則：" + t.length);
});
T("台股大盤（11-27，翊文「台股能不能再加個大盤」）：有加權指數就在台股那段第壹行；沒有就不寫；台股沒開也不寫", () => {
  const t = G.dcEveningText(base({ twIdx: { px: 39308.08, prev: 39151.81 } }));
  assert.ok(t.includes(["### 🏮 台股收盤（11-27）", "📊 **島上大盤（加權指數）　39,308（▲0.4%）**", "-# 4 支裡，"].join("\n")), t);
  assert.ok(!G.dcEveningText(base({})).includes("島上大盤"));
  assert.ok(!G.dcEveningText(base({ twIdx: { px: 1, prev: 1 }, tw: mk("2026-11-26", [["islandforge", 1, 1], ["pillpot", 1, 1], ["customchip", 1, 1]]) })).includes("島上大盤"));
});
T("美股改用美金打開（決定 0177）：美元價照寫，不寫館內匯率，寫即時匯率和抓價時間；早上固定匯率沒抓到也照發", () => {
  G.NUM.casino.fxa.on = true;
  try {
    const fxDoc = { px: { fx_usdtwd: 32150 }, t: Date.parse("2026-11-27T18:16:00+08:00") };
    for (const us of [US, mk("2026-11-27", [["nightindex", 649.43, 633.93], ["greeneye", 155.6, 149.3], ["redclaw", 427, 406.03], ["oldgamestore", 26.9, 26.97], ["bluefireyard", 37.13, 37.13]], null)]) {
      const t = G.dcEveningText(base({ us, fxDoc }));
      assert.ok(/綠眼顯卡 NVDA ▲4\.2%（\$155\.60）/.test(t), t);
      assert.ok(t.includes("價格是美元；即時匯率 32.15（台灣 11-27 18:16 的價，之後還會動）。") && !t.includes("館內匯率"), t);
      assert.ok(!/一/.test(t));
    }
    const t = G.dcEveningText(base({})); assert.ok(t.includes("價格是美元。") && !t.includes("匯率"), t);
  } finally { G.NUM.casino.fxa.on = false; }
});
console.log(`${pass} passed, ${fail} failed（傍晚行情）`);
process.exit(fail ? 1 : 0);
