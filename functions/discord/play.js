import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// ================================================================
//  Discord 聯動第三步：在 Discord 玩（決定 0051，docs/規劃/多人/Discord聯動規劃.md「第三步」）
//  /pepe-21點、/pepe-大禮包、/pepe-餐車、/pepe-拚經濟、/pepe-實況、/pepe-斗內。要先綁定（沒綁定的人收到怎麼綁定或加入）。
//  **規則只有壹套**：這裡呼叫的是 functions/casino/core.js 的 playCore 和 actDeal／actHitStand／actPack／actBuy／econCardDo／liveAct，
//  遊戲（casino 這個 Function）呼叫的是同壹批。次數、上限、籌碼、存檔都跟遊戲共用，不會因為換到 Discord 多拿壹份。
//  **3 秒**：每壹個動作當場把交易做完就回，不先回再繼續做（Function 回完不保證還能跑），也不編輯訊息演出：結果壹次排好回完。
//  公開與否：21 點的牌局、餐車只有本人看得到（ephemeral）；大禮包、拚經濟、實況、斗內回在頻道。
//    21 點打完，頻道另外有壹行結果（走 outbox，同壹個人 5 分鐘內連打併成壹則：shared/discord/out.js 的 dcOutBjAdd，functions/discord/out.js 的 processBj）。
//  按鈕：custom_id 是「bj:hit|stand:{seq}:{Discord ID}」；seq 擋掉連按兩下和過期的按鈕，Discord ID 擋掉別人按（再驗 interaction 的使用者）。
//    拚經濟（12-24 起是小遊戲「追加預算」，決定 0200）：選卡、追加、收手都換掉同壹則；拚完的那則留著，「再拚壹次」另外開壹則。
//  存檔：21 點（連勝連敗的心情、理智）和餐車（吃了加心情）會改存檔，跟遊戲壹樣在同壹個交易裡寫、rev 加壹、事後通知 save_changed（見 casino.js 的 playCore）。
//    改的是存檔裡「挑戰模式」的那位參觀者（profiles.challenge），跟遊戲裡的賭場壹樣；沒有存檔或沒有挑戰模式的人，只算籌碼，沒有心情、理智的變化。
//  回覆壹律過 dcScrub：不放 email、理智、怪癖、靈感；暱稱過 dcNick；不 @ 任何人。
// ================================================================
import { getFirestore } from "firebase-admin/firestore";
import { casFoodLeft, casWalletFix } from "../shared/casino/wallet.js";
import { casPoorReason } from "../shared/bank/loan.js";
import { CAS_ECON, CAS_MENU } from "../shared/casino/text.js";
import { DC_BET_OPT, DC_PACK_OPT, DC_LIVE_OPT, DC_CMD, DC_TEXT, dcReply, dcText, dcUpdate } from "../shared/discord/core.js";
import { dcBjButtons, dcBjText, dcBorrowText, dcBorrowTip, dcCustomParse, dcDonateText, dcEconFresh, dcEconMsg, dcFoodMenu, dcFoodText, dcLiveOffText, dcLiveOnText, dcPackText, dcReasonText, dcScrub, dcYugaLine } from "../shared/discord/play.js";
import { DAY_DATA } from "../shared/day_data.js";
import { taipeiDay } from "../shared/core/logic.js";
import { actBuy, actDeal, actHitStand, actPack, actRelief, cryptoRng, econCardDo, econCardNow, liveAct, no, playCore, shape } from "../casino/core.js";
import { linkedUid } from "./data.js";
import { outBj } from "./out.js";

const db = () => getFirestore();

// 這個 Discord 帳號綁著的館友：{ uid, nick }。沒綁、或遊戲帳號不見了（不是館友）回 null
export async function playerOf(discordId) {
  const uid = await linkedUid(discordId);
  if (!uid) return null;
  const ms = await db().doc(`members/${uid}`).get();
  return ms.exists ? { uid, nick: ms.data().nick } : null;
}
const NONE = () => dcReply(dcText("chipsNone"), true); // 還沒綁定：怎麼綁定、怎麼加入
const reasonReply = r => dcReply(dcReasonText(r && r.reason), true);
async function walletOf(uid, now) {
  const s = await db().doc(`casinoWallets/${uid}`).get();
  return casWalletFix(s.exists ? JSON.parse(s.data().data) : null, taipeiDay(now));
}
const chipsOf = async (uid, now) => (await walletOf(uid, now)).chips;
// 失敗的原因是「錢不夠」而且借得到：多壹行「打 /pepe-借錢 跟 Yuga 借」。只有錢不夠的失敗才多讀壹次錢包（成功的路徑不多花時間）
async function borrowTipFor(uid, r, now) {
  if (!r || !casPoorReason(r.reason)) return "";
  return dcBorrowTip(r.reason, await walletOf(uid, now));
}
async function reasonReplyTip(me, r, now) {
  const tip = await borrowTipFor(me.uid, r, now);
  return dcReply(dcReasonText(r && r.reason) + (tip ? "\n" + tip : ""), true);
}
// Yuga Bot 交代的任務（只在本人看得到的回覆最後多壹行）：今天有、而且這個人還沒做完才說。今天沒有這個任務的日子（大多數）完全不讀存檔
export async function yugaLineFor(uid, now) {
  const info = DAY_DATA[taipeiDay(now)];
  if (!info || !info.yuga) return "";
  const s = await db().doc(`saves/${uid}`).get();
  let save = null;
  try { save = s.exists ? JSON.parse(s.data().data) : null; } catch (e) { save = null; }
  return dcYugaLine(info, save);
}

