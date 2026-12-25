// ================================================================
//  邀請在場的 NPC 壹起去賭場（11-14，決定 0080；翊文：「賭場邀請 NPC 一起來，每個也可以有自己說話」「也可以參與多人賭桌」）
//  純函式（shared/casino/table.js 的牌桌叫它）：誰邀得動、答不答應、NPC 怎麼下注怎麼打、錢怎麼走、說什麼。
//  錢：NPC 的注從他自己的存款出（決定 0243；帳上寫 npcBj），贏的、退的回他的存款；還沒拿到存款的人照舊用已知世界的錢。
//    下注的當下錢就在莊家帳上、不算「打牌中」，所以玩家那邊的 inplay 要跳過 npc 座位（functions/casino/core.js 的日報）。永遠不印錢、不燒錢，casBookGap 還是 0。
//  上限：壹位 NPC 壹天最多輸／贏 perDay 的 lossPct／winPct；全館壹天淨輸或淨贏最多 dayCap；莊家不是「健康」（吃緊、破產）、已知世界吃緊都不下注。
//  館友帶 NPC 沒有任何額外獎勵（不給籌碼、不給靈感）。
//  記帳 house.npcCas：{ day, by: { npcId: { n 今天答應幾次, net NPC 今天贏（正）輸（負）多少, hands }, }, net 全館 NPC 今天的淨贏輸, at: { npcId: { pid, host, since, until } 現在在賭場的 }, cool: { "uid|npcId": 到哪個毫秒才能再邀 } }
//  打法（content/npc/<id>.json 的 casino.style）：careful 保守、basic 標準、bold 大膽、wild 亂來；沒寫的當 basic。台詞 casino.lines 沒寫的用下面的預設。
// ================================================================
import { NUM } from "../core/config.js";
import { RNG, hashStr, mulberry32 } from "../core/logic_base.js";
import { casHand, casPoint } from "./core.js";
import { casHouseWorldIn, casHouseWorldOut, casWorldLow } from "./book.js";
import { casBetMax, casHouseLevel, casPayAdd, casPayLeft } from "./wallet.js";
import { npcDayStartMs, npcVisitsToday } from "../npc/spend.js";
import { npcLikesNow } from "../npc/core.js";
import { nwBal, nwEarn, nwPlan, nwSeeded, nwStake } from "../world/core.js";

