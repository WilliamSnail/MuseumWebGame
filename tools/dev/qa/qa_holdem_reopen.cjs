// QA：德州「離桌還沒處理完就馬上再開壹桌」的伺服器那半（翊文 12-24：桌子還在畫面上，邀旅客卻寫「那桌已經收了」）。網頁那半用 qa_holdem_web.cjs --reopen。
//   node tools/dev/qa/qa_holdem_reopen.cjs --set 4
// 要先開模擬器（EMU_SET=4 npm run emulators）。「等離桌做完再開」（網頁的做法）壹定是新桌、問得到旅客；
// 「搶著開」離桌可能比開桌晚做完，新桌被收掉是對的，可是錢不可以少、籌碼不可以留在沒人的桌上。
// 只連 127.0.0.1 的模擬器。qa_holdem.cjs 只算錢，不會造成搶拍，所以另外寫。
const { asUser, ports } = require("../emu/emu_lib.cjs");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const GAPS = ["等", 0, 80, 250], BUY = 100000, sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const set = Number(arg("set", 4)), tag = arg("tag", "再開"), base = `http://127.0.0.1:${ports(set).fs}/v1/projects/demo-pepe4/databases/(default)/documents`;
  const doc = async p => { const r = await fetch(`${base}/${p}`, { headers: { Authorization: "Bearer owner" } }); return r.ok ? JSON.parse((await r.json()).fields.data.stringValue) : null; };
  const save = (p, o) => fetch(`${base}/${p}?updateMask.fieldPaths=data`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields: { data: { stringValue: JSON.stringify(o) } } }) });
  const rows = await Promise.all(GAPS.map(async (gap, i) => {
    const u = await asUser(set, `${tag}${i}`), hd = async d => { const r = await u.call("casinoHoldem", d); return r.result || { ok: false, reason: (r.error || {}).message }; };
    await u.call("casino", { act: "open" });
    const w = await doc(`casinoWallets/${u.uid}`); if (!w) return { gap, bad: "沒有錢包" };
    w.chips = 5000000; await save(`casinoWallets/${u.uid}`, w);
    const a = await hd({ act: "open", lv: 0, buy: BUY }); if (!a.ok) return { gap, bad: "第壹次開不了：" + a.reason };
    const leaving = u.call("partyAction", { pid: a.pid, act: "leave" }); await (gap === "等" ? leaving : sleep(gap));
    const b = await hd({ act: "open", lv: 0, buy: BUY }); await leaving; await sleep(600);
    const who = b.ok ? await hd({ act: "npcWho", pid: b.pid }) : null, t = b.ok ? await doc(`casinoHoldem/${b.pid}`) : null, w2 = await doc(`casinoWallets/${u.uid}`), s = t && t.seats[u.uid];
    return { gap, open: b.ok ? (b.pid === a.pid ? "舊桌" : "新桌") : b.reason, who: who ? (who.gone ? "那桌已經收了" : "問得到") : "", money: w2.chips + (s ? s.stack + s.put : 0), seat: !!s };
  }));
  let bad = 0;
  for (const r of rows) { const ok = !r.bad && r.money === 5000000 && (r.gap === "等" ? r.open === "新桌" && r.who === "問得到" : r.who === "問得到" || !r.seat); if (!ok) bad++; console.log(ok ? "✓" : "✗", JSON.stringify(r)); }
  console.log(bad ? `✗ ${bad} 種間隔有問題` : "都對：等離桌做完再開是新桌，錢沒有少");
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error("✗", e.message); process.exit(1); });
