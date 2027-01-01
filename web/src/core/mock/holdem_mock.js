// 德州的假牌局（11-22；12-23 換立體桌時搬來這裡、補到每個樣子都有）：網址 ?mock&holdem=…#casino:德州
//   說明的字要壹個個看（12-25）：raised 有人加注，bb 我是大盲可以過牌、check 沒人下注、callall 跟注要用光、folded 我蓋牌了、allin 我全下了、short 籌碼不夠下壹手、lose 輸了（邊池超過我放的、金額很長）、win 大家都蓋牌、three 三個人剛放盲注（手機兩邊最擠）、zero 我沒放籌碼就蓋牌（贏的人名字很長）、nosend 按了送不出去（加 &stuck=1：存檔也卡住，動作還是要送得到伺服器）、six 六個人攤牌（每個位子的牌型都看得到）
//   旅客來問「可以坐嗎？」（決定 0241）：ask 攤牌以後、另外三位在桌上，ask5 坐了五個人，askwait 只有我在等人，askplay 打到壹半輪到我（小卡掛著的時候下壹手開始了）。來問的是阿茶
//   攤牌的演出和比牌（12-25）：show 我贏、showlose 我輸、showtie 平分（先是輪到別人，兩秒後打完）；tie 直接看平分的結算、loselong 我輸光而且說明那句最長
//   yield 坐滿了、我在等旅客讓位（按「不等了」就取消）
//   open 還沒開桌（選盲注）、wait 開好桌等人、join 被邀請來坐、play 輪到我（超時過 1 次）、full 六個人坐滿輪到我（阿茶是畫好頭像的旅客、小雨是還沒畫的）、other 輪到別人、over 攤牌（有邊池、兩位贏家）
// 形狀照 shared/casino/holdem.js 的 casHView（手寫的，不是錄的）。每次叫 tick 都把倒數重設，畫面停著不會跳走
import { NUM } from "../../../../shared/core/config.js";
import { mockAsk, tableMockAsk } from "./table_mock.js";
export function holdemMockView(mode, me, now = Date.now()) {
  const H = NUM.casino.holdem, ME = me, FU = "u-fu", KK = "u-kk", XY = "npc:v-xiaoyu", MI = "u-mi", CH = "npc:v-lantern";
  const seat = (uid, nick, o) => Object.assign({ uid, nick, stack: 0, put: 0, bet: 0, st: "in", me: uid === ME, btn: false, hole: [-1, -1], timeouts: 0, last: null, leaving: false, npc: uid.startsWith("npc:"), say: null, sitOut: false }, o);
  const view = { game: "holdem", pid: "mock-pid", hand: 12, phase: "play", street: 2, board: [45, 38, 1, 21], now, deadline: now + 24000, level: { lv: 1, sb: 5000, bb: 10000, levels: H.levels }, buy: { min: 400000, max: 2000000 }, rake: { pct: H.rakePct, capBB: H.rakeCapBB, cap: H.rakeCapBB * 10000 }, pot: 0, toAct: ME, curBet: 40000, E: 600000, res: null, rev: 1, sitting: true, seatsMax: 6, talk: [], chips: 9960000, pairLeft: H.pairDay };
  const log = [{ uid: XY, nick: "小雨", a: "raise", amt: 20000, street: 1 }, { uid: KK, nick: "老K", a: "call", amt: 20000, street: 1 }, { uid: FU, nick: "阿福", a: "raise", amt: 40000, street: 2 }, { uid: XY, nick: "小雨", a: "fold", amt: 0, street: 2 }, { uid: KK, nick: "老K", a: "call", amt: 40000, street: 2 }];
  if (mode === "over") {
    Object.assign(view, { phase: "over", street: 3, board: [45, 38, 1, 21, 30], deadline: now + 11000, toAct: null, curBet: 0, pot: 0, res: { hand: 12, how: "showdown", winners: [ME, FU], pot: 500000, rake: 25000, net: { [ME]: 140000, [FU]: 85000, [KK]: -200000, [XY]: -50000 }, board: [45, 38, 1, 21, 30], street: 3, cards: { [ME]: [12, 25], [FU]: [7, 20], [KK]: [3, 16] }, names: { [ME]: "三條", [FU]: "壹對", [KK]: "壹對" },
      pots: [{ amount: 200000, winners: [ME], elig: [ME, FU, KK] }, { amount: 300000, winners: [FU], elig: [FU, KK] }] } }); // 我和小雨各放 5 萬、阿福和老K 各放 20 萬：數字要對得起來，看照片的人會算
    view.seats = [seat(XY, "小雨", { stack: 100000, hole: [], st: "idle", last: { a: "fold", amt: 0 }, say: "下一手再來。" }), seat(FU, "阿福", { stack: 560000, hole: [], st: "idle", btn: true, last: { a: "raise", amt: 200000 } }), seat(KK, "老K", { stack: 0, hole: [], st: "idle", last: { a: "call", amt: 200000 } }), seat(ME, "測試館友", { stack: 540000, hole: [], st: "idle", last: { a: "allin", amt: 50000 } })];
    view.log = log.slice(-8);
    return view;
  }
  if (mode === "wait") return Object.assign(view, { hand: 0, phase: "wait", street: 0, board: [], deadline: 0, toAct: null, curBet: 0, log: [], seats: [seat(ME, "測試館友", { stack: 1000000, hole: [], st: "idle" })] }); // 開好桌，等人來
  const other = mode === "other";
  view.seats = [seat(XY, "小雨", { stack: 210000, put: 60000, st: "fold", last: { a: "fold", amt: 0 }, say: "這手不跟了。" }),
    seat(FU, "阿福", { stack: 520000, put: 80000, bet: 40000, btn: true, last: { a: "raise", amt: 40000 } }),
    seat(KK, "老K", { stack: 150000, put: 80000, bet: 40000, last: other ? null : { a: "call", amt: 40000 } }),
    seat(ME, "測試館友", { stack: 380000, put: other ? 80000 : 60000, bet: other ? 40000 : 20000, hole: [12, 25], timeouts: other ? 0 : 1, last: other ? { a: "call", amt: 20000 } : null })];
  if (other) { view.toAct = KK; view.deadline = now + 17000; view.seats[2].bet = 20000; view.seats[2].put = 60000; view.curBet = 40000; view.seats[2].last = null; }
  if (mode === "full") { // 六個人坐滿、每個人都有動作
    const s = view.seats; s[0] = seat(FU, "阿福", { stack: 520000, put: 80000, bet: 40000, btn: true, last: { a: "raise", amt: 40000 } }); s[1] = seat(XY, "小雨", { stack: 210000, put: 20000, st: "fold", last: { a: "fold", amt: 0 } });
    s.splice(2, 1, seat(KK, "名字很長的館友老K", { stack: 523400, put: 60000, bet: 40000, last: { a: "call", amt: 40000 } })); s.push(seat(MI, "阿咪", { stack: 12345600, put: 60000, bet: 40000, last: { a: "call", amt: 40000 } }), seat(CH, "阿茶", { stack: 0, put: 60000, bet: 40000, st: "allin", last: { a: "allin", amt: 40000 } }));
    log.push({ uid: CH, nick: "阿茶", a: "allin", amt: 40000, street: 2 });
  }
  if (mode === "join") Object.assign(view, { sitting: false, toAct: KK, seats: view.seats.filter(x => !x.me) }); // 被邀請來，還沒坐下
  view.pot = view.seats.reduce((a, s) => a + s.put, 0);
  view.log = log.slice(-8);
  if (!other && mode !== "join") view.legal = { check: false, call: 20000, minTo: 80000, maxTo: 400000, canRaise: true, fold: true };
  return view;
}
// 說明的字每壹種都要有得看：從「輪到我」「攤牌」改幾個欄位
const HINTS = {
  yi: v => { HINTS.big(v); v.seats.forEach(s => { s.stack = 123456000; s.put = 150000000; s.bet = 123400000; }); v.pot = 750000000; v.curBet = 123400000; },
  shove: v => { if (v.legal) v.legal.minTo = v.legal.maxTo; }, // 有加注權但只能全下：蓋牌、跟注、全下三顆
  big: v => { v.seats.filter(s => !s.me).forEach((s, i) => { Object.assign(s, { nick: ["名字很長的館友老K", "賣傘的老闆", "穿黑衣服的人", "名字六個字喔", "退休的郵差"][i], stack: 12345600 + i * 1110000, put: 15000000, bet: 12340000 + i * 1010000, st: "in", last: { a: "raise", amt: 12340000 + i * 1010000 }, uid: i % 2 ? ["", "npc:c-umbrella", "", "npc:c-black"][i] : s.uid.split("npc:").join("u-") }); s.npc = s.uid.startsWith("npc:"); }); Object.assign(v, { street: 3, board: [45, 38, 1, 21, 30] }); const me = v.seats.find(s => s.me); Object.assign(me, { stack: 98760000, put: 12340000, bet: 9870000 }); v.log = v.seats.filter(s => !s.me).map(s => ({ uid: s.uid, nick: s.nick, a: "raise", amt: s.bet, street: 2 })); v.curBet = 16380000; v.legal = { check: false, call: 6510000, minTo: 32760000, maxTo: 98760000, canRaise: true, fold: true }; }, // 最難排的：坐滿、名字六個字以上、金額都是四位數
  raised: v => { v.seats[3].timeouts = 0; },
  three: v => { const [, fu, kk, me] = v.seats; v.seats.shift(); Object.assign(v, { street: 0, board: [], curBet: 1000, level: Object.assign({}, v.level, { lv: 0, sb: 500, bb: 1000 }), legal: { check: false, call: 1000, minTo: 2000, maxTo: 99500, canRaise: true, fold: true }, log: [] }); Object.assign(fu, { stack: 88500, put: 500, bet: 500, btn: false, last: { a: "sb", amt: 500 } }); Object.assign(kk, { stack: 98500, put: 1000, bet: 1000, last: { a: "bb", amt: 1000 } }); Object.assign(me, { stack: 99500, put: 0, bet: 0, btn: true, timeouts: 0, last: null }); }, // 三個人、剛放盲注：手機左右兩家的籌碼和下注最擠
  busy: v => { v.seats.forEach(x => Object.assign(x, { put: 0, bet: 0, st: "idle", hole: [], last: null, timeouts: 0, say: null })); Object.assign(v, { phase: "wait", waitWhy: "busy", board: [], toAct: null, deadline: null, pot: 0, curBet: 0, log: [], legal: null, res: null }); },
  bb: v => { const [xy, fu, kk, me] = v.seats; Object.assign(v, { street: 0, board: [], curBet: 10000, legal: { check: true, call: 0, minTo: 20000, maxTo: 390000, canRaise: true, fold: true }, log: [{ uid: xy.uid, nick: xy.nick, a: "fold", amt: 0, street: 0 }, { uid: fu.uid, nick: fu.nick, a: "call", amt: 10000, street: 0 }, { uid: kk.uid, nick: kk.nick, a: "call", amt: 10000, street: 0 }] }); Object.assign(fu, { put: 10000, bet: 10000, last: { a: "call", amt: 10000 } }); Object.assign(kk, { put: 10000, bet: 10000, last: { a: "call", amt: 10000 } }); Object.assign(me, { put: 10000, bet: 10000, timeouts: 0, last: { a: "bb", amt: 10000 } }); xy.put = 0; },
  check: v => { v.seats.forEach(s => { s.put -= s.bet; s.bet = 0; s.timeouts = 0; if (s.st === "in") s.last = null; }); Object.assign(v, { curBet: 0, log: v.log.slice(0, 2), legal: { check: true, call: 0, minTo: 10000, maxTo: 380000, canRaise: true, fold: true } }); },
  callall: v => { const me = v.seats[3]; me.stack = 15000; me.timeouts = 0; v.legal = { check: false, call: 15000, minTo: 35000, maxTo: 35000, canRaise: false, fold: true }; },
  folded: v => { const me = v.seats[3]; Object.assign(me, { st: "fold", hole: [], timeouts: 0, last: { a: "fold", amt: 0 } }); const kk = v.seats[2]; Object.assign(kk, { put: 120000, bet: 80000, last: { a: "raise", amt: 80000 } }); v.curBet = 80000; v.toAct = v.seats[1].uid; v.legal = null; v.log[4] = { uid: kk.uid, nick: kk.nick, a: "raise", amt: 80000, street: 2 }; v.log.push({ uid: me.uid, nick: me.nick, a: "fold", amt: 0, street: 2 }); }, // 老K 又加，輪回阿福
  allin: v => { const me = v.seats[3]; Object.assign(me, { st: "allin", stack: 0, bet: 400000, put: 440000, timeouts: 0, last: { a: "allin", amt: 400000 } }); Object.assign(v, { toAct: v.seats[2].uid, legal: null, curBet: 400000 }); v.log.push({ uid: me.uid, nick: me.nick, a: "allin", amt: 400000, street: 2 }); },
  short: v => { const me = v.seats[3]; Object.assign(me, { st: "idle", stack: 8000, put: 0, bet: 0, hole: [], timeouts: 0, sitOut: true, last: null }); const mi = v.seats[4]; Object.assign(mi, { put: 40000, bet: 20000, last: null }); v.toAct = mi.uid; v.legal = null; },
  lose: v => { const [xy, fu, kk, me] = v.seats, r = v.res; Object.assign(r, { winners: [fu.uid], pot: 25183400, rake: 30000, net: { [xy.uid]: -123400, [fu.uid]: 12813400, [kk.uid]: -12340000, [me.uid]: -380000 }, cards: { [me.uid]: [12, 25], [fu.uid]: [5, 20], [kk.uid]: [3, 16] }, names: { [me.uid]: "三條", [fu.uid]: "順子", [kk.uid]: "壹對" }, pots: [{ amount: 1263400, winners: [fu.uid], elig: [me.uid, fu.uid, kk.uid] }, { amount: 23920000, winners: [fu.uid], elig: [fu.uid, kk.uid] }] }); me.stack = 0; fu.stack = 25600000; kk.nick = "名字很長的館友老K"; },
  loselong: v => { HINTS.lose(v); const [, fu, kk, me] = v.seats, r = v.res; v.board = r.board = [45, 6, 19, 38, 1]; r.cards = { [me.uid]: [8, 21], [fu.uid]: [9, 22], [kk.uid]: [3, 16] }; r.names = { [me.uid]: "葫蘆", [fu.uid]: "葫蘆", [kk.uid]: "葫蘆" }; }, // 輸光、說明那句最長：三個人都是葫蘆，桌上三張 7
  six: v => { const [xy, fu, kk, me] = v.seats, r = v.res, mi = Object.assign({}, kk, { uid: "u-mi", nick: "阿咪", stack: 1180000 }), ch = Object.assign({}, kk, { uid: "npc:v-lantern", nick: "阿茶", npc: true }); v.seats.push(mi, ch); xy.last = kk.last; xy.say = null; Object.assign(r.net, { [mi.uid]: -200000, [ch.uid]: -200000 }); Object.assign(r.cards, { [xy.uid]: [6, 19], [mi.uid]: [9, 22], [ch.uid]: [10, 23] }); Object.assign(r.names, { [xy.uid]: "壹對", [mi.uid]: "皇家同花順", [ch.uid]: "皇家同花順" }); }, // 最長的牌型名字，看放不放得下
  tie: v => { const [xy, fu, kk, me] = v.seats, r = v.res; Object.assign(r, { net: { [me.uid]: 37500, [fu.uid]: 37500, [kk.uid]: -50000, [xy.uid]: -50000 }, cards: { [me.uid]: [0, 9], [fu.uid]: [13, 22] }, names: { [me.uid]: "高牌", [fu.uid]: "高牌" }, pots: [{ amount: 500000, winners: [me.uid, fu.uid], elig: [me.uid, fu.uid] }] }); kk.last = { a: "fold", amt: 0 }; }, // 兩個人都是 A 高：平分
  zero: v => { const [xy, fu, kk, me] = v.seats; kk.nick = "阿福福（很長的職稱）"; v.res = { hand: 12, how: "fold", winners: [kk.uid], pot: 12345000, rake: 0, net: { [xy.uid]: 0, [fu.uid]: -5000, [kk.uid]: 5000, [me.uid]: 0 }, board: [], street: 0, pots: [{ amount: 12345000, winners: [kk.uid], elig: [kk.uid] }] }; v.board = []; me.last = { a: "fold", amt: 0 }; }, // 底池故意寫很大，看手機放不放得下
  win: v => { const [xy, fu, kk, me] = v.seats; v.res = { hand: 12, how: "fold", winners: [me.uid], pot: 180000, rake: 9000, net: { [xy.uid]: -50000, [fu.uid]: -60000, [kk.uid]: -10000, [me.uid]: 111000 }, board: v.board, street: 2, pots: [{ amount: 180000, winners: [me.uid], elig: [me.uid] }], back: { uid: me.uid, amt: 230000 } }; v.board = v.board.slice(0, 4); },
};
// 開著的桌的假資料：?mock&tables=none｜one｜three&holdem=open
export function holdemTablesMock(search) {
  const n = (/[?&]tables=(\w+)/.exec(search) || [])[1], seat = (uid, nick, npc, playing = true) => ({ uid, nick, npc, playing });
  const at = Date.now(), lv = i => { const [sb, bb] = NUM.casino.holdem.levels[i]; return { bl: [sb, bb], min: bb * NUM.casino.holdem.buyMinBB }; };
  const a = { ...lv(0), free: 3, open: true, at, seats: [seat("u-mi", "阿咪", false), seat("u-fu", "阿福", false), seat("npc:v-wei", "阿偉", true)] };
  const b = { ...lv(1), free: 0, open: false, at, seats: [seat("u-kk", "名字很長的館友老K", false), seat("u-ch", "阿茶", false), seat("u-xy", "小雨", false), seat("u-dd", "大華", false), seat("u-ee", "美美", false), seat("u-ff", "阿傑", false, false)] };
  const c = { ...lv(3), free: 4, open: true, at, seats: [seat("u-rich", "有錢人", false), seat("npc:v-bin", "彬彬", true)] };
  return n === "one" ? { "p-a": a } : n === "three" ? { "p-a": a, "p-b": b, "p-c": c } : {};
}
const ASKS = { ask: "over", ask5: "six", askwait: "wait", askplay: "play" }, CHA = "v-lantern";
function askView(mode, me) {
  const v = hintView(ASKS[mode], me), now = v.now; v.seats = v.seats.filter(s => s.uid !== "npc:" + CHA);
  return Object.assign(v, { rev: 9, ask: mockAsk(CHA, "阿茶", now) });
}
// &wear=款式：我戴哪壹款（戒指、手錶）；&foe=ring-gold：老K 用那壹款
// 按了道具：記下來，之後每次要畫面都帶著（重新整理就忘了）。&foe=ring,us,swap：同時老K 也用了這幾樣（allin＝老K 全下、allme＝我全下）；&norest：後悔眼鏡還沒戴（配 holdem=over）
const tried = [];
function useMock(d, me) {
  const foe = (/[?&]foe=([a-z,-]+)/.exec(location.search) || [])[1], wear = (/[?&]wear=([a-z]+)/.exec(location.search) || [])[1], add = (uid, nick) => (k0, style = k0.split("-")[1]) => tried.push((v, k = k0.split("-")[0]) => v.hi.pub.push({ k, uid, nick, ...(style ? { style } : {}), ...(k === "us" ? { to: uid === me ? d.to : "u-fu", toNick: uid === me && d.to === "u-kk" ? "老K" : "阿福" } : {}) }));
  if (["choco", "ring", "watch", "us", "swap"].includes(d.item)) add(me, "測試館友")(d.item, d.item === "ring" ? wear : d.item === "watch" ? "gear" : undefined);
  if (d.item === "us") tried.push(v => { v.hi.seen = { kind: "us", to: d.to, idx: 1, card: 23 }; }); if (d.item === "west") tried.push(v => { v.hi.seen = { kind: "west", to: d.to, cards: [0, 23] }; });
  if (d.item === "relabel") tried.push(v => { v.hi.relabel = { idx: d.idx, card: d.card }; });
  if (d.item === "meta") { add(me, "測試館友")("meta"); tried.push(v => { const who = v.seats.find(x => x.uid === d.to) || {}; v.seats.find(x => x.me).lit = true; v.hi.why.meta = "這手問過了。"; v.hi.meta = d.ask === "habit" ? { k: "habit", to: d.to, nick: who.nick, hands: 12, raises: 5, caught: 2 } : { k: "odds", pct: 62, open: v.board.length }; }); }
  if (d.item === "swap") tried.push(v => { v.seats.find(x => x.me).hole[d.idx] = 40; }); if (d.item === "regret") tried.push(v => { v.hi.rest = [30, 44]; });
  const push = uid => tried.push(v => { const s = v.seats.find(x => x.uid === uid); Object.assign(s, { st: "allin", bet: s.bet + s.stack, put: s.put + s.stack, stack: 0, last: { a: "allin", amt: s.bet + s.stack } }); });
  if (foe) foe.split(",").forEach(k => (k === "allin" ? push("u-kk") : k === "allme" ? push(me) : add("u-kk", "老K")(k)));
}
// 賭神版的假資料：網址加 &god（&seen＝用過有框眼鏡、有人看了我、有人戴過隱形的；&used＝道具大多用過了；&west＝隱形眼鏡看到對手兩張）
function godView(v) {
  const q = typeof location === "undefined" ? "" : location.search, got = /[?&]got=([a-z,]+)/.exec(q);
  if (got && v.phase === "over") v.playGot = got[1].split(","); // &got=choco,west：這手打牌拿到的（配 over，兩種桌都算）
  if (!/[?&]god\b/.test(q)) return v;
  const used = /[?&]used\b/.test(q), over = v.phase === "over";
  const why = used ? { choco: "這手吃過了。", ring: "這手轉過了。", us: "這手已經用過眼鏡或變牌。", west: "這手已經用過眼鏡或變牌。", swap: "這手已經用過眼鏡或變牌。", regret: over ? "" : "這手打完才能用。" } : { choco: "", ring: "", us: "", west: "", swap: "", regret: over ? "" : "這手打完才能用。" };
  if (v.phase !== "play" || v.toAct !== (v.seats.find(x => x.me) || {}).uid) Object.assign(why, { choco: "輪到你的時候才能用。", ring: "輪到你的時候才能用。", us: "輪到你的時候才能用。", west: "輪到你的時候才能用。", swap: "輪到你的時候才能用。" });
  v.ed = "god";
  v.play = { choco: 3, regret: 8, west: 28 };
  if (/[?&]gift\b/.test(q)) v.giftNew = { choco: 6, regret: 6, west: 6, us: 6, ring: 1 };
  v.hi = { pub: [], west: false, have: { choco: 3, regret: 3, west: 3, us: 3, ring: true }, why };
  if (/[?&]radio\b/.test(q)) { // 口袋收音機：&radio=busy 是別人正在放
    const busy = /radio=busy/.test(q), dj = (/[?&]dj=me\b/.test(q) ? v.seats.find(s => s.me) : v.seats.filter(s => !s.me)[+(/[?&]dj=(\d)/.exec(q) || [0, 0])[1]] || {}).uid; // &dj=0／1／2 哪壹位對手放的，&dj=me 自己放的
    v.radio = { tune: /radio=none/.test(q) ? "" : "b", why: v.phase !== "play" ? "開局以後才能放。" : busy ? "等這首放完。" : "", until: busy ? v.now + 600000 : 0 };
    if (busy) v.radio.by = { uid: dj, nick: "老K", tune: "d" };
    if (busy) v.hi.pub.push({ k: "radio", uid: dj, nick: "老K", tune: "d" });
  }
  { const d = /[?&]dealer=(\d)/.exec(q); if (d) v.seats.forEach((x, i) => { x.btn = i === +d[1]; }); } // &dealer=N：第幾位當莊家（看「D」的位置）
  if (/[?&]worn\b/.test(q)) v.seats.forEach((x, i) => { x.worn = ["black", "ruby", "jade"][i % 3]; if (i % 3 < 2) x.watch = "gear"; }); // 名牌上的戒指、手錶小圖
  { const w = (/[?&]wear=([a-z]+)/.exec(q) || [])[1]; if (w) v.hi.wear = v.hi.wearNext = w; }
  { const w = (/[?&]watch=([a-z]+)/.exec(q) || [])[1]; if (w) { v.hi.watch = v.hi.watchNext = w; why.watch = why.ring; } }
  if (/[?&]seen\b/.test(q)) { Object.assign(v.hi, { seen: { kind: "us", to: "u-fu", idx: 0, card: 11 }, pub: [{ k: "choco", uid: "u-kk", nick: "老K" }, { k: "us", uid: "u-fu", nick: "阿福", to: (v.seats.find(s => s.me) || {}).uid, toNick: "你", idx: 0 }], west: true }); }
  if (/[?&]west\b/.test(q)) v.hi.seen = { kind: "west", to: "u-fu", cards: [11, 24], card: 11, idx: 0 };
  if (/[?&]ink\b/.test(q)) { v.hi.have.ink = 4; v.hi.why.ink = v.phase === "play" ? "" : "輪到你的時候才能用。"; v.hi.marks = [{ card: 5, left: 4, over: true }, { card: 11, left: 7 }, { card: 24, left: 2 }]; if (/[?&]edit\b/.test(q)) v.hi.why.relabel = v.phase === "play" ? "" : "輪到你的時候才能用。"; if (/[?&]wrote\b/.test(q)) v.hi.relabel = { idx: 0, card: 0, by: /[?&]seen\b/.test(q) ? "老K" : undefined }; if (/[?&]edited\b/.test(q)) v.hi.edited = true; if (/[?&]inked\b/.test(q)) v.hi.inked = true; if (/[?&]inkback\b/.test(q)) v.hi.inkBack = true; if (/[?&]inkseen\b/.test(q)) v.hi.inkSeen = [{ nick: "老K", folded: true, card: 0 }]; if (/[?&]wore\b/.test(q)) v.hi.west = true; const mm = v.seats.find(s => s.me); if (/[?&]mymark\b/.test(q) && mm && mm.hole) v.hi.marks = mm.hole.map((c, i) => ({ card: c, left: i ? 0 : 7 })); if (/[?&]inkdone\b/.test(q)) v.hi.inkDone = [{ card: 5, seen: 2 }]; v.hi.glow = [{ uid: "u-kk", idx: 1, card: 24 }]; }
  if (/[?&]inkgift\b/.test(q)) v.giftNew = { ink: 6 };
  if (over && !/[?&]norest\b/.test(q)) v.hi.rest = [30, 44];
  // &meta：我有元宇宙眼鏡（&meta=odds 問過勝算、&meta=old 問過以後又翻了牌、&meta=habit 看過習慣、&meta=why 不能問、&meta=other 別人戴著）
  { const m = /[?&]meta(?:=([a-z]+))?/.exec(q); if (m) { const k = m[1] || "", me = v.seats.find(s => s.me), foe = v.seats.find(s => !s.me && s.st !== "fold") || v.seats[0];
    if (k === "other") foe.lit = true; else { v.hi.have.meta = { left: k === "why" ? 0 : 7, fee: 2000, perDay: 10 }; v.hi.why.meta = k === "why" ? "今天問滿了。" : k ? "這手問過了。" : v.phase === "play" && v.toAct === me.uid ? "" : "輪到你的時候才能用。"; }
    if (k === "odds" || k === "old") { me.lit = true; v.hi.meta = { k: "odds", pct: 95, open: k === "old" ? 0 : v.board.length }; } if (k === "habit") { me.lit = true; v.hi.meta = { k: "habit", to: foe.uid, nick: foe.nick, hands: 12, raises: 5, caught: 2 }; }
    if (over && k) v.hi.metaOops = "小助理：剛剛是系統更新。"; } }
  if (v.hand === 12) for (const f of tried) f(v);
  if (/[?&]duo\b/.test(q)) v.seats = v.seats.filter(s => s.me || s.uid === "u-fu"); // 兩個人的桌：其他位子是「邀人」
  return v;
}
function hintView(mode, me) { const f = HINTS[mode], v = holdemMockView(!f ? mode : ["lose", "loselong", "win", "six", "zero", "tie"].includes(mode) ? "over" : mode === "short" || mode === "big" || mode === "yi" ? "full" : "play", me); if (f) { f(v); if (v.phase === "play") v.pot = v.seats.reduce((a, s) => a + s.put, 0); } return v; }
// 旅客說的話：座位上的 say 換成伺服器給的樣子（shared/casino/holdem_say.js 的 t.talk）。?mock&holdem=talk ＝六個人坐滿、別人壹起說話，看泡泡會不會蓋到牌和底池；talk1 只有壹個人說（看得出是誰）；overtalk 攤牌以後贏的人說、sixtalk 六個人攤牌以後別人壹起說
const SAY = ["同花順。我剛剛壹直不敢講。", "算你運氣好。", "剛剛那手，我記在小本子上了。", "喔？終於有人醒了。", "我忘記我坐哪裡了，喔，這裡。"]; // 兩句是最長的 14 字
let round = 0; // 壹起說話的樣子每 4 秒半再說壹輪（倒數完會再要壹次畫面），泡泡壹直都在，好拍照
function withTalk(v, all) {
  const who = v.seats.filter((s, i) => (all === 1 ? i === v.seats.length - 1 : all === 2 ? i === 1 : all ? !s.me : s.say)), from = all ? round++ * who.length : 0;
  if (all) v.deadline = v.now + 4500;
  if (all === 2) v.seats.unshift(v.seats.splice(1, 1)[0]); // 阿福換到左上：手機兩邊的泡泡才會放在牌那壹排
  return Object.assign(v, { acts: 5, at: v.hand + ".5", talk: who.map((s, i) => ({ n: from + i + 1, uid: s.uid, nick: s.nick, text: all ? SAY[i % SAY.length] : s.say, hand: v.hand, k: 5 })) });
}
// 還沒開桌：按「坐下開桌」就變成等人
let waited = false; // 按過「不等了」
function yieldView(me) {
  const v = holdemMockView("full", me), mine = v.seats.find(s => s.me);
  v.seats = v.seats.filter(s => !s.me).concat(Object.assign({}, v.seats[0], { uid: "u-bo", nick: "阿寶", btn: false }));
  delete v.legal;
  return Object.assign(v, { rev: waited ? 3 : 2, sitting: false, toAct: v.seats[0].uid, pot: v.pot - mine.put, wait: waited ? null : { name: "阿茶", npc: (v.seats.find(s => s.nick === "阿茶") || {}).uid, until: v.now + 300000 }, queue: ["阿咪"], canSit: waited });
}
// 從打牌演到攤牌：第壹次給「輪到別人」，兩秒後時間到，再問就是打完的樣子
const SHOWS = { show: "over", showlose: "lose", showtie: "tie" }; let asked = 0;
function showdownView(mode, me) { const v = hintView(asked++ ? SHOWS[mode] : "other", me); if (asked < 2) v.deadline = v.now + 2000; else { v.rev = 2; v.deadline = v.now + NUM.casino.holdem.showMs; } return v; }
// 要求加入的假回答（&knock：桌上有人來問）
const joinReply = d => (d.act === "joinAsk" ? { ok: true, until: Date.now() + 60000 } : d.act === "joinCancel" || d.act === "joinAnswer" ? { ok: true } : null);
export function holdemAnswer(mode, d, me) {
  const r = answerFor(mode, d, me); // &knock：桌上有館友想坐下來
  if (r && r.view && typeof location !== "undefined" && /[?&]knock\b/.test(location.search)) r.view = Object.assign({}, r.view, { join: { uid: "u-mi", nick: "阿咪", until: Date.now() + 55000, seen: r.view.now } });
  return r;
}
function answerFor(mode, d, me) {
  const j = joinReply(d);
  if (j) return j;
  if (SHOWS[mode] && ["open", "buyin", "tick"].includes(d.act)) return { ok: true, pid: "mock-pid", view: withTalk(showdownView(mode, me)) };
  if (mode === "yield" && ["open", "buyin", "tick", "unwait"].includes(d.act)) { if (d.act === "unwait") waited = true; return { ok: true, pid: "mock-pid", view: yieldView(me) }; }
  try { if (mode === "first") localStorage.removeItem("pm-cas-hd-how"); else localStorage.setItem("pm-cas-hd-how", "1"); } catch (e) { /* 測試裡沒有 localStorage */ } if (mode === "first") mode = "wait"; // first：這台機器第壹次坐下，「怎麼玩」會自己打開；其他樣子當作看過了
  if (d.act === "act" && mode === "nosend") throw new Error("（假的）網路斷了");
  if (/^npcAsk/.test(d.act)) return Object.assign(tableMockAsk(d), { view: askView(mode, me) });
  if (ASKS[mode] && ["open", "buyin", "tick"].includes(d.act)) return { ok: true, pid: "mock-pid", view: withTalk(askView(mode, me)) };
  if (d.act === "item") { useMock(d, me); d = { act: "tick" }; }
  if (["open", "buyin", "tick"].includes(d.act)) return { ok: true, pid: "mock-pid", view: godView(withTalk(hintView(d.act === "open" || mode === "open" ? "wait" : mode === "join" && d.buy ? "play" : mode === "talk" || mode === "talk1" ? "full" : mode === "overtalk" ? "over" : mode === "sixtalk" ? "six" : mode, me), { talk: 3, talk1: 1, overtalk: 2, sixtalk: 3 }[mode])) };
  if (d.act === "item") return { ok: true, view: godView(withTalk(hintView("play", me))) };
  if (d.act === "npcInvite") return { ok: true, invite: { accepted: false, name: "米米", line: "今天手氣不好，先不打。" } }; // 壹檢查略過：旅客的名字照名單
  return d.act === "npcWho" ? { ok: true, off: [{ id: "v-poet", name: "阿墨", why: "正在別桌，約 6 分鐘" }, { id: "v-taxi", name: "成哥", why: "今天被邀滿了，明天再來" }, { id: "v-student", name: "小考", why: "剛婉拒你，23 分鐘後再邀" }], who: [{ id: "v-mimi", name: "米米", w: "ok" }, { id: "v-bai", name: "白伯", w: "rich" }, { id: "c-first", name: "第一位收藏者（？）", w: "rich" }, { id: "v-qian", name: "錢姐", w: "well" }, { id: "c-crier", name: "愛哭的高中生", w: "thin" }] } : null; // 壹檢查略過：旅客的名字照名單
}
