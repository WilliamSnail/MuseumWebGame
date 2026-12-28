// ================================================================
//  德州「賭神版」的牌桌道具（翊文 12-26；決定 0272）。純函式：只改傳進來的 t（桌子）、ctx（跟 holdem.js 同一個：wallets、day），亂數走 RNG。
//  這支不碰伺服器、不碰 holdem.js。接的人照下面做。
//
//  【要多的欄位】
//    t.ed      "god"＝賭神版；沒有這欄＝傳統版（舊桌也是）。開桌時寫，之後不改。傳統版每個道具動作都會被拒絕。
//    t.hiBy    { uid: { us 旅客在這桌的免費那次用掉了, n（旅客打了幾手）, at（旅客上次用的手數）, ring { 誰: 第幾手想過 } } }：跟著桌子，離座再坐還在
//    t.hiPub   這手全桌看得到的事 [{ k: "choco"|"ring"|"us"|"swap", uid, nick, to, toNick, idx }]（idx＝被看的是第幾張，只給被看的人）
//    t.hiLast  上一手 { hand, rest（沒發出來的公共牌）, folded [uid], west 有人用了西德款, inked 有人做了記號, edited 有人寫過假牌, inkBack [退一瓶藥水的人], inkSeen { 寫假牌的人: [{ nick, folded, card }] }, editedBy [寫的字打完還留著的人], peekFold [用有框看過又蓋牌的旅客], fooled [看到假牌的人] }
//    錢包 w.hdi 另外有 wear 戒指（沒寫＝玉尾戒）、watch 手錶（沒寫＝沒戴）。舊資料手錶記在 wear 的，照樣算手錶
//    座位 s.hi 這手的 { watch 看過錶, said 轉戒指或看錶已經有人接過話, used "us"|"west"|"swap", to, card（有框看到的那張）, idx, cards（隱形看到的兩張，照對方手牌順序）, choco, ring, style 轉的時候戴的款式, fake, relabel { idx, card, on 原本那張 }, shown [寫的字給人看到的牌] }：裡面有牌，整個 s.hi 不可以直接送網頁
//    座位 s.worn 這手算哪壹款戒指（沒寫＝玉尾戒）；s.watch 這手算哪壹款手錶（沒寫＝沒戴）。戒指和手錶各戴壹只（決定 0281）
//    座位 s.ink  這個人做的記號 [{ card, hand 做的那手, n 先後, gone 超過整桌上限、不再亮 }]：只放伺服器，不可以送網頁。離桌座位沒了，記號跟著沒
//    t.inkN     記號的流水號（分先後）
//    錢包 w.hdi { gift, inkGift 藥水送過了, inkCard 補送的藥水還沒按收下（幾瓶）, n 打過幾手賭神版, ink 藥水, choco, regret, west, us, ring, at { eye 兩種眼鏡合算, swap: 用的時候的 n }, free 免費那次美國款用掉的那一天, read { day, n, fake }, ped 哪一晚跟兜售的人買過, pedK 買哪一樣 }
//
//  【什麼時候叫】
//    hiGift(w)                 進德州（開桌、坐下）時叫。回送了什麼；送過回 null。要跳「開幕禮」卡就看回傳
//    hiStart(t, ctx)           casHStart 發完牌、旅客還沒動作之前
//    hiSettle(t, ctx)          hdSettle 裡 t.res = res 之後、牌堆和座位清掉之前
//    hiNpcTurn(t, uid, ctx)    hdNpcRun 裡，旅客決定動作之前
//    hiNpcPlan(t, uid, plan, lv, ctx)   旅客決定動作之後、照做之前。lv＝hdNpcPre 或 hdNpcMade 的級；回可能改過的 plan
//    hiView(t, uid, ctx)       併進 casHView 給那一個人的樣子
//
//  【玩家的動作】都帶 hand（畫面看到的第幾手）。回 { ok, reason?, again?, stale?, write? }
//    hiChoco(t, uid, ctx, hand)                吃巧克力：這次多 NUM…chocoMs（會改 t.deadline）
//    hiRing(t, uid, ctx, hand)                 轉戒指
//    hiWatch(t, uid, ctx, hand)                抬手看錶（只是動作）
//    hiPeek(t, uid, kind, to, ctx, hand)       kind "us"（有框）回 card、idx；"west"（隱形）回 cards（NUM…westCards 張）。只能給用的那個人
//    hiSwap(t, uid, idx, ctx, hand)            變牌，idx 0｜1。回 card（新的那張）只能給用的那個人
//    hiRegret(t, uid, ctx, hand)               後悔眼鏡。回 cards 只能給用的那個人
//    hiInk(t, uid, idx, ctx, hand)             隱形藥水：在自己第 idx 張底牌做記號
//    hiRelabel(t, uid, idx, card, ctx, hand)   寫假牌（開關 NUM…ink.edit）：在自己第 idx 張底牌上寫 card，這手戴眼鏡看這張的人看到 card
//    重送：已經成功的同一個動作回 again: true 和原本的結果，不多扣。
//
//  【不能漏】西德款用了以後，不要加 t.acts、t.log，不要重設 deadline，別人的畫面不能有任何變化（這手結束才說有人用過）。
//    伺服器照樣寫桌子和錢包，但是只把新的樣子送給用的那一位（別人收到「什麼都沒變」的更新，看得出有人用了）。
//  【隱形藥水】記號跟著那張牌（洗牌也是同一張），之後 NUM…ink.hands 手內，別的還沒蓋牌的人拿到它，只有做記號的人看得到（hiView 的 glow）。
//    一個人最多 NUM…ink.each 個亮著的，再多就是自己最舊的從下一手開始不亮，清單寫被新記號換掉（out.marks 的 over）。
//    別人做幾個都不影響我的，所以看不出別人做了什麼。
//    記號到期那一手給本人一行（out.inkDone）：他的畫面真的亮過幾手（m.seen，hiSeeGlow 記）。沒亮給他看過的不算，不然等於告訴他蓋掉的牌是哪張
//    跟隱形眼鏡的假牌撞在一起：記號優先。有框看到的那張如果是他自己做過記號的，看到真的；假牌也不挑任何做過記號的牌（不然一對就穿幫）。
//    用的時候要跟西德款一樣：不加 t.acts、t.log，只把新的樣子送給用的那一位。
//  美國款的免費那次：館友一天一次（開新桌不會再給），旅客一桌一次。
//  每 NUM…every 手一次：兩種眼鏡合起來算一次，變牌自己算。有人全下以後，眼鏡和變牌都不能用。
//  手數是照「那個人自己打過幾手賭神版」算（記在錢包），換桌、重開桌都不會重置。
// ================================================================
import { NUM } from "../core/config.js";
import { RNG, mulberry32, secretSeed } from "../core/logic_base.js";