const ncN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const ncBox = o => !!o && typeof o === "object" && !Array.isArray(o);
export const NPC_CAS_STYLES = ["careful", "basic", "bold", "wild"];
export const NPC_CAS_KINDS = ["accept", "refuse", "sit", "win", "lose", "bust", "bj", "push", "cheer", "leave", "ask", "askno"]; // ask 走過來問可不可以坐、askno 館友說先不要（seat_ask.js）：可以不寫，沒寫照個性用下面的
// 打牌當中、注意到你（決定 0255）：可以不寫，沒寫用 CAS_NPC_LINES 那組。you＊ 是館友要牌、停牌、爆掉；dealerHigh 莊家明牌是 A 或 10 點
export const NPC_LIVE_KINDS = ["youHit", "youStand", "youBust", "dealerHigh", "winStreak", "loseStreak", "bigWin"];
// 館友在這張桌子這壹次的連贏、連輸（記在座位上，離座就沒了）。res：1 贏、-1 輸、0 不算也不中斷。回要說哪壹種（剛好滿 streak 的那次才說），沒有回 ""
export function casStreak(seat, res, big) {
  const s = seat.streak && typeof seat.streak === "object" ? seat.streak : (seat.streak = { w: 0, l: 0 }), n = NUM.casino.npcCas.say.streak;
  if (res > 0) { s.w++; s.l = 0; } else if (res < 0) { s.l++; s.w = 0; }
  return big ? "bigWin" : res > 0 && s.w === n ? "winStreak" : res < 0 && s.l === n ? "loseStreak" : "";
}
// 沒有 casino 欄位的 NPC 用這些（每句 30 字內；草稿，Yuga 可以改）。bust ＝ 自己爆牌；錢用完、時間到、館友走了都用 leave
export const CAS_NPC_LINES = {
  accept: ["好啊，我坐壹下。", "來壹桌也行。", "嗯，我陪你玩幾把。"],
  refuse: ["現在不太想玩。", "改天吧。", "我今天先逛逛就好。"],
  sit: ["我先看看牌。", "發牌吧。", "手氣怎麼樣呢。"],
  win: ["這把我贏了。", "運氣不錯。", "收下了。"],
  lose: ["輸了壹點。", "下壹把再說。", "莊家今天不錯。"],
  bust: ["爆了…", "哎呀，多拿壹張了。", "貪心不得。"],
  bj: ["二十壹點！", "壹手就定了。", "這牌太漂亮了。"],
  push: ["平手，不虧。", "壹樣大呢。", "誰也沒贏。"],
  cheer: ["好牌！", "漂亮。", "你今天有手氣。"],
  leave: ["我差不多了，先走。", "謝謝你邀我，下次見。", "玩夠了，我回去逛逛。"],
  ask: ["可以坐嗎？", "這裡有人坐嗎？"],
  askno: ["好，那我再逛逛。", "沒關係，你們玩。"],
  // 打牌當中、注意到你（決定 0255，NPC_LIVE_KINDS）
  youHit: ["又來壹張了。", "我看著呢。"],
  youStand: ["停住了。", "好，就這樣。"],
  youBust: ["哎呀，超過了。", "沒事，喝口水。"],
  dealerHigh: ["莊家那張好大。", "哇，亮那麼大。"],
  winStreak: ["手氣好旺喔。", "壹連串的好事。"],
  loseStreak: ["別放心上，坐壹下。", "今天牌比較調皮。"],
  bigWin: ["哇，好漂亮。", "大家快來看。"],
};
// 走過來問的話照個性不壹樣（每句 10 字內：手機的小卡壹行只放得下這麼多）
export const NPC_ASK_LINES = {
  careful: { ask: ["不好意思，可以坐嗎？", "那個……可以坐嗎？"], askno: ["沒關係，打擾了。", "好，我站著看就好。"] },
  bold: { ask: ["缺人嗎？我坐這裡。", "加我壹個，可以坐嗎？"], askno: ["行，缺人再叫我。", "好，我去別桌看看。"] },
  wild: { ask: ["有空位！可以坐嗎？", "可以坐嗎？我很會喔。"], askno: ["好喔，那我去繞壹圈。", "沒事，我等等又忘了。"] },
};
export const npcCasStyle = n => (n && ncBox(n.casino) && NPC_CAS_STYLES.includes(n.casino.style) ? n.casino.style : "basic");

// 德州另外寫打法（casino.holdem，可以不寫）：沒寫跟 21 點一樣
export const npcCasHoldemStyle = n => (n && ncBox(n.casino) && NPC_CAS_STYLES.includes(n.casino.holdem) ? n.casino.holdem : npcCasStyle(n));

