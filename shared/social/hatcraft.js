// ================================================================
//  帽子是壹頂壹頂的（決定 0231）：用素材造、做佩佩用掉壹頂、每壹頂有自己的耐久度、用帽布或帽扣修。規則全在這裡（純函式，只改傳進來的 P）。
//  規劃 docs/規劃/玩法/帽子素材和換帽子規劃.md；數字在 config.js 的 NUM.hats；九頂鴨舌帽怎麼拿在 caps.js。測試 test/social/hatcraft.test.cjs。
//  這個檔只 import config.js：core/logic_base.js 要用它，不能反過來（shared/ 的 import 不繞圈）。
//
//  還沒打開（NUM.hats.open 是 false）：只有九頂鴨舌帽要用掉，也不磨、不送初始帽子，跟以前壹樣。打開以後，除了 NUM.hats.free 都要。
//
//  存檔
//    「有幾頂」看原本的地方：手上看 P.limited.stock[帽子名]，頭上看 P.pepes[長相].n。
//    「哪壹頂、剩多少」看 P.hats ＝ { seq: 用到幾號, list: [{ id, hat 帽子名, d 剩幾 %, on 戴在哪個長相頭上（null＝手上）, last: 1（剩最後壹次，只有九頂會有） }], v: 1（送過初始帽子）, sw: [[換帽子前, 換完]]（任務還沒對過的，見 hatSwaps） }
//    兩邊對不上的時候，照「有幾頂」的（hatBox 每次先對帳）：
//      手上少記的補壹筆 100%；多記的拿掉（還開著舊網頁的人用掉了）。
//      頭上少記的不補，讀的時候當 NUM.hats.old（以前做的佩佩）；多記的拿掉（那隻被送走了，帽子已經跟著走，退回手上會多出壹頂）。
//    所以舊網頁、退回舊版都不會讓帽子不見。是博物館的（不在 VISITOR_KEYS 裡）。
//
//  剩最後壹次（只有九頂鴨舌帽，翊文 12-24）：剩 1～NUM.hats.last % 的花帽布還能做最後壹隻。做完記 last: 1，d 記成 HAT_ONCE（不是 0，還有本事）。
//    在地下用出壹招就壹定壞（hatSpend）；不能再拿來做；可以換給別隻戴；不算「還能用」（hatAlive），所以再做到那件事會多壹頂新的，這頂留著。
//
//  帽子總數（手上＋頭上）只有這幾條會變：造（+1）、解開（+1）、打開那天送（+1）、九頂再拿到（+1）、簽到和特展又拿到同壹頂（+1）、送走（−1）、收到（+1）。做、融合、做壞、修、換帽子（hatswap.js）都不變。
//
//  isCapMat(name)            是不是九頂鴨舌帽      isUsedHat(name)  做壹隻要不要用掉壹頂
//  hatOfKey(key)             這個長相戴什麼
//  newHats()／fixHats(H, keyFix, nameFix)／hatLoad(P)   新存檔、讀檔整理、對帳和打開那天送壹頂
//  hatList(P, hat)           畫面用：這種帽子的每壹頂，手上的在前面。壹頂壹筆：
//      { id（0＝以前做的，還沒編號）, hat, d 剩幾 %, on 誰戴著（長相；null＝手上）, fix 能不能修（帽布或帽扣有壹種夠就能）, why 不能修的原因（可以是空字串）, never 永遠不能修（九頂）, to 拿來做新的剩幾 %（不夠、要看 again 的是 null）,
//        last 剩最後壹次（不要寫 %）, again 花帽布還能做最後壹隻 { cloth 要幾塊, ok 夠不夠 }，不行是 null }
//  hatHand(P)                畫面用：手上的全部帽子，不分種類（背包、換帽子）。每筆格式同上，壞了的也列，剩最少的排前面；不用記的（不戴、棒球帽）不列
//  hatOf(P, key)             畫面用：這隻頭上那頂，格式同上；沒戴、不用記的回 null。長得壹樣的有好幾隻時是最完整的那頂（帶下地下、送人都是這頂）
//  hatAfter(d)               拿來做新的以後剩幾 %（85 → 35）；不夠做回 null
//  hatMendCost(P, n)         修 n 頂，兩種各要多少 { cloth, clasp }，每種 { need 要幾個, have 手上幾個, short 還差幾個, ok 夠不夠 }
//  hatsInHand(P, hat)        手上的，剩最少的排前面 [{ id, d, last（是才有） }]
//  hatsOnHead(P, key)        這個長相頭上的，剩最多的排前面 [{ id（0＝還沒有編號）, d, last（是才有） }]
//  hatCount(P, hat)          { hand 手上幾頂, worn 幾隻戴著 }
//  hatFor(P, hat, id)        做新的要用哪壹頂：指定的，不然用剩最少但還夠的（要花帽布的排最後）；沒有回 null
//  hatWhy(P, hat)            現在不能拿來做的原因；可以做回空字串（九頂的用 caps.js 的 capOut）
//  hatReach(P, hat)          這頂弄不弄得到：不用耗的、手上有、造得出來、已經有佩佩戴著（委託出題用）
//  hatNeed(P, hat)           造壹頂要什麼 { cloth, clasp, swap 幾個帽扣用帽布抵, ok, why }；不能造的回 null
//  hatNeedText(hat)          配方的字
//  hatMendText()             壞了要去哪裡修、要多少（壞掉的那壹刻都寫這句，不要各寫各的）
//  hatCapText()              九頂鴨舌帽的規則（館友證、拿到的卡片都寫這句）
//  hatMadeText(hat, to, last)  做完壹隻，這頂剩多少、還能不能再做
//  craftHat(P, hat)          造壹頂 { ok, reason, id, paid }
//  mendHat(P, id, on, by)    修壹頂 { ok, reason, hat, id, from, paid }。頭上沒有編號的（id 0）要給 on（長相）
//  mendHats(P, list, by)     壹次修好幾頂，要嘛全修、要嘛都不動。list：hatList、hatOf 給的那幾筆。滿的、不能修的跳過。{ ok, reason（哪壹種差幾個）, by, short, n, paid, fixed: [{ hat, id, from }] }
//      by："cloth" 用帽布（沒寫就是這個）、"clasp" 用帽扣。只扣選的那種，不夠就不修，不會自己換成另壹種
//  hatsOut(P)                地下用：哪幾個長相戴的帽子都壞了 { 長相: true }（隊員的 out）；還沒打開是空的
//  hatRub(P, key, lv, roll, id)  走完壹場磨壹次（cellar/pay.js 叫），回結算 got.worn 的壹筆或 null。id：出發的時候記的那頂
//  hatDown(P, id, who, keys, day, used)／hatUp(P, id)／hatFree(P, pid)／hatDownHas(P, key, day)   出發記下帶的是哪幾頂、走完拿回來、這個長相是不是還在下面（送人、換帽子先擋）
//  hatAdd／hatUse／hatTake／hatGot／hatShift／hatOpened／hatRefill／hatSpend   給別的規則叫的：多壹頂、做好戴上、送走、收到、換帽子、解開、九頂補滿、剩最後壹次的用掉
// ================================================================
import { LIMITED_ITEMS, NUM, PEPE_PARTS } from "../core/config.js";

