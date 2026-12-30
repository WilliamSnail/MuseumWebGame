// ================================================================
//  新的地下收藏庫走完一場怎麼算（第五步，翊文 12-22：「從1獎勵和存檔開始，一步步做」）。純函式：只改傳進來的 P
//    crateSettle(P, sc, r, o)   結算一場。回傳 { ok, dup, win, first, today, insp: [{ why, n }], mats, parcel 拆開的布包（parcel.js 的 parcelTake）, held 手上還有壹個沒拆, items, injured, foes, drops, floor, events, sanLoss }
//      r：{ id 這一場的編號（同一個只算一次）, over, how, settled, san0, san, hurt: [佩佩 key], marks: ["coat=box"], used: [道具], wore: 帽盒拿的帽子（用到了才有）, found: [開寶箱拿到、還沒用掉的], chest 打開的寶箱是哪種, players 幾個真人, crew 壹起走完的別人叫什麼名字, npc 有沒有帶旅客, nap 快去睡覺帽, hats: 用到帽子的佩佩 [{ key, lv 最重用到哪壹級 }] }
//      o：{ day 今天, when: "base"（那層的常設場景）｜"today"（今天的）｜"trial", boost 出發的時候有的限時活動 coopBoost（events.js 的 eventRunOf）, trial 試玩：帽子不磨, from 哪壹天出發的（壹起下去過了早上五點才算的，會比今天早） }
//    gift：這場是活動裡出發、跟真人壹起走完的 { crew 名字, again 這場活動拿過了, insp 多幾點靈感, chips 籌碼多少（伺服器給，這裡不加）, run }；不是就是 null。自己挑的那幾份在 P.cellar.gift，用 crateGift 拿、crateGiftSwap 換
//    worn：這場磨到的帽子 [{ name, from, to, last 剩最後壹次的用掉了, noFix 九頂不能修 }]，沒磨到的不列。磨的是出發時記下的那頂（P.cellar.down，hatcraft.js 的 hatDown）；骰子用這場的編號算，單人、壹起下去、斷線回來補算都壹樣；試煉和劇情的房間不磨
//  原則（規劃第四節〈獎勵〉、第八節〈舊的怎麼辦〉）：
//    第一次走過一層的獎勵、鑰匙、書、結局、守門掉的東西，跟舊的一樣（借 cellarAdvance 算，不另寫一份）
//    靈感總量先不加：每天拿得到的有上限（NUM.cellarPay）；人多多一點，一天只算一次，所以開兩個帳號刷不了
//    理智：場上掉多少就是多少。場上回的不會超過下去時的，所以不能靠下去刷理智（界線）
//    扣理智交給畫面（lossFlow：看懂檢定、怪癖都在那裡），這裡只回 sanLoss
//    crateOwe(P)                這場的理智要扣多少：拿走就清掉。停在結果卡就關掉網頁的，下次進館拿得到（12-24：以前就不扣了）
//    crateMine(s, 誰)           從那一場拿出我的那一份 r（畫面、斷線回來補算都用）
//    crateGot(g)                結算的結果 → 結果卡上一行一樣 [{ k, t, n, s, id, bad }]（字在 board_text.js 的 got）
//  籌碼（海底撈到的、活動送的）在伺服器算：shared/casino/find.js 的 casCellarDive、casCoopGift
//  存檔（只加不刪）：P.cellar.walk { best, done }（新的地下走到第幾層）、P.cellar.scenes { 場景: { n 過幾次, d 第一次, how } }、how { 怪物: { push｜find｜talk: 日期 } }、marks { 東西: { v, d } }、pay { date, again, today, mate, chest, rest }（後面兩個：今天的寶箱、休息用過了）、paid [最近幾場的編號]、owe { n, src, v, dark }（算過、還沒扣的理智：看 crateOwe）、gift { seen: [拿過的活動], run 哪壹場, chips 籌碼還沒跟伺服器領到的那壹場, 其他是 treat.js 的 rec }
// ================================================================
import { CELLAR_FOES, CELLAR_REWARDS, NUM } from "../core/config.js";
import { addDays, cellarFloor, daysBetween, hashStr, isFree, limitedHome, mulberry32 } from "../core/logic_base.js";
import { cellarDarkLoss } from "../core/legacy.js";
import { cellarAdvance, injureDaysOf } from "../core/systems.js";
import { UNDERSTAND_TEXT } from "../core/systems_text.js";
import { bdHurtKeys } from "./board.js";
import { BD_TEXT } from "./board_text.js";
import { foeDrop, foeLog } from "./foe_log.js";
import { treatMat, treatOpen, treatSwap } from "./treat.js";
import { parcelMats, parcelOdd, parcelPaid, parcelSee, parcelTake, parcelWait } from "./parcel.js";
import { hatboxUse } from "./hatbox.js";
import { CELLAR_ITEMS, pocketAll, pocketGain, pocketPick, pocketSpend } from "./items.js";
import { STORY_ITEMS, storyState } from "../story/state.js";
import { capNote, capTalk } from "../social/caps.js";
import { hatFree, hatGive, hatRub, hatUp } from "../social/hatcraft.js";
import { hatAlways } from "./crew.js";
import { FOE_TEXT } from "./text.js";