// 今天的記帳（換日清 by、net；at、cool 不清）
export function npcCasFix(house, day) {
  if (!ncBox(house.npcCas)) house.npcCas = { day, by: {}, net: 0, at: {}, cool: {} };
  const c = house.npcCas;
  if (c.day !== day) { c.day = day; c.by = {}; c.net = 0; c.hold = {}; }
  if (!ncBox(c.hold)) c.hold = {};
  if (!ncBox(c.by)) c.by = {}; if (!ncBox(c.at)) c.at = {}; if (!ncBox(c.cool)) c.cool = {};
  c.net = Math.trunc(+c.net) || 0;
  return c;
}
const myBy = (c, id) => { if (!ncBox(c.by[id])) c.by[id] = { n: 0, net: 0, hands: 0 }; return c.by[id]; };
// 現在在賭場的 NPC（過了停留時間 10 分鐘還沒被清掉的當作走了：桌子很久沒人碰的時候）
export function npcCasAway(house, nowMs) {
  const c = ncBox(house.npcCas) ? house.npcCas : null, out = new Set();
  // 也算下地下的（house.npcCoop.at；直接讀欄位，coop.js 已經 import 這支）：一次只在一個地方
  for (const x of [c, ncBox(house.npcCoop) ? house.npcCoop : null]) if (x && ncBox(x.at)) for (const id of Object.keys(x.at)) if (ncBox(x.at[id]) && ncN(x.at[id].until) + 600000 > nowMs) out.add(id);
  return out;
}
// NPC 走了（或桌子收了）：從 at 拿掉
// pid：只拿掉「還記在這桌」的（他被別桌請走了就不要動）
export function npcCasFree(house, id, pid) {
  const at = ncBox(house.npcCas) && ncBox(house.npcCas.at) ? house.npcCas.at : null;
  if (at && !(pid && ncBox(at[id]) && at[id].pid !== pid)) delete at[id];
}
// sure 那幾位待到幾點（毫秒）；別人、或今天已經過了那個時間回 0
export function npcCasLate(day, id, nowMs) {
  const C = NUM.casino.npcCas, t = C.sure.includes(id) ? Date.parse(`${day}T${C.stayUntil}:00+08:00`) : 0;
  return t > nowMs ? t : 0;
}
// 待很久的旅客：桌子有人在玩就續記他在這桌。回 false ＝ 他已經在別桌了
export function npcCasKeep(house, day, id, pid, host, nowMs) {
  const c = npcCasFix(house, day), at = c.at[id];
  const dive = ncBox(house.npcCoop) && ncBox(house.npcCoop.at) ? house.npcCoop.at[id] : null;
  if ((ncBox(at) && at.pid !== pid) || (ncBox(dive) && ncN(dive.until) > nowMs)) return false;
  const until = Math.min(Date.parse(`${day}T${NUM.casino.npcCas.stayUntil}:00+08:00`), nowMs + NUM.casino.npcCas.leaseMs);
  c.at[id] = { pid, host, since: ncBox(at) ? at.since : nowMs, until: Math.max(ncBox(at) ? ncN(at.until) : 0, until) };
  return true;
}
// 挑壹句台詞：照 NPC 自己的 casino.lines，沒有就預設；種子決定（同壹個種子同壹句）
// 挑壹句：recent 是他最近說過的（舊的在前）。還沒說過的先說；自己的都說過了，拿通用的（spare）墊；再沒有，挑隔最久的那句
export function npcCasFresh(pool, recent, r, spare = []) {
  const old = Array.isArray(recent) ? recent : [], unsaid = l => l.filter(x => !old.includes(x)), mine = unsaid(pool), fresh = mine.length ? mine : unsaid(spare);
  if (fresh.length) return fresh[Math.floor(r * fresh.length)];
  return pool.length ? pool.reduce((a, b) => (old.lastIndexOf(b) < old.lastIndexOf(a) ? b : a)) : "";
}
// 口頭禪：同一局全桌最多出現一次（決定 0255）。said 是這一局已經說出口的話
export const CAS_CATCH = ["讓我看看", "真結實啊", "很勇", "超勇", "完全是不懂喔", "轉大人", "我家很大", "就是遜"];
export const casCatchOk = (text, said) => !CAS_CATCH.some(p => text.includes(p) && said.some(x => x.includes(p)));
export function npcCasLine(n, kind, seed, recent, said = []) {
  const own = n && ncBox(n.casino) && ncBox(n.casino.lines) && Array.isArray(n.casino.lines[kind]) ? n.casino.lines[kind].filter(s => typeof s === "string" && s.trim()) : [];
  const common = (NPC_ASK_LINES[npcCasStyle(n)] || {})[kind] || CAS_NPC_LINES[kind] || [], ok = x => casCatchOk(x, said), mine = own.filter(ok), rest = common.filter(ok);
  const arr = own.length && mine.length ? mine : rest; // 自己的都撞到口頭禪了，拿通用的
  return String(npcCasFresh(arr, recent, mulberry32(hashStr(String(seed)))(), recent ? rest : []) || "").slice(0, 30);
}

