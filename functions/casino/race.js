import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// ================================================================
//  佩佩賽跑的伺服器（決定 0265）：規則在 shared/casino/race_room.js，這個檔只管讀寫。全館同一個時間只有一場，不走組隊。放哪裡：
//    Firestore casinoRace/main           那一場完整的狀態（加油、丟的東西、注、結果、旅客），只有 Functions 碰得到
//    Realtime Database raceView/now      大家看的同一份（r：第幾版，j：JSON 字串），館友讀得到
//    Realtime Database raceView/u/{uid}  自己的一份（同樣的格式），只有他自己讀得到
//    casinoWallets/{uid}                 錢包；丟抱枕同一個交易改存檔 saves/{uid}
//  每一步：交易裡讀狀態、莊家、有注有加油的人和正在看的人的錢包（丟抱枕、看的人還要存檔）→ casRaceRoomStep → 一起寫回。
//  沒有事要做的 tick 不進交易（看 raceTick）。
//  沒有排程：有開著畫面的人叫 tick 推進；沒人叫，下一個人碰到、或日報以前（raceSettleStale）把舊的結掉。
// ================================================================
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { casRaceBehind, casRaceIdle, casRacePubSkip, casRaceRoomAdvance, casRaceRoomMine, casRaceRoomNew, casRaceRoomStep, casRaceRoomView, casRaceTwice, casRaceUids, casRaceWatching } from "../shared/casino/race_room.js";
import { casRaceAt } from "../shared/casino/race.js";
import { casCfMark, casCfStart } from "../shared/casino/cashflow.js";
import { casHouseFix, casWalletFix } from "../shared/casino/wallet.js";
import { casWkSync } from "../shared/casino/week.js";
import { NPC_LIST } from "../shared/npc_list_data.js";
import { npcCounters } from "../shared/npc/core.js";
import { NUM } from "../shared/core/config.js";
import { setRng, taipeiDay } from "../shared/core/logic.js";
import { twSecret } from "../stock/tw.js";
import { bad, inbox, needMember, now, rtdb } from "../coop/party.js";
import { cryptoRng, wkDefOf } from "./core.js";

const db = () => getFirestore();
const raceRef = () => db().doc("casinoRace/main");
const walletRef = uid => db().doc(`casinoWallets/${uid}`);
const houseRef = () => db().doc("casinoHouse/main");
const saveRef = uid => db().doc(`saves/${uid}`);
const parse = s => (s.exists ? JSON.parse(s.data().data) : null);
const put = (tx, ref, obj) => tx.set(ref, { data: JSON.stringify(obj), updatedAt: FieldValue.serverTimestamp() });
const ACTS = ["look", "tick", "leave", "cheer", "throw", "bet", "npcWho", "npcInvite"];

