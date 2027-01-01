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
import { casRaceBehind, casRaceIdle, casRaceLags, casRacePubSkip, casRaceRoomAdvance, casRaceRoomMine, casRaceRoomNew, casRaceRoomLight, casRaceRoomStep, casRaceAllReady, casRaceAt, RACE_LIGHT, casRaceRoomView, casRaceLockTake, casRaceNeed, casRaceTurn, casRaceTwice, casRaceUids, casRaceWatching } from "../shared/casino/race_room.js";
import { npcMvTouch } from "../shared/casino/npc_move.js";
import { npcMovePoke, npcMoveSettle } from "./npc_moves.js";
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
const ACTS = ["look", "tick", "leave", "cheer", "throw", "yell", "ready", "bet", "npcWho", "npcInvite", "npcCancel"];

// 一個交易。me＝動作的人（沒有＝只結舊的）；d＝畫面送的
async function raceTxn(me, d) {
  const secret = await twSecret(); // 祕密種子：旅客答不答應、自己來誰都用它
  setRng(cryptoRng);
  try {
    return await db().runTransaction(async tx => {
      const rs = await tx.get(raceRef()), state = rs.exists ? parse(rs) : casRaceRoomNew();
      const t0 = now(), day = taipeiDay(t0); // 讀到狀態以後才拿時間：排隊等過、重試都要重看
      if (!me && !(d && d.poke) && (state.settled || state.race === casRaceAt(state, t0).race)) return null; // poke：別桌推過來的（邀別桌的旅客），照樣往前走一步
      const ids = casRaceNeed(state, me && me.uid, me && d.act, t0); // 只鎖用得到的錢包；大家的畫面交易完另外讀
      const [hs, ss, ...ws] = await Promise.all([tx.get(houseRef()), me && d.act === "throw" ? tx.get(saveRef(me.uid)) : null, ...ids.map(id => tx.get(walletRef(id)))]);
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
      const mv = npcMvTouch(house, t0, "race", "race").concat(ctx.mvAlso || []); // 別桌的旅客：動完以後要推哪幾桌
      return { r, mv, view, state, house, wallets, day, t0, P, rev, behind: casRaceBehind(state, t0) };
    }).then(out => (out ? mineFor(out, me, d) : out));
  } finally { setRng(null); }
}
// 只動場子的動作（RACE_LIGHT）：交易只讀寫場子、只試一次；撞到別人回 null。莊家和自己的錢包交易完才讀，給畫面用
async function raceLight(me, d) {
  let out;
  try {
    out = await db().runTransaction(async tx => {
      const rs = await tx.get(raceRef()), state = rs.exists ? parse(rs) : casRaceRoomNew(), t0 = now();
      const r = casRaceRoomLight(state, me.uid, me.nick, d, t0);
      if (r.ok !== false && !r.again) { state.rev = (state.rev || 0) + 1; put(tx, raceRef(), state); }
      return { r, state, t0 };
    }, { maxAttempts: 1 });
  } catch (e) { if (e.code !== 10) throw e; return null; } // 10＝ABORTED
  const { r, state, t0 } = out, day = taipeiDay(t0);
  if (r.ok === false || r.again) return { r }; // 沒收、重送：沒有新的畫面
  // 已經收了：後面讀不到就不推，下一個人催會推到
  const got = await Promise.all([houseRef().get(), walletRef(me.uid).get()]).catch(quietRead);
  if (!got) return { r };
  await twSecret();
  const { house } = casHouseFix(parse(got[0]), day), w = casWalletFix(parse(got[1]), day);
  casCfStart(w, day, t0);
  return { r, go: casRaceAllReady(state, t0), view: casRaceRoomView(state, house, day, t0), mine: { [me.uid]: casRaceRoomMine(state, house, day, me.uid, w, null, t0) }, rev: null, behind: casRaceBehind(state, t0), lags: casRaceLags(state, t0), chips: w.chips };
}
const quietRead = e => { console.error("佩佩賽跑交易後讀資料出錯", e); return null; };
// 每個人自己那一份：交易完才讀其他人的錢包（不鎖、不寫）
async function mineFor({ state, house, wallets, day, t0, P, ...out }, me, d) {
  const ids = [...new Set([...casRaceUids(state), ...casRaceWatching(state, t0), ...(me ? [me.uid] : [])])], rest = ids.filter(id => !wallets[id]);
  // 交易已經做完了：這裡讀不到的那一位就不推他那份，不能讓動作的人收到錯誤（「存檔變了」的通知也要照寄）
  const [ws, ss] = await Promise.all([Promise.all(rest.map(id => walletRef(id).get().catch(quietRead))), me && d.act === "look" ? saveRef(me.uid).get().catch(quietRead) : null]);
  rest.forEach((id, i) => { if (ws[i]) { wallets[id] = casWalletFix(parse(ws[i]), day); casCfStart(wallets[id], day, t0); } });
  const S = ss && ss.exists ? parse(ss) : null, own = P || (S && S.profiles && S.profiles.challenge) || null;
  const mine = Object.fromEntries(ids.filter(id => wallets[id]).map(id => [id, casRaceRoomMine(state, house, day, id, wallets[id], me && id === me.uid ? own : null, t0)]));
  return Object.assign(out, { mine, chips: me && wallets[me.uid] ? wallets[me.uid].chips : undefined });
}
// 一次只讓一個改場子（casRaceTurn）：好幾個人同時叫都進交易會互相等鎖。沒有要做的催（casRaceIdle）只讀、不進交易、不寫。
const LOCK = "raceView/lock", nap = () => new Promise(res => setTimeout(res, 100 + Math.random() * 150));
function raceTurn(me, d, run, waitMs) {
  const id = `${now()}-${Math.random().toString(36).slice(2, 10)}`, lock = () => rtdb().ref(LOCK);
  return casRaceTurn({
    idle: waitMs ? async () => null : () => raceRead(me), run, now, sleep: nap,
    take: async () => { const x = await lock().transaction(cur => casRaceLockTake(cur, id, now())); return x.committed && !!x.snapshot.val() && x.snapshot.val().id === id; },
    free: () => lock().transaction(cur => (!cur || cur.id === id ? null : undefined)),
  }, !me || (d.act !== "tick" && !RACE_LIGHT.includes(d.act)), waitMs);
}
async function raceRead(me) {
  const rs = await raceRef().get();
  if (!rs.exists) return null;
  const state = parse(rs), t0 = now(), day = taipeiDay(t0);
  if (!casRaceIdle(state, me.uid, me.nick, t0)) return null;
  const rev = path => rtdb().ref(path).get().then(x => x.val() || 0, () => 0); // 讀不到當成沒推過
  const [hs, ws, pub, own] = await Promise.all([houseRef().get(), walletRef(me.uid).get(), rev("raceView/now/r"), rev(`raceView/u/${me.uid}/r`)]);
  await twSecret();
  const { house } = casHouseFix(parse(hs), day), wallet = casWalletFix(parse(ws), day);
  const view = casRaceRoomView(state, house, day, t0), mine = casRaceRoomMine(state, house, day, me.uid, wallet, null, t0);
  // 公開那份或自己那份上壹次沒推成功的，這裡補上
  return { r: { ok: true }, view, mine: { [me.uid]: mine }, behind: casRaceBehind(state, t0) || (pub >= view.r && own >= view.r), chips: wallet.chips };
}
// 給畫面的兩份。晚到的舊版不蓋掉新的，一樣的不重寫；別人的那一份沒帶抱枕清單，留著原本的。
// 沒改到狀態也叫這支：上一次沒推成功的，下一個人 tick 就補上
async function publish(out) {
  const r = out.view.r;
  await Promise.all([
    out.lags ? null : rtdb().ref("raceView/now").transaction(cur => (casRacePubSkip(cur, out.view) ? undefined : { r, j: JSON.stringify(out.view) })),
    ...Object.entries(out.mine).map(([uid, mine]) => rtdb().ref(`raceView/u/${uid}`).transaction(cur => {
      if (cur && cur.r > r) return undefined;
      const old = !mine.pillows && cur ? JSON.parse(cur.j).pillows : null;
      const j = JSON.stringify(old ? Object.assign({ pillows: old }, mine) : mine);
      return cur && cur.r === r && cur.j === j ? undefined : { r, j };
    })),
  ]);
}
// 別的牌桌推過來（npc_moves.js）：往前走一步、寫回、推畫面，回它那邊還要推誰
npcMovePoke.race = async () => {
  const out = await raceTurn(null, {}, () => raceTxn(null, { poke: true }));
  if (!out) return [];
  if (!out.behind) await publish(out);
  return out.mv;
};
// 沒有人在看、上一場還沒結算的：結掉（日報對帳以前叫）
export async function raceSettleStale() {
  const out = await raceTurn(null, {}, () => raceTxn(null, {}));
  if (out && !out.behind) await publish(out);
}