const HATS_AT = PEPE_PARTS.findIndex(p => p.name === "帽子"), HATS_ALL = PEPE_PARTS[HATS_AT].options.map(o => o.name);
export const NO_HAT = HATS_ALL[0];
export const HAT_MATS = { cloth: "hm:帽布", clasp: "hm:帽扣" }; // 放在背包 P.story.bag；名字在 story/state.js 的 STORY_ITEMS
const hatsIsBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const hatsOff = P => !P || P.mode === "free"; // 自由模式：不用素材、不記
const hatsPct = d => Math.max(0, Math.min(100, Math.round(d)));
const HAT_SW = 200; // 還沒對過的換帽子最多留幾筆（平常換完那一刻就對掉了）
const HAT_DOWN = 6; // 還沒走完的最多記幾場（每位參觀者壹場，加壹起下去的）
const HAT_ONCE = 1; // 剩最後壹次的 d。留 1：忘了看 last 的地方也還當牠有本事，磨壹次就是 0
const hatMark = (o, last) => (last ? Object.assign(o, { last: true }) : o);

export const isCapMat = opt => LIMITED_ITEMS.some(x => x.from === "deed" && x.opt === opt);
export const isUsedHat = name => isCapMat(name) || (NUM.hats.open && HATS_ALL.includes(name) && !NUM.hats.free.includes(name));
export const hatOfKey = key => String(key).split("|")[HATS_AT] || "";