const pyBox = v => !!v && typeof v === "object" && !Array.isArray(v), pyKeep = 60, PY_MARK_DAYS = 56;
const pyPart = (c, k, d) => { if (Array.isArray(d) ? !Array.isArray(c[k]) : !pyBox(c[k])) c[k] = d; return c[k]; };
// 走完的那一場（board.js 的 s）裡，我的那一份：給 crateSettle 的 r。自己先上去的算「離開」。不在這場裡回 null
export function crateMine(s, who) {
  const p = s && Array.isArray(s.players) ? s.players.find(x => x.id === who) : null; if (!p) return null;
  return { over: p.away && s.over !== "win" ? "left" : p.away ? "gone" : s.over, how: s.how, way: s.way, settled: !!s.settled && !p.away, san0: p.san0, san: p.san, marks: p.away ? [] : (s.marks || []).slice(), used: (p.used || []).slice(), wore: p.wear && (p.worn || s.over === "win" || s.settled) ? p.wear : null, found: p.away ? [] : (p.found || []).filter(x => x.home).map(x => x.id), seen: s.things.filter(t => t.seen || t.held || t.gone).map(t => t.id), chest: (s.things.find(t => t.chest && t.opened) || {}).chest || null, small: s.things.some(t => t.id === "deckbox" && t.opened), small2: s.things.some(t => t.id === "deckbox2" && t.opened), hurt: bdHurtKeys(s).filter(x => x.owner === who).map(x => x.key), nap: Math.max(0, ...s.units.filter(u => u.owner === who && !u.gone && !u.lent).map(u => (u.hat && u.hat.nap) || 0)), lent: s.units.some(u => u.owner === who && u.lent), hats: pyHats(s, p), players: s.players.filter(x => !x.npc && !x.away).length, crew: pyCrew(s, who), npc: s.players.some(x => x.npc) };
}
// 跟我壹起走完的別人（牠安靜的那壹刻還在場的真人）叫什麼名字。12-24 以前開的場沒有記 there，看現在還在的
function pyCrew(s, who) {
  const there = Array.isArray(s.there) ? s.there : s.players.filter(x => !x.npc && !x.away).map(x => x.id);
  return there.includes(who) ? there.filter(id => id !== who).map(id => (s.players.find(x => x.id === id) || {}).name || "館友") : [];
}
// 我的佩佩用到自己那頂帽子的：按過招的看最重的那級（board.js 記的 u.wore）；只有壹直有的本事，走完就算（開打的時候還在，或牠安靜了）。戴著帽盒的（u.own）、借來的、壞了的（u.out）不算
function pyHats(s, p) {
  const done = !!p.fought || (!p.away && (s.over === "win" || !!s.settled));
  return s.units.filter(u => u.owner === p.id && u.kind === "pepe" && !u.lent).map(u => ({ key: u.key, lv: u.wore || (done && !u.own && !u.out && hatAlways(u.look && u.look.帽子) ? "always" : "") })).filter(x => x.lv);
}
// 磨這壹場用過的帽子。骰子照這場的編號算：走完、沒走完就離開、斷線回來補算，擲出來都壹樣。down：出發的時候記的哪幾頂
const payRub = (P, id, used, down) => (used || []).map(x => hatRub(P, x.key, x.lv, mulberry32(hashStr(`hat:${id}:${x.key}`))() * 100, down[x.key])).filter(Boolean);
// 壹起下去沒走完就沒有我了（自己離開、被移出、隊伍解散、斷線）：不結算、沒有獎勵，用過的招照樣磨。pid：我現在還在走的那壹隊，沒有就空字串
//   照存檔裡記的招算，所以網頁關著的時候散掉的，下次登入也磨得到。最後壹招還沒送回來、還沒存就斷線的算不到，就算了：伺服器散隊就把那場刪掉，沒有地方可以查
//   沒有動到存檔回 null；不然回磨到的（跟結算的 worn 壹樣，可能是空的）
export function crateLeft(P, pid) { const l = hatFree(P, pid); return l && l.flatMap(x => payRub(P, x.id, x.used, x.hats)); }
// 理智是回到地面才扣的（畫面的 lossFlow），結算的時候先記著。只有這位參觀者自己的：v 是參觀者的號碼
const payOwe = (P, src, n, dark) => { if (n > 0) P.cellar.owe = { n, src, v: P.visitor || 0, dark: !!dark }; };
export function crateOwe(P) {
  const c = P && P.cellar, w = pyBox(c) && c.owe; if (!pyBox(w) || !(w.n > 0) || w.v !== (P.visitor || 0) || isFree(P)) return null; delete c.owe;
  const n = (w.dark ? w.n : Math.min(w.n, (P.sanity || 0) - 1)) - (+w.back || 0); /* back：坐下來休息已經說好要加回來的（restSit） */ return n > 0 ? { n, src: w.src } : null; // 場上沒熄燈的，隔了一陣子才扣也不會因為這筆熄燈
}
// 今天的次數（換日歸零）
function payDay(c, day) { const p = pyPart(c, "pay", {}); if (p.date !== day) { p.date = day; p.again = 0; p.today = null; p.todays = []; p.mate = false; p.chest = false; p.rest = false; p.item = false; p.lent = false; p.hat = false; } return p; }
// 造帽子的素材（決定 0231；還沒打開什麼都不給）：mats 是 [{ id, n, why: "win"｜"chest" }]
const payHat = (P, out, why) => { const g = hatGive(P, why); if (g) out.mats.push(Object.assign(g, { why })); };
// 限時活動 coopBoost（決定 0236）：活動裡出發、跟真人壹起走完。壹場活動壹個人壹次，拿過的只寫跟誰走完。跟平常「有人壹起」那份分開，白天走過了也有
function payGift(P, ev, r) {
  const B = NUM.events.coopBoost, crew = r.crew || [], G = pyPart(P.cellar, "gift", {}), seen = pyPart(G, "seen", []), out = { crew, again: seen.includes(ev.id), insp: 0, chips: 0, run: r.id || "", until: ev.until || 0 };
  if (out.again) return out; seen.push(ev.id); if (seen.length > 12) seen.splice(0, seen.length - 12);
  out.insp = Math.min(B.mateMax, crew.length) * B.mate; P.insp = (P.insp || 0) + out.insp; out.chips = B.chips;
  Object.assign(G, treatOpen(P, { n: B.picks[Math.min(B.picks.length - 1, crew.length + 1)], cloth: B.cloth, insp: B.insp }), { run: out.run, chips: out.run }); return out;
}
// 這壹場自己挑的那幾份（不是這壹場的回 null）。每次都從存檔拿：同步以後存檔會整份換掉，不要自己留著
export const crateGift = (P, run) => { const G = P && P.cellar && P.cellar.gift; return pyBox(G) && run && G.run === run && Array.isArray(G.got) ? G : null; };
export const crateGiftSwap = (P, run, i, k) => { const G = crateGift(P, run); return G ? treatSwap(P, G, i, k) : { ok: false, why: "none" }; };
export const crateGiftSeen = (P, ev) => { const G = P && P.cellar && P.cellar.gift; return pyBox(G) && Array.isArray(G.seen) && G.seen.includes(ev); }; // 這場活動拿過了嗎
// 籌碼還沒領到的是哪壹場（斷線、伺服器沒回）；領到了、或伺服器說不給，就清掉
export const crateGiftOwe = P => { const G = P && P.cellar && P.cellar.gift; return pyBox(G) && typeof G.chips === "string" ? G.chips : ""; };
export const crateGiftPaid = (P, run) => { if (!run || crateGiftOwe(P) !== run) return false; delete P.cellar.gift.chips; return true; };
// 今天借過館友的佩佩了嗎（決定 0224）：一天一次，走完才算；沒過的可以帶著牠再試
export const crateLent = (P, day) => { const p = P && P.cellar && P.cellar.pay; return !!(pyBox(p) && p.date === day && p.lent); };
// 新的地下走到第幾層，大家從零開始（翊文 12-22：「我們完全重製了，玩家原本的層數可以歸零大家一起來玩，其他解開的不用歸零」，決定 0216）
//   記在 P.cellar.walk ＝ { best, done: { 層: 日期 } }。舊的 best、floorsDone 不動：章節、徽章、兌換所這些「走過 B幾才有」的還是看舊的，才不會又鎖起來
export const crateWalk = P => { const w = P && P.cellar && P.cellar.walk; return pyBox(w) ? { best: Math.max(0, Math.floor(+w.best || 0)), done: pyBox(w.done) ? w.done : {} } : { best: 0, done: {} }; };
// 第一次走過這層。以前沒走過的：靈感、鑰匙、書、結局都跟舊的同一段程式（systems.js 的 cellarAdvance）；以前走過的：靈感再給一次，解開的東西本來就有了，結局不重播
function payFloor(P, floor, day) {
  const c = P.cellar, f = cellarFloor(floor), W = pyPart(c, "walk", { best: 0, done: {} }), done = pyPart(W, "done", {}); if (!f) return null; const first = !done[floor], had = !!(pyBox(c.floorsDone) && c.floorsDone[floor]); done[floor] = done[floor] || day; W.best = Math.max(+W.best || 0, floor); if (!first) return { floorDone: true, floor, first: false, reward: null, events: [], ending: null };
  // clear：第壹次走完這層的那句（text.js 每層的 clear）。以前舊的走過的人，書和鑰匙早就有了，不再說「你多了壹把鑰匙」
  if (had) { const w = CELLAR_REWARDS[floor] || {}, n = w.insp || 0; if (n && !isFree(P)) P.insp += n; return { floorDone: true, floor, first: true, reward: { insp: n }, events: [], ending: null, clear: w.key || w.book ? "" : f.clear || "" }; }
  const keep = c.run; c.run = { floor, idx: f.rooms.length - 1, team: [], used: {}, log: [] }; const a = cellarAdvance(P); c.run = keep; return Object.assign(a, { first: true, clear: f.clear || "" });
}