const hiN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0), hiObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const hiC = () => NUM.casino.holdem.items, hiNpcSeat = s => !!(s && s.npc), hiRank = c => (c % 13 + 12) % 13;
export const HI_KINDS = ["choco", "regret", "west", "us"];
const hiInkC = () => hiC().ink;
const hiEditOn = () => !!(hiInkC().on && hiInkC().edit); // 寫假牌另外有開關
export const hiIsGod = t => !!t && t.ed === "god";

export function hiFix(w) {
  const h = hiObj(w.hdi) ? w.hdi : (w.hdi = {});
  for (const k of HI_KINDS.concat("n", "ink")) h[k] = hiN(h[k]);
  if (!hiObj(h.at)) h.at = {};
  return h;
}
// 開幕送的：每個帳號一次
export function hiGift(w) {
  if (!w) return null;
  const h = hiFix(w), C = hiC();
  const got = {}, give = k => { got[k] = Math.max(0, Math.min(C.gift[k], C.cap[k] - h[k])); h[k] += got[k]; };
  if (!h.gift) { HI_KINDS.forEach(give); h.gift = 1; h.ring = true; got.ring = 1; }
  if (C.ink.on && !h.inkGift) { give("ink"); h.inkGift = 1; if (h.giftSeen && got.ink) h.inkCard = got.ink; } // inkCard：看過開幕禮的人，另外跳壹張只寫藥水的卡 // 藥水比較晚上架：領過開幕禮的另外補一次
  return Object.keys(got).length ? got : null;
}

// 戴著的戒指、手錶（款式表 NUM.casino.rings）。開關關著：戒指是玉尾戒、沒有手錶。舊資料只有 wear 壹格，手錶記在裡面
const hiRings = () => NUM.casino.rings;
const hiStyle = k => (k && Object.prototype.hasOwnProperty.call(hiRings().list, k) ? hiRings().list[k] : null);
const hiRingKey = k => (hiRings().on && hiStyle(k) && !hiStyle(k).watch ? k : "jade"), hiWatchKey = k => (hiRings().on && (hiStyle(k) || {}).watch ? k : "");
export const hiWorn = w => hiRingKey(w && w.hdi && w.hdi.wear);
export const hiWatchOn = w => hiWatchKey(w && w.hdi && w.hdi.watch) || hiWatchKey(w && w.hdi && w.hdi.wear);
// 這手算哪壹款：開牌時記在座位上（hiStart），整手都讀它。打到壹半換款，下壹手才算。舊的牌桌資料手錶記在 s.worn
const hiHandRing = s => hiRingKey(s && s.worn);
const hiHandWatch = s => hiWatchKey(s && s.watch) || hiWatchKey(s && s.worn);
// 座位上別人看得到的：打著、比牌中送這手算的，沒開局（或坐著等下一手）送現在戴的。玉尾戒、沒戴手錶、旅客、開關關著都不寫
export function hiSeatWorn(v, t, ctx) {
  if (!hiIsGod(t) || !NUM.casino.holdem.items.on || !hiRings().on || !ctx || !ctx.wallets) return;
  for (const s of v.seats) {
    const o = t.seats[s.uid];
    if (o.npc) continue;
    const hand = t.phase !== "wait" && o.st !== "idle", k = hand ? hiHandRing(o) : hiWorn(ctx.wallets[s.uid]), c = hand ? hiHandWatch(o) : hiWatchOn(ctx.wallets[s.uid]);
    if (k !== "jade") s.worn = k;
    if (c) s.watch = c;
  }
}
export const hiIsWatch = style => !!(hiRings().on && style && (hiRings().list[style] || {}).watch);
// 輪到他的時候多幾毫秒（手錶）
export const hiExtraMs = (t, uid, ctx) => (hiIsGod(t) && hiC().on ? ((hiStyle(hiHandWatch(t.seats && t.seats[uid])) || {}).secs || 0) * 1000 : 0);