// ---------- 存檔 ----------
export function newHats() { return Object.assign({ seq: 0, list: [] }, NUM.hats.open ? { v: 1 } : {}); }
// H 要用原本的存檔，不能用補過預設值的：新存檔的 v 會蓋上去，舊玩家就拿不到初始帽子
export function fixHats(H, keyFix = k => k, nameFix = n => n) {
  const out = { seq: 0, list: [] }, seen = {};
  if (!hatsIsBox(H)) return out;
  (Array.isArray(H.list) ? H.list : []).forEach(x => {
    if (!hatsIsBox(x) || !Number.isInteger(x.id) || x.id < 1 || seen[x.id] || !Number.isFinite(x.d)) return;
    const on = typeof x.on === "string" && x.on ? keyFix(x.on) : null, hat = on ? hatOfKey(on) : nameFix(x.hat);
    if (!HATS_ALL.includes(hat)) return;
    seen[x.id] = 1; out.list.push(Object.assign({ id: x.id, hat, d: hatsPct(x.d), on }, x.last && x.d > 0 && isCapMat(hat) ? { last: 1 } : {}));
    out.seq = Math.max(out.seq, x.id);
  });
  if (Number.isInteger(H.seq) && H.seq > out.seq) out.seq = H.seq;
  if (H.v) out.v = 1;
  if (Number.isInteger(H.gift) && H.gift > 0) out.gift = H.gift;
  const sw = (Array.isArray(H.sw) ? H.sw : []).filter(x => Array.isArray(x) && x.length === 2 && x.every(k => typeof k === "string" && k)).map(x => x.map(k => keyFix(k))).slice(-HAT_SW);
  if (sw.length) out.sw = sw;
  return out;
}
function hatStock(P) {
  if (!hatsIsBox(P.limited)) P.limited = { got: {}, wear: { stand: null, frame: null }, stock: {} };
  if (!hatsIsBox(P.limited.stock)) P.limited.stock = {};
  return P.limited.stock;
}
const hatsWorn = (P, key) => { const e = P.pepes && P.pepes[key]; return e ? e.n || 1 : 0; };
function hatNew(H, hat, d, on, last) { const x = { id: ++H.seq, hat, d: hatsPct(d), on }; if (last) x.last = 1; H.list.push(x); return x; }
// 先對帳再用（檔頭「兩邊對不上的時候」）
function hatBox(P) {
  if (!hatsIsBox(P.hats) || !Array.isArray(P.hats.list) || !Number.isInteger(P.hats.seq)) P.hats = fixHats(P.hats);
  const H = P.hats, stock = hatStock(P), hand = {}, head = {};
  H.list = H.list.filter(x => {
    if (x.on === null) { hand[x.hat] = (hand[x.hat] || 0) + 1; return hand[x.hat] <= (stock[x.hat] || 0); }
    head[x.on] = (head[x.on] || 0) + 1; return head[x.on] <= hatsWorn(P, x.on);
  });
  Object.keys(stock).filter(isUsedHat).forEach(h => { for (let i = Math.min(hand[h] || 0, stock[h]); i < stock[h]; i++) hatNew(H, h, 100, null); });
  return H;
}
// 讀檔的最後叫（unlocked、limited、pepes 都整理好以後）。打開那天，解開過的每壹頂各送壹頂；九頂不送
export function hatLoad(P) {
  if (hatsOff(P)) { if (P) P.hats = newHats(); return; }
  const H = hatBox(P);
  if (!NUM.hats.open || H.v) return;
  H.v = 1; let n = 0;
  ((P.unlocked && P.unlocked.帽子) || []).filter(h => isUsedHat(h) && !isCapMat(h)).forEach(h => { for (let i = 0; i < NUM.hats.start; i++) { hatAdd(P, h); n++; } });
  if (n) H.gift = n; // 還沒看過說明卡：看完就拿掉（web/src/panels/ui_hat_news.js）
}
// 說明卡：打開那天送了幾頂；0 是不用跳（新玩家、看過了、關著）。記在存檔裡，換裝置不會再跳
export const hatGift = P => (NUM.hats.open && !hatsOff(P) && hatsIsBox(P.hats) && P.hats.gift) || 0;
export function hatGiftSeen(P) { if (P && hatsIsBox(P.hats)) delete P.hats.gift; }