// 這位一天最多輸多少（決定 0243）：有自己存款的，看現在手上的存款加桌上的籌碼、和每週收入；很少的也留得出小注（最多拿手上的一半）。還沒拿到存款的照舊看 perDay
export function npcCasLossCap(house, n, on = 0) { // on：他現在在德州桌上的籌碼（還是他的）
  const C = NUM.casino.npcCas;
  if (!nwSeeded(house, n.id)) return Math.floor(ncN(n.budget && n.budget.perDay) * C.lossPct / 100);
  const p = nwPlan(n);
  const bal = nwBal(house, n.id) + ncN(on); // 看現在手上有多少，不看名單上的存款
  return Math.max(Math.min(C.lossFloor, Math.floor(bal / 2)), Math.floor(bal * C.lossSavePct / 100 + p.week * C.lossWeekPct / 100));
}
// 拿得出來打牌的錢：名單存款的 lossKeepPct%（至少壹週收入）不動；還沒拿到存款的人不設限
export function npcCasSpare(house, n, on = 0) {
  if (!nwSeeded(house, n.id)) return Infinity;
  const p = nwPlan(n);
  return Math.max(0, nwBal(house, n.id) + ncN(on) - Math.max(Math.floor(p.save * NUM.casino.npcCas.lossKeepPct / 100), p.week));
}
// 全館壹天的上限：牌還沒開完的桌子先佔住它最多會輸贏多少（key ＝ 哪壹桌），結算、離座、收桌放掉。重算重放都壹樣。
// 只影響「開手時能下多少」，不影響誰走、邀得到誰。到期（那手的時限再加 holdMs）就不算
export const npcCasHeld = (c, except, now) => Object.entries(c.hold || {}).reduce((a, [k, v]) => a + (k === except || !v || (now != null && v.until <= now) ? 0 : ncN(v.n)), 0);
export function npcCasHold(house, day, key, n, until) { const c = npcCasFix(house, day); if (n > 0) c.hold[key] = { n: Math.floor(n), until: ncN(until) }; else delete c.hold[key]; }
// 這壹桌開手時全館還給得起多少：上限扣掉今天已經輸贏的和別桌佔住的；別桌佔再多，也留 holdFloor 給這桌（今天真的到上限才是 0）
export function npcCasOpen(house, day, key, now, pending = 0) {
  const C = NUM.casino.npcCas, c = npcCasFix(house, day), left = Math.max(0, C.dayCap - Math.abs(c.net));
  return Math.max(0, left - npcCasHeld(c, key, now) - pending, Math.min(C.holdFloor, left) - pending);
}
// 這位 NPC 今天在賭場還能輸多少、贏多少（npcCasLossCap）；ok：莊家健康、已知世界不吃緊、全館淨輸贏沒到上限、他自己沒到上限
export function npcCasRoom(house, day, n, on = 0) {
  const C = NUM.casino.npcCas, c = npcCasFix(house, day), by = myBy(c, n.id), per = ncN(n.budget && n.budget.perDay), lossCap = npcCasLossCap(house, n, on), winCap = Math.floor(lossCap * C.winPct / C.lossPct);
  const have = npcCasSpare(house, n, on), lossLeft = Math.max(0, Math.min(lossCap + by.net, have)), winLeft = Math.max(0, winCap - by.net);
  const global = Math.abs(c.net) < C.dayCap, level = casHouseLevel(house) === "ok" && !casWorldLow(house, NUM.casino.world);
  return { lossLeft, winLeft, have, ok: !!C.on && per > 0 && level && global && lossLeft >= NUM.casino.minBet && winLeft > 0 };
}
// 現在人就在賭場的旅客（今天的行程正走到牌桌那壹站）：id 的集合。會自己走過來問的只有這些人（seat_ask.js）
export function npcCasHere(day, nowMs, secret, list, counters) {
  const m = (nowMs - npcDayStartMs(day)) / 60000;
  return new Set(npcVisitsToday(day, secret, list, counters).filter(v => v.place === "bj" && v.start <= m && m < v.end).map(v => v.id));
}
// 這位上不上牌桌：檔案寫 casino: { table: false } 的不上（小孩，翊文 12-25：糯糯「不要好了」）。21 點和德州都走 npcCasInvitable，邀請名單看不到、硬邀也邀不動
export const npcCasTable = n => !(n && ncBox(n.casino) && n.casino.table === false);
// 現在在館裡（今天的行程窗口裡）、而且不在賭場、今天還能答應的 NPC：[{ id, name }]。劇情角色不在名單裡
export function npcCasInvitable(house, day, nowMs, secret, list, counters) {
  const C = NUM.casino.npcCas, m = (nowMs - npcDayStartMs(day)) / 60000, away = npcCasAway(house, nowMs), c = npcCasFix(house, day), seen = new Set(), out = [];
  if (!C.on) return out;
  for (const v of npcVisitsToday(day, secret, list, counters)) {
    if (v.start > m || m >= v.end || seen.has(v.id) || away.has(v.id)) continue;
    const n = list.find(x => x && x.id === v.id);
    if (!n || n.kind === "trace" || !npcCasTable(n) || (!C.sure.includes(n.id) && myBy(c, n.id).n >= C.perNpcDay)) continue;
    const R = npcCasRoom(house, day, n);
    if (!R.ok || R.have < NUM.casino.minBet) continue;
    seen.add(v.id); out.push({ id: n.id, name: n.name });
  }
  return out;
}
// 答不答應的機率（%）：baseP，愛玩牌桌（likes 有 bj）再加 likeP，今天剩下的額度越少越不想玩
export function npcCasChance(house, day, n, counters, bonus = 0) {
  const C = NUM.casino.npcCas; if (C.sure.includes(n.id)) return C.surePct;
  const R = npcCasRoom(house, day, n), cap = Math.max(1, npcCasLossCap(house, n));
  const like = (npcLikesNow(n, day, counters) || []).includes("bj") ? C.likeP : 0;
  return Math.max(5, Math.min(95, Math.round((C.baseP + like + ncN(bonus)) * (0.3 + 0.7 * Math.min(1, R.lossLeft / cap)))));
}
// 被邀壹次就記壹次（答應或拒絕都算）：每次擲骰的種子不同，同壹位館友隔 30 分鐘再邀會重擲、不會永遠同壹個結果。回傳這次是第幾次（從 0 起）
export function npcCasAsk(house, day, id) { const by = myBy(npcCasFix(house, day), id), k = ncN(by.ask); by.ask = k + 1; return k; }
// 擲壹次：種子含伺服器祕密、館友、這位 NPC 今天被問第幾次（count）
export const npcCasRoll = (secret, day, uid, id, count) => mulberry32(hashStr(`${secret}|${day}|${uid}|${id}|invite|${count}`))() * 100;
// 答應了：記下他在這桌
export function npcCasAccept(house, day, n, pid, host, nowMs, secret) {
  const C = NUM.casino.npcCas, c = npcCasFix(house, day), by = myBy(c, n.id), rnd = mulberry32(hashStr(`${secret}|${day}|${n.id}|${pid}|stay|${by.n}`));
  by.n++;
  const until = nowMs + (C.stay[0] + Math.floor(rnd() * (C.stay[1] - C.stay[0] + 1))) * 60000;
  const late = npcCasLate(day, n.id, nowMs);
  c.at[n.id] = { pid, host, since: nowMs, until: late ? Math.max(until, Math.min(late, nowMs + C.leaseMs)) : until };
  return late ? Math.max(until, late) : until;
}
// 被拒絕：記冷卻（只留最近 coolKeep 筆，過期的清掉）
export function npcCasCool(house, day, uid, id, nowMs) {
  const C = NUM.casino.npcCas, c = npcCasFix(house, day);
  for (const k of Object.keys(c.cool)) if (ncN(c.cool[k]) <= nowMs) delete c.cool[k];
  c.cool[uid + "|" + id] = nowMs + C.coolMs;
  const ks = Object.keys(c.cool); if (ks.length > C.coolKeep) ks.sort((a, b) => c.cool[a] - c.cool[b]).slice(0, ks.length - C.coolKeep).forEach(k => delete c.cool[k]);
}
export const npcCasCoolLeft = (house, day, uid, id, nowMs) => Math.max(0, ncN(ncBox(house.npcCas) && ncBox(house.npcCas.cool) ? house.npcCas.cool[uid + "|" + id] : 0) - nowMs);