// 寶箱、打牌拿最多能存到幾個：開幕禮還沒領的，扣掉開幕那一份
// 藥水是後來才送的，有沒有領過另外記（inkGift）：還沒補領的也要留位子
export const hiRoom = (h, k) => hiC().cap[k] - ((k === "ink" ? h.inkGift : h.gift) ? 0 : hiC().gift[k]);
// 地下寶箱多給的（翊文 12-26；一天可以好幾次，決定 0279）。box 是哪一個箱子（網頁報的），同一天同一個只骰一次；一天最多 perDay 次
//   r 是伺服器給的 0～1，網頁不傳任何結果。第 1 次照整張表，之後只出 later 那幾樣
//   回 { got: 哪一樣|null, again 這個箱子骰過了, done 今天次數用完了, full 骰到了但放不下, write }
//   抽到的那樣滿了，換 later 裡下一樣沒滿的（不會換成 later 以外的）
//   開幕禮還沒領的，先把那份的位子留著：不然開幕禮補到上限，寶箱拿的那壹個等於沒拿
//   存檔 h.chest { day, n 今天骰幾次, done [骰過的箱子] }；舊的 { day, got } 算骰過 1 次
const hiChestRec = (h, day) => (hiObj(h.chest) && h.chest.day === day ? { day, n: Math.max(1, hiN(h.chest.n)), done: Array.isArray(h.chest.done) ? h.chest.done : [] } : { day, n: 0, done: [] });
export function hiChest(w, day, r, box = "") {
  const C = hiC();
  if (!C.on || !w) return { got: null, write: false };
  const h = hiFix(w), c = hiChestRec(h, day);
  if (c.done.includes(box)) return { got: null, again: true, write: false };
  if (c.n >= C.chest.perDay) return { got: null, done: true, write: false };
  const later = C.chest.later, first = c.n === 0, ink = first && C.ink.on, p = ink ? C.chest.ink.p : C.chest.p;
  const all = ink ? Object.assign({}, C.chest.w, { ink: C.chest.ink.w }) : C.chest.w;
  const kinds = first ? Object.keys(all) : later, sum = kinds.reduce((n, k) => n + all[k], 0);
  let got = null, hit = r < p;
  if (hit) {
    let x = (r / p) * sum, i = 0;
    while (i < kinds.length - 1 && x >= all[kinds[i]]) x -= all[kinds[i++]];
    const room = k => h[k] < hiRoom(h, k), at = Math.max(0, later.indexOf(kinds[i]));
    got = room(kinds[i]) ? kinds[i] : later.map((_, n) => later[(at + n) % later.length]).find(room) || null;
  }
  if (got) h[got]++;
  h.chest = { day, n: c.n + 1, done: c.done.concat(box) };
  return { got, full: hit && !got, write: true };
}

// 打牌拿（翊文 12-26）：兩種桌都算。一手打完叫壹次。翻牌前就蓋掉的不算
//   錢包 w.hdi.play { day, n 今天幾手, roll 離下壹個隱形眼鏡累計幾手（跨天）, west 上次拿隱形眼鏡是哪天, inkRoll, ink 藥水的同壹套 }
//   這手拿到的記在座位上（s.playGot），下一手開始清掉。開幕禮還沒領的，先留它的位子（跟寶箱一樣）
//   滿上限的那樣不給；隱形眼鏡一天最多一個，手數停在門檻等下壹次
export function hiPlayed(t, ctx) {
  const C = hiC();
  if (!C.on) return;
  for (const id of t.order) {
    const s = t.seats[id], w = ctx.wallets && ctx.wallets[id];
    if (!w || !s.hole.length || hiNpcSeat(s) || (s.st === "fold" && !(s.foldAt > 0))) continue;
    const h = hiFix(w), p = hiObj(h.play) ? h.play : (h.play = {});
    if (p.day !== ctx.day) { p.day = ctx.day; p.n = 0; }
    p.n = hiN(p.n) + 1;
    p.roll = Math.min(C.play.west, hiN(p.roll) + 1);
    const got = [], give = k => { if (h[k] >= hiRoom(h, k)) return false; h[k]++; got.push(k); return true; };
    for (const k of ["choco", "regret"]) if (p.n === C.play[k]) give(k);
    if (p.roll >= C.play.west && p.west !== ctx.day && give("west")) { p.west = ctx.day; p.roll = 0; }
    if (C.ink.on) { // 藥水自己壹個手數
      p.inkRoll = Math.min(C.play.ink, (p.inkRoll == null ? C.play.inkFrom : hiN(p.inkRoll)) + 1);
      if (p.inkRoll >= C.play.ink && p.ink !== ctx.day && give("ink")) { p.ink = ctx.day; p.inkRoll = 0; }
    }
    if (got.length) s.playGot = got;
  }
}

// 打牌拿還差幾手，給桌上那壹行用。只給本人；拿不到的那樣（今天拿過了、滿了）是 null
export function hiPlayLeft(w, day) {
  const C = hiC();
  if (!C.on || !w) return null;
  const h = hiFix(w), p = h.play || {}, n = p.day === day ? hiN(p.n) : 0;
  const today = k => (n < C.play[k] && h[k] < hiRoom(h, k) ? C.play[k] - n : null);
  const rare = (k, roll) => (p[k] !== day && h[k] < hiRoom(h, k) ? Math.max(1, C.play[k] - roll) : null);
  return Object.assign({ choco: today("choco"), regret: today("regret"), west: rare("west", hiN(p.roll)) }, C.ink.on ? { ink: rare("ink", p.inkRoll == null ? C.play.inkFrom : hiN(p.inkRoll)) } : null);
}

// 伺服器那一下（functions/casino/holdem.js 的 chestItem 只管讀寫）：w 是 null ＝ 沒進過賭場，不給也不建。
// 骰子用祕密種子，看「誰、哪一天、第幾次」，不看箱子的名字
export function hiChestFor(w, uid, day, secret, box) {
  if (!w) return { got: null, write: false };
  const n = hiChestRec(hiFix(w), day).n;
  return hiChest(w, day, mulberry32(secretSeed(`${secret}:hchest:${uid}:${day}:${n}`, day))(), typeof box === "string" ? box.slice(0, 80) : "");
}