// ---------- 看 ----------
export function hatsInHand(P, hat) {
  if (hatsOff(P)) return [];
  return hatBox(P).list.filter(x => x.on === null && x.hat === hat).map(x => hatMark({ id: x.id, d: x.d }, x.last)).sort((a, b) => a.d - b.d || a.id - b.id);
}
export function hatsOnHead(P, key) {
  if (hatsOff(P) || !isUsedHat(hatOfKey(key))) return [];
  const own = hatBox(P).list.filter(x => x.on === key).map(x => hatMark({ id: x.id, d: x.d }, x.last));
  for (let i = own.length, n = hatsWorn(P, key); i < n; i++) own.push({ id: 0, d: NUM.hats.old });
  return own.sort((a, b) => b.d - a.d || b.id - a.id);
}
export function hatCount(P, hat) {
  if (!P) return { hand: 0, worn: 0 };
  return { hand: (P.limited && P.limited.stock && P.limited.stock[hat]) || 0, worn: Object.keys(P.pepes || {}).reduce((n, k) => n + (hatOfKey(k) === hat ? hatsWorn(P, k) : 0), 0) };
}
const hatWear = () => (NUM.hats.open ? NUM.hats.make : 0); // 還沒打開：做新的不磨
export const hatAfter = d => (d >= hatWear() ? hatsPct(d - hatWear()) : null);
// 拿這壹頂做壹隻：{ to 做完剩幾 %, last 做完是不是剩最後壹次, cloth 要幾塊帽布 }；不能做回 null。x：{ d, last }
function hatPlan(hat, x) {
  if (NUM.hats.open && isCapMat(hat) && x.d <= NUM.hats.last) return x.last || x.d <= 0 ? null : { to: HAT_ONCE, last: true, cloth: NUM.hats.lastCloth };
  const to = hatAfter(x.d);
  return to === null ? null : { to, last: false, cloth: 0 };
}
export function hatFor(P, hat, id) {
  const cloth = hatHave(P).cloth, need = x => hatPlan(hat, x).cloth, list = hatsInHand(P, hat).filter(x => hatPlan(hat, x) && need(x) <= cloth).sort((a, b) => need(a) - need(b));
  return (id && list.find(x => x.id === id)) || list[0] || null;
}