// ---------- 21 點 ----------
// 回覆：文字 + 按鈕（還在打）或沒有按鈕（打完）。update＝按了按鈕，把原本那則換掉
function bjReply(p, r, update, note, extra) {
  const text = dcBjText(r, { note }) + (extra ? "\n" + extra : ""), rd = r.round;
  const comps = rd && rd.state === "playing" ? dcBjButtons(rd.seq, p.discordId) : [];
  return update ? dcUpdate(text, comps) : dcReply(text, true, comps);
}
// 這一步把這一手打完了（r.settle 是 null＝沒結算，不重複發）：頻道多壹行結果
async function bjFinished(me, r) {
  const rd = r && r.round;
  if (r && r.ok !== false && r.settle && rd && rd.state === "done" && rd.out) await outBj(me.uid, me.nick, rd.id, rd.out.kind, rd.out.net);
}
async function cmdBj(p, now) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const text = p.opts[DC_BET_OPT];
  // 壹個交易：還有壹手沒打完（遊戲裡開的也一樣）就接著打；沒有才用下注的金額發牌
  const r = await playCore(me, "", { save: true }, ctx => {
    if (ctx.round && ctx.round.state === "playing") return shape(ctx, { resumed: true });
    if (text == null || !String(text).trim()) return { ok: false, reason: DC_TEXT.bjNoBet };
    return actDeal(ctx, { text });
  });
  if (!r.ok) return reasonReplyTip(me, r, now);
  await bjFinished(me, r);
  return bjReply(p, r, false, r.resumed ? DC_TEXT.bjResume : "", await yugaLineFor(me.uid, now));
}
async function onBj(p, c) {
  if (c.discordId !== p.discordId) return dcReply(DC_TEXT.bjNotYours, true); // 別人的按鈕
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const r = await playCore(me, "", { save: true }, ctx => actHitStand(c.act, ctx, { seq: c.seq }));
  if (!r.ok) { // seq 對不上（連按兩下、過期的訊息）或這一手早就打完了：什麼都沒改，把訊息換成現在的牌局
    const cur = await playCore(me, "", {}, ctx => (ctx.round ? shape(ctx) : no({ reason: DC_TEXT.bjNoBet })));
    if (!cur.ok || !cur.round) return dcUpdate(dcReasonText(r.reason), []);
    return bjReply(p, cur, true, DC_TEXT.bjStale);
  }
  await bjFinished(me, r);
  return bjReply(p, r, true);
}

// ---------- 大禮包 ----------
async function cmdPack(p) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const n = p.opts[DC_PACK_OPT] == null ? 1 : Math.floor(+p.opts[DC_PACK_OPT]);
  const r = await playCore(me, "", {}, ctx => actPack(ctx, { n }));
  return r.ok ? dcReply(dcPackText(me.nick, r), false) : reasonReply(r);
}

// ---------- 餐車：選單 ----------
async function cmdFood(p, now) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const s = await db().doc(`casinoWallets/${me.uid}`).get(), day = taipeiDay(now), w = casWalletFix(s.exists ? JSON.parse(s.data().data) : null, day);
  const says = await yugaLineFor(me.uid, now);
  return dcReply(dcFoodText(w.chips, null, casFoodLeft(w, day)) + (says ? "\n" + says : ""), true, dcFoodMenu(p.discordId));
}
async function onFood(p, c, now) {
  if (c.discordId !== p.discordId) return dcReply(DC_TEXT.foodNotYours, true);
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const item = p.values[0];
  if (!CAS_MENU.some(it => it.id === item)) return dcUpdate(dcFoodText(await chipsOf(me.uid, now)), dcFoodMenu(p.discordId));
  const r = await playCore(me, "", { save: true }, ctx => actBuy(ctx, { item }));
  if (!r.ok) {
    const tip = await borrowTipFor(me.uid, r, now);
    return dcUpdate(dcFoodText(await chipsOf(me.uid, now), dcScrub([r.reason]).concat(tip ? [tip] : [])), dcFoodMenu(p.discordId));
  }
  const lines = (r.lines || []).concat((r.ach || []).map(a => `🏅 ${a.name}`));
  return dcUpdate(dcFoodText(r.wallet.chips, lines, r.wallet.foodMoodLeft), dcFoodMenu(p.discordId));
}