const hiBy = (t, uid) => { const all = hiObj(t.hiBy) ? t.hiBy : (t.hiBy = {}); return all[uid] || (all[uid] = {}); };
const hiOwn = s => (hiObj(s.hi) ? s.hi : (s.hi = {}));
export const hiNote = (t, e) => { (Array.isArray(t.hiPub) ? t.hiPub : (t.hiPub = [])).push(Object.assign(e, { at: t.acts | 0 })); }; // at：第幾個動作之後，畫面照順序演
// 冷卻：上次用的時候之後，自己又打滿 every 手
const hiCoolKey = kind => (kind === "swap" ? "swap" : "eye"); // 兩種眼鏡同一個冷卻
function hiCool(t, s, kind, w) {
  const rec = hiNpcSeat(s) ? (t.hiBy && t.hiBy[s.uid]) || {} : hiFix(w);
  const at = rec.at && rec.at[hiCoolKey(kind)];
  return at == null ? 0 : Math.max(0, hiC().every - (hiN(rec.n) - at));
}
function hiMark(t, s, kind, w) {
  const rec = hiNpcSeat(s) ? hiBy(t, s.uid) : hiFix(w);
  if (!hiObj(rec.at)) rec.at = {};
  rec.at[hiCoolKey(kind)] = hiN(rec.n);
}
const hiUsFree = (t, s, w, day) => (hiNpcSeat(s) ? !(t.hiBy && t.hiBy[s.uid] && t.hiBy[s.uid].us) : hiFix(w).free !== day);
const hiUsLeft = (t, s, w, day) => (hiUsFree(t, s, w, day) ? 1 : 0) + (hiNpcSeat(s) ? 0 : hiFix(w).us);

// 現在能不能用。回原因（畫面寫在鈕上），能用回 ""。kind：choco ring us west swap regret ink
export function hiWhy(t, uid, kind, ctx) {
  if (!hiIsGod(t)) return "傳統版沒有道具。";
  const s = t.seats[uid], w = ctx.wallets && ctx.wallets[uid];
  if (!s) return "你不在這桌。";
  if (!hiNpcSeat(s) && !w) return "錢包讀不到。";
  if (hiNpcSeat(s) && (kind === "choco" || kind === "ring" || kind === "watch" || kind === "regret" || kind === "ink" || kind === "relabel")) return "旅客不用這個。";
  if (kind === "regret") {
    const L = t.hiLast;
    if (!L || L.hand !== t.hand || t.phase === "play") return "這手打完才能用。";
    if (!L.folded.includes(uid)) return "蓋牌的那手才能用。";
    if (!L.rest.length) return "公共牌都發完了。";
    return (L.used || []).includes(uid) || hiFix(w).regret > 0 ? "" : "沒有後悔眼鏡了。";
  }
  if (t.phase !== "play" || s.st !== "in" || t.toAct !== uid) return "輪到你的時候才能用。";
  const h = s.hi || {};
  if (kind === "ink") return !hiInkC().on ? "還沒開放。" : h.ink != null ? "這手做過記號了。" : hiFix(w).ink > 0 ? "" : "藥水用完了。";
  if (kind === "relabel") return !hiEditOn() ? "還沒開放。" : h.relabel ? "這手寫過假牌了。" : t.order.some(id => t.seats[id].st === "allin") ? "有人全下了，不能用。" : hiFix(w).ink > 0 ? "" : "藥水用完了。";
  if (kind === "choco") return h.choco ? "這手吃過了。" : hiFix(w).choco > 0 ? "" : "巧克力吃完了。";
  if (kind === "ring") return h.ring ? "這手轉過了。" : hiFix(w).ring ? "" : "你沒有戒指。";
  if (kind === "watch") return h.watch ? "這手看過了。" : hiHandWatch(s) ? "" : "這手沒戴手錶。";
  if (h.used) return "這手已經用過眼鏡或變牌。";
  if ((kind === "us" || kind === "west") && h.meta) return "這手用過元宇宙眼鏡了。";
  if (t.order.some(id => t.seats[id].st === "allin")) return "有人全下了，不能用。";
  if (kind === "swap" && t.board.length >= 5) return "公共牌發完了，不能變。";
  if (kind === "us" && hiUsLeft(t, s, w, ctx.day) <= 0) return "沒有眼鏡了。";
  if (kind === "west" && (hiNpcSeat(s) || hiFix(w).west <= 0)) return "沒有隱形眼鏡了。";
  const wait = hiCool(t, s, kind, w);
  return wait ? `再打 ${wait} 手才能用。` : "";
}

const hiNo = reason => ({ ok: false, write: false, reason });
const hiStale = () => ({ ok: false, write: false, stale: true, reason: "桌上已經往下打了。" });
// 重送：這手同一個人、同一件事已經做成了
const hiAgain = (t, uid, hand, same) => { const s = t.seats[uid]; return s && hand === t.hand && s.hi && same(s.hi) ? s.hi : null; };

