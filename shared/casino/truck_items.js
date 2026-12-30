// ================================================================
//  餐車賣的牌桌道具（翊文 12-27；決定 0272）。純函式：只改傳進來的 w（錢包）和 house（莊家）。
//  扣手上的籌碼，錢進莊家、自己的來源（truckItem），不算餐車的營收、不進體力那套。每天都有，跟晚上兜售眼鏡的人是兩回事。
//  賣什麼、多少錢、一天幾個：NUM.casino.truck.goods（各有自己的開關）。藥水還要道具那邊的藥水開關也開著。
//  今天買了幾個記在 w.hdi.truck { day, 哪一樣: 幾個 }。
// ================================================================
import { NUM } from "../core/config.js";
import { casHouseMove } from "./book.js";
import { hiFix, hiRoom, hiWorn, hiWatchOn } from "./holdem_items.js";

const tkOn = k => { const I = NUM.casino.holdem.items, g = NUM.casino.truck.goods; return !!(I.on && Object.prototype.hasOwnProperty.call(g, k) && g[k].on && (k !== "ink" || I.ink.on)); };
const tkHad = (h, day, k) => (h.truck && h.truck.day === day && h.truck[k]) || 0; // 今天買了幾個
// 這一樣為什麼不能買（""＝可以）
function tkWhy(w, h, day, k) {
  const g = NUM.casino.truck.goods[k];
  if (tkHad(h, day, k) >= g.perDay) return "今天買夠了，明天再來。";
  if (h[k] >= hiRoom(h, k)) return h[k] >= NUM.casino.holdem.items.cap[k] ? "身上放不下了。" : "先坐壹次賭神版領開幕禮，再來買。"; // 後面那種：位子留給還沒領的開幕禮
  if (w.chips < g.price) return "籌碼不夠。";
  return "";
}
// 給畫面的：一樣都沒開回 null
export function casTruckView(w, day) {
  const keys = Object.keys(NUM.casino.truck.goods).filter(tkOn);
  if (!keys.length) return null;
  const h = hiFix(w);
  return keys.map(k => { const g = NUM.casino.truck.goods[k]; return { k, day, price: g.price, perDay: g.perDay, had: tkHad(h, day, k), have: h[k], why: tkWhy(w, h, day, k) }; });
}
// 買壹個。req：{ id 這壹下按鈕的代號（網頁每按壹次換壹個）, day 畫面上的日子, had 畫面上看到的今天買了幾個 }
// 同壹個代號再送來（回覆掉了重送）回 again，不多扣。不是同壹下的：日子換了、數目對不上都回沒買到
export function casTruckBuy(w, house, k, req, day) {
  if (!tkOn(k)) return { ok: false, reason: "現在沒有賣這個。" };
  const h = hiFix(w), id = String((req && req.id) || "").slice(0, 40);
  if (!id) return { ok: false, reason: "畫面不是最新的，重新整理壹下。" };
  if (h.truck && (h.truck.ids || []).includes(id)) return { ok: true, again: true, k };
  if (req.day !== day) return { ok: false, reason: "換日了，沒有扣錢，再看壹次。" };
  const now = tkHad(h, day, k);
  if (req.had !== now) return { ok: false, reason: "畫面不是最新的，沒有扣錢，再看壹次。" };
  const why = tkWhy(w, h, day, k);
  if (why) return { ok: false, reason: why };
  const price = NUM.casino.truck.goods[k].price;
  w.chips -= price;
  casHouseMove(house, "truckItem", price);
  h[k]++;
  const ids = ((h.truck && h.truck.ids) || []).concat(id).slice(-8); // 跨日也留著：重送可能晚到
  if (!h.truck || h.truck.day !== day) h.truck = { day };
  h.truck[k] = now + 1;
  h.truck.ids = ids;
  return { ok: true, k, price };
}

// ---------- 戒指、手錶：買壹次永久、可以選戴哪壹只、不能賣回或送（款式表 NUM.casino.rings） ----------
const rgOn = () => !!(NUM.casino.holdem.items.on && NUM.casino.rings.on);
// 舊資料只有 wear 壹格：裡面是手錶的搬到 watch
const rgSlots = h => { if ((NUM.casino.rings.list[h.wear] || {}).watch) { if (!h.watch) h.watch = h.wear; delete h.wear; } };
const rgOwns = (h, k) => (k === "jade" ? !!h.ring : (h.rings || []).includes(k));
const rgWhy = (w, h, k) => (rgOwns(h, k) ? "這款你已經有了。" : NUM.casino.rings.list[k].price == null || k === "jade" ? "這款還沒開賣。" : w.chips < NUM.casino.rings.list[k].price ? "籌碼不夠。" : "");
export function casRingView(w) {
  if (!rgOn()) return null;
  const h = hiFix(w), worn = hiWorn(w), watch = hiWatchOn(w);
  return Object.entries(NUM.casino.rings.list).map(([k, g]) => ({ k, name: g.name, watch: !!g.watch, price: g.price, like: g.like || null, secs: g.secs || 0, owned: rgOwns(h, k), worn: k === worn || k === watch, why: rgOwns(h, k) ? "" : rgWhy(w, h, k) }));
}
// id＝這壹下按鈕的代號：回覆掉了重送回 again，不多扣
export function casRingBuy(w, house, k, id) {
  if (!rgOn() || !Object.prototype.hasOwnProperty.call(NUM.casino.rings.list, k)) return { ok: false, reason: "現在沒有賣這個。" };
  const h = hiFix(w), key = String(id || "").slice(0, 40);
  if (!key) return { ok: false, reason: "畫面不是最新的，重新整理壹下。" };
  if (h.ringBuy === key) return { ok: true, again: true, k };
  const why = rgWhy(w, h, k);
  if (why) return { ok: false, reason: why };
  const price = NUM.casino.rings.list[k].price;
  w.chips -= price;
  casHouseMove(house, "truckItem", price);
  rgSlots(h); h.rings = (h.rings || []).concat(k); h[NUM.casino.rings.list[k].watch ? "watch" : "wear"] = k; h.ringBuy = key; // 買了就戴上
  return { ok: true, k, price };
}
// k：戒指或手錶的款式；"nowatch" ＝手錶拿下來。seated：現在坐在德州桌（才需要提醒下一手才換）
export function casRingWear(w, k, seated = true) {
  const off = k === "nowatch";
  if (!rgOn() || (!off && !Object.prototype.hasOwnProperty.call(NUM.casino.rings.list, k))) return { ok: false, reason: "現在不能換。" };
  const h = hiFix(w);
  if (!off && !rgOwns(h, k)) return { ok: false, reason: "你沒有這款。" };
  rgSlots(h);
  if (off) delete h.watch;
  else h[NUM.casino.rings.list[k].watch ? "watch" : "wear"] = k;
  return Object.assign({ ok: true, k }, seated ? { note: "正在打的這手不變，下壹手才換。" } : null);
}
