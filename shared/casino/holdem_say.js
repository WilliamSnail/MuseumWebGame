// ================================================================
//  德州桌上的旅客什麼時候說話、說哪壹句（12-25，翊文：「npc玩家似乎不怎麼會講話」）。純函式：只改傳進來的桌子 t，規則和錢都不碰。
//  台詞：旅客自己的 casino.lines，沒寫用 holdem_lines.js。機率和句數：NUM.casino.holdem.say。
//  **不能洩漏底牌**：說不說、說哪句只看大家都看得到的（誰做了什麼、第幾手、第幾個動作、輸贏多少）和他的打法，亂數用祕密種子。這支不可以讀 s.hole、t.deck；
//    攤牌以後才由 holdem.js 把牌型名字（names）傳進來。test/casino/holdem_say.test.cjs 用「碰到底牌就丟錯」的桌子擋。
//  句數：壹位旅客壹手最多 perNpc 句、全桌最多 perHand 句（坐下、離座的招呼不算）。全下壹定要說，所以平常的話要先替「還可能全下的人」留位子（hdRoomFor）。
//  t.talk 最近 8 句：{ n 第幾句（壹直加）, uid, nick, text, hand, k 這手第幾個動作的時候說的, end 結算才說的 }。畫面照 k 排時間，跟動作壹起冒（ui_casino_holdem.js 的 speak）。
//  兩個人互相講（可以不寫）：content/npc/<id>.json 的 casino.about: [{ who 旅客 id, when 他做了什麼, say: [我說的話] }]。寫了的先說，沒有才用 react。
//  接話（可以不寫）：casino.reply: [{ who 旅客 id, hear 他那句裡的幾個字, say: [我回的話] }]。同桌還沒蓋牌的人聽到就回壹句（機率、壹手最多幾句、一來一回幾層在 NUM.casino.holdem.say.reply），句數另外算。
// ================================================================
import { casCatchOk, casStreak, npcCasFresh, npcCasOwnLine } from "./npc.js";
import { casCut, npcReplyCands } from "./npc_reply.js";
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { CAS_NPC_LINES, npcCasStyle } from "./npc.js";
import { HD_LINES } from "./holdem_lines.js";
import { HD_ITEM_ANY, HD_ITEM_OPEN, HD_ITEM_REPLY } from "./holdem_items_say.js";