// 這壹局的注（0 ＝ 下不了：額度用完、莊家不健康）。跟玩家壹樣受莊家的最大注、當天賠付上限限制
// pending：同壹局其他 NPC 已經下的注（壹桌能坐好幾位客人，決定 0080 修訂）：壹手最多淨輸贏 2 倍注（五張不爆），全部算最壞的情況，這局結算完全館淨輸贏也不超過 dayCap
export function npcCasBet(n, house, day, pending = 0, key, now) {
  const C = NUM.casino.npcCas, R = npcCasRoom(house, day, n);
  if (!R.ok) return 0;
  const per = ncN(n.budget.perDay), left = casPayLeft(house, day);
  let bet = Math.floor(per * (C.bet[npcCasStyle(n)] || C.bet.basic) / 100 * (0.7 + 0.6 * RNG()));
  const held = 2 * Math.max(0, ncN(pending)), open = npcCasOpen(house, day, key, now, held);
  // 被別桌佔滿時保留額要分給同桌幾位旅客：每位至少拿得到 tableMax 分之壹
  const room = Math.max(open, Math.min(Math.floor(C.holdFloor / Math.max(1, C.tableMax)), C.dayCap - Math.abs(npcCasFix(house, day).net) - held));
  bet = Math.min(bet, C.betMax, casBetMax(house), R.lossLeft, R.have, Math.floor(room / 2), left === Infinity ? Infinity : Math.floor(left / NUM.casino.risk.betMult));
  return bet >= NUM.casino.minBet ? bet : 0;
}
// 離桌時自己講今天的輸贏（花的是自己的錢，決定 0243）。沒什麼輸贏回 ""，照原本的離場台詞。14 字內（德州泡泡）
export const CAS_NPC_OWN_LINES = { won: ["贏的我先收好了。", "今天手氣不錯，先走了。", "夠了夠了，見好就收。"], lost: ["唉，荷包輕了不少。", "這幾天要省著點花了。", "不能再輸了，回家。"] };
export function npcCasOwnLine(house, day, n) {
  const id = n && n.id, by = myBy(npcCasFix(house, day), id), net = Math.trunc(+by.net) || 0;
  if (!nwSeeded(house, id) || Math.abs(net) < npcCasLossCap(house, n) / 4) return ""; // 輸贏夠大才講，平常照他自己的離場台詞
  if (net < 0 && nwPlan(n).rich) return ""; // 很有錢的輸了不喊省錢
  if (n.casino && n.casino.ownLine === false) return ""; // 說這種話不像本人的（貓這些）照自己的離場台詞
  const l = CAS_NPC_OWN_LINES[net > 0 ? "won" : "lost"];
  return l[hashStr(`${day}|${id}`) % l.length];
}
// 下注：錢從他的存款出、進莊家帳（到不了這麼多就下少壹點；不到最小注就不下）。回傳真的下了多少
export function npcCasTake(house, id, bet) {
  const got = nwStake(house, id, bet, x => casHouseWorldOut(house, "npcBj", x, NUM.casino.world));
  if (got > 0 && got < NUM.casino.minBet) { npcCasRefund(house, id, got); return 0; }
  return got;
}
// 這壹手結算：賠付回已知世界；記他今天的輸贏、全館的輸贏。out：{ kind, payout, net }（casPayout 的結果）
export function npcCasPay(house, day, id, bet, out) {
  const c = npcCasFix(house, day), by = myBy(c, id), net = ncN(out.payout) - ncN(bet);
  if (out.payout > 0) npcCasRefund(house, id, out.payout);
  by.net += net; by.hands++; c.net += net;
  if (net > 0) casPayAdd(house, day, net);
}
// 錢回到他手上（贏的、退的注、下桌剩的籌碼）：有存款的進存款，沒有的回已知世界
export function npcCasRefund(house, id, bet) {
  if (!(bet > 0)) return;
  const before = ncN(house.world);
  casHouseWorldIn(house, "npcBj", bet);
  if (nwSeeded(house, id)) nwEarn(house, id, before, ncN(house.world) - before);
}
// 該離開了嗎：回傳原因（"stay" 時間到、"loss" 輸夠了或額度用完、"win" 贏夠了、"day" 全館上限、"house" 莊家吃緊）或 null
export function npcCasLeaveWhy(house, day, n, until, nowMs) {
  if (nowMs >= until) return "stay";
  const C = NUM.casino.npcCas, c = npcCasFix(house, day), R = npcCasRoom(house, day, n);
  if (R.ok) return null;
  if (!(Math.abs(c.net) < C.dayCap)) return "day";
  if (R.winLeft <= 0) return "win";
  return casHouseLevel(house) === "ok" && !casWorldLow(house, NUM.casino.world) ? "loss" : "house";
}

// 要不要再拿壹張牌。cards：他的牌；up：莊家明牌的點數（casPoint）
export function npcCasHit(style, cards, up) {
  const h = casHand(cards), t = h.total;
  if (h.bust || h.charlie || t >= 21) return false;
  if (style === "careful") return t <= 11 || (t <= 13 && up >= 7); // 保守：早早停牌，莊家爆了才贏
  if (style === "bold") return t <= 16 || (h.soft && t <= 17); // 大膽：不到 17 就要
  if (style === "wild") return t <= 14 ? RNG() > 0.12 : t <= 17 ? RNG() < 0.3 + (up >= 7 ? 0.2 : 0) : t === 18 && h.soft ? RNG() < 0.4 : false; // 亂來：偶爾亂要、亂停
  // basic：大致照基本策略（硬牌）：12～16 莊家明牌 2～6 停、7 以上要；軟牌 17 以下要、軟 18 看莊家
  if (h.soft) return t <= 17 || (t === 18 && up >= 9);
  return t <= 11 || (t >= 12 && t <= 16 && up >= 7) || (t === 12 && up <= 3);
}
export const npcCasUp = dealer => (Array.isArray(dealer) && dealer.length > 1 ? casPoint(dealer[1]) : 0);