export function hiChoco(t, uid, ctx, hand) {
  if (hiAgain(t, uid, hand, h => h.choco)) return { ok: true, again: true, write: false };
  if (hand !== t.hand) return hiStale();
  const why = hiWhy(t, uid, "choco", ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid];
  hiFix(ctx.wallets[uid]).choco--; hiOwn(s).choco = true;
  t.deadline += hiC().chocoMs;
  hiNote(t, { k: "choco", uid, nick: s.nick });
  return { ok: true };
}
export function hiRing(t, uid, ctx, hand) {
  if (hiAgain(t, uid, hand, h => h.ring)) return { ok: true, again: true, write: false };
  if (hand !== t.hand) return hiStale();
  const why = hiWhy(t, uid, "ring", ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid], h = hiFix(ctx.wallets[uid]);
  if (!h.read || h.read.day !== ctx.day) h.read = { day: ctx.day, n: 0, fake: 0 };
  const style = hiHandRing(s);
  h.read.n++; hiOwn(s).ring = true;
  hiOwn(s).style = style === "jade" ? undefined : style;
  hiNote(t, Object.assign({ k: "ring", uid, nick: s.nick }, style !== "jade" ? { style } : null));
  return { ok: true };
}
// 抬手看錶：只是動作，旅客不照它想，也不算進今天轉戒指的次數
export function hiWatch(t, uid, ctx, hand) {
  if (hiAgain(t, uid, hand, h => h.watch)) return { ok: true, again: true, write: false };
  if (hand !== t.hand) return hiStale();
  const why = hiWhy(t, uid, "watch", ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid], style = hiHandWatch(s);
  hiOwn(s).watch = true;
  hiNote(t, { k: "watch", uid, nick: s.nick, style });
  return { ok: true };
}
// 還有效的記號 [{ by, card, hand, n }]。離桌中的不算
const hiMarks = t => t.order.flatMap(id => (t.seats[id].leaving ? [] : (t.seats[id].ink || []).filter(m => !m.gone && t.hand - m.hand <= hiInkC().hands).map(m => Object.assign({ by: id }, m))));
export function hiInk(t, uid, idx, ctx, hand) {
  if (idx !== 0 && idx !== 1) return hiNo("要選在哪一張做記號。");
  if (hiAgain(t, uid, hand, h => h.ink === idx)) return { ok: true, again: true, write: false };
  if (hand !== t.hand) return hiStale();
  const why = hiWhy(t, uid, "ink", ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid], card = s.hole[idx];
  hiFix(ctx.wallets[uid]).ink--; hiOwn(s).ink = idx;
  s.ink = (s.ink || []).filter(m => m.card !== card).concat({ card, hand: t.hand, n: (t.inkN = hiN(t.inkN) + 1) });
  return { ok: true };
}
// 這手已經給出去的假牌：不能再當別人的假牌，也不能被變牌拿走
const hiFakes = t => t.order.flatMap(id => { const h = t.seats[id].hi || {}; return (h.fake || []).concat(h.shown || []); }).filter(c => c != null);
// 一張假牌：不是桌面的、不是看的人的、不是對方真的那兩張、之後也不會發到公共牌
function hiFake(t, rnd) {
  const used = hiFakes(t), pool = t.deck.slice(0, t.deck.length - (5 - t.board.length)).filter(c => !used.includes(c) && !hiMarks(t).some(m => m.card === c));
  return pool[Math.floor(rnd() * pool.length)];
}
// 【寫假牌】在自己一張底牌上寫另一張牌：這手誰戴眼鏡看它，看到的是寫的那張。那手打完才說有人寫過，不說是誰。
// 打完沒有人用有框眼鏡看過寫字的那個位置，退一瓶（翊文 12-27；決定 0285）。見 hiSettle
// 不能寫自己看得到的牌（公共牌、自己兩張）。別的看不到的不擋：擋了就等於告訴他那張在別人手上
export function hiRelabel(t, uid, idx, card, ctx, hand) {
  if (idx !== 0 && idx !== 1) return hiNo("要選改哪一張。");
  if (!(Number.isInteger(card) && card >= 0 && card < 52)) return hiNo("要選寫成哪一張。");
  if (hiAgain(t, uid, hand, h => h.relabel && h.relabel.idx === idx && h.relabel.card === card)) return { ok: true, again: true, write: false };
  if (hand !== t.hand) return hiStale();
  const why = hiWhy(t, uid, "relabel", ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid];
  if (t.board.includes(card) || s.hole.includes(card)) return hiNo("不能寫看得到的牌。");
  hiFix(ctx.wallets[uid]).ink--; hiOwn(s).relabel = { idx, card, on: s.hole[idx] };
  return { ok: true };
}
const hiStillOn = s => !!(s.hi && s.hi.relabel && s.hole[s.hi.relabel.idx] === s.hi.relabel.on); // 寫過字的那張還在手上
// 看的人在這張牌上看到什麼。沒改過（或那張已經換掉、他自己在那張上做過記號）回 null。
// 寫的那張跟他手上的、公共牌、之後會翻的、對方另一張撞到：給一張假的，不然一看就知道
function hiShown(t, uid, o, idx, rnd) {
  const r = o.hi && o.hi.relabel;
  if (!r || r.idx !== idx || o.hole[idx] !== r.on || hiMarks(t).some(m => m.by === uid && m.card === r.on)) return null;
  const later = t.deck.slice(t.deck.length - (5 - t.board.length));
  const fakes = t.order.flatMap(id => { const h = t.seats[id].hi || {}; return (h.fake || []).concat(t.seats[id] === o ? [] : h.shown || []); });
  const clash = [].concat(fakes, t.seats[uid].hole, t.board, later, o.hole.filter((c, i) => i !== idx), hiMarks(t).filter(m => m.by === uid).map(m => m.card)).includes(r.card); // 他做過記號的牌也算：那個位置沒發亮就穿幫
  const card = clash ? hiFake(t, rnd) : r.card;
  (o.hi.shown || (o.hi.shown = [])).push(card);
  return card;
}
// 看到的東西：有框一張、隱形兩張
// 兩張的另外帶 card、idx（第壹張）：沒重新整理的舊網頁只讀這兩個。上線那手用過舊版隱形眼鏡的，座位上只有 card、idx，照舊回
const hiSaw = h => (h.cards ? { cards: h.cards.slice(), card: h.cards[0], idx: 0 } : { card: h.card, idx: h.idx });
export function hiPeek(t, uid, kind, to, ctx, hand, rnd = RNG) {
  if (kind !== "us" && kind !== "west") return hiNo("不認得的眼鏡。");
  const done = hiAgain(t, uid, hand, h => h.used === kind && h.to === to);
  if (done) return Object.assign({ ok: true, again: true, write: false }, hiSaw(done));
  if (hand !== t.hand) return hiStale();
  const why = hiWhy(t, uid, kind, ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid], o = t.seats[to], w = ctx.wallets && ctx.wallets[uid];
  if (!o || to === uid || !(o.st === "in" || o.st === "allin") || !o.hole.length) return hiNo("要選一位還沒蓋牌的對手。");
  // 對方這手戴了西德款，用美國款看他的人看到假的。同一手看幾次都是同一張假的
  const one = kind === "us" || !(hiC().westCards >= 2); // 只看壹張的話要記是哪壹張；隱形看兩張就不用
  const idx = one ? Math.floor(rnd() * 2) : null;
  const fooled = kind === "us" && o.hi && o.hi.used === "west" && !hiMarks(t).some(m => m.by === uid && m.card === o.hole[idx]); // 記號優先
  let card = one ? o.hole[idx] : null;
  const seen = one ? hiShown(t, uid, o, idx, rnd) : null, cards = one ? null : o.hole.map((c, i) => { const x = hiShown(t, uid, o, i, rnd); return x == null ? c : x; });
  if (seen != null) card = seen; // 改過的記號優先於假牌
  else if (fooled) { const f = hiOwn(o).fake || (o.hi.fake = []); if (f[idx] == null) f[idx] = hiFake(t, rnd); card = f[idx]; }
  if (kind === "us") {
    if (!hiUsFree(t, s, w, ctx.day)) hiFix(w).us--;
    else if (hiNpcSeat(s)) hiBy(t, uid).us = true;
    else hiFix(w).free = ctx.day;
  } else hiFix(w).west--;
  hiMark(t, s, kind, w);
  Object.assign(hiOwn(s), { used: kind, to }, one ? { idx, card } : { cards });
  const wr = o.hi && o.hi.relabel;
  if (kind === "us" && wr && wr.idx === idx && o.hole[idx] === wr.on) s.hi.sawWrote = true; // 看的當下那張有寫字：寫的人不退藥水（看到真的也算）
  if (kind === "us") hiNote(t, { k: "us", uid, nick: s.nick, to, toNick: o.nick, idx });
  return Object.assign({ ok: true }, hiSaw(s.hi));
}
export function hiSwap(t, uid, idx, ctx, hand) {
  const done = hiAgain(t, uid, hand, h => h.used === "swap" && h.idx === idx);
  if (done) return { ok: true, again: true, write: false, card: done.card, idx };
  if (hand !== t.hand) return hiStale();
  if (idx !== 0 && idx !== 1) return hiNo("要選換哪一張。");
  const why = hiWhy(t, uid, "swap", ctx);
  if (why) return hiNo(why);
  const s = t.seats[uid], w = ctx.wallets && ctx.wallets[uid];
  // 從牌堆底拿：公共牌是從另一頭發的，順序不變。換掉的不回牌堆。跳過給出去的假牌
  const fakes = hiFakes(t), [card] = t.deck.splice(t.deck.findIndex(c => !fakes.includes(c)), 1);
  s.hole[idx] = card;
  hiMark(t, s, "swap", w);
  // 看過這個人的：手上的是舊的了（換牌全桌本來就知道，這裡不多洩什麼）
  for (const id of t.order) { const h = t.seats[id].hi; if (h && h.to === uid) h.old = true; }
  Object.assign(hiOwn(s), { used: "swap", idx, card });
  hiNote(t, { k: "swap", uid, nick: s.nick });
  return { ok: true, card, idx };
}
export function hiRegret(t, uid, ctx, hand) {
  if (hand !== t.hand) return hiStale();
  const L = t.hiLast;
  if (L && L.hand === t.hand && (L.used || []).includes(uid)) return { ok: true, again: true, write: false, cards: L.rest.slice() };
  const why = hiWhy(t, uid, "regret", ctx);
  if (why) return hiNo(why);
  hiFix(ctx.wallets[uid]).regret--;
  (L.used || (L.used = [])).push(uid);
  return { ok: true, cards: L.rest.slice() };
}

