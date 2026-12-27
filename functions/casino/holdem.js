import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// ================================================================
//  德州撲克 2 人桌（決定 0150）的伺服器：規則在 shared/casino/holdem.js，這個檔只管讀寫。跟 21 點同桌（casino_table.js）同樣的做法：
//  用現有的隊伍（kind "holdem"，邀請、接受、離開都走 functions/coop/party.js）。放哪裡：
//    Firestore casinoHoldem/{pid}          這一桌完整的狀態（牌組、雙方底牌都在裡面，只有 Functions 碰得到）
//    Firestore casinoHoldemLog/{自動編號}   每手的紀錄（誰、輸贏多少、抽水）給管理介面看串通；只有 Functions 讀寫
//    Realtime Database holdemView/{pid}/{uid}  給這個人看的樣子（casHView，r：第幾版，j：JSON 字串），只有他自己讀得到
//    casinoWallets/{uid}                   錢包（買入、離座在同壹個交易裡搬）
//  每一步：交易裡讀桌子、兩個座位的錢包、莊家 → 先照時間補完（casHAdvance）→ 做這一步 → 一起寫回。交易成功才更新 holdemView。
//  離開隊伍之前（partyHooks.beforeLeave）幫他離座：打牌中當蓋牌，桌上的籌碼回錢包；隊伍解散（partyHooks.closed）把還在桌上的籌碼都退回去再收桌。
// ================================================================
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { casHAct, casHAdvance, casHBuyin, casHClose, casHGiftSeen, casHItem, casHLeave, casHOldPage, casHNew, casHAskAnswer, casHNpcCancel, casHNpcInvite, casHNpcOff, casHNpcWho, casHStart, casHStillWait, casHView } from "../shared/casino/holdem.js";
import { hiChestFor, hiGift } from "../shared/casino/holdem_items.js";
import { casTuneSet } from "../shared/casino/tune.js";
import { casHAskBusy, casHAskClaim, casHAskIs, casHViewStale, casHCancelReply, casHJoinAnswer, casHJoinAsk, casHJoinCancel, casHJoinMoveNo, casHJoinView, casHPublic, casHSig, casHTableAfter, casHTableGone, casHTableStale } from "../shared/casino/holdem_join.js";
import { casAskInfo, casAskOff } from "../shared/casino/seat_ask.js";
import { casYield, casYieldOff } from "../shared/casino/seat_yield.js";
import { NPC_LIST } from "../shared/npc_list_data.js";
import { npcCounters } from "../shared/npc/core.js";
import { twSecret } from "../stock/tw.js";
import { casHouseFix, casWalletFix } from "../shared/casino/wallet.js";
import { NUM } from "../shared/core/config.js";
import { PARTY, fixParty, newParty, partyJoin } from "../shared/social/party.js";
import { setRng, taipeiDay } from "../shared/core/logic.js";
import { bad, changeParty, inbox, leaveCurrent, ledParty, memberOf, needMember, newId, now, partyHooks, rtdb, statusOf } from "../coop/party.js";
import { npcMvTouch } from "../shared/casino/npc_move.js";
import { npcMovePoke, npcMoveSettle } from "./npc_moves.js";
import { cryptoRng } from "./core.js";

const db = () => getFirestore();
const tableRef = pid => db().doc(`casinoHoldem/${pid}`);
const walletRef = uid => db().doc(`casinoWallets/${uid}`);
const houseRef = () => db().doc("casinoHouse/main");
const parse = s => (s.exists ? JSON.parse(s.data().data) : null);
const put = (tx, ref, obj) => tx.set(ref, { data: JSON.stringify(obj), updatedAt: FieldValue.serverTimestamp() });
const viewPath = (pid, uid) => `holdemView/${pid}/${uid}`;

async function tuneSet(uid, id) {
  const day = taipeiDay(now());
  return db().runTransaction(async tx => {
    const s = await tx.get(walletRef(uid));
    if (!s.exists) return { ok: false, reason: "先進賭場壹次。" };
    const w = casWalletFix(parse(s), day), x = casTuneSet(w, id);
    if (x.write) put(tx, walletRef(uid), w);
    return x.ok ? { ok: true, tune: x.tune } : { ok: false, reason: x.reason };
  });
}
async function chestItem(uid, box) {
  const day = taipeiDay(now()), secret = await twSecret();
  return db().runTransaction(async tx => {
    const s = await tx.get(walletRef(uid));
    const w = s.exists ? casWalletFix(parse(s), day) : null, x = hiChestFor(w, uid, day, secret, box);
    if (x.write) put(tx, walletRef(uid), w);
    return { ok: true, got: x.got, again: !!x.again, done: !!x.done, full: !!x.full };
  });
}