// 寶箱裡的道具帶不帶得回去：""｜"again" 今天帶回過了｜"full" 這種存滿了｜"free" 自由模式不記。used：這場用掉、還沒從存的扣掉的（結算以後不用給）
export function crateTake(P, id, day, used = []) {
  const c = P && P.cellar, p = c && c.pay, it = CELLAR_ITEMS[id]; if (!c || !it || !it.bag || isFree(P)) return "free";
  return p && p.date === day && p.item ? "again" : (pocketAll(P, day).find(x => x.id === id) || { n: 0 }).n - used.filter(x => x === id).length >= NUM.cellarBoard.item.keep ? "full" : "";
}
// 沒用掉的帶回去：壹天壹樣。存滿了就留在那裡，不換靈感（不多壹條賺靈感的路）
function payFound(P, out, r, day) {
  const l = r.found || []; if (out.foundId || !l.length) return; const id = l.find(x => !crateTake(P, x, day)); if (!id) { out.left = crateTake(P, l[0], day); out.leftId = l[0]; return; }
  const bag = storyState(P).bag, k = CELLAR_ITEMS[id].bag; bag[k] = (+bag[k] || 0) + 1; payDay(P.cellar, day).item = true; out.items.push(id); out.foundId = id; out.left = "";
}
// 怪的、壞的箱子送鴨舌帽的材料（shared/social/caps.js）：本來就沒有東西可以帶走，所以有沒有過都算
const capChest = (P, r) => { if (r.chest === "odd" || r.chest === "bad") capNote(P, r.chest); };
function payChest(P, out, r, day) {
  if (out.chest || !r.chest) return; out.chest = r.chest; if (r.chest !== "good" || isFree(P)) return; const pay = payDay(P.cellar, day); if (pay.chest) { out.chestAgain = true; return; }
  const n = NUM.cellarMap.chestInsp; pay.chest = true; P.insp += n; out.insp.push({ why: "chest", n }); payHat(P, out, "chest");
}
// 箱底的布包、怪箱子和活動多給的帽布（parcel.js）。打開就算數的（開箱日、找到布包）有沒有過都記；拆布包、帽布要牠安靜了。日期用箱子擺出來的那天（出發那天）
//   o.ev：這場算哪壹場活動 { id, date, sure 伺服器的時間算的 }。自己下去的是網頁記的時間，所以那場活動要是今天的才給帽布
function payBox(P, out, sc, r, o, win) {
  if (o.trial || !sc || sc.room || isFree(P)) return; const put = (sc.put || []).find(p => p.chest), day = (put && put.chest) || o.from || o.day, ev = o.ev || null, who = o.who || "";
  if (r.chest) parcelSee(P, { day, floor: sc.floor || 1, who, ev: ev && ev.id }); if (!win) { out.held = parcelWait(P, { win }); out.missed = !r.chest ? "" : ev && (ev.sure || ev.date === o.day) && !parcelPaid(P, ev) ? "event" : r.chest === "odd" && !parcelOdd(P, day) ? "odd" : ""; return; }
  if (r.chest && !out.boxed) { out.boxed = true; out.mats.push(...parcelMats(P, { day, chest: r.chest, ev: ev && ev.id, today: !!ev && (!!ev.sure || ev.date === o.day) })); }
  if (!out.parcel && o.when !== "today") out.parcel = parcelTake(P, { day: o.day, who });
  out.held = parcelWait(P, { win, day: o.day, when: o.when });
}
// 走完又逛了一下（board.js 的 bdRoam）才翻到的，補進同一份結果：寶箱、多掉的理智。其他的走完那一刻都算過了。有新的才回 true。新的另外記在 g.extra（格式跟 g 一樣，crateGot 讀得懂）：第二張結果卡只列這些
export function crateMore(P, g, r, o) {
  if (!g || !g.ok || g.dup || !g.win || !r) return false; const n0 = g.insp.length, m0 = g.mats.length, had = !!g.chest, raw = Math.max(0, Math.floor((+r.san0 || 0) - (+r.san || 0))), more = isFree(P) ? 0 : Math.max(0, raw - (g.raw || 0)); const had2 = g.foundId || g.left; const box0 = g.parcel, held0 = !!g.held; capChest(P, r); payChest(P, g, r, o.day); payBox(P, g, o.sc, r, o, true); payFound(P, g, r, o.day); const boxed = (g.parcel || null) !== (box0 || null) || !!g.held !== held0 || g.mats.length > m0, now2 = g.foundId || g.left; g.raw = Math.max(g.raw || 0, raw);
  const loss = Math.max(g.sanLoss, Math.min(g.sanLoss + more, P.sanity - 1)), lost = loss > g.sanLoss; const e = g.extra = g.extra || { ok: true, insp: [], mats: [], items: [], injured: [], foes: [], drops: [], floor: null, sanLoss: 0 }; e.sanLoss += loss - g.sanLoss; e.insp.push(...g.insp.slice(n0)); e.mats.push(...g.mats.slice(m0)); if (g.parcel && !box0) e.parcel = g.parcel; if (!held0 && g.held) e.held = g.held; if (!had && g.chestAgain) e.chestAgain = true; if (now2 !== had2) { if (g.foundId) { e.items.push(g.foundId); e.foundId = g.foundId; } e.left = g.left; e.leftId = g.leftId; }
  g.sanLoss = loss; if (lost) { const v = P.visitor || 0, w = P.cellar.owe; P.cellar.owe = Object.assign({ src: g.src, v, dark: false }, pyBox(w) && w.v === v ? w : null, { n: loss }); } /* 那一場本來沒掉理智的，也要記（12-24） */ return lost || boxed || g.insp.length > n0 || (!had && !!g.chestAgain) || now2 !== had2;
}