// ---------- 拚經濟 ----------
// 打指令、按「再拚壹次」：正在拚的（在遊戲裡開的也壹樣）就接著拚，沒有才給今天的三張卡。昨天沒收手的，選卡那壹下會自動收手
async function cmdEcon(p) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const r = await playCore(me, "", {}, ctx => ({ ok: true, v: econCardNow(ctx), day: ctx.day }));
  if (!r.ok) return reasonReply(r);
  if (!(r.v.run && r.v.run.today) && r.v.left <= 0) return reasonReply({ reason: CAS_ECON.none });
  const m = dcEconMsg(me.nick, r.v, r.day, p.discordId);
  return dcReply(m.text, false, m.comps);
}
async function onEcon(p, c) {
  if (c.discordId !== p.discordId) return dcReply(DC_TEXT.econNotYours, true);
  if (c.op === "again") return cmdEcon(p);
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const r = await playCore(me, "", {}, ctx => {
    const v = econCardNow(ctx), now = { v, day: ctx.day };
    if (!dcEconFresh(c, v, ctx.day)) return Object.assign(no({ reason: DC_TEXT.econStale }), now, { stale: true });
    const card = v.cards[c.op === "pick" ? c.x : v.run.card] || {}, title = c.op === "pick" ? card.title : v.run.title;
    const o = econCardDo(ctx, { op: c.op === "pick" ? "start" : c.op, card: c.x });
    return o.ok ? Object.assign(o, { v: econCardNow(ctx), day: ctx.day, title, tier: card.tierName }) : o;
  });
  // 連按兩下、過期的按鈕：什麼都沒改。還在拚的換成現在的樣子；已經拚完的不換，不然結果會被蓋掉
  if (!r.ok && !(r.stale && r.v.run && r.v.run.today)) return reasonReply(r);
  const m = dcEconMsg(me.nick, r.v, r.day, p.discordId, r.ok ? { res: r.econRes, title: r.title, tier: r.tier } : { note: DC_TEXT.bjStale });
  return dcUpdate(m.text, m.comps);
}

// ---------- 實況、斗內（Discord 的回覆本身就是公開的，所以不另外寫 outbox：liveAct 的 out: false） ----------
async function cmdLive(p) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const off = p.opts[DC_LIVE_OPT] === "off";
  const r = await liveAct(me, off ? "liveOff" : "liveOn", cryptoRng, { out: false });
  if (!r.ok) return reasonReply(r);
  return dcReply(off ? dcLiveOffText(me.nick) : dcLiveOnText(me.nick, r.live && r.live.until), false);
}
async function cmdDonate(p, now) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const r = await liveAct(me, "donate", cryptoRng, { out: false });
  return r.ok ? dcReply(dcDonateText(r), false) : reasonReplyTip(me, r, now);
}

// ---------- 借錢（沒錢了跟 Yuga 借）：跟遊戲裡的「向 Yuga 借」同壹個規則（actRelief → casRelief），回覆只有本人看得到 ----------
async function cmdBorrow(p) {
  const me = await playerOf(p.discordId);
  if (!me) return NONE();
  const r = await playCore(me, "", {}, actRelief);
  return r.ok ? dcReply(dcBorrowText(r), true) : reasonReply(r);
}

export const PLAY_HANDLERS = { bj: cmdBj, pack: cmdPack, food: cmdFood, econ: cmdEcon, live: cmdLive, donate: cmdDonate, borrow: cmdBorrow };
export const PLAY_COMMANDS = [DC_CMD.bj, DC_CMD.pack, DC_CMD.food, DC_CMD.econ, DC_CMD.live, DC_CMD.donate, DC_CMD.borrow];

// 按鈕、選單。認不得的（過期的舊版、亂寫的）說已經過期
export async function onComponent(p, now) {
  const c = dcCustomParse(p.customId);
  if (!c) return dcReply(dcText("noButton"), true);
  if (c.kind === "bj" && p.componentType === 2) return onBj(p, c);
  if (c.kind === "food" && p.componentType === 3) return onFood(p, c, now);
  if (c.kind === "econ" && p.componentType === 2) return onEcon(p, c);
  return dcReply(dcText("noButton"), true);
}