// 一個交易：讀桌子、座位的錢包（加上 uid 自己的）、莊家 → 補完過期的 → fn → 寫回。fn({ t, ctx, now }) 回傳 { ok, ... }。
// 不 ok 也會把「補完過期的」寫回去（時間早就過了）；fn 說 write: false 而且沒有補完什麼就不寫
async function tableTxn(pid, uid, opts, fn) {
  const t0 = now(), day = taipeiDay(t0), secret = await twSecret(); // 祕密種子：旅客答不答應、說什麼都用它（玩家算不出來）
  setRng(cryptoRng);
  try {
    const out = await db().runTransaction(async tx => {
      const ts = await tx.get(tableRef(pid));
      if (!ts.exists && !opts.create) throw bad("這桌已經收了");
      const t = ts.exists ? parse(ts) : casHNew({ pid, lv: opts.lv, ed: opts.ed, now: t0 });
      const sig = ts.exists ? casHSig(t) : "";
      const ids = t.order.filter(id => !(t.seats[id] && t.seats[id].npc)); // 旅客 NPC 沒有錢包
      const had = casYield(t).map(q => q.uid); // 排隊等旅客讓位的館友：錢包也要讀寫，畫面也要送（剛取消的那位也是）
      for (const id of had) if (!ids.includes(id)) ids.push(id);
      if (uid && !ids.includes(uid)) ids.push(uid);
      const [hs, ...ws] = await Promise.all([tx.get(houseRef()), ...ids.map(id => tx.get(walletRef(id)))]);
      const wallets = {};
      ids.forEach((id, i) => { wallets[id] = casWalletFix(parse(ws[i]), day); });
      const { house } = casHouseFix(parse(hs), day);
      const ctx = { wallets, house, day, hlog: [], secret, npcList: NPC_LIST, counters: npcCounters(house.npcc) };
      const pre = opts.first ? opts.first(t, t0) : false; // 不等了、離桌、回報還在等：要在時間往前走之前記下，不然剛好換手會先扣錢坐下
      const moved = casHAdvance(t, ctx, t0);
      const r = fn({ t, ctx, now: t0 }) || { ok: true };
      if (r.write === false && !pre && !moved && !ctx.hlog.length && ts.exists) return Object.assign({}, r, { t, ctx });
      // 安靜的動作（決定 0272）：版本號、最後動作時間不動，別人的錢包也不寫，看資料看不出有人用過。同一次交易時間有往下走就照平常寫
      if (r.quiet && !pre && !moved && !ctx.hlog.length) {
        t.q = Object.assign({}, t.q, { [uid]: ((t.q || {})[uid] || 0) + 1 }); // 每個人各算各的，別人看不到
        put(tx, tableRef(pid), t); put(tx, walletRef(uid), wallets[uid]);
        return Object.assign({}, r, { t, ctx, wrote: true, only: uid });
      }
      t.rev = (t.rev || 0) + 1; t.at = t0;
      put(tx, tableRef(pid), t); put(tx, houseRef(), house);
      for (const id of ids) put(tx, walletRef(id), wallets[id]);
      for (const h of ctx.hlog) tx.set(db().collection("casinoHoldemLog").doc(), Object.assign({ day, updatedAt: FieldValue.serverTimestamp() }, h));
      return Object.assign({}, r, { t, ctx, wrote: true, had, seatsChanged: casHSig(t) !== sig });
    });
    if (out.seatsChanged) await publishTable(pid, out.t).catch(e => console.error("德州開著的桌沒寫成", pid, e)); // 這張表寫不成不能擋打牌
    return out;
  } finally { setRng(null); }
}
// 全館看得到的那張表（holdemTables/{pid}）：隱身的館友不列。晚到的舊版不蓋新的；寫完再看一次桌子，收掉了就刪、座位又變了就照新的再寫
const tableView = pid => rtdb().ref(`holdemTables/${pid}`);
async function publishTable(pid, t) {
  for (let i = 0; i < 3; i++) {
    const humans = t.order.filter(id => !(t.seats[id] && t.seats[id].npc));
    const hidden = new Set((await Promise.all(humans.map(async id => { const m = await memberOf(id); return m && m.invisible ? id : null; }))).filter(Boolean));
    const view = casHPublic(t, hidden), r = t.rev || 0;
    await tableView(pid).transaction(cur => (casHTableStale(cur, r) ? undefined : view ? Object.assign({ r }, view) : null));
    const latest = parse(await tableRef(pid).get()), next = casHTableAfter(latest, t);
    if (next === "remove") await tableView(pid).remove();
    if (next !== "again") return;
    t = latest;
  }
}
const viewFor = (t, uid, ctx) => Object.assign(casHView(t, uid, now(), ctx), casHJoinView(t, uid, now()), { chips: ctx.wallets[uid] ? ctx.wallets[uid].chips : undefined });
npcMovePoke.holdem = async pid => { const r = await tableTxn(pid, null, {}, () => ({ ok: true, write: false })); if (r.wrote) await publish(r.t, r.ctx, r.had); return npcMvTouch(r.ctx.house, now(), pid, "holdem"); };
// 給每個人看的樣子。兩步差很近時，晚到的舊版不能蓋掉新的
async function publish(t, ctx, had = [], skip = null, only = null) {
  const r = t.rev || 0, ids = only ? [only] : [...new Set([...t.order, ...casYield(t).map(q => q.uid), ...(had || [])])];
  await Promise.all(ids.filter(id => id !== skip && !(t.seats[id] && (t.seats[id].leaving || t.seats[id].npc))).map(id => { const q = (t.q || {})[id] || 0; return rtdb().ref(viewPath(t.pid, id)).transaction(cur => (casHViewStale(cur, r, q) ? undefined : { r, ...(q ? { q } : {}), j: JSON.stringify(viewFor(t, id, ctx)) })); }));
}
async function inParty(pid, uid) {
  const p = fixParty((await rtdb().ref(`parties/${pid}`).get()).val());
  if (!p || p.kind !== "holdem" || !p.members[uid]) throw bad("你不在這桌的隊伍裡");
  return p;
}
// 開幕送的道具（決定 0272）：第一次進德州自動給，每個帳號一次。回傳要併進結果的欄位
function gift(ctx, uid) {
  const got = NUM.casino.holdem.items.on && ctx.wallets[uid] ? hiGift(ctx.wallets[uid]) : null;
  return got ? { gift: got, write: true } : {};
}
const answer = (r, uid) => Object.assign({ ok: r.ok !== false, view: viewFor(r.t, uid, r.ctx) }, r.gift ? { gift: r.gift } : {}, r.ok === false ? { reason: r.reason, ...(r.stale ? { stale: true } : {}) } : {}, r.who ? { who: r.who } : {}, r.off ? { off: r.off } : {}, r.ask || (r.askOff != null ? { askOff: r.askOff } : {}), r.invite ? { invite: r.invite } : {});