const PY_MATE_LINES = { 1: ["coop_dust"], 2: ["coop_statue"], 3: ["coop_frame"], 4: ["coop_water"], 5: ["coop_hat", "coop_none"] };
// 同壹場只問壹次（回 null 的不算問過）：結果卡那壹行只出現壹次，後面再結算不會問到「今天拿過了」又把它蓋掉
export const crateOnce = ask => { let done = false; return x => { if (done) return null; const p = ask(x); if (p) done = true; return p; }; };
export function crateSettle(P, sc, r, o) {
  const out = { ok: true, dup: false, win: false, first: false, today: false, insp: [], mats: [], items: [], injured: [], foes: [], drops: [], floor: null, events: [], sanLoss: 0, worn: [], gift: null };
  if (!P || !pyBox(P.cellar) || !sc || !r || !o || !o.day) return Object.assign(out, { ok: false }); const c = P.cellar, X = NUM.cellarPay, free = isFree(P), day = o.day, floor = sc.floor || 1;
  const down = hatUp(P, r.id); out.src = `cellar:${floor}:${sc.id}`; const paid = pyPart(c, "paid", []); if (r.id && paid.includes(r.id)) return Object.assign(out, { dup: true }); if (r.id) { paid.push(r.id); if (paid.length > pyKeep) paid.splice(0, paid.length - pyKeep); }
  const win = out.win = r.over === "win" || (!!r.settled && r.over === "left"), gain = (why, n) => { if (n > 0 && !free) { P.insp += n; out.insp.push({ why, n }); } };
  out.raw = Math.max(0, Math.floor((+r.san0 || 0) - (+r.san || 0))); pocketSpend(P, r.used, day); if (r.wore) hatboxUse(P, day, r.wore); // 開打那壹刻畫面就記過了；斷線回來補算的在這裡補
  if (!free) { out.sanLoss = Math.max(0, Math.floor((+r.san0 || 0) - (+r.san || 0))); out.sanLoss += cellarDarkLoss(P, out.sanLoss); // 怕黑多扣、探險燈少扣，跟卡片房間壹樣
    const lit = +r.san > 0; if (lit) out.sanLoss = Math.max(0, Math.min(out.sanLoss, P.sanity - 1)); // 場上還有理智就不會熄燈（理智 10 以下的人，下去時當 10 算）
    payOwe(P, out.src, out.sanLoss, !lit);
    for (const key of r.hurt || []) if (P.pepes && P.pepes[key]) { const d = injureDaysOf(P); P.injured[key] = addDays(day, d); out.injured.push({ key, days: d }); } }
  if (!o.trial && !sc.room && down) out.worn = payRub(P, r.id, r.hats, down); // 贏、輸、先上去都磨（寫在「沒過就先回」前面）
  // 今天走到第幾層（每日任務「走到 B幾」）、帶了旅客（任務 withNpc）：跟舊的合作記同一格，任務那邊不用改
  c.coopDeep = { date: day, floor: Math.max(pyBox(c.coopDeep) && c.coopDeep.date === day ? c.coopDeep.floor || 0 : 0, floor) }; if (r.npc) c.coopNpc = { date: day };
  // 做過的事：東西變成什麼樣子，隔天的場景看得到；八週後忘掉
  const marks = pyPart(c, "marks", {}); (r.marks || []).forEach(m => { const [k, v] = String(m).split("="); if (k && v) marks[k] = { v, d: day }; }); Object.keys(marks).forEach(k => { if (!pyBox(marks[k]) || daysBetween(marks[k].d, day) > PY_MARK_DAYS) delete marks[k]; });
  capChest(P, r); const pay = payDay(c, day); if (win) { payChest(P, out, r, day); payFound(P, out, r, day); if (r.lent) pay.lent = true; if (!pay.hat) { pay.hat = true; payHat(P, out, "win"); } } payBox(P, out, sc, r, o, win); // 寶箱：好的一天算一次，牠安靜了才帶得走
  if (!win) { if (!free && r.over && !["left", "gone", "room"].includes(r.over)) { capNote(P, "loss"); } return out; } // 沒過：深刻反省帽（shared/social/caps.js）。自己先上去的、走到試煉房間的（room）不算
  if (r.nap > 0) out.nap = Math.floor(+r.nap);
  const scenes = pyPart(c, "scenes", {}), rec = pyBox(scenes[sc.id]) ? scenes[sc.id] : (scenes[sc.id] = { n: 0, d: day, how: r.how || "" }); out.first = rec.n === 0; rec.n++;
  // 圖鑑：這場安靜下來的每一隻；守門第一次掉東西
  const kinds = [...new Set((sc.put || []).filter(p => p.foe).map(p => p.foe))].filter(id => CELLAR_FOES.some(f => f.id === id)), how = pyPart(c, "how", {}); for (const id of kinds) if (foeLog(P, id, day)) { out.foes.push(id); const d = free ? null : foeDrop(P, id, day); if (d && d.dup && d.insp) out.insp.push({ why: "dup", n: d.insp }); if (d && !d.dup) { out.drops.push(d.id); out.events.push({ type: "foeDrop", id: d.id }, ...(d.events || [])); } }
  const main = ((sc.put || []).find(p => p.foe && !p.extra) || {}).foe; if (main && ["push", "find", "talk"].includes(r.how)) { const h = pyPart(how, main, {}); if (!h[r.how]) { h[r.how] = day; gain("way", X.way); } if (r.how === "talk" && !free) capTalk(P, main); if ((FOE_TEXT[main] || {}).again) marks[main] = { v: r.how, d: day }; } // 怎麼過的：同一隻，推過、還過東西、說過話，各一格
  if (out.first) gain("first", X.first + (limitedHome(P).winInsp || 0)); // 礦工帽：第壹次過多壹點，跟舊的房間壹樣
  const old = !!o.from && o.from < day; // 昨天的每日場景，今天才算：看走過沒有，不動「今天的走過了」那格，不然今天的又能拿壹次
  if (o.when === "today" && !old && pay.today && pay.today !== sc.id && !(pay.todays || []).includes(sc.id)) { (pay.todays || (pay.todays = [])).push(sc.id); out.todayGiven = true; } /* 同壹天兩場今天的（決定 0296）：「今天的場景」那份只給壹次；另壹場記下走過了 */
  else if (o.when === "today" && (old ? out.first : !pay.today)) { if (!old) pay.today = sc.id; out.today = true; gain("today", X.today); if (!free) { const g = pocketGain(P, pocketPick(day.split("-").reduce((n, x) => n * 31 + +x, 7))); if (g.id) out.items.push(g.id); else out.insp.push({ why: "full", n: g.insp }); } }
  else if (!out.first && pay.again < X.againDay) { pay.again++; gain("again", X.again); }
  const mates = Math.min(X.mateMax, Math.max(0, Math.floor(+r.players || 1) - 1)); if (mates && !pay.mate) { pay.mate = true; gain("mate", mates * X.mate); }
  if (o.boost && o.boost.kind === "coopBoost" && !free && !o.trial && !sc.room && (r.crew || []).length) out.gift = payGift(P, o.boost, r);
  // 找朋友壹起走完才看得懂的句子（以前是舊合作猜真相給的，決定 0207 以後那套沒有了）：每層壹句，B5 有兩句
  if (mates && !free) { const u = (PY_MATE_LINES[floor] || []).find(id => !(P.understood || {})[id]); if (u) { (P.understood = P.understood || {})[u] = day; if (P.visit) (P.visit.understood = P.visit.understood || {})[u] = true; out.line = u; } }
  if (o.when === "base" && cellarFloor(floor) && floor <= crateWalk(P).best + 1) { if (P.visit) P.visit.deepest = Math.max(P.visit.deepest || 0, floor); out.floor = payFloor(P, floor, day); if (out.floor) out.events.push(...out.floor.events); }
  return out;
}
// 以前留下的記號，給 scSee 用：["coat=box", …]（守門的記號不在這裡，看 crateAgain）
export const crateMarks = P => { const m = P && P.cellar && P.cellar.marks; return pyBox(m) ? Object.keys(m).filter(k => pyBox(m[k]) && !FOE_TEXT[k]).map(k => `${k}=${m[k].v}`) : []; };
// 再遇到同壹種守門：看上次是怎麼過的（記號 f1g=push），回傳壹句；沒過過、或過了八週忘掉了，是空的。記號是 12-23 才開始記的，更早過的看 how 裡最晚的那天
export function crateAgain(P, sc, day) {
  const id = ((sc && sc.put || []).find(p => p.foe && !p.extra) || {}).foe, T = (FOE_TEXT[id] || {}).again, c = P && P.cellar; if (!T || !pyBox(c)) return ""; const m = pyBox(c.marks) && c.marks[id];
  const h = pyBox(c.how) && pyBox(c.how[id]) ? c.how[id] : {}, last = Object.keys(T).filter(k => h[k]).sort((a, b) => String(h[b]).localeCompare(String(h[a])))[0], v = pyBox(m) ? m.v : last, d = pyBox(m) ? m.d : h[last];
  return v && T[v] && daysBetween(d, day) <= PY_MARK_DAYS ? T[v] : "";
}
// 這場的牠，你用過哪幾種過法（入口頁的那一排印章）：{ ways: [{ k: push｜find｜talk, got }], left 還有幾種沒用過, more 換一種多給幾點靈感 }。沒有牠的場、一種都還沒用過，回 null
export function crateWays(P, sc) {
  const id = ((sc && sc.put || []).find(p => p.foe && !p.extra) || {}).foe, c = P && P.cellar, h = pyBox(c) && pyBox(c.how) && pyBox(c.how[id]) ? c.how[id] : null; if (!id || !h) return null;
  const can = ["push", "find", "talk"].filter(k => (sc.ways || []).some(w => w.kind === k)), ways = can.map(k => ({ k, got: !!h[k] })), left = ways.filter(w => !w.got).length;
  return ways.some(w => w.got) ? { ways, left, more: left && !isFree(P) ? NUM.cellarPay.way : 0 } : null;
}
export function crateGot(g) {
  if (!g || !g.ok || g.dup) return []; const T = BD_TEXT.got, out = [], pay = g.insp.filter(x => x.why !== "dup"), dup = g.insp.find(x => x.why === "dup"), n = pay.reduce((a, x) => a + x.n, 0), fl = g.floor && g.floor.first ? g.floor : null, r = (fl && fl.reward) || {};
  if (fl) out.push({ k: "floor", t: fillGot(T.floor, { n: fl.floor }), n: r.insp ? "+" + r.insp + " " + T.insp : "", s: fl.clear || "" }); if (r.unlock) out.push({ k: "unlock", t: fillGot(T.unlock, { t: r.unlock[1] }), n: "" }); if (r.key) out.push({ k: "key", t: T.key[r.key] || T.key.any, n: "" }); if (r.book) out.push({ k: "book", t: T.book, n: "" });
  if (n) out.push({ k: "insp", t: T.insp, n: "+" + n, s: ["first", "way", "today", "again", "mate", "chest", "full"].filter(k => pay.some(x => x.why === k)).map(k => T.why[k]).join("、") });
  if (g.todayGiven) out.push({ k: "line", t: T.todayGiven });
  g.mats.forEach(m => out.push({ k: "hat", id: m.id, t: STORY_ITEMS[m.id].name, n: "+" + m.n, s: T.why[m.why], tag: m.why === "event" ? T.tag : undefined })); ((g.parcel && g.parcel.mats) || []).forEach(m => out.push({ k: "hat", id: m.id, t: STORY_ITEMS[m.id].name, n: "+" + m.n, s: T.why.parcel })); if (g.held) out.push({ k: "hat", id: treatMat(), t: BD_TEXT.parcel[g.held], n: "" }); if (g.missed) out.push({ k: "hat", id: treatMat(), t: T.missed, n: "", s: T.missedS, tag: g.missed === "event" ? T.tag : undefined }); out.sort((a, b) => !!b.tag - !!a.tag); /* 活動多給的排最前面，手機不用捲就看得到 */ if (g.chestAgain) out.push({ k: "insp", t: T.chestAgain, n: "" });
  g.items.forEach(id => out.push({ k: "item", id, t: BD_TEXT.items[id][0], n: "+1", s: id === g.foundId ? T.why.chest : undefined })); if (g.left && T.left[g.left]) out.push({ k: "item", id: g.leftId, t: T.left[g.left], n: "" }); if (g.foes.length) out.push({ k: "foe", t: T.foe, n: "+" + g.foes.length }); g.drops.forEach(id => out.push({ k: "drop", id, t: T.drop, n: "" }));
  const line = g.line && UNDERSTAND_TEXT.find(x => x.id === g.line); if (line) out.push({ k: "line", t: T.line, n: "", s: line.text });
  if (dup) out.push({ k: "drop", t: T.why.dup, n: "+" + dup.n + " " + T.insp });
  if (g.sanLoss) out.push({ k: "san", t: T.san, n: "−" + g.sanLoss, bad: true }); if (g.injured.length) out.push({ k: "hurt", t: fillGot(T.hurt, { n: g.injured.length }), n: fillGot(T.days, { n: Math.max(...g.injured.map(x => x.days)) }), bad: true });
  return out;
}
const fillGot = (s, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), s);