// ---------- 造、修 ----------
const hatBag = P => (P && P.story && hatsIsBox(P.story.bag) ? P.story.bag : {});
export const hatHave = P => ({ cloth: Math.max(0, Math.floor(+hatBag(P)[HAT_MATS.cloth]) || 0), clasp: Math.max(0, Math.floor(+hatBag(P)[HAT_MATS.clasp]) || 0) });
const hatsPay = (P, paid) => Object.keys(paid).forEach(k => { const bag = hatBag(P), id = HAT_MATS[k]; if (paid[k] > 0) { bag[id] -= paid[k]; if (!(bag[id] > 0)) delete bag[id]; } });
// 哪裡給素材（規劃第三節，數字在 NUM.hats.give）：hatGiveOf 只看給什麼，{ id, n } 或 null（還沒打開、自由模式）；hatGive 真的放進背包。壹天幾次由叫的地方管
const HAT_GIVE = { sign: "cloth", task: "cloth", win: "cloth", chest: "clasp", week: "clasp" };
export const hatGiveOf = (P, why) => { const n = NUM.hats.open && !hatsOff(P) && HAT_GIVE[why] ? Math.max(0, Math.floor(+NUM.hats.give[why]) || 0) : 0; return n ? { id: HAT_MATS[HAT_GIVE[why]], n } : null; };
// 直接送帽布（圖鑑小頁獎勵）：還沒打開帽子素材就不送，回 0
export function hatCloth(P, n) {
  if (!NUM.hats.open || !(n > 0)) return 0;
  if (!hatsIsBox(P.story)) P.story = {}; if (!hatsIsBox(P.story.bag)) P.story.bag = {};
  P.story.bag[HAT_MATS.cloth] = Math.max(0, Math.floor(+P.story.bag[HAT_MATS.cloth]) || 0) + n; return n;
}
export function hatGive(P, why) {
  const g = hatGiveOf(P, why); if (!g) return null;
  if (!hatsIsBox(P.story)) P.story = {}; if (!hatsIsBox(P.story.bag)) P.story.bag = {};
  P.story.bag[g.id] = Math.max(0, Math.floor(+P.story.bag[g.id]) || 0) + g.n; return g;
}
const hatRecipe = hat => (!isUsedHat(hat) || isCapMat(hat) ? null : Object.assign({ cloth: 0, clasp: 0 }, NUM.hats.cost[hat] || NUM.hats.cost.base));
export function hatNeed(P, hat) {
  const r = hatRecipe(hat);
  if (!r) return null;
  const have = hatHave(P), swap = Math.max(0, r.clasp - have.clasp), cloth = r.cloth + swap * NUM.hats.claspCloth;
  const open = !!(P && P.unlocked && (P.unlocked.帽子 || []).includes(hat)), ok = open && have.cloth >= cloth;
  return { cloth, clasp: r.clasp - swap, swap, ok, why: !open ? `「${hat}」還沒解鎖` : ok ? "" : `帽布不夠：要 ${cloth}，手上 ${have.cloth}` };
}
export function hatNeedText(hat) {
  const r = hatRecipe(hat);
  if (!r) return "";
  return `帽布 ${r.cloth}` + (r.clasp ? `、帽扣 ${r.clasp}（沒有帽扣：共帽布 ${r.cloth + NUM.hats.claspCloth * r.clasp}）` : "");
}
export const hatCapText = () => "會磨損，不能修：手上和頭上的都壞了（剩最後壹次也算），才能再拿壹頂";
export const hatMendText = () => `手作坊、選隊員的時候都能修，壹頂帽布 ${NUM.hats.mend}，補滿`;
export function hatMadeText(hat, to, last) {
  if (last) return "剩最後壹次。";
  if (isCapMat(hat)) return to <= 0 ? "壞了。" : `剩 ${to}%。${to <= NUM.hats.last ? `再花帽布 ${NUM.hats.lastCloth}，還能做最後壹隻。` : ""}`;
  if (to <= 0) return `壞了，沒有本事，也不能再做新的。${hatMendText()}。`;
  return `剩 ${to}%。${hatAfter(to) === null ? "不能再做新的，要先修。" : ""}`;
}
export function hatWhy(P, hat) {
  if (hatsOff(P) || !isUsedHat(hat) || hatFor(P, hat)) return "";
  if (hatsInHand(P, hat).length) return `手上的「${hat}」都剩不到 ${NUM.hats.make}%，修好才能拿來做`;
  return `手上沒有「${hat}」：造壹頂要${hatNeedText(hat)}`;
}
export function hatReach(P, hat) {
  if (hatsOff(P) || !isUsedHat(hat)) return true;
  const n = hatCount(P, hat), c = hatNeed(P, hat);
  return n.hand > 0 || n.worn > 0 || !!(c && c.ok);
}
export function craftHat(P, hat) {
  if (hatsOff(P)) return { ok: false, reason: "自由模式不用造帽子" };
  const c = hatNeed(P, hat);
  if (!c) return { ok: false, reason: isCapMat(hat) ? "這頂不能用素材造" : "這頂不用造" };
  if (!c.ok) return { ok: false, reason: c.why };
  const paid = { cloth: c.cloth, clasp: c.clasp };
  hatsPay(P, paid);
  return { ok: true, hat, id: hatAdd(P, hat).id, paid };
}
export function hatMendCost(P, n = 1) {
  const have = hatHave(P), way = (k, each) => ({ need: n * each, have: have[k], short: Math.max(0, n * each - have[k]), ok: have[k] >= n * each });
  return { cloth: way("cloth", NUM.hats.mend), clasp: way("clasp", NUM.hats.mendClasp) };
}
const hatShort = (c, by) => `${HAT_MATS[by].slice(3)}不夠：要 ${c[by].need}，還差 ${c[by].short}`;
const hatNoFix = x => (isCapMat(x.hat) ? "這頂不能修，都壞了才能再去拿" : x.d >= 100 ? "這頂還是滿的，不用修" : ""); // 不看素材夠不夠
// 頭上那頂還沒有編號（以前做的）：要動它的時候才記壹筆
const hatFind = (P, id, on) => { const H = hatBox(P); return id ? H.list.find(y => y.id === id) || null : on && hatsOnHead(P, on).some(y => !y.id) ? hatNew(H, hatOfKey(on), NUM.hats.old, on) : null; };
export function mendHats(P, list, by = "cloth") {
  if (hatsOff(P)) return { ok: false, reason: "自由模式的帽子不會壞" };
  if (by !== "cloth" && by !== "clasp") return { ok: false, reason: "帽子只能用帽布或帽扣修" };
  const xs = [];
  (list || []).forEach(r => { const x = r && hatFind(P, r.id, r.on); if (x && !hatNoFix(x) && !xs.includes(x)) xs.push(x); });
  if (!xs.length) return { ok: false, reason: "沒有要修的帽子", short: 0, n: 0 };
  const c = hatMendCost(P, xs.length);
  if (!c[by].ok) return { ok: false, reason: hatShort(c, by), by, short: c[by].short, n: xs.length };
  const paid = Object.assign({ cloth: 0, clasp: 0 }, { [by]: c[by].need }), fixed = xs.map(x => ({ hat: x.hat, id: x.id, from: x.d }));
  hatsPay(P, paid); xs.forEach(x => { x.d = 100; });
  return { ok: true, by, short: 0, n: xs.length, paid, fixed };
}
export function mendHat(P, id, on, by = "cloth") {
  if (hatsOff(P)) return { ok: false, reason: "自由模式的帽子不會壞" };
  const x = hatFind(P, id, on), no = x ? hatNoFix(x) : "找不到這頂帽子";
  if (no) return { ok: false, reason: no };
  const r = mendHats(P, [x], by);
  return r.ok ? Object.assign({ ok: true, paid: r.paid }, r.fixed[0]) : { ok: false, reason: r.reason };
}
// ---------- 畫面用（掛吊牌，翊文 12-24 選的） ----------
function hatRow(P, x, hat, on) {
  const c = hatMendCost(P, 1), p = hatPlan(hat, x), why = hatNoFix({ hat, d: x.d }) || (c.cloth.ok || c.clasp.ok ? "" : `${hatShort(c, "cloth")}；${hatShort(c, "clasp")}`);
  return { id: x.id, hat, d: x.d, on, fix: !why, why, never: isCapMat(hat), to: p && !p.last ? p.to : null, last: !!x.last, again: p && p.last ? { cloth: p.cloth, ok: hatHave(P).cloth >= p.cloth } : null };
}
export function hatList(P, hat) {
  const worn = hatsOff(P) || !isUsedHat(hat) ? [] : Object.keys(P.pepes || {}).filter(k => hatOfKey(k) === hat);
  return hatsInHand(P, hat).reverse().map(x => hatRow(P, x, hat, null)).concat(...worn.map(k => hatsOnHead(P, k).map(x => hatRow(P, x, hat, k))));
}
export function hatHand(P) {
  if (hatsOff(P)) return [];
  return hatBox(P).list.filter(x => x.on === null && isUsedHat(x.hat)).sort((a, b) => a.d - b.d || HATS_ALL.indexOf(a.hat) - HATS_ALL.indexOf(b.hat) || a.id - b.id).map(x => hatRow(P, x, x.hat, null));
}
export function hatOf(P, key) { const x = hatsOnHead(P, key)[0]; return x ? hatRow(P, x, hatOfKey(key), key) : null; }

