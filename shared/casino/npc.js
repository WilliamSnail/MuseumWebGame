// ================================================================
//  邀請在場的 NPC 壹起去賭場（11-14，決定 0080；翊文：「賭場邀請 NPC 一起來，每個也可以有自己說話」「也可以參與多人賭桌」）
//  純函式（shared/casino/table.js 的牌桌叫它）：誰邀得動、答不答應、NPC 怎麼下注怎麼打、錢怎麼走、說什麼。
//  錢：NPC 的注從他自己的存款出（決定 0243；帳上寫 npcBj），贏的、退的回他的存款；還沒拿到存款的人照舊用已知世界的錢。
//    下注的當下錢就在莊家帳上、不算「打牌中」，所以玩家那邊的 inplay 要跳過 npc 座位（functions/casino/core.js 的日報）。永遠不印錢、不燒錢，casBookGap 還是 0。
//  一天輸贏沒有上限（決定 0257）：只看他自己拿得出多少（存款 lossKeepPct% 不上桌）；莊家不是「健康」、已知世界吃緊都不下注
//  館友帶 NPC 沒有任何額外獎勵（不給籌碼、不給靈感）。
//  記帳 house.npcCas：{ day, by: { npcId: { n 今天答應幾次, net NPC 今天贏（正）輸（負）多少, hands }, }, net 全館 NPC 今天的淨贏輸, at: { npcId: { pid, host, since, until } 現在在賭場的 }, cool: { "uid|npcId": 到哪個毫秒才能再邀 } }
//  打法（content/npc/<id>.json 的 casino.style）：careful 保守、basic 標準、bold 大膽、wild 亂來；沒寫的當 basic。台詞 casino.lines 沒寫的用下面的預設。
// ================================================================
import { NUM } from "../core/config.js";
import { RNG, hashStr, mulberry32, secretSeed } from "../core/logic_base.js";
import { casHand, casPoint } from "./core.js";
import { casHouseWorldIn, casHouseWorldOut, casWorldLow } from "./book.js";
import { casBetMax, casHouseLevel, casPayAdd, casPayLeft } from "./wallet.js";
import { npcDayStartMs, npcVisitsToday } from "../npc/spend.js";
import { npcLikesNow } from "../npc/core.js";
import { nwBal, nwEarn, nwMove, nwPlan, nwSeeded, nwStake, wuHave } from "../world/core.js";