export const HD_SAY_KINDS = ["allin", "raise", "fold", "call", "react", "board", "show", "steal", "lose", "idle", "greet"];
export const HD_SAY_LEN = 14; // 壹句最多幾個字（「{牌}」算三個）：泡泡最多兩行，再長會蓋到名牌和公共牌。npc_check、測試都看這個
export const HD_SAY_WHEN = ["allin", "raise", "fold", "call", "show", "steal", "lose"]; // about 的 when 可以寫這些
const HD_ITEM_CAST = Object.entries(HD_ITEM_REPLY).map(([id, reply]) => ({ id, casino: { reply } }));
const HD_KEEP = 10, HD_RECENT = 20; // 桌上留幾句、每位旅客記得自己最近說過幾句
const hdS = () => NUM.casino.holdem.say;
const hdNpcs = t => t.order.map(id => t.seats[id]).filter(s => s && s.npc && !s.leaving);
const hdWho = (ctx, id) => (Array.isArray(ctx.npcList) ? ctx.npcList : []).find(x => x && x.id === id) || null;
const hdDice = (t, ctx, tag) => mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${t.hand}|${t.acts | 0}|${tag}`, ctx.day))();
const hdOf = (list, r) => list[Math.floor(r * list.length)];
const hdStr = a => (Array.isArray(a) ? a.filter(x => typeof x === "string" && x.trim()) : []);

// 通用的那幾句（照打法）：自己寫的最近都說過了才拿來墊
const hdSpare = (n, kind) => (HD_LINES[npcCasStyle(n)] || {})[kind] || CAS_NPC_LINES[kind] || [];
// 這種時候他有哪些話可以說：自己寫的先用。輸、攤牌贏（沒寫 show 的）：自己的 lose、win 只有兩三句，跟通用的混著挑，才不會壹直重複
function hdPool(n, kind) {
  const L = (n && n.casino && n.casino.lines) || {}, own = hdStr(L[kind]);
  if (own.length && kind !== "lose") return own;
  return (kind === "show" ? hdStr(L.win) : own).concat(hdSpare(n, kind));
}
// 記壹句。同壹句不連著出現：桌上最近的、他自己最近說過的先不挑；都說過了，挑他隔最久的那句
function hdPut(t, ctx, s, pool, tag, o) {
  const talk = Array.isArray(t.talk) ? t.talk : (t.talk = []), mine = Array.isArray(s.npc.recent) ? s.npc.recent : (s.npc.recent = []), last = talk[talk.length - 1];
  const said = talk.filter(y => y.hand === t.hand).map(y => y.text); // 口頭禪一手一次
  pool = pool.filter(x => casCatchOk(x, said));
  if (o.spare) o = Object.assign({}, o, { spare: o.spare.filter(x => casCatchOk(x, said)) });
  const fresh = l => l.filter(x => !mine.includes(x) && !talk.some(y => y.text === x));
  let list = fresh(pool);
  if (!list.length && o.spare) list = fresh(o.spare);
  if (!list.length) list = pool.filter(x => x !== mine[mine.length - 1] && !(last && last.text === x));
  if (!list.length) return false;
  const raw = npcCasFresh(list, mine, hdDice(t, ctx, tag + "|line")), text = raw.split("{牌}").join(o.hand || "這手").slice(0, 30);
  casCut(text).forEach(part => { t.sayN = (t.sayN | 0) + 1; talk.push(Object.assign({ n: t.sayN, uid: s.uid, nick: s.nick, text: part, hand: t.hand, k: t.acts | 0 }, o.end ? { end: true } : {}, o.re ? { re: true } : {})); });
  if (talk.length > HD_KEEP) talk.splice(0, talk.length - HD_KEEP);
  mine.push(raw); if (mine.length > HD_RECENT) mine.splice(0, mine.length - HD_RECENT);
  if (!o.free) { s.npc.said = (s.npc.said | 0) + 1; t.said = (t.said | 0) + 1; }
  if ((o.depth | 0) < hdS().reply.depth) hdReply(t, ctx, s, text, o);
  return true;
}
// 聽到那句要不要接。o.skip：打完這手要走的人，不接
function hdReply(t, ctx, s, text, o) {
  const C = hdS().reply;
  if (!s.npc || (t.replied | 0) >= C.perHand) return;
  const near = hdNpcs(t).filter(x => x !== s && x.st !== "fold" && !(o.skip || []).includes(x.uid));
  const item = npcReplyCands(near, s.npc.id, text, HD_ITEM_CAST), can = item.length ? item : npcReplyCands(near, s.npc.id, text, ctx.npcList); // 道具那幾句有自己的接話
  const tag = `reply|${s.uid}|${t.sayN}`;
  if (!can.length || hdDice(t, ctx, tag) * 100 >= C.p) return;
  const [x, say] = hdOf(can, hdDice(t, ctx, tag + "|who"));
  t.replied = (t.replied | 0) + 1; // 先記再接：接的那句還會被回，一手的次數要算得到
  if (!hdPut(t, ctx, x, say, tag, { re: true, free: true, end: o.end, skip: o.skip, depth: (o.depth | 0) + 1 })) t.replied--;
}
// 有人用了大家看得到的道具、或那手結束公布。scene：holdem_items_say.js 的場合；by 用的人（他自己不講、不接）。
// 隱形眼鏡、做記號、後悔眼鏡不叫這裡：當下不能讓別人看出來
export function hdSayItem(t, ctx, by, scene, end) {
  const open = HD_ITEM_OPEN[scene], can = hdNpcs(t).filter(s => s.uid !== by && open[s.npc.id] && (end || s.st === "in" || s.st === "allin") && hdRoomFor(t, s, !!end));
  if (!can.length || hdDice(t, ctx, `item|${scene}|${by}`) * 100 >= (hdS().p[scene] ?? hdS().p.item)) return false;
  return hdItemLine(t, ctx, hdOf(can, hdDice(t, ctx, `item|${scene}|${by}|who`)), scene, by ? [by] : [], end);
}
function hdItemLine(t, ctx, s, scene, skip, end) {
  const heard = (t.talk || []).filter(y => y.hand === t.hand).map(y => y.text); // 同壹句壹手只說壹次
  const there = hdNpcs(t).some(x => x.npc.id === "v-wei"); // 阿嬤有壹句是叫阿偉的：阿偉不在桌上不說
  const pool = (HD_ITEM_OPEN[scene][s.npc.id] || []).concat(HD_ITEM_ANY[scene] || []).filter(x => (there || !x.startsWith("阿偉")) && !casCut(x).some(part => heard.includes(part)));
  return !!pool.length && hdPut(t, ctx, s, pool, `item|${scene}|${s.uid}`, { end: !!end, skip, depth: ["radio", "inkused", "inkwrote"].includes(scene) ? hdS().reply.depth : 0 }); // 收音機、藥水那句沒人接，才會是壹手壹句
}
// 那手結束：有人用過隱形眼鏡（公布了）；看到假的那位旅客自己發現
function hdItemEnd(t, ctx, bye) {
  const L = t.hiLast;
  if (!L || L.hand !== t.hand) return;
  const peek = L.peekFold || []; // 這幾位只走 inkwrote：走 fake 的話，有沒有被騙聽得出來
  for (const s of hdNpcs(t)) if ((L.fooled || []).includes(s.uid) && !peek.includes(s.uid) && !bye.includes(s.uid) && hdRoomFor(t, s, true)) hdItemLine(t, ctx, s, "fake", bye, true);
  const said = !!L.west && hdSayItem(t, ctx, "", "dereveal", true);
  if (L.inked && !said) hdSayItem(t, ctx, "", "inkused", true); // 隱形眼鏡那邊講過了就不講
  for (const s of hdNpcs(t)) if (peek.includes(s.uid) && !bye.includes(s.uid) && hdRoomFor(t, s, true) && hdDice(t, ctx, `item|inkwrote|${s.uid}`) * 100 < hdS().p.inkwrote && hdItemLine(t, ctx, s, "inkwrote", bye, true)) break;
}

// 還有沒有位子說。big（全下、結算）用到滿；平常的話要替自己和別人「等壹下全下」留壹句
function hdRoomFor(t, s, big) {
  const C = hdS(), said = (s.npc.said | 0) + 1, all = (t.said | 0) + 1;
  if (big) return said <= C.perNpc && all <= C.perHand;
  const may = hdNpcs(t).filter(x => x.st === "in"), me = may.includes(s) ? 1 : 0;
  return said + me <= C.perNpc && all + may.length <= C.perHand;
}
function hdTry(t, ctx, s, kind, pct, o = {}) {
  const tag = s.uid + "|" + kind;
  if (!hdRoomFor(t, s, o.big) || hdDice(t, ctx, tag) * 100 >= pct) return false;
  const n = hdWho(ctx, s.npc.id);
  return hdPut(t, ctx, s, o.pool || hdPool(n, kind), tag, o.pool ? o : Object.assign({ spare: hdSpare(n, kind) }, o));
}
// 全桌只有壹個人說：先擲要不要，再挑是誰
function hdOne(t, ctx, list, kind, pct, o = {}) {
  const can = list.filter(s => hdRoomFor(t, s, o.big));
  if (!can.length || hdDice(t, ctx, "one|" + kind) * 100 >= pct) return false;
  return hdTry(t, ctx, hdOf(can, hdDice(t, ctx, "who|" + kind)), kind, 100, o);
}
// 有人對「他做了這件事」有話要說的（casino.about）
function hdAbout(t, ctx, s, when, pct, o = {}) {
  if (!s.npc) return false;
  for (const x of hdNpcs(t)) {
    const n = x === s ? null : hdWho(ctx, x.npc.id), a = n && n.casino && Array.isArray(n.casino.about) ? n.casino.about.find(y => y && y.who === s.npc.id && y.when === when) : null;
    if (a && hdTry(t, ctx, x, `about|${s.npc.id}|${when}`, pct, Object.assign({ pool: hdStr(a.say) }, o))) return true;
  }
  return false;
}

// ---------- holdem.js 在這些時候叫 ----------
// 壹手開始：句數重算，兩手中間的閒聊
export function hdSayStart(t, ctx) {
  t.said = 0; t.replied = 0; t.acts = 0; hdNpcs(t).forEach(s => { s.npc.said = 0; });
  hdOne(t, ctx, hdNpcs(t), "idle", hdS().p.idle);
}
// 有人坐下（館友或別的旅客）：桌上壹位旅客打招呼
export function hdSaySit(t, ctx, uid) { hdOne(t, ctx, hdNpcs(t).filter(s => s.uid !== uid), "greet", hdS().p.greet); }
// 有人（館友或旅客）做完壹個動作。a：fold／check／call／raise／allin；next：還沒輪到、等壹下要說話的人
export function hdSayAct(t, ctx, s, a, next) {
  const P = hdS().p, kind = a === "check" ? "call" : a;
  t.acts = (t.acts | 0) + 1; // 第幾個動作：話照這個排時間；重複送的動作也靠它擋（holdem.js 的 hdAt），每個動作都要加
  if (s.npc && s.npc.quirk === "ringfold") { s.npc.quirk = ""; if (hdDice(t, ctx, s.uid + "|ringfold") * 100 < P.ringfold && hdRoomFor(t, s, false) && hdItemLine(t, ctx, s, "ringfold", [])) return; }
  if (s.npc && hdQuirk(t, ctx, s, a)) return;
  if (s.npc) hdTry(t, ctx, s, kind, P[a], { big: kind === "allin" });
  if (a !== "check" && hdAbout(t, ctx, s, kind, P.about)) return; // 過牌不算做了什麼
  if (kind === "allin") hdOne(t, ctx, hdNpcs(t).filter(x => x !== s && next.includes(x.uid)), "react", P.react);
}
// 個性使出來的那壹下（決定 0259，旅客檔 casino.quirk）：賭氣、縮回去（holdem.js 記在 s.npc.quirk）、河牌跟注（river）。只看他做了什麼，不看牌
function hdQuirk(t, ctx, s, a) {
  const why = s.npc.quirk || (a === "call" && t.board.length === 5 ? "river" : "");
  s.npc.quirk = "";
  if (!why) return false;
  const n = hdWho(ctx, s.npc.id), pool = hdStr(n && n.casino && n.casino.quirk && n.casino.quirk[why]);
  return !!pool.length && hdTry(t, ctx, s, "quirk|" + why, hdS().p.quirk, { pool, big: why !== "river" });
}
// 翻出公共牌（三張、第四張、第五張）
export function hdSayBoard(t, ctx) { hdOne(t, ctx, hdNpcs(t).filter(s => s.st === "in"), "board", hdS().p.board); }
// 壹手結束。o：{ how "fold"｜"showdown", net { uid: 輸贏 }, names 攤牌的人的牌型, bb, bye: [打完要走的 uid] }。先說離座的，再贏的，再輸的（輸得多的先說、也比較常說；半路蓋牌的已經說過了，不再說輸），館友贏大的有人喝采
export function hdSayEnd(t, ctx, o) {
  const C = hdS(), list = hdNpcs(t), bye = o.bye || [], end = { end: true, big: true, skip: bye }, net = s => o.net[s.uid] || 0;
  list.filter(s => bye.includes(s.uid)).forEach(s => hdSayLeave(t, ctx, s, true, bye));
  hdNotice(t, ctx, o, list.filter(s => !bye.includes(s.uid)), end); // 先說：句數滿了也輪得到
  hdItemEnd(t, ctx, bye);
  const kind = o.how === "showdown" ? "show" : "steal";
  for (const s of list.filter(x => net(x) > 0)) {
    if (!bye.includes(s.uid)) hdTry(t, ctx, s, kind, C.p[kind], Object.assign({ hand: (o.names || {})[s.uid] }, end));
    hdAbout(t, ctx, s, kind, C.p.about, end);
  }
  for (const s of list.filter(x => net(x) < 0).sort((x, y) => net(x) - net(y))) {
    const [lo, hi, full] = C.lose, pct = lo + (hi - lo) * Math.min(1, -net(s) / (full * o.bb));
    if (!bye.includes(s.uid) && (o.names || {})[s.uid]) hdTry(t, ctx, s, "lose", pct, end);
    hdAbout(t, ctx, s, "lose", pct, end);
  }
}
// 注意到你（決定 0255）：這張桌子連贏、連輸，或贏 cheerBB 個大盲以上，壹位旅客說壹句。半路蓋牌不算輸、不中斷。壹手只挑壹位館友
function hdNotice(t, ctx, o, list, end) {
  const C = hdS();
  let said = false;
  for (const s of t.order.map(id => t.seats[id])) {
    if (!s || s.npc || !(s.uid in o.net)) continue;
    const v = o.net[s.uid], kind = casStreak(s, v > 0 ? 1 : v < 0 && s.st !== "fold" ? -1 : 0, v >= C.cheerBB * o.bb);
    if (kind && !said) said = hdOne(t, ctx, list, kind, 100, end);
  }
}
// 坐下答應的那句、離座的招呼：壹定說，不算在句數裡
export function hdSayLeave(t, ctx, s, end, skip) { const own = npcCasOwnLine(ctx.house, ctx.day, hdWho(ctx, s.npc.id)); hdPut(t, ctx, s, own ? [own] : hdPool(hdWho(ctx, s.npc.id), "leave"), s.uid + "|leave", { free: true, end, skip }); }
export function hdSayText(t, ctx, s, text) { if (text) hdPut(t, ctx, s, [text], s.uid + "|accept", { free: true }); }
