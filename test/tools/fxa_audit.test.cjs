// 外資帳戶的正式站只讀對帳（tools/fb/fxa_audit.cjs、fb_task 的 fxa-audit）：node test/tools/fxa_audit.test.cjs（npm test 也會跑）
// 用假資料驗算：搬家前的基準、搬家後股數一樣、市值差、外幣對帳本、沒開／沒欄位時照實印。
const assert = require("assert");
const A = require("../../tools/fb/fxa_audit.cjs");
const T0 = require("../../tools/fb/fb_task.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const U = 10000; // 一股 ＝ 一萬個單位（零碎股）

// 兩個錢包：一個有美股、零碎股、掛單、槓桿、跟單帳戶；一個只有台股
const before = () => [
  { chips: 100, stk: { own: { bigindex: 10, greeneye: 2 }, frac: { bigindex: 5000 }, orders: [{ id: "bigindex", kind: "buy", n: 3, px: 1000, lock: 3030 }, { id: "tw1", kind: "buy", n: 1 }] },
    lev: { pos: [{ id: "greeneye", margin: 50000, qty: 100 }, { id: "tw1", margin: 999 }] },
    cp: { lead: { stk: { own: { bigindex: 1 } } }, f: { x: { stk: { own: { greeneye: 4 } } } } } },
  { chips: 5, stk: { own: { tw1: 7 } } },
];
const usIds = ["bigindex", "greeneye"];

T("搬家前（開關關著）：股數、市值（籌碼）、跟單帳戶、掛單、槓桿都算到；沒開、沒欄位照實寫", () => {
  const r = A.audit({ house: {}, wallets: before(), usIds, px: { bigindex: 1000, greeneye: 250.5 }, on: false, usdRate: 0 });
  assert.strictEqual(r.unitsTotal, (10 + 0.5 + 1) * U + (2 + 4) * U);
  assert.strictEqual(r.copyUnits, 1 * U + 4 * U);
  assert.strictEqual(r.valueTwd, 1000 * 10.5 + 1000 * 1 + 250 * 2 + 250 * 4 + 3, "市值照籌碼價（250.5 × 6 股 ＝ 1,503）");
  assert.strictEqual(r.holders, 1);
  assert.deepStrictEqual([r.orders, r.orderUnits, r.orderHold], [1, 3, 3030], "只算美股的掛單");
  assert.deepStrictEqual([r.lev, r.levMarginTwd], [1, 50000], "只算美股的槓桿");
  const L = A.lines(r, null).join("\n");
  assert.ok(L.includes("還沒開") && L.includes("還沒有 fxa 這個欄位") && L.includes("還沒有 fxa.led") && L.includes("house.ext：沒有這個欄位"));
  assert.ok(/FXA_BASE base:\d+,\d+$/.test(L));
  assert.ok(!/\bx\b/.test(L.replace(/FXA_BASE.*/, "")), "不印跟單的 key（可能是 uid）");
});

T("搬家後：股數對基準一樣、市值照美金 × 匯率、外幣對帳本（含美金保證金）、搬了幾個", () => {
  const base = A.parseBase(A.baseText(A.audit({ house: {}, wallets: before(), usIds, px: { bigindex: 1000, greeneye: 250.5 }, on: false })));
  const ws = before();
  ws[0].fxa = { mig: "2026-12-06", bal: { USD: 1000, JPY: 500, EUR: 0 }, hold: { USD: 100 }, holdTwd: 300 };
  ws[0].cp.lead.fxa = { bal: { USD: 234 }, holdTwd: 50 }; // 子錢包的外幣也要算進去（12-06）
  ws[0].lev.pos[0] = { id: "greeneye", cur: "USD", margin: 1550, qty: 100 }; // 美分
  const house = { ext: -42, fxa: { led: { USD: { swapIn: 2000, buy: 884 }, JPY: { swapIn: 500 }, EUR: {} } } };
  const r = A.audit({ house, wallets: ws, usIds, px: { bigindex: 31.25, greeneye: 7.83 }, on: true, usdRate: 32, gap: 0 });
  assert.strictEqual(r.unitsTotal, base.units, "股數不變");
  assert.strictEqual(r.migrated, 1); assert.strictEqual(r.notMigrated, 1);
  assert.strictEqual(r.levMarginUsd, 15.5);
  assert.strictEqual(r.diff.USD, 1234 + 100 + 1550 - 2884, "美金：餘額＋鎖住＋保證金（美分）對帳本");
  assert.strictEqual(r.diff.JPY, 0);
  assert.strictEqual(r.holdTwd, 350, "鎖住的籌碼含子錢包");
  const L = A.lines(r, base).join("\n");
  assert.ok(L.includes("對基準：股數 一樣") && L.includes("搬了 1 個錢包，還沒搬 1 個") && L.includes("JPY") && L.includes("對得上") && L.includes("house.ext：-42"));
});

T("外匯保證金帳戶（決定 0179）裡的外幣也算進對帳", () => {
  const ws = before(); ws[0].fxa = { mig: "2026-12-06", bal: { USD: 1000 }, hold: {}, holdTwd: 0 }; ws[0].fxm = { bal: { TWD: 5000, USD: 234, JPY: 77, EUR: 0 } };
  const r = A.audit({ house: { fxa: { led: { USD: { swapIn: 1234 }, JPY: { swapIn: 77 }, EUR: {} } } }, wallets: ws, usIds, px: { bigindex: 31.25, greeneye: 7.83 }, on: true, usdRate: 32, gap: 0 });
  assert.strictEqual(r.diff.USD, 0, "帳戶裡的美金 234 加外資帳戶的 1000 ＝ 帳本 1234"); assert.strictEqual(r.diff.JPY, 0);
});

T("外匯保證金帳戶（w.fxm.bal，含子錢包）的外幣算進對帳；problems：對不上、gap 不是 0 才算失敗，帳沒建立不算", () => {
  const ws = [{ fxa: { mig: "2026-12-06", bal: { USD: 100 } }, fxm: { bal: { TWD: 999, USD: 50, JPY: 7 } }, cp: { lead: { fxm: { bal: { USD: 25 } } } } }];
  const ok = A.audit({ house: { fxa: { led: { USD: { fxaIn: 175 }, JPY: { fxmIn: 7 }, EUR: {} } } }, wallets: ws, usIds, px: {}, on: true, usdRate: 32, gap: 0 });
  assert.deepStrictEqual([ok.fxm.USD, ok.fxm.JPY, ok.diff.USD, ok.diff.JPY], [75, 7, 0, 0]);
  assert.deepStrictEqual(A.problems(ok), []);
  assert.ok(A.lines(ok, null).join("\n").includes("外匯保證金帳戶 75"));
  const off = A.audit({ house: { fxa: { led: { USD: { fxaIn: 170 } } } }, wallets: ws, usIds, px: {}, on: true, usdRate: 32, gap: 3 });
  assert.strictEqual(A.problems(off).length, 3, "美金差 5、日圓帳沒有卻有 7、gap 3");
  assert.deepStrictEqual(A.problems(A.audit({ house: {}, wallets: ws, usIds, px: {}, on: true, usdRate: 32, gap: null })), [], "帳還沒建立、沒有日報：不算失敗");
});

T("daily-audit：定時觸發沒有 inputs 就做 daily-audit；手動照 inputs；ERROR 以上才算錯", () => {
  assert.deepStrictEqual(T0.eventInputs({ schedule: "50 11 * * *" }), { action: "daily-audit" });
  assert.deepStrictEqual(T0.eventInputs({ inputs: { action: "stats" } }), { action: "stats" });
  assert.deepStrictEqual(T0.eventInputs({}), {});
  assert.deepStrictEqual(T0.eventInputs({ workflow_run: { conclusion: "success" } }), { action: "real-check" }); // 部署完自動跑（12-21）
  assert.deepStrictEqual(T0.parseTask({ action: "daily-audit" }), { action: "daily-audit" });
  assert.strictEqual(T0.errorCount([{ severity: "WARNING" }, { severity: "DEFAULT" }, { severity: "ERROR" }, { severity: "CRITICAL" }]), 2);
  const yml = require("fs").readFileSync(require("path").join(__dirname, "..", "..", ".github", "workflows", "firebase-task.yml"), "utf8");
  assert.ok(/schedule:\s*\n\s*- cron: "50 11 \* \* \*"/.test(yml) && /options: \[[^\]]*daily-audit/.test(yml), "每天 19:50 定時、選單有 daily-audit");
});

T("匯率：cv.USD 優先，沒有就用 px.fx_usdtwd ÷ 1000；都沒有回 0", () => {
  assert.strictEqual(A.usdRateOf({ cv: { USD: 31.9 }, px: { fx_usdtwd: 32000 } }), 31.9);
  assert.strictEqual(A.usdRateOf({ px: { fx_usdtwd: 32500 } }), 32.5);
  assert.strictEqual(A.usdRateOf(null), 0);
});

T("fb_task：fxa-audit 名字欄空著或填 base:…；亂填擋下來", () => {
  assert.deepStrictEqual(T0.parseTask({ action: "fxa-audit" }), { action: "fxa-audit", base: null });
  assert.deepStrictEqual(T0.parseTask({ action: "fxa-audit", name: "base:10,20" }), { action: "fxa-audit", base: { units: 10, valueTwd: 20 } });
  assert.throws(() => T0.parseTask({ action: "fxa-audit", name: "小明" }));
  assert.ok(T0.ACTIONS.includes("fxa-audit"));
  const yml = require("fs").readFileSync(require("path").join(__dirname, "..", "..", ".github", "workflows", "firebase-task.yml"), "utf8");
  assert.ok(/options: \[[^\]]*fxa-audit/.test(yml), "固定動作的選單要有 fxa-audit");
});

(async () => {
  // 接線：假的 Firestore（只有讀），真的 fxaAudit 跑一次，看讀了哪些文件、印出來的有沒有名字
  const docs = { "casinoHouse/main": { data: JSON.stringify({}) }, "stocksFx/latest": { px: { fx_usdtwd: 32000 } } };
  const wallets = before().map((w, i) => ({ id: "uid" + i, data: () => ({ data: JSON.stringify(w) }) }));
  const db = {
    doc: p => ({ get: async () => ({ exists: !!docs[p], data: () => docs[p] }) }),
    collection: name => ({
      get: async () => (name === "casinoWallets" ? { docs: wallets, size: wallets.length } : { docs: [] }),
      orderBy: () => ({ limit: () => ({ get: async () => ({ empty: false, docs: [{ data: () => ({ data: JSON.stringify({ gap: 7 }) }) }] }) }) }), // 日報整份是 JSON 字串
    }),
  };
  const out = [], log = console.log;
  console.log = (...a) => out.push(a.join(" "));
  try { await T0.fxaAudit(db, null); } finally { console.log = log; }
  T("接線：讀錢包、莊家、匯率、最新日報；不印 uid", () => {
    const t = out.join("\n");
    assert.ok(t.includes("錢包 2 個") && t.includes("gap：7") && /FXA_BASE base:\d+,\d+/.test(t), t.slice(0, 300));
    assert.ok(!/uid\d/.test(t), "不印 uid");
  });
  console.log(`${pass} passed, ${fail} failed（外資帳戶對帳）`);
  process.exit(fail ? 1 : 0);
})();