const ncN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const ncBox = o => !!o && typeof o === "object" && !Array.isArray(o);
export const NPC_CAS_STYLES = ["careful", "basic", "bold", "wild"];
export const NPC_CAS_KINDS = ["accept", "refuse", "sit", "win", "lose", "bust", "bj", "push", "cheer", "leave", "ask", "askno", "moving", "moved", "arrive", "rested"]; // moving 別桌約他、這手打完要過去；moved 走的當下；arrive 到了新桌；rested 剛換過桌、不去（決定 0278）。ask 走過來問可不可以坐、askno 館友說先不要（seat_ask.js）：可以不寫，沒寫照個性用下面的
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
  rested: ["剛坐下，晚點再說。", "才剛換桌呢。"],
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
  // 別桌的館友約他（決定 0278）
  moving: ["有人約我，這手打完過去。", "打完這手，我去別桌一下。"],
  moved: ["那我過去了。", "我去那桌，你們玩。"],
  arrive: ["我來了。", "打完就趕過來了。"],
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
  if (c.day !== day) { c.day = day; c.by = {}; c.net = 0; }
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
  for (const x of [c, ncBox(house.npcCoop) ? house.npcCoop : null]) if (x && ncBox(x.at)) for (const id of Object.keys(x.at)) if (ncBox(x.at[id]) && ncN(x.at[id].until) + (x === c && NUM.casino.npcCas.sure.includes(id) ? 0 : 600000) > nowMs) out.add(id);
  return out;
}
// NPC 走了（或桌子收了）：從 at 拿掉
// pid：只拿掉「還記在這桌」的（他被別桌請走了就不要動）
export function npcCasFree(house, id, pid) {
  const at = ncBox(house.npcCas) && ncBox(house.npcCas.at) ? house.npcCas.at : null;
  if (at && !(pid && ncBox(at[id]) && at[id].pid !== pid)) delete at[id];
}
// sure 那幾位坐下以後待到換日（05:00）：帶他的館友還在就不因為時間走；別人回 0
export const npcCasLate = (day, id) => (NUM.casino.npcCas.sure.includes(id) ? npcDayStartMs(day) + 86400000 : 0);
// sure 那幾位身上見底（不到 refillLow）就當場補：單位（旅客檔 budget.refill）出，補到拿得出 refillTop；單位錢不夠、莊家吃緊就不補。要在他沒有籌碼在桌上的時候叫
export function npcCasCanTop(house, n) {
  const C = NUM.casino.npcCas, from = n && n.budget && n.budget.refill;
  if (!from || !C.sure.includes(n.id) || !nwSeeded(house, n.id) || npcCasSpare(house, n) >= C.refillLow) return false;
  return casHouseLevel(house) === "ok" && !casWorldLow(house, NUM.casino.world) && wuHave(house, from) >= nwPlan(n).week + C.refillTop - nwBal(house, n.id);
}
export function npcCasTop(house, n) {
  if (!npcCasCanTop(house, n)) return 0;
  const amt = nwPlan(n).week + NUM.casino.npcCas.refillTop - nwBal(house, n.id);
  nwMove(house, n.budget.refill, n.id, amt, "npcStipend");
  return amt;
}
// 補錢，順便回「要不要講那兩句」（輸光、又有錢）：日子到了、今天補過、還沒講過。補過誰記在 topped（餐車那組台詞看這個）；
// 講了才叫 npcCasTold——邀請被拒、坐不下的，下次坐下還講得到
export function npcCasTopNews(house, day, n) {
  const got = npcCasTop(house, n);
  if (day < NUM.casino.npcCas.newsFrom) return false;
  const c = npcCasFix(house, day); if (!ncBox(c.topped)) c.topped = {}; if (!ncBox(c.told)) c.told = {};
  if (got) { c.topped[n.id] = day; delete c.told[n.id]; }
  return c.topped[n.id] === day && c.told[n.id] !== day;
}
export const npcCasTold = (house, day, id) => { const c = npcCasFix(house, day); if (!ncBox(c.told)) c.told = {}; c.told[id] = day; };
export const npcCasRich = (house, day) => { const t = ncBox(house && house.npcCas) && ncBox(house.npcCas.topped) ? house.npcCas.topped : {}; return Object.keys(t).filter(id => t[id] === day); };
// 待很久的旅客：桌子有人在玩就續記他在這桌。回 false ＝ 他已經在別桌了
export function npcCasKeep(house, day, id, pid, host, nowMs, g) {
  const c = npcCasFix(house, day), at = c.at[id];
  const dive = ncBox(house.npcCoop) && ncBox(house.npcCoop.at) ? house.npcCoop.at[id] : null;
  if ((ncBox(at) && (at.pid !== pid || (g && at.g && at.g !== g))) || (ncBox(dive) && ncN(dive.until) > nowMs)) return false;
  const until = Math.min(npcCasLate(day, id), nowMs + NUM.casino.npcCas.leaseMs);
  c.at[id] = { pid, host, since: ncBox(at) ? at.since : nowMs, until: Math.max(ncBox(at) ? ncN(at.until) : 0, until), ...(g || (ncBox(at) && at.g) ? { g: g || at.g } : null) };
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
export const CAS_CATCH = ["讓我看看", "真結實啊", "很勇", "超勇", "完全是不懂喔", "轉大人", "我家很大", "就是遜", "好康", "好好記住", "小心壹點"];
export const casCatchOk = (text, said) => !CAS_CATCH.some(p => text.includes(p) && said.some(x => x.includes(p)));
export function npcCasLine(n, kind, seed, recent, said = []) {
  const own = n && ncBox(n.casino) && ncBox(n.casino.lines) && Array.isArray(n.casino.lines[kind]) ? n.casino.lines[kind].filter(s => typeof s === "string" && s.trim()) : [];
  const common = (NPC_ASK_LINES[npcCasStyle(n)] || {})[kind] || CAS_NPC_LINES[kind] || [], ok = x => casCatchOk(x, said), mine = own.filter(ok), rest = common.filter(ok);
  const arr = own.length && mine.length ? mine : rest; // 自己的都撞到口頭禪了，拿通用的
  return String(npcCasFresh(arr, recent, mulberry32(hashStr(String(seed)))(), recent ? rest : []) || "").slice(0, 30);
}

// 拿得出來打牌的錢：名單存款的 lossKeepPct%（至少壹週收入）不動；還沒拿到存款的人不設限
export function npcCasSpare(house, n, on = 0) {
  if (!nwSeeded(house, n.id)) return Infinity;
  const p = nwPlan(n);
  const keep = NUM.casino.npcCas.sure.includes(n.id) ? 0 : Math.floor(p.save * NUM.casino.npcCas.lossKeepPct / 100); // sure 那幾位只留壹週生活費
  return Math.max(0, nwBal(house, n.id) + ncN(on) - Math.max(keep, p.week));
}
// 這位 NPC 現在在賭場拿得出多少（npcCasSpare，只看他自己的錢；一天輸贏沒有上限，決定 0257）。ok：莊家健康、已知世界不吃緊、他付得起最小注
export function npcCasRoom(house, day, n, on = 0) {
  const C = NUM.casino.npcCas, per = ncN(n.budget && n.budget.perDay), have = npcCasSpare(house, n, on);
  const level = casHouseLevel(house) === "ok" && !casWorldLow(house, NUM.casino.world);
  return { have, ok: !!C.on && per > 0 && level && have >= NUM.casino.minBet };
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
    if (!R.ok && !npcCasCanTop(house, n)) continue;
    seen.add(v.id); out.push({ id: n.id, name: n.name });
  }
  return out;
}
// 人在（今天的行程正在館裡，或還記在牌桌、地下）但現在邀不到的：[{ id, name, why }]，名單上灰色列出來（決定 0256）。
// 不上牌桌的、劇情角色不列；莊家吃緊這種整間館的事不逐位寫
export function npcCasBlocked(house, day, nowMs, secret, list, counters) {
  const C = NUM.casino.npcCas, m = (nowMs - npcDayStartMs(day)) / 60000, c = npcCasFix(house, day), out = [];
  const ok = new Set(npcCasInvitable(house, day, nowMs, secret, list, counters).map(x => x.id));
  const here = new Set(npcVisitsToday(day, secret, list, counters).filter(v => v.start <= m && m < v.end).map(v => v.id));
  const at = k => (ncBox(house[k]) && ncBox(house[k].at) ? house[k].at : {});
  for (const n of list) {
    if (!n || ok.has(n.id) || n.kind === "trace" || !npcCasTable(n)) continue;
    const bj = at("npcCas")[n.id], dive = at("npcCoop")[n.id], busy = [bj, dive].find(a => ncBox(a) && ncN(a.until) + (a === bj && C.sure.includes(n.id) ? 0 : 600000) > nowMs);
    if (!busy && !here.has(n.id)) continue;
    let why = "";
    if (busy) {
      const min = Math.ceil((ncN(busy.until) + 600000 - nowMs) / 60000);
      why = (busy === dive ? "正在地下" : "正在別桌") + (C.sure.includes(n.id) ? "" : `，約 ${min} 分鐘`);
    } else {
      const R = npcCasRoom(house, day, n);
      if (!C.sure.includes(n.id) && myBy(c, n.id).n >= C.perNpcDay) why = "今天被邀滿了，明天再來";
      else if (R.have < NUM.casino.minBet) why = "最近手頭緊，先不下注";
    }
    if (why) out.push({ id: n.id, name: n.name, why });
  }
  return out;
}
// 答不答應的機率（%）：baseP，愛玩牌桌（likes 有 bj）再加 likeP
export function npcCasChance(house, day, n, counters, bonus = 0) {
  const C = NUM.casino.npcCas; if (C.sure.includes(n.id)) return C.surePct;
  const like = (npcLikesNow(n, day, counters) || []).includes("bj") ? C.likeP : 0;
  return Math.max(5, Math.min(95, Math.round(C.baseP + like + ncN(bonus))));
}
// 被邀壹次就記壹次（答應或拒絕都算）：每次擲骰的種子不同，同壹位館友隔 30 分鐘再邀會重擲、不會永遠同壹個結果。回傳這次是第幾次（從 0 起）
export function npcCasAsk(house, day, id) { const by = myBy(npcCasFix(house, day), id), k = ncN(by.ask); by.ask = k + 1; return k; }
// 擲壹次：種子含伺服器祕密、館友、這位 NPC 今天被問第幾次（count）
export const npcCasRoll = (secret, day, uid, id, count) => mulberry32(secretSeed(`${secret}|${day}|${uid}|${id}|invite|${count}`, day))() * 100;
// 答應了：記下他在這桌
export function npcCasAccept(house, day, n, pid, host, nowMs, secret, g) { // g：哪一種桌（"bj"、"holdem"、"race"），別桌要約他時看的
  const C = NUM.casino.npcCas, c = npcCasFix(house, day), by = myBy(c, n.id), rnd = mulberry32(secretSeed(`${secret}|${day}|${n.id}|${pid}|stay|${by.n}`, day));
  by.n++;
  const until = nowMs + (C.stay[0] + Math.floor(rnd() * (C.stay[1] - C.stay[0] + 1))) * 60000;
  const late = npcCasLate(day, n.id);
  c.at[n.id] = { pid, host, since: nowMs, until: late ? nowMs + C.leaseMs : until, ...(g ? { g } : null) };
  return late ? Math.max(until, late) : until;
}
// 被拒絕：記冷卻（只留最近 coolKeep 筆，過期的清掉）
export function npcCasCool(house, day, uid, id, nowMs) {
  const C = NUM.casino.npcCas, c = npcCasFix(house, day);
  if (C.sure.includes(id)) return; // 那幾位拒絕了可以馬上再邀
  for (const k of Object.keys(c.cool)) if (ncN(c.cool[k]) <= nowMs) delete c.cool[k];
  c.cool[uid + "|" + id] = nowMs + C.coolMs;
  const ks = Object.keys(c.cool); if (ks.length > C.coolKeep) ks.sort((a, b) => c.cool[a] - c.cool[b]).slice(0, ks.length - C.coolKeep).forEach(k => delete c.cool[k]);
}
export const npcCasCoolLeft = (house, day, uid, id, nowMs) => NUM.casino.npcCas.sure.includes(id) ? 0 : Math.max(0, ncN(ncBox(house.npcCas) && ncBox(house.npcCas.cool) ? house.npcCas.cool[uid + "|" + id] : 0) - nowMs);