export function hiStart(t, ctx) {
  delete t.hiLast; t.hiPub = [];
  let changed = null; // 這手換了戒指的第壹位館友（旅客看到會說）。剛坐下、第壹手不算
  for (const id of t.order) {
    const s = t.seats[id];
    delete s.hi; delete s.foldAt; delete s.playGot; delete s.worn; delete s.watch; delete s.inkDone;
    const done = (s.ink || []).filter(m => t.hand - m.hand > hiInkC().hands);
    if (done.length) s.inkDone = done.map(m => ({ card: m.card, seen: m.seen || 0 }));
    if (s.ink) s.ink = s.ink.filter(m => t.hand - m.hand <= hiInkC().hands);
    if (!hiIsGod(t) || !s.hole.length) continue;
    if (hiNpcSeat(s)) { const by = hiBy(t, id); by.n = hiN(by.n) + 1; }
    else if (ctx.wallets[id]) {
      hiFix(ctx.wallets[id]).n++; const k = hiWorn(ctx.wallets[id]), c = hiWatchOn(ctx.wallets[id]); if (k !== "jade") s.worn = k; if (c) s.watch = c;
      if (!hiRings().on) continue;
      if (!changed && s.lastWorn && s.lastWorn !== k && !hiIsWatch(s.lastWorn)) changed = id;
      s.lastWorn = k;
    }
  }
  // 自己的記號超過上限：最舊的從這手起不亮。手打到一半不動
  for (const id of t.order) for (const m of hiMarks(t).filter(x => x.by === id).sort((a, b) => b.n - a.n).slice(hiInkC().each)) t.seats[id].ink.find(x => x.n === m.n).gone = true;
  return changed;
}
// 做記號的人的畫面這時候亮著哪幾個：一個記號一手只算一次。只在「這個樣子會送出去」的地方叫（發牌、動作之後，旅客都走完了）
export function hiSeeGlow(t) {
  if (!hiIsGod(t) || !hiInkC().on) return;
  for (const m of hiMarks(t)) {
    if (m.seenHand === t.hand) continue;
    if (!t.order.some(id => id !== m.by && (t.seats[id].st === "in" || t.seats[id].st === "allin") && t.seats[id].hole.includes(m.card))) continue;
    const mine = t.seats[m.by].ink.find(x => x.n === m.n); mine.seenHand = t.hand; mine.seen = (mine.seen || 0) + 1;
  }
}
export function hiSettle(t, ctx) {
  if (!hiIsGod(t)) return;
  const dealt = t.order.map(id => t.seats[id]).filter(s => s && s.hole.length);
  const left = 5 - t.board.length;
  t.hiLast = { hand: t.hand, rest: left > 0 ? t.deck.slice(-left).reverse() : [], folded: dealt.filter(s => s.st === "fold").map(s => s.uid), west: dealt.some(s => s.hi && s.hi.used === "west"),
    inked: dealt.some(s => s.hi && s.hi.ink != null), // 這手有人做了記號：打完才公布，不說誰、哪張
    edited: dealt.some(s => hiStillOn(s)), // 寫完又把那張換掉的不算：沒人看得到了
    inkBack: [], inkSeen: {}, // 退藥水的、寫字那張被誰看了：都只告訴寫的人
    editedBy: dealt.filter(s => hiStillOn(s)).map(s => s.uid), // 公布只給「除了自己還有人寫」的人看
    // 有人寫過假牌的那手，用有框看過又蓋牌的旅客（接話用）。不看他看到什麼、有沒有被騙：不然聽得出來
    peekFold: dealt.some(s => hiStillOn(s)) ? dealt.filter(s => hiNpcSeat(s) && s.hi && s.hi.used === "us" && s.st === "fold").map(s => s.uid) : [],
    // 用有框眼鏡看到假牌、對方又攤牌的：他這時候才發現（旅客會講一句）
    fooled: t.res && t.res.how === "showdown" ? dealt.filter(s => s.hi && s.hi.used === "us" && t.seats[s.hi.to] && t.seats[s.hi.to].st !== "fold" && [].concat((t.seats[s.hi.to].hi || {}).fake || [], (t.seats[s.hi.to].hi || {}).shown || []).includes(s.hi.card)).map(s => s.uid) : [] };
  // 寫了假牌、沒有人用有框眼鏡看到寫字的那張：退一瓶。看的當下有寫字才算（寫之前看、換掉以後看都不算）；看到真的也算；隱形眼鏡不算。跟結算同一次寫入
  for (const s of dealt) {
    const r = s.hi && s.hi.relabel, w = ctx.wallets[s.uid];
    if (!r || !w) continue;
    const by = dealt.filter(o => o.hi && o.hi.sawWrote && o.hi.to === s.uid); // 打到一半離座的人座位留到這手結束，也算
    // 只說桌上本來就看得到的：誰看的、他後來蓋了沒。看到哪張、有沒有被騙到都不能說（撞牌或他做過記號時會洩密）
    if (by.length) { t.hiLast.inkSeen[s.uid] = by.map(o => ({ nick: o.nick, folded: o.st === "fold", card: r.card })); continue; }
    const h = hiFix(w);
    if (h.ink >= hiRoom(h, "ink")) continue; // 帶滿了
    h.ink++; t.hiLast.inkBack.push(s.uid);
  }
  // 轉過戒指、又攤了牌的：贏了是真的，輸了是騙人，旅客今天記得
  if (!t.res || t.res.how !== "showdown") return;
  for (const s of dealt) {
    if (!(s.hi && s.hi.ring) || hiIsWatch(s.hi.style) || s.st === "fold" || t.res.winners.includes(s.uid)) continue;
    const w = ctx.wallets[s.uid];
    if (w && w.hdi && w.hdi.read) w.hdi.read.fake = hiN(w.hdi.read.fake) + 1;
  }
}