// ---------- 離座的掛鉤（functions/coop/party.js 的 leaveParty 叫） ----------
partyHooks.beforeLeave.push(async (pid, uid) => {
  const p = fixParty((await rtdb().ref(`parties/${pid}`).get()).val());
  if (!p || p.kind !== "holdem") return;
  await rtdb().ref(viewPath(pid, uid)).remove().catch(() => {});
  try {
    const r = await tableTxn(pid, uid, { first: t => casYieldOff(t, uid) }, ({ t, ctx, now: t0 }) => casHLeave(t, uid, ctx, t0));
    await publish(r.t, r.ctx, r.had, uid);
  } catch (e) { if (!(e instanceof HttpsError)) console.error("德州離座出錯", e); } // 這桌已經收了：照樣離開隊伍
});
// 隊伍解散：還在桌上的籌碼都退回錢包再收桌（不能讓籌碼跟著桌子消失）
async function closeTable(pid) {
  try {
    const t0 = now(), day = taipeiDay(t0);
    await db().runTransaction(async tx => {
      const ts = await tx.get(tableRef(pid));
      if (!ts.exists) return;
      const t = parse(ts), ids = t.order.filter(id => !(t.seats[id] && t.seats[id].npc));
      const [hs, ...ws] = await Promise.all([tx.get(houseRef()), ...ids.map(id => tx.get(walletRef(id)))]);
      const wallets = {}; ids.forEach((id, i) => { wallets[id] = casWalletFix(parse(ws[i]), day); });
      await twSecret();
      const { house } = casHouseFix(parse(hs), day), ctx = { wallets, house, day, hlog: [], npcList: NPC_LIST };
      setRng(cryptoRng);
      try { casHClose(t, ctx, t0); } finally { setRng(null); }
      for (const id of ids) put(tx, walletRef(id), wallets[id]);
      put(tx, houseRef(), house);
      for (const h of ctx.hlog) tx.set(db().collection("casinoHoldemLog").doc(), Object.assign({ day, updatedAt: FieldValue.serverTimestamp() }, h));
      tx.delete(tableRef(pid));
    });
  } catch (e) { console.error("德州收桌退籌碼出錯", pid, e); throw e; } // 退不回去就不要刪桌（下次再試）
  await rtdb().ref(`holdemView/${pid}`).remove().catch(() => {});
  await rtdb().ref(`holdemTables/${pid}`).remove().catch(() => {});
}
partyHooks.closed.push(async pid => { if ((await tableRef(pid).get()).exists) await closeTable(pid); });

