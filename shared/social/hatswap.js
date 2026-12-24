// ================================================================
//  替收藏裡的佩佩換帽子（決定 0231，規劃 docs/規劃/玩法/帽子素材和換帽子規劃.md 第五節）。純函式，只改傳進來的 P。測試 test/social/hatswap.test.cjs。
//  不擲骰、不收東西、不磨。換下來的回到手上，剩幾 % 跟著那壹頂走。帽子壹頂壹頂的帳在 hatcraft.js；「做過哪些樣子」在 core/logic_base.js 的 madeKeys。
//  還沒打開（NUM.hats.open 是 false）：不能換。自由模式：解開的都能換，不記帳。
//
//  換帽子等於換長相（P.pepes 的鑰匙）。同樣長相的疊成壹筆，所以：
//    只有壹隻：整筆搬過去（名字、稱號、完美、收過名字的記號、日期）。展台、每週特展、館友證頭像、選來印抱枕的那隻跟著改。印好的抱枕、遺物不改，那是當時的樣子。
//    有好幾隻：換的是沒有名字的那隻，名字、稱號、完美留在原來那筆；新的那筆記今天。
//    換成的樣子已經有壹筆：疊進去。只有壹邊有名字（稱號也是）就留那個；兩邊都有、又不壹樣，要先挑，沒挑不換。被收過名字的記號（tk）壹定留著，兩邊都有就留比較早的。
//    那壹筆正在養傷、正在地下：不給換。受傷是整筆記的，健康的疊進去會壹起變成受傷。
//  每週特展有規定（例如這週不能戴帽子）：換完不合規定的那格清空，這週最高分不動。
//
//  opt ＝ { id 手上哪壹頂（不寫就用最完整的）, off 拿哪壹頂下來（有好幾隻、每隻的帽子不壹樣時才要；0 是還沒編號的）, keep 留哪個名字（names 裡的字）, busy 正在地下的那幾隻（長相，畫面給：新的地下存在瀏覽器和隊伍裡，存檔看不出來） }
//  swapList(P, key, opt)       畫面用：{ ok, reason（不能換的原因）, now 現在戴什麼, stack 有好幾隻（換的是沒有名字的那隻）, hats: [{ id, hat, d, last, free 不用記的（不戴、棒球帽）, to 換完的長相, names 要先挑名字的話是兩個字, why 這頂不能換的原因 }] }
//  swapHat(P, key, hat, opt)   換。成功 { ok: true, from 原本的長相, key 新的長相, whole 原本那筆整筆搬走了（畫面記著長相的地方要改）, joined 疊進已經有的壹筆, name 留下的名字 }
//                              不行 { ok: false, reason, names（要先挑名字才有） }，什麼都沒動
// ================================================================
import { NUM } from "../core/config.js";
import { fromKey, hallItem, isFree, madeHas, madeNow, pepeKey, todayStr } from "../core/logic_base.js";
import { weeklyAllows } from "../core/systems.js";
import { giftUses } from "./gifts.js";
import { NO_HAT, hatOfKey, hatShift, hatsInHand, hatsOnHead, isUsedHat } from "./hatcraft.js";