// 旅客吃巧克力、轉戒指：只是動作，不影響輸贏。要不要只看是誰、要不要跟注、亂數，不看牌。回 "choco"｜"ring"｜null
export function hiNpcShow(t, uid, ctx) {
  if (!hiIsGod(t)) return null;
  const s = t.seats[uid], C = hiC().npc.show, what = C.who[s.npc.id];
  if (!what || (s.hi && (s.hi.choco || s.hi.ring))) return null;
  const by = hiBy(t, uid);
  if (by.show != null && hiN(by.n) - by.show < C.every) return null;
  const dice = tag => mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${t.hand}|${t.acts | 0}|${uid}|${tag}`, ctx.day))();
  const calm = s.npc.id === "v-bin" && t.curBet - s.bet <= 0; // 彬彬緊張（要跟注）才吃
  if (dice("toy") >= C.p * (calm ? 0.3 : 1)) return null;
  const k = what[Math.floor(dice("which") * what.length)];
  by.show = hiN(by.n); hiOwn(s)[k] = true;
  hiNote(t, { k, uid, nick: s.nick });
  return k;
}

// 旅客要不要用（規則先簡單）。回 { k, ... } 或 null
export function hiNpcTurn(t, uid, ctx, rnd = RNG) {
  if (!hiIsGod(t)) return null;
  const s = t.seats[uid], C = hiC().npc, toCall = t.curBet - s.bet, pot = t.order.reduce((a, id) => a + t.seats[id].put, 0);
  if (!hiWhy(t, uid, "us", ctx) && toCall > 0 && toCall >= pot * 0.3 && rnd() < C.us) {
    const who = t.order.filter(id => id !== uid && (t.seats[id].st === "in" || t.seats[id].st === "allin"));
    // 看下最多的那位
    const to = who.sort((a, b) => t.seats[b].put - t.seats[a].put)[0];
    if (to && hiPeek(t, uid, "us", to, ctx, t.hand, rnd).ok) return { k: "us", to };
  }
  if (!hiWhy(t, uid, "swap", ctx) && t.board.length >= 3 && rnd() < C.swap) {
    const ranks = t.board.map(hiRank), hit = s.hole.some(c => ranks.includes(hiRank(c))) || hiRank(s.hole[0]) === hiRank(s.hole[1]);
    if (!hit && hiSwap(t, uid, hiRank(s.hole[0]) <= hiRank(s.hole[1]) ? 0 : 1, ctx, t.hand).ok) return { k: "swap" };
  }
  return null;
}
// 這條街把注抬到現在這麼高的人（盲注不算；跟注型的全下排在他後面，不算）
const hiAggressor = t => {
  if (t.street === 0 && t.bl && t.curBet <= t.bl[1]) return null;
  const x = (t.log || []).find(x => x.street === t.street && (x.a === "raise" || x.a === "allin") && x.amt === t.curBet);
  return x ? x.uid : null;
};
// 旅客照看到的那張、和別人轉的戒指，決定要不要改成蓋牌。大牌不蓋
export function hiNpcPlan(t, uid, plan, lv, ctx, rnd = RNG) {
  if (!hiIsGod(t) || plan.a === "fold" || plan.a === "check") return plan;
  const s = t.seats[uid], C = hiC(), monster = lv >= (t.board.length ? 3 : 4);
  if (t.curBet - s.bet <= 0 || monster) return plan;
  const fold = { a: "fold", to: 0, why: "back" }, byRing = hiRings().on ? { a: "fold", to: 0, why: "ringfold" } : fold; // 信了戒指蓋的另外記：他會講那幾句
  if (s.hi && s.hi.used === "us" && lv < 2) {
    const r = hiRank(s.hi.card);
    if ((t.board.some(c => hiRank(c) === r) || (!t.board.length && r >= 11)) && rnd() < C.npc.scare) return fold;
  }
  for (const id of t.order) {
    const o = t.seats[id];
    if (id === uid || hiNpcSeat(o) || !(o.hi && o.hi.ring) || hiIsWatch(o.hi.style) || /* 旅客轉的只是動作 */ !(o.st === "in" || o.st === "allin")) continue;
    if (o.bet !== t.curBet || hiAggressor(t) !== id) continue; // 只對他自己下的注有用：不然轉一下、不放籌碼就能清掉人
    const by = hiBy(t, uid), seen = by.ring || (by.ring = {});
    if (seen[id] === t.hand) continue; // 一次轉，一位旅客只想一次
    seen[id] = t.hand;
    const read = (ctx.wallets[id] && ctx.wallets[id].hdi && ctx.wallets[id].hdi.read) || {};
    const R = hiRings(), ring = R.list[(R.on && o.hi.style) || "jade"] || R.list.jade;
    if (hiN(read.n) > C.ringPerDay + hiN(ring.extra)) continue; // 今天轉太多次，沒人理了。多的次數只看這次轉的那只
    const likes = ring.like === "all" || (ring.like || []).includes(s.npc.id);
    let base = C.ringBelieve[s.npc.style] ?? C.ringBelieve.basic;
    if (likes) base = Math.max(base, Math.min(R.max, base + R.add));
    const p = base * Math.max(0, 1 - hiN(read.fake) * (ring.doubt ?? C.ringDoubt));
    if (rnd() < p) return byRing;
  }
  return plan;
}

// 給一個人看的樣子。別人的牌、假牌、剩下的公共牌都不在裡面
export function hiView(t, uid, ctx) {
  if (!hiIsGod(t)) return null;
  const s = t.seats[uid], w = ctx.wallets && ctx.wallets[uid];
  const pub = (t.hiPub || []).map(e => { const x = Object.assign({}, e); if (x.to !== uid) delete x.idx; return x; });
  const L = t.hiLast;
  const out = { pub, west: !!(L && L.hand === t.hand && t.phase !== "play" && L.west), edited: !!(L && L.hand === t.hand && t.phase !== "play" && L.edited && (L.editedBy || []).some(id => id !== uid)), inked: !!(L && L.hand === t.hand && t.phase !== "play" && L.inked) };
  if (!s || !w) return out;
  if (L && L.hand === t.hand && t.phase !== "play" && (L.inkBack || []).includes(uid)) out.inkBack = true;
  if (L && L.hand === t.hand && t.phase !== "play" && (L.inkSeen || {})[uid]) out.inkSeen = L.inkSeen[uid].map(x => Object.assign({}, x));
  const h = hiFix(w), mine = s.hi || {};
  out.have = { choco: h.choco, regret: h.regret, west: h.west, us: hiUsLeft(t, s, w, ctx.day), ring: !!h.ring };
  if (hiRings().on) { // 這手戴的、下壹手戴的
    out.wear = hiHandRing(s); out.wearNext = hiWorn(w);
    if (hiHandWatch(s)) out.watch = hiHandWatch(s);
    if (hiWatchOn(w)) out.watchNext = hiWatchOn(w);
  }
  if (hiInkC().on) {
    const mineM = hiMarks(t).filter(m => m.by === uid);
    out.have.ink = h.ink;
    out.marks = (s.leaving ? [] : (s.ink || []).filter(m => t.hand - m.hand <= hiInkC().hands)).map(m => Object.assign({ card: m.card, left: hiInkC().hands - (t.hand - m.hand) }, m.gone ? { over: true } : null)); // left：這手以後還有幾手
    if (s.inkDone && !s.leaving) out.inkDone = s.inkDone.map(x => Object.assign({}, x));
    // 別人手上、我做過記號的牌（蓋掉的不算）
    out.glow = t.order.filter(id => id !== uid && (t.seats[id].st === "in" || t.seats[id].st === "allin"))
      .flatMap(id => t.seats[id].hole.map((card, idx) => ({ uid: id, idx, card })).filter(x => mineM.some(m => m.card === x.card)));
  }
  if (hiEditOn() && hiStillOn(s)) out.relabel = { idx: mine.relabel.idx, card: mine.relabel.card, by: t.order.map(id => t.seats[id]).filter(o => o.hi && o.hi.sawWrote && o.hi.to === uid).map(o => o.nick)[0] }; // 只給寫的人
  out.why = Object.fromEntries(["choco", "ring", "watch", "us", "west", "swap", "regret"].concat(hiInkC().on ? ["ink"] : [], hiEditOn() ? ["relabel"] : []).map(k => [k, hiWhy(t, uid, k, ctx)]));
  if (mine.used === "us" || mine.used === "west") out.seen = Object.assign({ kind: mine.used, to: mine.to }, hiSaw(mine), mine.old ? { old: true } : null);
  if (L && L.hand === t.hand && (L.used || []).includes(uid)) out.rest = L.rest.slice();
  return out;
}