// 開壹桌。回 null ＝開到壹半，這桌被自己上壹次的「離桌」收掉了（離桌還沒處理完就再開，會接到舊的那桌；12-24）：籌碼退回去，再開壹次就是新的桌
async function openTable(me, d) {
  let pid;
  const led = await ledParty(me.uid, "holdem");
  if (led) pid = led.pid;
  else {
    await leaveCurrent(me.uid, me.nick);
    pid = newId();
    await rtdb().ref(`parties/${pid}`).set(newParty({ pid, kind: "holdem", leader: me.uid, leaderNick: me.nick, now: now() }));
    await rtdb().ref(`partyOf/${me.uid}`).set(pid);
  }
  const r = await tableTxn(pid, me.uid, { create: true, lv: d.lv, ed: d.ed }, ({ t, ctx, now: t0 }) => {
    const old = casHOldPage(t, d.god);
    if (old) return { ok: false, write: false, reason: old };
    const s = casHBuyin(t, me.uid, me.nick, d.buy, ctx.wallets[me.uid], ctx, t0);
    if (s.ok) Object.assign(s, gift(ctx, me.uid)); // 要在發牌前給：第一手就能用
    if (s.ok && t.phase === "wait") casHStart(t, ctx, t0);
    return s;
  });
  const [p, at] = (await Promise.all([rtdb().ref(`parties/${pid}`).get(), rtdb().ref(`partyOf/${me.uid}`).get()])).map(x => x.val());
  if (!p || !(p.members || {})[me.uid] || at !== pid) { await unseat(pid, me.uid, !p); return null; }
  if (!r.ok) { if (!led) { await rtdb().ref(`parties/${pid}`).remove().catch(() => {}); await rtdb().ref(`partyOf/${me.uid}`).remove().catch(() => {}); } throw bad(r.reason); }
  await publish(r.t, r.ctx, r.had);
  return Object.assign({ pid }, answer(r, me.uid));
}
// 人已經不在這桌的隊伍裡，籌碼卻還在桌上：退回錢包。隊伍整個不在了就收桌
async function unseat(pid, uid, all) {
  if (all) { if ((await tableRef(pid).get()).exists) await closeTable(pid); return; }
  const r = await tableTxn(pid, uid, { first: t => casYieldOff(t, uid) }, ({ t, ctx, now: t0 }) => casHLeave(t, uid, ctx, t0));
  await publish(r.t, r.ctx, r.had, uid);
  await rtdb().ref(viewPath(pid, uid)).remove().catch(() => {});
}