const swapTo = (key, hat) => pepeKey(Object.assign({}, fromKey(key), { 帽子: hat }));
const swapSay = e => e.nm || e.title || "";
const swapClash = (a, b, k) => !!(a[k] && b[k] && a[k] !== b[k]);
// 兩隻疊在壹起，名字（或稱號）兩邊都有又不壹樣：回兩個要挑的字 [牠的, 另壹隻的]，只寫撞到的那幾樣；不用挑回 null
function swapNames(a, b) {
  const nm = swapClash(a, b, "nm"), title = swapClash(a, b, "title");
  return !nm && !title ? null : [a, b].map(e => (nm && title ? `${e.nm}（${e.title}）` : nm ? e.nm : e.title));
}
// 這隻現在能不能換（不管換哪壹頂）。回原因，能換回空字串
function swapWhy(P, key, opt) {
  if (!NUM.hats.open) return "現在還不能換帽子";
  if (!P || !P.pepes || !P.pepes[key] || !fromKey(key)) return "收藏裡沒有這隻佩佩";
  if (P.injured && P.injured[key]) return "牠受傷了，等牠好了再換";
  if ((opt.busy || []).includes(key) || giftUses(P, "pepe", key).cellar) return "牠正在地下收藏庫，回來之後再換";
  return "";
}
// 換成這壹頂會怎樣：{ why } 或 { to, on（手上那頂的編號，0＝不用記的）, off（拿下來的那頂，null＝不用記的）, names }
function swapPlan(P, key, hat, opt) {
  const now = hatOfKey(key), to = swapTo(key, hat), e = P.pepes[key], t = to === key ? null : P.pepes[to], count = isUsedHat(hat) && !isFree(P);
  if (!fromKey(to) || hatOfKey(to) !== hat) return { why: "沒有這種帽子" };
  if (isFree(P) && !(P.unlocked.帽子 || []).includes(hat)) return { why: `「${hat}」還沒解鎖` };
  if (to === key && !count) return { why: hat === NO_HAT ? "牠本來就沒戴帽子" : "牠已經戴著這頂了" };
  const hand = count ? hatsInHand(P, hat) : [], on = opt.id ? hand.find(x => x.id === opt.id) : hand[hand.length - 1];
  if (count && !on) return { why: `手上沒有「${hat}」` };
  if (t && P.injured && P.injured[to]) return { why: "有壹隻長得壹樣的正在養傷，等牠好了再換" };
  if (t && ((opt.busy || []).includes(to) || giftUses(P, "pepe", to).cellar)) return { why: "有壹隻長得壹樣的正在地下收藏庫，等牠回來再換" };
  const head = hatsOnHead(P, key), off = "off" in opt ? head.find(x => x.id === opt.off) : head[to === key ? head.length - 1 : 0]; // 同壹種帽子換壹頂：拿最舊的下來；換成別種：拿最完整的
  if (head.length && !off) return { why: `牠頭上沒有這頂「${now}」` };
  return { to, on: on ? on.id : 0, off: off || null, names: t && !((e.n || 1) > 1) ? swapNames(e, t) : null };
}
// 展台、每週特展：換成新的樣子；新的樣子已經擺在別格，舊的那格就清空（同壹種不能擺兩次）
function swapSlots(slots, from, to) {
  const is = (s, k) => !!s && s.kind === "pepe" && s.key === k, had = slots.some(s => is(s, to));
  return slots.map(s => (!is(s, from) ? s : had ? null : Object.assign({}, s, { key: to })));
}
function swapFollow(P, from, to) {
  if (Array.isArray(P.hall)) P.hall = swapSlots(P.hall, from, to);
  const W = P.weekly;
  if (W && Array.isArray(W.slots)) W.slots = swapSlots(W.slots, from, to).map(s => (s && s.key === to && s.kind === "pepe" && !weeklyAllows(W.theme, hallItem(P, s)) ? null : s));
  if (P.avatar === from) P.avatar = to;
  if (P.plPrint === "p:" + from) P.plPrint = "p:" + to;
}
// 整筆只有壹隻的 e 疊進 t。撞到的用 mine（true＝挑了 e 的），沒撞到的有的那邊留著
function swapJoin(e, t, mine) {
  const take = k => !!e[k] && (!t[k] || (mine && swapClash(e, t, k)));
  t.n = (t.n || 1) + 1;
  if (e.perfect) t.perfect = true;
  if (take("nm")) { t.nm = e.nm; t.nmSeq = e.nmSeq; }
  if (take("title")) t.title = e.title;
  if (e.tk && (!t.tk || e.tk.day < t.tk.day)) t.tk = e.tk;
  if (t.tk && t.nm) t.tk.stamp = true; // 被收過名字、現在又有名字：旁邊的圓章（pepeRename 也是這樣）
}

export function swapList(P, key, opt = {}) {
  const reason = swapWhy(P, key, opt);
  if (reason) return { ok: false, reason, now: hatOfKey(key), stack: false, hats: [] };
  const now = hatOfKey(key), free = isFree(P) ? P.unlocked.帽子 : NUM.hats.free;
  const hand = isFree(P) ? [] : Object.keys((P.limited && P.limited.stock) || {}).filter(isUsedHat).flatMap(hat => hatsInHand(P, hat).reverse().map(x => ({ id: x.id, hat, d: x.d, last: !!x.last, free: false })));
  const hats = free.filter(hat => hat !== now).map(hat => ({ id: 0, hat, d: 100, last: false, free: true })).concat(hand);
  return { ok: true, reason: "", now, stack: (P.pepes[key].n || 1) > 1, hats: hats.map(x => { const p = swapPlan(P, key, x.hat, Object.assign({}, opt, { id: x.id })); return Object.assign(x, { to: p.to || null, names: p.names || null, why: p.why || "" }); }) };
}
export function swapHat(P, key, hat, opt = {}) {
  const reason = swapWhy(P, key, opt);
  if (reason) return { ok: false, reason };
  const p = swapPlan(P, key, hat, opt);
  if (p.why) return { ok: false, reason: p.why };
  const e = P.pepes[key], to = p.to, whole = to !== key && !((e.n || 1) > 1), t = to === key ? null : P.pepes[to], at = p.names ? p.names.indexOf(opt.keep) : -1;
  if (p.names && at < 0) return { ok: false, reason: "兩隻都有名字，先挑要留哪壹個", names: p.names };
  // 從這裡開始都不會失敗：先搬帽子，再搬佩佩
  const made = madeHas(P, to), old = madeHas(P, key);
  hatShift(P, key, p.off, p.on, to);
  if (to !== key) {
    if (whole) delete P.pepes[key]; else e.n--;
    if (!t) P.pepes[to] = whole ? e : { n: 1, perfect: false, s: (P.serial = (P.serial || 0) + 1), d: todayStr() };
    else if (whole) swapJoin(e, t, at === 0);
    else t.n = (t.n || 1) + 1;
    if (made) madeNow(P, to); else P.pepes[to].x = 1;
    if (whole && old) { if (!P.made) P.made = {}; P.made[key] = 1; }
    if (whole) swapFollow(P, key, to);
  }
  return { ok: true, from: key, key: to, whole, joined: !!t, name: swapSay(P.pepes[to]) };
}