// 這壹局的注（0 ＝ 下不了：錢不夠、莊家不健康）。跟玩家壹樣受莊家的最大注、當天賠付上限限制
export function npcCasBet(n, house, day, mult = 1) { // mult：賭氣、本來就下得小的倍數（決定 0259）；上限照舊
  const C = NUM.casino.npcCas, R = npcCasRoom(house, day, n);
  if (!R.ok) return 0;
  const per = ncN(n.budget.perDay), left = casPayLeft(house, day);
  let bet = Math.floor(per * (C.bet[npcCasStyle(n)] || C.bet.basic) / 100 * (0.7 + 0.6 * RNG()) * mult);
  bet = Math.min(bet, C.betMax, casBetMax(house), R.have, left === Infinity ? Infinity : Math.floor(left / NUM.casino.risk.betMult));
  return bet >= NUM.casino.minBet ? bet : 0;
}
// 離桌時自己講今天的輸贏（花的是自己的錢，決定 0243）。沒什麼輸贏回 ""，照原本的離場台詞。14 字內（德州泡泡）
export const CAS_NPC_OWN_LINES = { won: ["贏的我先收好了。", "今天手氣不錯，先走了。", "夠了夠了，見好就收。"], lost: ["唉，荷包輕了不少。", "這幾天要省著點花了。", "不能再輸了，回家。"] };
export function npcCasOwnLine(house, day, n) {
  const id = n && n.id, by = myBy(npcCasFix(house, day), id), net = Math.trunc(+by.net) || 0;
  if (!nwSeeded(house, id) || Math.abs(net) < nwPlan(n).save * NUM.casino.npcCas.ownLinePct / 100) return ""; // 輸贏夠大才講，平常照他自己的離場台詞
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
// 該離開了嗎：回傳原因（"stay" 時間到、"loss" 拿不出錢了、"house" 莊家吃緊）或 null
export function npcCasLeaveWhy(house, day, n, until, nowMs) {
  if (nowMs >= until) return "stay";
  if (npcCasRoom(house, day, n).ok) return null;
  return casHouseLevel(house) === "ok" && !casWorldLow(house, NUM.casino.world) ? "loss" : "house";
}

// 要不要再拿壹張牌。cards：他的牌；up：莊家明牌的點數（casPoint）
export function npcCasHit(style, cards, up, P = null, seen = null, rnd = RNG) {
  const h = casHand(cards), t = h.total;
  if (h.bust || h.charlie || t >= 21) return false;
  if (P && P.bj) return npcCasHitOwn(P.bj, h, npcCasHit(P.bj.base || "basic", cards, up), seen || {}, rnd);
  if (style === "careful") return t <= 11 || (t <= 13 && up >= 7); // 保守：早早停牌，莊家爆了才贏
  if (style === "bold") return t <= 16 || (h.soft && t <= 17); // 大膽：不到 17 就要
  if (style === "wild") return t <= 14 ? RNG() > 0.12 : t <= 17 ? RNG() < 0.3 + (up >= 7 ? 0.2 : 0) : t === 18 && h.soft ? RNG() < 0.4 : false; // 亂來：偶爾亂要、亂停
  // basic：大致照基本策略（硬牌）：12～16 莊家明牌 2～6 停、7 以上要；軟牌 17 以下要、軟 18 看莊家
  if (h.soft) return t <= 17 || (t === 18 && up >= 9);
  return t <= 11 || (t >= 12 && t <= 16 && up >= 7) || (t === 12 && up <= 3);
}
// 有自己打法的（決定 0259）：拿 base（不寫 basic）當底，再照資料打偏
//   wrongStand：本來要要牌（12～16）反而停的機率；extraHit：本來要停（12～15）卻再要壹張的機率；hit17：硬 17 還要的機率；standFrom／standP：硬牌到這個點數多半就停；follow：{ 打法名: 那個人這局要過牌，自己也跟著要的機率 }
function npcCasHitOwn(B, h, want, seen, rnd) {
  const t = h.total;
  if (t <= 11) return true;
  let hit = want;
  if (!h.soft && B.standFrom && t >= B.standFrom && rnd() < B.standP) hit = false;
  if (!h.soft && hit && t <= 16 && rnd() < (B.wrongStand || 0)) hit = false;
  else if (!h.soft && !hit && t <= 15 && rnd() < (B.extraHit || 0)) hit = true;
  if (!h.soft && t === 17 && rnd() < (B.hit17 || 0)) hit = true;
  if (!hit && t <= 16) for (const [k, p] of Object.entries(B.follow || {})) if (seen[k] && seen[k].hit && rnd() < p) return true;
  return hit;
}
// 旅客的打法資料（casino.play 指到 NUM.casino.npcCas.play；沒寫回 null，照舊）
export const npcCasPlayKey = n => (n && ncBox(n.casino) && NUM.casino.npcCas.play[n.casino.play] ? n.casino.play : "");
export const npcCasUp = dealer => (Array.isArray(dealer) && dealer.length > 1 ? casPoint(dealer[1]) : 0);
