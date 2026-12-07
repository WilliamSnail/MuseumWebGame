// 基金公開說明書（shared/casino/prospectus.js）：node test/casino/prospectus.test.cjs（npm test 也會跑）
// 數字都讀 NUM（把 NUM 換掉，說明書要跟著變）、沒有「一」和英文字母、十三條都在、警語照原文、不排名。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(load()); pass++; } catch (e) { fail++; console.log("沒過：" + name + "\n  " + (e && e.message)); } };
const all = G => G.casFundProspectus().flatMap(s => s.items.map(t => [s.id, t]));
const text = G => G.casFundProspectus().map(s => s.title + "\n" + s.items.join("\n")).join("\n");

T("十三條都在、每條有字", G => {
  const P = G.casFundProspectus();
  assert.strictEqual(JSON.stringify(P.map(s => s.id)), JSON.stringify(["what", "sub", "nav", "price", "fee", "red", "perf", "stop", "run", "risk", "lev", "close", "warn"]));
  P.forEach(s => { assert.ok(s.title && s.items.length >= 2, s.id); s.items.forEach(t => assert.ok(typeof t === "string" && t.length > 8, s.id + " " + t)); });
});
T("畫面上的字：沒有「一」（用壹）、沒有英文字母（RR4 RR5 例外）、沒有 undefined／NaN", G => {
  const ok = s => s.replace(/RR[45]/g, "").replace(/max/g, "").replace(/Yuga Bot/g, "");
  for (const [id, t] of all(G)) {
    assert.ok(!t.includes("一"), `${id} 用了「一」：${t}`);
    assert.ok(!/[A-Za-z]/.test(ok(t)), `${id} 有英文字母：${t}`);
    assert.ok(!/undefined|NaN|\{\w+\}/.test(t), `${id} 沒填好：${t}`);
  }
  assert.ok(!/[A-Za-z]/.test(G.FUND_PROSPECTUS_TITLE + G.FUND_PROSPECTUS_SUB.replace("Yuga Bot", "")));
});
T("數字讀 NUM：換掉數字，說明書跟著變、舊的數字不見", G => {
  const C = G.NUM.casino.copy, F = C.fund;
  const before = text(G);
  assert.ok(before.includes(`${F.gatePct}%`) && before.includes(`${C.feePct}%`) && before.includes(`${C.stopPct}%`) && before.includes(`${F.waitPct}%`), "原本的數字要寫在裡面");
  F.gatePct = 37; C.feePct = 23; C.stopPct = 41; F.waitPct = 13; F.minFeePct = 0.7; C.followMin = 54321; C.maxFollow = 6; C.ageDays = 9; C.minTrade = 777; F.ownMinPct = 8; F.navCap = 3000000000; C.leadMin = 2000000;
  const after = text(G);
  for (const s of ["37%", "23%", "41%", "13%", "0.7%", "5.43 萬", "6 檔", "9 天", "777", "8%", "30 億", "200 萬"]) assert.ok(after.includes(s), `換了之後要有「${s}」`);
  assert.ok(!after.includes("25%") && !after.includes("0.1%") && !after.includes("10 億"), "舊的數字不能留著");
});
T("警語照原文放在最後一條；公開說明書自己要提到申購勾選的原文", G => {
  const P = G.casFundProspectus(), last = P[P.length - 1];
  G.CAS_FUND.warn.forEach(w => assert.ok(last.items.includes(w), w));
  assert.ok(text(G).includes(G.CAS_FUND.ack));
});
T("不排名、不保證賺錢", G => {
  const t = text(G);
  for (const w of ["最好", "最賺", "第壹名", "冠軍", "榜首", "穩賺", "必賺", "包賺"]) assert.ok(!t.includes(w), w);
  assert.ok(t.includes("不排名次"));
});
T("每條規則都對得到 fund.js 的字：等開盤、進出費、閘門、帶單者留單位、績效費用單位", G => {
  const t = text(G);
  ["開過盤", "進出費", "最高水位", "擠兌", "停損", "RR4", "RR5", "槓桿", "搬進基金"].forEach(w => assert.ok(t.includes(w), w));
});
console.log(`prospectus：過 ${pass}、沒過 ${fail}`);
process.exit(fail ? 1 : 0);
