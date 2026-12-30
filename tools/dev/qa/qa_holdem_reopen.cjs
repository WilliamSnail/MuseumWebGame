// QA：德州「離桌還沒處理完就馬上再開壹桌」的伺服器那半（翊文 12-24：桌子還在畫面上，邀旅客卻寫「那桌已經收了」）。網頁那半用 qa_holdem_web.cjs --reopen。
//   node tools/dev/qa/qa_holdem_reopen.cjs --set 4
// 要先開模擬器（EMU_SET=4 npm run emulators）。「等離桌做完再開」（網頁的做法）壹定是新桌、問得到旅客；
// 「搶著開」離桌可能比開桌晚做完，新桌被收掉是對的，可是錢不可以少、籌碼不可以留在沒人的桌上。
// 加 --twice：兩個人同桌，同壹個動作送兩次（第壹次其實有到、只是沒收到回答），伺服器只能做壹次、桌子和錢都不能多動（12-25）。
// 只連 127.0.0.1 的模擬器。qa_holdem.cjs 只算錢，不會造成搶拍，所以另外寫。
const { asUser, ports } = require("../emu/emu_lib.cjs");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const GAPS = ["等", 0, 80, 250], BUY = 100000, sleep = ms => new Promise(r => setTimeout(r, ms));

// 同壹個動作送兩次。at 是畫面看到的「第幾手.第幾個動作」（shared/casino/holdem.js 的 casHAct）
async function twice() {
  const set = Number(arg("set", 4)), H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const fs = `http://127.0.0.1:${ports(set).fs}/v1/projects/demo-pepe4/databases/(default)/documents`, db = (p, body) => fetch(`http://127.0.0.1:${ports(set).rtdb}/${p}.json?ns=demo-pepe4`, body ? { method: "PUT", headers: H, body: JSON.stringify(body) } : { headers: H }).then(r => r.json());
  const doc = async p => JSON.parse((await (await fetch(`${fs}/${p}`, { headers: H })).json()).fields.data.stringValue);
  const save = (p, o) => fetch(`${fs}/${p}?updateMask.fieldPaths=data`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: { data: { stringValue: JSON.stringify(o) } } }) });
  const join = async nick => {
    const u = await asUser(set, nick), call = async (f, d) => { const r = await u.call(f, d); return r.result || { ok: false, reason: (r.error || {}).message }; }, at = "casinoWallets/" + u.uid;
    await call("casino", { act: "open" }); const old = await db("partyOf/" + u.uid); if (old) await call("partyAction", { pid: old, act: "leave" });
    const w = await doc(at); w.chips = 5000000; await save(at, w); await db("status/" + u.uid, { nick, state: "online", room: "casino", at: Date.now() });
    return { uid: u.uid, call, hd: d => call("casinoHoldem", d), chips: async () => (await doc(at)).chips };
  };
  const A = await join("送兩次甲"), B = await join("送兩次乙"), o = await A.hd({ act: "open", lv: 0, buy: BUY }); if (!o.ok) throw new Error("開不了桌：" + o.reason);
  const inv = await A.call("invite", { to: B.uid, kind: "holdem" }), { pid } = await B.call("inviteReply", { iid: inv.iid, accept: true }), sat = await B.hd({ act: "buyin", pid, buy: BUY }); if (!sat.view) throw new Error("乙坐不下：" + sat.reason);
  const table = () => doc("casinoHoldem/" + pid), turn = async () => { const u = (await table()).toAct === A.uid ? A : B; return { u, v: (await u.hd({ act: "tick", pid })).view }; };
  let bad = 0; const ck = (name, ok, more) => { if (!ok) bad++; console.log(ok ? "✓" : "✗", name, more || ""); };
  const { u, v } = await turn(), go = () => u.hd({ act: "act", pid, a: "call", at: v.at }), r1 = await go(), t1 = await table(), r2 = await go(), t2 = await table();
  ck("第壹次有做", r1.ok); ck("第二次不做，桌子沒有變，回最新的畫面", !r2.ok && r2.stale && JSON.stringify(t1) === JSON.stringify(t2) && r2.view.at === `${t2.hand}.${t2.acts}`, r2.reason);
  const n = await turn(), same = () => n.u.hd({ act: "act", pid, a: n.v.legal.check ? "check" : "call", at: n.v.at }), both = await Promise.all([same(), same()]);
  ck("同時送兩次，只做壹次", both.filter(r => r.ok).length === 1 && both.filter(r => r.stale).length === 1);
  const t = await table(), sum = await A.chips() + await B.chips() + [A, B].reduce((a, x) => a + t.seats[x.uid].stack + t.seats[x.uid].put, 0); ck("錢沒有多也沒有少", sum === 10000000, sum);
  for (const x of [A, B]) await x.call("partyAction", { pid, act: "leave" });
  console.log(bad ? `✗ ${bad} 項不對` : "都對：同壹個動作只做壹次"); process.exit(bad ? 1 : 0);
}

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
(process.argv.includes("--twice") ? twice : main)().catch(e => { console.error("✗", e.message); process.exit(1); });