// ---------- 給別的規則叫的 ----------
// 手上多壹頂
export function hatAdd(P, hat, d = 100) {
  if (hatsOff(P) || !isUsedHat(hat)) return null;
  const H = hatBox(P), stock = hatStock(P);
  stock[hat] = (stock[hat] || 0) + 1;
  return hatNew(H, hat, d, null);
}
// 做好壹隻，把手上這壹頂戴上去，照「做新的」磨；最後壹隻的帽布也在這裡付。佩佩放進收藏以後才叫（finishMake），id 是 hatFor 給的
export function hatUse(P, id, key) {
  const x = hatBox(P).list.find(y => y.id === id && y.on === null), stock = hatStock(P), p = x && hatOfKey(key) === x.hat ? hatPlan(x.hat, x) : null;
  if (!p || hatHave(P).cloth < p.cloth) return null;
  hatsPay(P, { cloth: p.cloth });
  if (--stock[x.hat] < 1) delete stock[x.hat];
  x.on = key; x.d = p.to; if (p.last) x.last = 1;
  return { id, d: x.d, last: p.last, cloth: p.cloth };
}
// 換帽子搬帽子（hatswap.js）：from 頭上那頂 off（{ id }，0 是還沒編號的；null＝沒有要拿下來的）回手上，手上的 id 戴到 to 頭上（0＝不用記的帽子）。不磨。
// 佩佩搬家以前叫：先對壹次帳，之後到佩佩搬好以前都不能再對（頭上的會被當成多記的拿掉）
export function hatShift(P, from, off, id, to) {
  if (hatsOff(P)) return;
  const H = hatBox(P), stock = hatStock(P), on = id ? H.list.find(x => x.id === id && x.on === null) : null;
  const x = !off ? null : off.id ? H.list.find(y => y.id === off.id && y.on === from) : hatNew(H, hatOfKey(from), NUM.hats.old, from);
  if (x) { x.on = null; stock[x.hat] = (stock[x.hat] || 0) + 1; }
  if (on) { on.on = to; if (--stock[on.hat] < 1) delete stock[on.hat]; }
}
// 換帽子會換長相，「做幾隻戴帽子的」任務是數收藏裡的長相，不能因此變多、變少（規劃第五節：只算真的做出來的）。
// swapHat 換完記壹筆，story/core.js 的 syncStory 拿走，把還沒做完的任務的起點挪開
export function hatSwapped(P, from, to) { if (hatsOff(P) || from === to) return; const H = hatBox(P); H.sw = (H.sw || []).concat([[from, to]]).slice(-HAT_SW); }
export function hatSwaps(P) { const l = P && P.hats && P.hats.sw; if (!l) return []; delete P.hats.sw; return l; }
// 送走壹隻，帽子跟著走：最完整的那頂。佩佩從收藏拿掉以前叫（takeGift）。回傳 { d 剩幾 %, last 剩最後壹次 }；不用記的帽子回 null
export function hatTake(P, key) {
  const x = hatsOnHead(P, key)[0];
  if (!x) return null;
  if (x.id) P.hats.list = P.hats.list.filter(y => y.id !== x.id);
  return { d: x.d, last: !!x.last };
}
// 收到壹隻。佩佩放進收藏以後才叫（putGift）。信裡沒寫剩多少的（以前寄的）不記，讀的時候當 NUM.hats.old
export function hatGot(P, key, d, last) {
  if (hatsOff(P) || !isUsedHat(hatOfKey(key)) || !Number.isFinite(d)) return;
  hatNew(hatBox(P), hatOfKey(key), d, key, last && d > 0 && isCapMat(hatOfKey(key)));
}
// 解開壹頂的當下送壹頂。九頂的由 caps.js 給
export function hatOpened(P, hat) {
  if (NUM.hats.open && !isCapMat(hat)) for (let i = 0; i < NUM.hats.unlock; i++) hatAdd(P, hat);
}
// 九頂再拿到：有 0% 的就補滿壹頂（手上的先），沒有才多壹頂（剩最後壹次的不補，留著）。都還能用的時候 caps.js 不會叫
export function hatRefill(P, hat) {
  const old = NUM.hats.open ? hatBox(P).list.filter(x => x.hat === hat && x.d <= 0).sort((a, b) => (a.on === null ? 0 : 1) - (b.on === null ? 0 : 1))[0] : null;
  if (old) { old.d = 100; delete old.last; return old; }
  return hatAdd(P, hat);
}
// 剩最後壹次的，在地下用出壹招（或壹直有的本事走完壹場）：壹定壞，不擲機會。不是剩最後壹次的回 null。hatRub 會叫；回的格式就是結算 got.worn 的壹筆（ui_hat.js 的 hatWorn 收的）
export function hatSpend(P, id) {
  const x = hatsOff(P) ? null : hatBox(P).list.find(y => y.id === id && y.last);
  if (!x) return null;
  const from = x.d;
  x.d = 0; delete x.last;
  return { name: x.hat, from, to: 0, last: true, noFix: true };
}
// 走完壹場磨壹次。key 這隻頭上最完整的那頂（帶下去的就是它），lv 用過最重的那級（NUM.hats.wear），roll 0～100 的骰子（這場的編號算的，補算也壹樣）。沒磨到、壞了的、不用記的回 null
export function hatRub(P, key, lv, roll, id) {
  const n = NUM.hats.wear[lv], x = !NUM.hats.open || !n || hatsOff(P) ? null : id ? hatBox(P).list.find(h => h.id === id) : hatsOnHead(P, key)[0]; // 有記編號的只認那頂：拿下來了也磨，不在了就算了，不磨到別隻
  if (!x || x.d <= 0) return null;
  if (x.last) return hatSpend(P, x.id);
  if (roll >= NUM.hats.wearOdds) return null;
  const y = id ? x : hatFind(P, x.id, key), from = y.d;
  y.d = hatsPct(from - n);
  return Object.assign({ name: y.hat, from, to: y.d }, isCapMat(y.hat) ? { noFix: true } : {});
}
// 還沒走完的那幾場帶了哪幾頂：P.cellar.down ＝ [{ id 這場的編號, who 誰的那場（每位參觀者自己下去的各壹格，壹起下去的壹格）, d 哪壹天, hats: { 長相: 帽子的編號 }, use 壹起下去的：用過哪幾招 { 長相: 哪壹級 }, end 沒走完就離開、已經磨過了 }]
//   走到壹半可以回到館裡，結算以前把佩佩送走、換帽子，就磨不到了（剩最後壹次的可以壹直用）。所以出發就記好，存檔裡有，伺服器也擋得到。壞了的、不用記的不列
//   只擋當天。壹個人的過了換日，整場作廢：什麼都拿不到，也沒有隊友得到好處，所以用過招也不磨，不佔便宜。有兩個洞知道、不補，都要開兩個分頁或兩台裝置，省到的只有壹次磨損：
//     壹起下去的走過 05:00 才結算，結算以前在另壹邊送走；另壹邊自己又下去壹場，把這格蓋掉再送走。
//     要補就得擋更久、多記幾場，萬壹沒放掉，牠會好幾天送不走，那個比較糟。沒送走的照樣會磨（hatRub 沒有編號就看頭上那頂）
//   回「有沒有動到存檔」
//   used：到現在用過的 [{ key, lv }]（pay.js 的 crateMine 的 hats）。跟著存檔走，之後離開、斷線、網頁關著，都算得到。沒給就不動
export function hatDown(P, id, who, keys, day, used) {
  if (hatsOff(P) || !NUM.hats.open || !id || !P.cellar) return false;
  const L = Array.isArray(P.cellar.down) ? P.cellar.down.filter(hatsIsBox) : [], old = L.find(x => x.id === id);
  const use = used && used.length ? Object.fromEntries(used.map(x => [x.key, x.lv])) : null;
  if (old) {
    if (old.end) return false; // 磨過了：同壹場不再記
    const same = old.d === day && (!used || JSON.stringify(old.use || null) === JSON.stringify(use)); old.d = day;
    if (used) { if (use) old.use = use; else delete old.use; } // 退回壹步的話，那招就不算用過
    return !same;
  }
  const hats = {};
  (keys || []).forEach(k => { const x = hatsOnHead(P, k)[0]; if (x && x.d > 0) hats[k] = hatFind(P, x.id, k).id; });
  if (!Object.keys(hats).length && !L.some(x => x.who === who)) return false;
  P.cellar.down = L.filter(x => x.who !== who).concat(Object.assign({ id, who, d: day, hats }, use ? { use } : null)).slice(-HAT_DOWN);
  return true;
}
// 走完拿回來 { 長相: 帽子的編號 }；沒記的是空的。沒走完就離開、已經磨過的回 null：不能再磨壹次
export function hatUp(P, id) {
  const L = P && P.cellar && Array.isArray(P.cellar.down) ? P.cellar.down.filter(hatsIsBox) : [], x = L.find(y => y.id === id);
  if (x) P.cellar.down = L.filter(y => y !== x);
  return x && x.end ? null : x && hatsIsBox(x.hats) ? x.hats : {};
}
// 壹起下去的那場沒走完就沒有我了（離開、被移出、隊伍解散）：不會再結算，記的那格要放掉，不然牠到換日前都不能送、不能換。
//   pid 我現在還在走的那壹隊（那場的編號是「隊伍:時間」）；沒有就都放掉。自己下去的不歸這支管。
//   只管放掉；用過的招要磨，是 pay.js 的 crateLeft 做的（別的地方不要直接叫這支）。用過招的留壹格 end，那場萬壹又結算到，不會磨第二次
//   沒有要放的回 null；有的回 [{ id 那場, used 用過的 [{ key, lv }], hats }]
export function hatFree(P, pid) {
  const L = P && P.cellar && Array.isArray(P.cellar.down) ? P.cellar.down.filter(hatsIsBox) : [], out = L.filter(x => x.who === "party" && !x.end && !(pid && String(x.id).startsWith(pid + ":")));
  if (!out.length) return null;
  P.cellar.down = L.map(x => (!out.includes(x) ? x : hatsIsBox(x.use) ? { id: x.id, who: x.who, d: x.d, hats: {}, end: 1 } : null)).filter(Boolean);
  return out.map(x => ({ id: x.id, used: hatsIsBox(x.use) ? Object.entries(x.use).map(([key, lv]) => ({ key, lv })) : [], hats: hatsIsBox(x.hats) ? x.hats : {} }));
}
export const hatDownHas = (P, key, day) => !!(P && P.cellar && Array.isArray(P.cellar.down)) && P.cellar.down.some(x => hatsIsBox(x) && x.d === day && hatsIsBox(x.hats) && Object.prototype.hasOwnProperty.call(x.hats, key));
// 戴著的每壹頂都壞了的長相（同樣的有兩隻，帶下去的是好的那隻）。以前做的還沒有編號，當 NUM.hats.old
export function hatsOut(P) {
  const out = {}, own = {};
  if (!NUM.hats.open || hatsOff(P)) return out;
  hatBox(P).list.forEach(x => { if (x.on && isUsedHat(x.hat)) (own[x.on] = own[x.on] || []).push(x.d); });
  Object.keys(own).forEach(k => { if (own[k].length >= hatsWorn(P, k) && own[k].every(d => d <= 0)) out[k] = true; });
  return out;
}
// 還能用幾頂（0%、剩最後壹次的不算）：九頂「都壞了才能再拿」看這個。只看手上的話，戴上去就能壹直拿
export function hatAlive(P, hat) {
  if (hatsOff(P)) return Infinity;
  const fit = x => x.d > 0 && !x.last, hand = hatsInHand(P, hat).filter(fit).length;
  if (!NUM.hats.open) return hand; // 還沒打開：照舊，用掉就能再拿
  return Object.keys(P.pepes || {}).filter(k => hatOfKey(k) === hat).reduce((n, k) => n + hatsOnHead(P, k).filter(fit).length, hand);
}