// ---------- 要求加入（決定 0267）：問的人還不在隊伍裡，所以不走下面的 inParty ----------
const askRef = uid => rtdb().ref(`holdemAsk/${uid}`); // 他現在在問哪一桌（一次只能問一桌）。只有伺服器碰得到
// 那一筆還指著這桌就收走。回傳有沒有收到（取消和答應搶同一筆，只有一邊收得到）
async function takeAsk(uid, pid) {
  let had = false;
  const x = await askRef(uid).transaction(cur => { had = casHAskIs(cur, pid); return cur === null || had ? null : undefined; });
  return had && x.committed;
}
// 他在別的桌子的樣子：busy＝打到一半不能走；seat＝還坐著，要他同意才移。德州、21 點都看
async function seatedElsewhere(uid, pid) {
  const at = (await rtdb().ref(`partyOf/${uid}`).get()).val();
  if (!at || at === pid) return null;
  const p = fixParty((await rtdb().ref(`parties/${at}`).get()).val());
  if (!p || !p.members[uid]) return null;
  if (p.phase !== "lobby") return { busy: "你正在別的地方玩到一半。" };
  if (p.kind === "table") {
    const t = parse(await db().doc(`casinoTables/${at}`).get()), s = t && t.seats[uid];
    if (!s) return null;
    if (t.phase === "play") return { busy: "你在 21 點這一局還沒打完。" };
    return { seat: "你還坐在 21 點桌上，答應了會先離開那桌。" };
  }
  if (p.kind !== "holdem") return null;
  const t = parse(await tableRef(at).get()), s = t && t.seats[uid];
  if (!s) return null;
  if (t.phase === "play" && s.st !== "idle") return { busy: "你在別桌這手還沒打完。" };
  return s.stack + s.put > 0 ? { seat: `你在別桌還有 ${(s.stack + s.put).toLocaleString("en-US")}，答應了會先退回錢包、離開那桌。` } : null;
}
const humansOnline = async t => (await Promise.all(t.order.filter(id => t.seats[id] && !t.seats[id].npc).map(statusOf))).some(st => st && st.state !== "offline");
// 問的人每隔一陣子再送一次（畫面做）：同一支，until 不變
async function joinAsk(me, pid, leave, god) {
  const t = parse(await tableRef(pid).get()), t0 = now();
  if (casHTableGone(t, !!t && await humansOnline(t))) { await tableView(pid).remove(); return { ok: false, reason: "這桌已經收了。" }; }
  if ((await rtdb().ref(`partyOf/${me.uid}`).get()).val() === pid) return { ok: false, reason: "你已經在這桌了。" };
  const old = casHOldPage(t, god);
  if (old) return { ok: false, reason: old };
  const other = await seatedElsewhere(me.uid, pid);
  if (other && other.busy) return { ok: false, reason: other.busy };
  if (other && !leave) return { ok: false, needLeave: true, reason: other.seat };
  const claim = await askRef(me.uid).transaction(cur => (casHAskBusy(cur, pid, t0) ? undefined : casHAskClaim(cur, pid, t0)));
  if (!claim.committed) return { ok: false, reason: "你正在問另一桌，先取消那一邊。" };
  const chips = casWalletFix(parse(await walletRef(me.uid).get()), taipeiDay(t0)).chips;
  let r;
  try {
    r = await tableTxn(pid, me.uid, {}, ({ t, now: t1 }) => {
      const x = casHJoinAsk(t, me.uid, me.nick, chips, t1, leave, claim.snapshot.val().until);
      if (!x.ok && t.join && t.join.uid === me.uid) { delete t.join; x.write = true; } // 重送沒過：上一筆也收掉，不然等於同時問兩桌
      return x;
    });
  } catch (e) { await takeAsk(me.uid, pid); throw e; }
  if (r.wrote) await publish(r.t, r.ctx, r.had);
  if (r.ok === false) { await takeAsk(me.uid, pid); return { ok: false, reason: r.reason }; }
  return { ok: true, until: r.until };
}
async function joinCancel(me, pid) {
  const had = await takeAsk(me.uid, pid);
  const reply = casHCancelReply(had, !had && (await rtdb().ref(`partyOf/${me.uid}`).get()).val() === pid);
  if (!(await tableRef(pid).get()).exists) return reply;
  const r = await tableTxn(pid, me.uid, {}, ({ t, now: t1 }) => casHJoinCancel(t, me.uid, t1));
  if (r.wrote) await publish(r.t, r.ctx, r.had);
  return reply;
}
// 改了隱身：坐著的那一桌重寫公開表（自己一個人的桌子不會有別的事讓它重寫）
async function republish(me) {
  const pid = (await rtdb().ref(`partyOf/${me.uid}`).get()).val();
  const t = pid ? parse(await tableRef(pid).get()) : null;
  if (t && t.seats[me.uid]) await publishTable(pid, t);
  return { ok: true };
}
// 自己開桌了：先前在問的那一桌作廢
async function dropAsk(me) {
  const a = (await askRef(me.uid).get()).val();
  if (a && a.pid) await joinCancel(me, a.pid).catch(e => console.error("德州收掉要求加入出錯", e));
}
async function joinAnswer(me, pid, uid, yes) {
  const r = await tableTxn(pid, me.uid, {}, ({ t, now: t1 }) => casHJoinAnswer(t, me.uid, uid, yes, t1));
  if (r.wrote) await publish(r.t, r.ctx, r.had);
  if (r.ok === false) return answer(r, me.uid);
  const m = await memberOf(me.uid), by = m && m.invisible ? {} : { by: me.nick }; // 隱身的回答不帶名字
  const tell = (ok, reason) => inbox(uid, Object.assign({ t: "holdemJoin", pid, ok }, by, reason ? { reason } : {}));
  if (!r.yes) { if (await takeAsk(uid, pid)) await tell(false, r.full ? "那桌剛剛坐滿了。" : null); return answer(r, me.uid); }
  const why = await seat(uid, r.asker, pid);
  if (why !== false) await tell(!why, why);
  return Object.assign(answer(r, me.uid), why ? { reason: why } : {});
}
// 答應以後：問的人離開原本的隊伍、加進這一隊（跟接受邀請同一套）。回傳 null 成了、字串＝沒成的原因、false＝他取消了
async function seat(uid, asker, pid) {
  const m = await memberOf(uid);
  const st = await statusOf(uid);
  const p = fixParty((await rtdb().ref(`parties/${pid}`).get()).val());
  let why = null;
  if (!m) why = "找不到這位館友。";
  else if (!m.invisible && (!st || st.state === "offline")) why = "他已經離線了。";
  else if (!p || p.kind !== "holdem") why = "那桌已經收了。";
  else why = casHJoinMoveNo(await seatedElsewhere(uid, pid), asker.leave, Math.min(Object.keys(p.members).length, PARTY.maxMembers.holdem), !!p.members[uid]);
  if (!(await takeAsk(uid, pid))) return false; // 動手前最後一步：他還在等這桌嗎
  if (why) return why;
  if (!p.members[uid]) {
    await leaveCurrent(uid, asker.nick);
    try { await changeParty(pid, x => partyJoin(x, uid, asker.nick, now())); } catch (e) { if (e instanceof HttpsError) return e.message; throw e; }
  }
  await rtdb().ref(`partyOf/${uid}`).set(pid);
  return null;
}