// 一個交易。me＝動作的人（沒有＝只結舊的）；d＝畫面送的
async function raceTxn(me, d) {
  const secret = await twSecret(); // 祕密種子：旅客答不答應、自己來誰都用它
  setRng(cryptoRng);
  try {
    return await db().runTransaction(async tx => {
      const rs = await tx.get(raceRef()), state = rs.exists ? parse(rs) : casRaceRoomNew();
      const t0 = now(), day = taipeiDay(t0); // 讀到狀態以後才拿時間：排隊等過、重試都要重看
      if (!me && (state.settled || state.race === casRaceAt(t0).race)) return null;
      const ids = [...new Set([...casRaceUids(state), ...casRaceWatching(state, t0), ...(me ? [me.uid] : [])])];
      const [hs, ss, ...ws] = await Promise.all([tx.get(houseRef()), me && (d.act === "look" || d.act === "throw") ? tx.get(saveRef(me.uid)) : null, ...ids.map(id => tx.get(walletRef(id)))]);
      const wallets = {};
      ids.forEach((id, i) => { wallets[id] = casWalletFix(parse(ws[i]), day); casCfStart(wallets[id], day, t0); });
      const { house } = casHouseFix(parse(hs), day);
      const S = ss && ss.exists ? parse(ss) : null, P = S && S.profiles && S.profiles.challenge ? S.profiles.challenge : null;
      const ctx = { wallets, house, day, secret, npcList: NPC_LIST, counters: npcCounters(house.npcc), rnd: cryptoRng, save: P, saveDirty: false };
      // 沒有變化就不寫：大家同一秒一起 tick，不能每個人都寫一次
      const before = { state: JSON.stringify(state), house: JSON.stringify(house), wallets: Object.fromEntries(ids.map(id => [id, JSON.stringify(wallets[id])])) };
      let r = { ok: true };
      if (me) r = casRaceRoomStep(state, ctx, me.uid, me.nick, d, t0);
      else casRaceRoomAdvance(state, ctx, t0);
      for (const id of ids) {
        casCfMark(wallets[id], "race", day, t0); casWkSync(wallets[id], wkDefOf(wallets[id]), day);
        if (JSON.stringify(wallets[id]) !== before.wallets[id]) put(tx, walletRef(id), wallets[id]);
      }
      const changed = JSON.stringify(state) !== before.state;
      if (changed) { state.rev = (state.rev || 0) + 1; put(tx, raceRef(), state); }
      if (JSON.stringify(house) !== before.house) put(tx, houseRef(), house);
      let rev = null;
      if (ctx.saveDirty && ss && ss.exists) { rev = ss.data().rev + 1; tx.set(saveRef(me.uid), { data: JSON.stringify(S), rev, updatedAt: FieldValue.serverTimestamp() }); }
      const view = casRaceRoomView(state, house, day, t0);
      const mine = Object.fromEntries(ids.map(id => [id, casRaceRoomMine(state, house, day, id, wallets[id], me && id === me.uid ? P : null, t0)]));
      return { r, view, mine, rev, behind: casRaceBehind(state, t0), chips: me ? wallets[me.uid].chips : undefined };
    });
  } finally { setRng(null); }
}
// 大家同壹刻催下壹段時不要都進交易搶同壹份（會等鎖等到逾時）：
//   沒有要做的事（casRaceIdle）就只讀、不進交易、不寫；同壹台伺服器上同時來的催，只有第壹個進交易，其餘等它做完再看。
let ticking = null;
async function raceRead(me) {
  const rs = await raceRef().get();
  if (!rs.exists) return null;
  const state = parse(rs), t0 = now(), day = taipeiDay(t0);
  if (!casRaceIdle(state, me.uid, me.nick, t0)) return null;
  const [hs, ws, cur] = await Promise.all([houseRef().get(), walletRef(me.uid).get(), rtdb().ref("raceView/now/r").get()]);
  const { house } = casHouseFix(parse(hs), day), wallet = casWalletFix(parse(ws), day);
  const view = casRaceRoomView(state, house, day, t0), mine = casRaceRoomMine(state, house, day, me.uid, wallet, null, t0);
  // 上壹次沒推成功的，這裡補上
  return { r: { ok: true }, view, mine: { [me.uid]: mine }, behind: (cur.val() || 0) >= view.r, chips: wallet.chips };
}
async function raceTick(me, run) {
  const first = await raceRead(me);
  if (first) return first;
  if (ticking) { await ticking.catch(() => {}); const after = await raceRead(me); if (after) return after; }
  const p = run();
  ticking = p;
  try { return await p; } finally { if (ticking === p) ticking = null; }
}
// 給畫面的兩份。晚到的舊版不蓋掉新的，一樣的不重寫；別人的那一份沒帶抱枕清單，留著原本的。
// 沒改到狀態也叫這支：上一次沒推成功的，下一個人 tick 就補上
async function publish(out) {
  const r = out.view.r;
  await Promise.all([
    rtdb().ref("raceView/now").transaction(cur => (casRacePubSkip(cur, out.view) ? undefined : { r, j: JSON.stringify(out.view) })),
    ...Object.entries(out.mine).map(([uid, mine]) => rtdb().ref(`raceView/u/${uid}`).transaction(cur => {
      if (cur && cur.r > r) return undefined;
      const old = !mine.pillows && cur ? JSON.parse(cur.j).pillows : null;
      const j = JSON.stringify(old ? Object.assign({ pillows: old }, mine) : mine);
      return cur && cur.r === r && cur.j === j ? undefined : { r, j };
    })),
  ]);
}
// 沒有人在看、上一場還沒結算的：結掉（日報對帳以前叫）
export async function raceSettleStale() {
  const out = await raceTxn(null, {});
  if (out && !out.behind) await publish(out);
}

export const casinoRace = onCall(async req => {
  const me = await needMember(req);
  const d = req.data || {};
  if (!NUM.casino.race.on) throw bad("賽馬還沒開。");
  if (!ACTS.includes(d.act)) throw new HttpsError("invalid-argument", "不認得的動作");
  const nonce = typeof d.nonce === "string" && d.nonce;
  const txn = () => casRaceTwice(() => raceTxn(me, d), nonce, e => e instanceof HttpsError);
  const out = await (d.act === "tick" ? raceTick(me, txn) : txn());
  // 事情已經做完了：推畫面、寄通知失敗只記下來，照樣回結果（下一個人 tick 會補推）
  const quiet = e => console.error("佩佩賽跑推畫面或通知出錯", e);
  if (!out.behind) await publish(out).catch(quiet);
  if (out.rev) await inbox(me.uid, { t: "save_changed", rev: out.rev, why: "casino" }).catch(quiet);
  const { again, ...r } = out.r;
  return Object.assign({ chips: out.chips }, r);
});