export const casinoRace = onCall(async req => {
  const me = await needMember(req);
  const d = req.data || {};
  if (!NUM.casino.race.on) throw bad("賽馬還沒開。");
  if (!ACTS.includes(d.act)) throw new HttpsError("invalid-argument", "不認得的動作");
  const nonce = typeof d.nonce === "string" && d.nonce;
  const txn = () => casRaceTwice(() => raceTxn(me, d), nonce, e => e instanceof HttpsError);
  const light = RACE_LIGHT.includes(d.act); // 不值得搶：等一下下，輪不到就丟掉
  let out = light ? await raceTurn(me, d, () => raceLight(me, d), 1500) : await raceTurn(me, d, txn);
  if (out && out.go) { // 他是最後一個按好了：接著跑一次完整交易往前走（決定 0306）。輪不到也沒關係，下一個催的人會推
    const tick = { act: "tick" }, next = await raceTurn(me, tick, () => raceTxn(me, tick));
    if (next && next.view) out = Object.assign(next, { r: out.r });
  }
  if (!out) return light ? { ok: true, dropped: true } : { ok: true }; // 催的輪不到：不重試，做完的那一個會推給大家
  if (!out.view) { const { again, ...r } = out.r; return r; } // 喊沒收、重送
  // 事情已經做完了：推畫面、寄通知失敗只記下來，照樣回結果（下一個人 tick 會補推）
  const quiet = e => console.error("佩佩賽跑推畫面或通知出錯", e);
  if (!out.behind) await publish(out).catch(quiet);
  if (out.rev) await inbox(me.uid, { t: "save_changed", rev: out.rev, why: "casino" }).catch(quiet);
  await npcMoveSettle(out.mv, { pid: "race", g: "race" });
  const { again, ...r } = out.r;
  return Object.assign(out.chips === undefined ? {} : { chips: out.chips }, r);
});