// ---------- Function ----------
export const casinoHoldem = onCall(async req => {
  const me = await needMember(req);
  const d = req.data || {};
  const { act } = d;
  if (!NUM.casino.holdem.on) throw bad("德州撲克現在不開。");
  // 開壹桌：d.lv ＝盲注級距（0～2）、d.buy ＝買入。已經當隊長的那桌就用那桌
  if (act === "open") {
    await dropAsk(me);
    for (let n = 0; n < 2; n++) { const r = await openTable(me, d); if (r) return r; }
    throw bad("上壹桌還在收，等幾秒再按壹次「坐下開桌」。");
  }
  if (act === "republish") return republish(me);
  // 地下寶箱多給的道具：不用牌桌。一天最多幾次（NUM），伺服器用祕密種子骰；沒有賭場錢包的不給也不建
  if (act === "chest") return chestItem(me.uid, d.box);
  if (act === "tune") return tuneSet(me.uid, String(d.id || "")); // 賭神版的出場曲（決定 0274）：只改自己的錢包，不用牌桌
  const pid = d.pid;
  if (typeof pid !== "string" || !pid) throw new HttpsError("invalid-argument", "少了牌桌的號碼");
  if (act === "joinAsk") return joinAsk(me, pid, d.leave === true, d.god);
  if (act === "joinCancel") return joinCancel(me, pid);
  try { await inParty(pid, me.uid); } catch (e) {
    if (!(e instanceof HttpsError)) throw e;
    await rtdb().ref(viewPath(pid, me.uid)).remove().catch(() => {});
    if (!fixParty((await rtdb().ref(`parties/${pid}`).get()).val())) await closeTable(pid).catch(() => {}); // 隊伍整個不在了：退籌碼、收桌
    return { ok: false, gone: true, reason: "那桌已經收了" };
  }
  if (act === "joinAnswer") return joinAnswer(me, pid, String(d.uid || ""), d.yes === true);
  let r;
  switch (act) {
    // 入座、補籌碼（被邀請接受之後、重新整理、斷線回來、輸光了再買都走這裡）。d.buy ＝買入；d.buy 沒給＝只是拿畫面，不入座
    case "buyin": r = await tableTxn(pid, me.uid, { create: true }, ({ t, ctx, now: t0 }) => {
      const old = casHOldPage(t, d.god);
      if (old) return { ok: false, write: false, reason: old };
      if (d.buy == null) return Object.assign({ ok: true, write: false }, gift(ctx, me.uid)); // 沒說帶多少＝只是來看畫面。以前只有坐著的才這樣，剛接受邀請的人一進來就跳紅字「買入要壹個整數。」（12-24）
      const s = casHBuyin(t, me.uid, me.nick, d.buy, ctx.wallets[me.uid], ctx, t0);
      if (s.ok) Object.assign(s, gift(ctx, me.uid));
      if (s.ok && t.phase === "wait") casHStart(t, ctx, t0);
      return s;
    }); break;
    // 滿桌時在等旅客讓位（決定 0246，shared/casino/seat_yield.js）：unwait ＝ 不等了
    case "stillWait": r = await tableTxn(pid, me.uid, { first: (t, t0) => casHStillWait(t, me.uid, t0).write !== false }, () => ({ ok: true, write: false })); break;
    case "unwait": r = await tableTxn(pid, me.uid, { first: t => casYieldOff(t, me.uid) }, () => ({ ok: true, write: false })); break;
    case "act": r = await tableTxn(pid, me.uid, {}, ({ t, ctx, now: t0 }) => casHAct(t, me.uid, String(d.a || ""), d.to, ctx, t0, d.at)); break;
    // 邀請旅客 NPC（決定 0150 補充二）：npcWho ＝ 現在邀得動誰（只讀）；npcInvite ＝ 邀 d.npc 坐下（答應了他就坐進這桌；被拒絕他的拒絕台詞在 invite.line，要不要等才能再邀看 npcCasCool：三位常客不用）
    case "npcWho": r = await tableTxn(pid, me.uid, {}, ({ t, ctx, now: t0 }) => ({ ok: true, write: false, who: casHNpcWho(ctx, t0, me.uid, t), off: casHNpcOff(ctx, t0, me.uid, t), ask: casAskInfo(ctx, me.uid) })); break;
    // 旅客自己走過來問「可以坐嗎？」（決定 0241，shared/casino/seat_ask.js）：npcAsk ＝ 回答他（d.yes 好，請坐）；npcAskOff ＝ 今天先不要有人來問（d.off false 又可以來問）
    case "npcAsk": r = await tableTxn(pid, me.uid, {}, ({ t, ctx, now: t0 }) => casHAskAnswer(t, ctx, me.uid, String(d.npc || ""), d.yes === true, t0)); break;
    case "npcAskOff": r = await tableTxn(pid, me.uid, {}, ({ t, ctx }) => casAskOff(t, ctx.wallets[me.uid], ctx.day, d.off !== false)); break;
    case "npcCancel": r = await tableTxn(pid, me.uid, {}, ({ t, ctx, now: t0 }) => casHNpcCancel(t, ctx, me.uid, String(d.npc || ""), t0)); break;
    case "npcInvite": r = await tableTxn(pid, me.uid, {}, ({ t, ctx, now: t0 }) => { const x = casHNpcInvite(t, ctx, me.uid, String(d.npc || ""), t0); return x.ok ? Object.assign({}, x, { invite: { accepted: x.accepted, name: x.name, line: x.line, brought: x.brought, coming: x.coming } }) : Object.assign({ write: false }, x); }); break;
    // 賭神版道具（決定 0272）：欄位看 shared/casino/holdem.js 的 casHItem。跟著這桌原本的交易寫，不另外讀寫
    case "item": r = await tableTxn(pid, me.uid, {}, ({ t, ctx, now: t0 }) => casHItem(t, me.uid, d, ctx, t0)); break;
    case "giftSeen": r = await tableTxn(pid, me.uid, {}, ({ t, ctx }) => casHGiftSeen(t, me.uid, ctx)); break;
    case "tick": r = await tableTxn(pid, me.uid, {}, () => ({ ok: true, write: false })); break;
    default: throw new HttpsError("invalid-argument", "不認得的動作");
  }
  if (r.wrote) await publish(r.t, r.ctx, r.had, null, r.only);
  await npcMoveSettle(npcMvTouch(r.ctx.house, now(), pid, "holdem").concat(r.ctx.mvAlso || []), { pid, g: "holdem" });
  return answer(r, me.uid);
});
